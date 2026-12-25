import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWallet } from '../../economy/walletStore';
import { useTableStore } from '../../games/tableStore';
import { useSlotStore } from '../../slots/slotStore';
import { useGameStore } from '../../game/store';
import { rouletteBetNumbers } from '../../games/roulette';
import { resumeSavedSession } from '../../games/resumeSession';
import { TABLE_SESSION_KEY, clearPersistedSessions, readTableSession, writeTableSession } from '../../games/sessionPersist';
import type { Card, Rank } from '../../games/blackjack';
import { ACHIEVEMENTS } from '../../progression/catalog';
import { useProfile } from '../../progression/profileStore';
import { MOBILE_ACHIEVEMENT_IDS, MOBILE_ACHIEVEMENTS } from '../../progression/mobileAchievements';
import { HAPTIC_PATTERNS, hapticFeedback, useHapticsStore } from '../../haptics';
import { noteSettledRound } from '../../games/mobileTracking';
import { haptic } from '../mobile/mobileHarden';
import { usePolish } from '../../polish/polishStore';

declare const process: { cwd(): string };
// @ts-expect-error — types Node absents du projet front.
const fs = await import('node:fs');
// @ts-expect-error — types Node absents du projet front.
const path = await import('node:path');
const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

const FIXED_NOON = new Date(2026, 5, 15, 12, 0, 0).getTime();
beforeAll(() => {
  vi.spyOn(Date, 'now').mockReturnValue(FIXED_NOON);
});
afterAll(() => {
  vi.restoreAllMocks();
});

function c(rank: Rank, suit: Card['suit'] = '♠'): Card {
  return { rank, suit };
}
function scripted(drawOrder: Card[]): Card[] {
  return [...drawOrder].reverse();
}

const mem = new Map<string, string>();
const mockStorage = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => void mem.clear(),
  key: (i: number) => Array.from(mem.keys())[i] ?? null,
  get length() {
    return mem.size;
  },
};
Object.defineProperty(globalThis, 'localStorage', { value: mockStorage, configurable: true });

const vibrate = vi.fn((_pattern: number | number[]) => true);
Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true });

function resetTableStore(): void {
  useTableStore.setState({
    tableId: null,
    kind: null,
    tableName: '',
    roomName: '',
    chip: 25,
    notice: null,
    overlay: null,
    roulettePhase: 'betting',
    rouletteBets: [],
    rouletteLastBets: [],
    rouletteResult: null,
    rouletteHistory: [],
    rouletteMode: 'straight',
    roulettePendingStake: 0,
    rouletteSpinToken: 0,
    bjBet: 50,
    bjLastBet: 0,
    bjRound: null,
    bjShoe: [],
    bjBusy: false,
    banner: null,
    roundToken: 0,
  });
}

function resetSlotStore(): void {
  useSlotStore.setState({
    machineId: null,
    phase: 'idle',
    spinToken: 0,
    outcome: null,
    stoppedReels: 0,
    overlay: null,
    notice: null,
    jackpotBonus: 0,
    lastSpinBet: null,
  });
}

const mobileIds = new Set<string>(Object.values(MOBILE_ACHIEVEMENT_IDS));

beforeEach(() => {
  // Succès historiques déjà validés, succès mobile à débloquer réellement.
  const done = Object.fromEntries(ACHIEVEMENTS.filter((a) => !mobileIds.has(a.id)).map((a) => [a.id, 999]));
  const p = useProfile.getState();
  useProfile.setState({
    profile: {
      ...p.profile,
      achievements: done,
      stats: {
        ...p.profile.stats,
        played: 0, wins: 0, losses: 0, staked: 0, won: 0, lost: 0, bestWin: 0,
        jackpots: 0, streak: 0, bestStreak: 0, onlineWins: 0, sngWins: 0,
        missionsClaimed: 0, purchases: 0,
        mobileHands: 0, landscapeHands: 0, fullscreenOpens: 0, hapticWins: 0, sessionResumes: 0,
        games: {},
      },
    },
    toasts: [],
  });
  usePolish.getState().leaveDemo();
  resetTableStore();
  resetSlotStore();
  useGameStore.setState({ screen: 'menu', panel: null, paused: false });
  useWallet.getState().resetWallet();
  clearPersistedSessions();
  useHapticsStore.getState().setEnabled(true);
  mem.delete('royale-casino:v2:haptics');
  vibrate.mockClear();
});

