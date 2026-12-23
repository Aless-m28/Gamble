import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACHIEVEMENTS, achievementDef } from '../../progression/catalog';
import { defaultProfile } from '../../progression/engine';
import { useProfile } from '../../progression/profileStore';
import { usePolish } from '../../polish/polishStore';
import { useWallet } from '../../economy/walletStore';
import { useGameStore } from '../../game/store';
import { useSlotStore } from '../../slots/slotStore';
import type { SpinOutcome } from '../../slots/resolveSpin';
import { useCasinoEventsStore } from '../casinoEventsStore';
import { activeFlashOccurrence, type StorageLike } from '../casinoEvents';
import {
  getSoireesCounters,
  isNightOwlTime,
  recordSoireesEvent,
  resetSoireesCounters,
} from '../soireesCareer';
import { SOIREES_ACHIEVEMENTS } from '../soireesAchievements';

const IDS = [
  'ach-p52-soirees-happy-hour',
  'ach-p52-soirees-jackpot-hour',
  'ach-p52-soirees-daily-challenge',
  'ach-p52-soirees-night-owl',
] as const;

function at(h: number, m: number, s = 0): number {
  return new Date(2026, 11, 23, h, m, s, 0).getTime();
}

function memoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

/** Profil neuf avec tous les autres succès déjà acquis : seuls les 4 succès Soirées peuvent se débloquer. */
function resetProfileForSoirees(now: number): void {
  usePolish.setState({ demo: { ...usePolish.getState().demo, active: false } });
  const p = defaultProfile('Joueur', now);
  p.achievements = Object.fromEntries(
    ACHIEVEMENTS.filter((a) => !IDS.includes(a.id as (typeof IDS)[number])).map((a) => [a.id, 999]),
  );
  useProfile.setState({ profile: p, server: null, toasts: [] });
}

function resetBar(): void {
  useGameStore.setState({
    screen: 'playing',
    panel: null,
    paused: false,
    seat: null,
    seatSpot: 1,
    poolRelax: false,
    barDrinks: 0,
    barGiftDrinks: 0,
    drinkXpBuff: null,
    seatMessage: null,
    bank: false,
    phase4: null,
    p12: null,
    astral: null,
    fortuneWheel: false,
    p29: null,
    quiz: false,
    bjSwitch: false,
    auction: false,
    cascades: false,
    baccaratRoyal: false,
  });
}

function fakeOutcome(over: Partial<SpinOutcome>): SpinOutcome {
  return {
    machineId: 'las-vegas-retro',
    stops: [0, 0, 0] as unknown as SpinOutcome['stops'],
    grid: [] as unknown as SpinOutcome['grid'],
    bet: 20,
    betPerLine: 1,
    activeLines: 20,
    lineWins: [],
    lineWinTotal: 0,
    jackpotHit: false,
    jackpotContribution: 1,
    jackpotAmount: 0,
    featureWin: 0,
    featureTriggered: false,
    totalWin: 0,
    jackpotPoolBefore: 500,
    jackpotPoolAfter: 500,
    ...over,
  };
}

function settleSlotToken(token: number, outcome: SpinOutcome, randomValue = 0.99): void {
  const rand = vi.spyOn(Math, 'random').mockReturnValue(randomValue);
  try {
    useSlotStore.setState({
      machineId: 'las-vegas-retro',
      phase: 'spinning',
      outcome,
      spinToken: token,
      stoppedReels: 0,
      notice: null,
      jackpotBonus: 0,
    });
    useSlotStore.getState().notifyReelStopped(0);
    useSlotStore.getState().notifyReelStopped(1);
    useSlotStore.getState().notifyReelStopped(2);
  } finally {
    rand.mockRestore();
  }
}

let nowSpy: ReturnType<typeof vi.spyOn> | null = null;
function freeze(ms: number): void {
  if (nowSpy) nowSpy.mockReturnValue(ms);
  else nowSpy = vi.spyOn(Date, 'now').mockReturnValue(ms);
}

beforeEach(() => {
  freeze(at(12, 15));
  resetSoireesCounters();
  resetBar();
  useWallet.setState({ balance: 10_000, ledger: [], history: [], tableHistory: [], jackpots: {} });
  useCasinoEventsStore.getState().resetForTests(memoryStorage());
});

afterEach(() => {
  nowSpy?.mockRestore();
  nowSpy = null;
  useSlotStore.setState({ machineId: null, phase: 'idle', outcome: null, spinToken: 0, stoppedReels: 0, jackpotBonus: 0, notice: null });
  resetSoireesCounters();
});