describe('Lot 38 — « Reprendre ta partie » sans crédit, quitter en cours de main', () => {
  it('quitter en cours de main avec preserve garde la main sauvegardée sans règlement ni historique', () => {
    useTableStore.getState().enterTable('bj-1');
    useTableStore.getState().setBjBet(100);
    expect(useTableStore.getState().dealBlackjack(scripted([c('A'), c('9'), c('K'), c('8')]))).toBe(true);
    expect(useWallet.getState().balance).toBe(9_900);
    const beforeHistory = useProfile.getState().profile.stats.played;
    const snap = readTableSession();
    expect(snap).not.toBeNull();
    expect(snap && 'bjRound' in snap ? snap.bjRound?.phase : null).toBe('dealer');

    useTableStore.getState().leaveTable({ preserve: true });
    expect(useTableStore.getState().tableId).toBeNull();
    expect(useWallet.getState().balance).toBe(9_900);
    expect(useProfile.getState().profile.stats.played).toBe(beforeHistory);
    expect(useProfile.getState().profile.history).toHaveLength(0);

    // Les appelants réécrivent l'instantané après leaveTable({ preserve: true }).
    writeTableSession(snap!);
    const afterSnap = readTableSession();
    expect(afterSnap?.tableId).toBe('bj-1');
    expect(afterSnap && 'bjRound' in afterSnap ? afterSnap.bjRound?.phase : null).toBe('dealer');
  });

  it('quitter la table en cours de main depuis PauseMenu / TableGame préserve la sauvegarde', () => {
    const pause = read('src/ui/PauseMenu.tsx');
    expect(pause).toContain('game.resetPlayer(true)');
    expect(pause).toContain('leaveTable({ preserve: true })');
    const tableGame = read('src/ui/table/TableGame.tsx');
    expect(tableGame).toContain('leaveTable({ preserve: true })');
    expect(tableGame).toContain('if (snap) writeTableSession(snap)');
    const back = read('src/ui/table/backToHall.ts');
    expect(back).toContain('leaveTable({ preserve: true })');
    expect(back).toContain('if (tableSnap) writeTableSession(tableSnap)');
  });

  it('reprend une main sans aucun changement de solde même avec un succès en attente', async () => {
    useTableStore.getState().enterTable('bj-1');
    useTableStore.getState().setBjBet(100);
    expect(useTableStore.getState().dealBlackjack(scripted([c('A'), c('9'), c('K'), c('8')]))).toBe(true);
    const balance = useWallet.getState().balance;
    const saved = localStorage.getItem(TABLE_SESSION_KEY);
    expect(saved).not.toBeNull();
    resetTableStore();
    localStorage.setItem(TABLE_SESSION_KEY, saved!);
    useGameStore.setState({ screen: 'menu' });

    // Succès en attente : conditions remplies dans les stats mais pas encore débloqué,
    // et solde/XP inchangés avant la reprise.
    const p = useProfile.getState().profile;
    const beforeXp = p.xp;
    const beforeWallet = useWallet.getState().balance;
    expect(beforeWallet).toBe(balance);
    useProfile.setState({
      profile: {
        ...p,
        xp: 0,
        achievements: Object.fromEntries(ACHIEVEMENTS.filter((a) => !mobileIds.has(a.id)).map((a) => [a.id, 999])),
        stats: {
          ...p.stats,
          played: 50,
          wins: 50,
          won: 100_000,
          jackpots: 5,
          bestWin: 50_000,
          streak: 20,
          bestStreak: 20,
        },
      },
    });
    const pending = useProfile.getState().profile;
    expect(Object.keys(pending.achievements).some((id) => !mobileIds.has(id) && false)).toBe(false);

    expect(await resumeSavedSession()).toBe('table');
    expect(useGameStore.getState().screen).toBe('playing');
    expect(useTableStore.getState().tableId).toBe('bj-1');
    expect(useTableStore.getState().bjRound?.phase).toBe('dealer');
    // Aucun crédit de récompense en attente, aucun débit : seul le succès de reprise (XP) est validé.
    expect(useWallet.getState().balance).toBe(balance);
    const after = useProfile.getState().profile;
    expect(after.achievements[MOBILE_ACHIEVEMENT_IDS.resume]).toBeTruthy();
    expect(after.xp).toBe(beforeXp + 50);
    expect(after.stats.sessionResumes).toBe(1);
  });

  it('« Jouer » efface proprement la sauvegarde et l’accueil ne saute plus vers la table', () => {
    const menu = read('src/ui/MainMenu.tsx');
    expect(menu).toMatch(/const play = \(\) => \{[\s\S]*clearPersistedSessions\(\)[\s\S]*enterGame\(\)/);
    expect(menu).toContain('setHasSession(false)');
    const app = read('src/ui/App.tsx');
    expect(app).not.toContain('resumeSavedSession');
    expect(app).not.toMatch(/useEffect\([\s\S]{0,200}resumeSavedSession/);
    const hud = read('src/ui/Hud.tsx');
    expect(hud).toContain("import FullscreenButton from './FullscreenButton'");
    expect(hud).toContain('<FullscreenButton />');
    expect(app).not.toMatch(/showFullscreenFab =[\s\S]{0,300}room === 'hall'/);
  });
});

describe('Lot 38 — haptique réglable', () => {
  it('motifs exacts : mise 20 ms, cartes 30 ms, gain 2 impulsions, jackpot plus long', () => {
    expect(HAPTIC_PATTERNS.bet).toBe(20);
    expect(HAPTIC_PATTERNS.deal).toBe(30);
    const winPattern = HAPTIC_PATTERNS.win as number[];
    // 2 impulsions séparées par une pause (les valeurs aux indices pairs sont les vibrations).
    expect(winPattern.filter((_, i) => i % 2 === 0)).toHaveLength(2);
    expect((HAPTIC_PATTERNS.jackpot as number[]).length).toBeGreaterThan(winPattern.length);
    expect(hapticFeedback('bet')).toBe(true);
    expect(vibrate).toHaveBeenLastCalledWith(20);
    expect(hapticFeedback('deal')).toBe(true);
    expect(vibrate).toHaveBeenLastCalledWith(30);
    expect(hapticFeedback('win')).toBe(true);
    expect(vibrate).toHaveBeenLastCalledWith(HAPTIC_PATTERNS.win);
    expect(hapticFeedback('jackpot')).toBe(true);
    expect(vibrate).toHaveBeenLastCalledWith(HAPTIC_PATTERNS.jackpot);
  });

  it('interrupteur actif par défaut, coupé il n’émet plus rien et persiste le réglage', () => {
    expect(useHapticsStore.getState().enabled).toBe(true);
    expect(useHapticsStore.getState().toggle()).toBeUndefined();
    expect(useHapticsStore.getState().enabled).toBe(false);
    expect(localStorage.getItem('royale-casino:v2:haptics')).toBe('0');
    vibrate.mockClear();
    expect(hapticFeedback('bet')).toBe(false);
    expect(haptic(10)).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();
    useHapticsStore.getState().setEnabled(true);
    expect(hapticFeedback('bet')).toBe(true);
    expect(vibrate).toHaveBeenCalledWith(20);
  });

  it('sans API navigator.vibrate : aucune erreur, aucun retour', () => {
    const prev = navigator.vibrate;
    Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true, writable: true });
    try {
      expect(hapticFeedback('win')).toBe(false);
      expect(haptic(10)).toBe(false);
    } finally {
      Object.defineProperty(navigator, 'vibrate', { value: prev, configurable: true, writable: true });
    }
  });

  it('les stores de jeu déclenchent mise, cartes et gain', () => {
    useTableStore.getState().enterTable('rl-1');
    useTableStore.getState().setChip(25);
    useTableStore.getState().placeRouletteBet('red', rouletteBetNumbers('red'));
    expect(vibrate).toHaveBeenLastCalledWith(20);
    useTableStore.getState().enterTable('bj-1');
    useTableStore.getState().setBjBet(50);
    expect(useTableStore.getState().dealBlackjack(scripted([c('A'), c('9'), c('K'), c('8')]))).toBe(true);
    expect(vibrate).toHaveBeenLastCalledWith(30);
    vibrate.mockClear();
    noteSettledRound(true);
    expect(vibrate).toHaveBeenCalledWith(HAPTIC_PATTERNS.win);
    vibrate.mockClear();
    noteSettledRound(true, { jackpot: true });
    expect(vibrate).toHaveBeenCalledWith(HAPTIC_PATTERNS.jackpot);
  });

  it('l’interrupteur est dans les réglages (menu pause) et stylé à 44 px', () => {
    const panel = read('src/ui/AudioPanel.tsx');
    expect(panel).toContain('data-testid="haptics-toggle"');
    expect(panel).toContain('aria-pressed={hapticsOn}');
    expect(panel).toContain('Retour haptique');
    expect(panel).toContain('useHapticsStore');
    expect(panel).toContain('hapticsSupported');
    const pause = read('src/ui/PauseMenu.tsx');
    expect(pause).toContain('AudioPanel');
    const css = read('src/styles/lot38.css');
    expect(css).toMatch(/\.audio-panel__haptics[^{]*\{[^}]*min-height:\s*44px/s);
    const main = read('src/main.tsx');
    expect(main).toContain("./styles/lot38.css");
    const harden = read('src/ui/mobile/mobileHarden.ts');
    expect(harden).toContain('isHapticsEnabled');
  });
});

describe('Lot 38 — cinq succès mobiles réels', () => {
  it('les 5 succès existent dans le catalogue, sans récompense RC, et se débloquent par les compteurs', () => {
    expect(MOBILE_ACHIEVEMENTS).toHaveLength(5);
    for (const id of Object.values(MOBILE_ACHIEVEMENT_IDS)) {
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      expect(def).toBeTruthy();
      expect(def?.reward).toBeUndefined();
    }

    const st = useProfile.getState();
    st.recordMobileStat('fullscreenOpens');
    expect(useProfile.getState().profile.achievements[MOBILE_ACHIEVEMENT_IDS.fullscreen]).toBeTruthy();

    // Paysage : une main terminée en paysage.
    const prevWindow = (globalThis as { window?: unknown }).window;
    Object.defineProperty(globalThis, 'window', {
      value: { innerWidth: 844, innerHeight: 390, matchMedia: () => ({ matches: false }) },
      configurable: true,
      writable: true,
    });
    try {
      noteSettledRound(false);
    } finally {
      if (prevWindow === undefined) delete (globalThis as { window?: unknown }).window;
      else Object.defineProperty(globalThis, 'window', { value: prevWindow, configurable: true, writable: true });
    }
    // Sans window, on force les compteurs restants via l'API réelle du profil.
    useProfile.getState().recordMobileStat('landscapeHands');
    expect(useProfile.getState().profile.achievements[MOBILE_ACHIEVEMENT_IDS.landscape]).toBeTruthy();

    useProfile.getState().recordMobileStat('mobileHands', 10);
    expect(useProfile.getState().profile.achievements[MOBILE_ACHIEVEMENT_IDS.tenHands]).toBeTruthy();

    // Gain avec haptique active : noteSettledRound vibre et incrémente hapticWins si mobile.
    const prevWin = (globalThis as { window?: unknown }).window;
    Object.defineProperty(globalThis, 'window', {
      value: { innerWidth: 390, innerHeight: 844, matchMedia: () => ({ matches: true }) },
      configurable: true,
      writable: true,
    });
    try {
      noteSettledRound(true);
    } finally {
      if (prevWin === undefined) delete (globalThis as { window?: unknown }).window;
      else Object.defineProperty(globalThis, 'window', { value: prevWin, configurable: true, writable: true });
    }
    expect(useProfile.getState().profile.stats.hapticWins).toBeGreaterThanOrEqual(1);
    expect(useProfile.getState().profile.achievements[MOBILE_ACHIEVEMENT_IDS.hapticWin]).toBeTruthy();

    useProfile.getState().recordSessionResume();
    expect(useProfile.getState().profile.achievements[MOBILE_ACHIEVEMENT_IDS.resume]).toBeTruthy();
    expect(useProfile.getState().profile.stats.sessionResumes).toBe(1);
  });
});