describe('Étape 3 — Les Soirées du Cercle : quatre succès', () => {
  it('catalogue : les 4 succès existent, uniques, avec nom, icône, XP et récompense', () => {
    expect(SOIREES_ACHIEVEMENTS.map((a) => a.id)).toEqual([...IDS]);
    for (const id of IDS) {
      const def = achievementDef(id);
      expect(def, id).toBeDefined();
      expect(def!.name.length).toBeGreaterThan(3);
      expect(def!.icon.length).toBeGreaterThan(0);
      expect(def!.xp).toBeGreaterThan(0);
      expect(def!.reward).toBeGreaterThan(0);
      expect(def!.progress({} as never)).toEqual({ value: 0, target: 1 });
    }
    // Identifiants uniques dans tout le catalogue.
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    // Les 4 valeurs attendues (miroir serveur) : nom, icône, XP, RC.
    expect(achievementDef('ach-p52-soirees-happy-hour')).toMatchObject({ name: 'Rendez-vous au bar', icon: '🍸', xp: 60, reward: 120 });
    expect(achievementDef('ach-p52-soirees-jackpot-hour')).toMatchObject({ name: 'Jackpot à l’heure pile', icon: '🎰', xp: 120, reward: 250 });
    expect(achievementDef('ach-p52-soirees-daily-challenge')).toMatchObject({ name: 'Défi relevé', icon: '⚡', xp: 100, reward: 200 });
    expect(achievementDef('ach-p52-soirees-night-owl')).toMatchObject({ name: 'Oiseau de nuit', icon: '🌙', xp: 80, reward: 150 });
  });

  it('Happy Hour : boire une boisson pendant un Happy Hour débloque le succès, hors Happy Hour non', () => {
    const hh = at(14, 5);
    freeze(hh);
    resetProfileForSoirees(hh);
    useWallet.setState({ balance: 500, ledger: [] });
    useGameStore.getState().sitAtBar(0);
    const xpBefore = useProfile.getState().profile.xp;
    expect(useGameStore.getState().orderDrink('cocktail')).toBe(true);
    const profile = useProfile.getState().profile;
    expect(profile.achievements['ach-p52-soirees-happy-hour']).toBeDefined();
    expect(profile.xp).toBe(xpBefore + 60);
    expect(useWallet.getState().ledger.some((e) => e.amount === 120 && e.label.includes('Rendez-vous au bar'))).toBe(true);
    expect(useProfile.getState().toasts.some((t) => t.kind === 'achievement' && t.text.includes('Rendez-vous au bar'))).toBe(true);
    expect(getSoireesCounters().happyDrinks).toBe(1);
    // Les trois autres succès Soirées restent verrouillés.
    for (const id of IDS.slice(1)) expect(profile.achievements[id], id).toBeUndefined();

    // Hors Happy Hour : la boisson ne compte pas.
    resetSoireesCounters();
    useProfile.setState({ profile: defaultProfile('Joueur', hh), toasts: [] });
    freeze(at(14, 15));
    useWallet.setState({ balance: 500, ledger: [] });
    resetBar();
    useGameStore.getState().sitAtBar(0);
    expect(useGameStore.getState().orderDrink('cocktail')).toBe(true);
    expect(useProfile.getState().profile.achievements['ach-p52-soirees-happy-hour']).toBeUndefined();
    expect(getSoireesCounters().happyDrinks).toBe(0);
  });

  it('Heure du Jackpot : gagner le jackpot progressif pendant l’heure débloque le succès ; hors heure non', () => {
    for (const [t, shouldUnlock] of [
      [at(14, 46), true],
      [at(14, 15), false],
      [at(14, 5), false],
    ] as const) {
      resetSoireesCounters();
      freeze(t);
      const p = defaultProfile('Joueur', t);
      p.achievements = Object.fromEntries(
        ACHIEVEMENTS.filter((a) => !IDS.includes(a.id as (typeof IDS)[number])).map((a) => [a.id, 999]),
      );
      usePolish.setState({ demo: { ...usePolish.getState().demo, active: false } });
      useProfile.setState({ profile: p, server: null, toasts: [] });
      useWallet.setState({ balance: 1000, ledger: [], history: [], jackpots: {} });
      const outcome = fakeOutcome({ jackpotHit: true, jackpotAmount: 400, totalWin: 400, jackpotPoolBefore: 400, jackpotPoolAfter: 500 });
      settleSlotToken(31, outcome);
      const profile = useProfile.getState().profile;
      if (shouldUnlock) {
        expect(profile.achievements['ach-p52-soirees-jackpot-hour']).toBeDefined();
        expect(profile.xp).toBeGreaterThanOrEqual(120);
        expect(useWallet.getState().ledger.some((e) => e.amount === 250 && e.label.includes('Jackpot à l’heure pile'))).toBe(true);
        expect(getSoireesCounters().jackpotHourWins).toBe(1);
      } else {
        expect(profile.achievements['ach-p52-soirees-jackpot-hour']).toBeUndefined();
        expect(getSoireesCounters().jackpotHourWins).toBe(0);
      }
    }
  });

  it('Défi éclair : réussir un Défi éclair débloque le succès « Défi relevé »', () => {
    const now = at(17, 25); // cycle 16:00 → Dix tours, ça tourne (10 tours)
    freeze(now);
    useCasinoEventsStore.getState().resetForTests(memoryStorage());
    resetSoireesCounters();
    resetProfileForSoirees(now);
    useWallet.setState({ balance: 1000, ledger: [], history: [], tableHistory: [], jackpots: {} });
    expect(activeFlashOccurrence(now)?.challenge?.id).toBe('flash-slots-10');

    // Après 9 tours, le défi n'est pas fini : pas encore de succès.
    for (let i = 1; i <= 9; i += 1) settleSlotToken(100 + i, fakeOutcome({}), 0.99 - i * 0.01);
    expect(useCasinoEventsStore.getState().flash.completed).toBe(false);
    expect(useProfile.getState().profile.achievements['ach-p52-soirees-daily-challenge']).toBeUndefined();

    settleSlotToken(110, fakeOutcome({}), 0.88);
    expect(useCasinoEventsStore.getState().flash.rewarded).toBe(true);
    const profile = useProfile.getState().profile;
    expect(profile.achievements['ach-p52-soirees-daily-challenge']).toBeDefined();
    expect(useWallet.getState().ledger.some((e) => e.amount === 200 && e.label.includes('Défi relevé'))).toBe(true);
    expect(getSoireesCounters().flashDone).toBe(1);
    expect(useProfile.getState().toasts.some((t) => t.kind === 'achievement' && t.text.includes('Défi relevé'))).toBe(true);
  });

  it('Oiseau de nuit : jouer entre 2 h et 4 h du matin débloque le succès ; à midi non', () => {
    // Stockage local simulé : le profil sauvegardé doit contenir le succès et l'XP (pas l'instantané d'avant).
    const store = new Map<string, string>();
    const storageMock = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
      key: () => null,
      length: 0,
    } as unknown as Storage;
    const g = globalThis as { window?: { localStorage?: Storage } };
    const prevWindow = g.window;
    g.window = { localStorage: storageMock };
    try {
      runNightOwlChecks(store);
    } finally {
      if (prevWindow === undefined) delete g.window;
      else g.window = prevWindow;
    }
  });

  function runNightOwlChecks(store: Map<string, string>): void {
    expect(isNightOwlTime(at(1, 59))).toBe(false);
    expect(isNightOwlTime(at(2, 0))).toBe(true);
    expect(isNightOwlTime(at(3, 59))).toBe(true);
    expect(isNightOwlTime(at(4, 0))).toBe(false);

    const night = at(3, 10);
    freeze(night);
    resetProfileForSoirees(night);
    useWallet.setState({ balance: 5000, ledger: [], history: [], tableHistory: [] });
    useProfile.getState().recordGame({ game: 'roulette', label: 'Roulette', bet: 10, win: 0, detail: '', at: night, source: 'solo' });
    const profile = useProfile.getState().profile;
    expect(profile.achievements['ach-p52-soirees-night-owl']).toBeDefined();
    expect(useWallet.getState().ledger.some((e) => e.amount === 150 && e.label.includes('Oiseau de nuit'))).toBe(true);
    expect(getSoireesCounters().nightOwlPlays).toBe(1);
    // Le profil persisté contient bien le succès et l'XP gagnés pendant recordGame.
    const saved = JSON.parse(store.get('royale-casino:v2:profile') ?? '{}') as { xp?: number; achievements?: Record<string, number> };
    expect(saved.achievements?.['ach-p52-soirees-night-owl']).toBeDefined();
    expect(saved.xp).toBe(profile.xp);

    // À midi, une partie ne compte pas.
    resetSoireesCounters();
    const noon = at(12, 15);
    freeze(noon);
    resetProfileForSoirees(noon);
    useWallet.setState({ balance: 5000, ledger: [], history: [], tableHistory: [] });
    useProfile.getState().recordGame({ game: 'roulette', label: 'Roulette', bet: 10, win: 0, detail: '', at: noon, source: 'solo' });
    expect(useProfile.getState().profile.achievements['ach-p52-soirees-night-owl']).toBeUndefined();
    expect(getSoireesCounters().nightOwlPlays).toBe(0);
  }

  it('les compteurs sont des compteurs carrière : un événement sans succès encore verrouillé ne crédite rien', () => {
    const t = at(14, 5);
    freeze(t);
    resetProfileForSoirees(t);
    // Un seul compteur incrémenté directement, sans boisson : le succès se débloque par refresh explicite.
    recordSoireesEvent('happyDrinks');
    expect(useProfile.getState().profile.achievements['ach-p52-soirees-happy-hour']).toBeDefined();
    expect(getSoireesCounters().happyDrinks).toBe(1);
  });
});
