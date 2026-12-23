import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

declare const process: { cwd(): string };

import { ACHIEVEMENTS } from '../../progression/catalog';
import { defaultProfile } from '../../progression/engine';
import { useProfile } from '../../progression/profileStore';
import { usePolish } from '../../polish/polishStore';
import { useWallet } from '../../economy/walletStore';
import { useGameStore, BAR_LINES } from '../../game/store';
import { BAR_DRINKS, barDrinkPriceView } from '../../game/barDrinks';
import { useSlotStore } from '../../slots/slotStore';
import type { SpinOutcome } from '../../slots/resolveSpin';
import { useTableStore } from '../../games/tableStore';
import { setCercleRng, useCercleTableStore } from '../../games/cercle/cercleTableStore';
import { createCasinoWarShoe } from '../../games/casinoWar';
import { createRng } from '../../slots/rng';
import type { Card, Rank } from '../../games/blackjack';
import { useCasinoEventsStore } from '../casinoEventsStore';
import { activeFlashOccurrence, casinoEventAt, type StorageLike } from '../casinoEvents';
import { eventRoomFor, roomForFlashChallenge } from '../../ui/events/CasinoEventsBanner';

const MIN = 60_000;
const CHALLENGE_LABEL = 'Défi éclair — ';

/** Instant local : 23 décembre 2026 (heure locale du test). */
function at(h: number, m: number, s = 0): number {
  return new Date(2026, 11, 23, h, m, s, 0).getTime();
}

function memoryStorage(): StorageLike & { dump(): Map<string, string> } {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
    dump: () => data,
  };
}

/** Tous les succès déjà acquis : leurs récompenses RC ne se mêlent pas aux soldes testés. */
function neutralProfile(now: number) {
  const p = defaultProfile('Test', now);
  p.achievements = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, 999]));
  return p;
}

function neutraliseProfile(now: number): void {
  usePolish.setState({ demo: { ...usePolish.getState().demo, active: false } });
  useProfile.setState({ profile: neutralProfile(now), server: null, toasts: [] });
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

function challengeEntries(): Array<{ amount: number; label: string }> {
  return useWallet
    .getState()
    .ledger.filter((e) => e.label.startsWith(CHALLENGE_LABEL))
    .map((e) => ({ amount: e.amount, label: e.label }));
}

/** Résultat de tour fabriqué (aucun rouleau ni probabilité réel n'est touché). */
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

/** Déroule un tour de machine déjà « en rotation » : les 3 rouleaux s'arrêtent et règlent le tour. */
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

function c(rank: Rank, suit: Card['suit'] = '♠'): Card {
  return { rank, suit };
}

function scripted(drawOrder: Card[]): Card[] {
  return [...drawOrder].reverse();
}

/** Graine de Casino War dont la première donne est un gagnant / perdant / égalité. */
function findWarSeed(kind: 'win' | 'lose' | 'tie'): number {
  const order = ['2', '4', '3', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  // Utilise l'ordre réel des rangs du moteur (As fort).
  const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  void order;
  for (let seed = 1; seed < 6000; seed += 1) {
    const shoe = createCasinoWarShoe(createRng(seed));
    const a = ranks.indexOf(shoe[0]!.rank);
    const b = ranks.indexOf(shoe[1]!.rank);
    const res = a > b ? 'win' : a < b ? 'lose' : 'tie';
    if (res === kind) return seed;
  }
  throw new Error(`aucune graine ${kind}`);
}

let nowSpy: ReturnType<typeof vi.spyOn> | null = null;
function freeze(ms: number): void {
  if (nowSpy) nowSpy.mockReturnValue(ms);
  else nowSpy = vi.spyOn(Date, 'now').mockReturnValue(ms);
}

beforeEach(() => {
  freeze(at(12, 15)); // pause : aucun événement par défaut
  useWallet.setState({ balance: 10_000, ledger: [], history: [], tableHistory: [], jackpots: {} });
  resetBar();
});

afterEach(() => {
  nowSpy?.mockRestore();
  nowSpy = null;
  useSlotStore.setState({ machineId: null, phase: 'idle', outcome: null, spinToken: 0, stoppedReels: 0, jackpotBonus: 0, notice: null });
  useTableStore.getState().leaveTable();
  useCercleTableStore.getState().leave();
});

describe('Étape 2 — Happy Hour au bar : prix barrés, prix réduit débité, XP doublé', () => {
  it('pendant le Happy Hour : les cinq boissons sont à moitié prix et le bonus d’XP est doublé', () => {
    const t = at(14, 5);
    freeze(t);
    neutraliseProfile(t);
    useWallet.setState({ balance: 500, ledger: [] });
    useGameStore.getState().sitAtBar(0);

    // Les cinq boissons : prix réduit = moitié (arrondi), écart affiché.
    const expected: Record<string, number> = { cocktail: 13, cafe: 8, mocktail: 15, champagne: 23, jus: 5 };
    for (const drink of BAR_DRINKS) {
      expect(expected[drink.id]).toBeDefined();
      expect(expected[drink.id]).toBeLessThan(drink.price);
    }

    // Cocktail Royal : 25 → 13 RC débités, bonus 25 % → 50 %.
    expect(useGameStore.getState().orderDrink('cocktail')).toBe(true);
    expect(useWallet.getState().balance).toBe(500 - 13);
    let buff = useGameStore.getState().drinkXpBuff!;
    expect(buff.percent).toBe(50);
    expect(buff.drinkName).toBe('Cocktail Royal');
    expect(buff.until).toBe(t + 5 * MIN);
    expect(useGameStore.getState().seatMessage).toContain('XP de carrière +50 %');
    expect(useGameStore.getState().seatMessage).toContain('Happy Hour');
    const ledger0 = useWallet.getState().ledger[0]!;
    expect(ledger0.amount).toBe(-13);
    expect(ledger0.label).toContain('Happy Hour');
    expect(useGameStore.getState().applyDrinkXp(100, t + 1000)).toEqual({ bonus: 50, percent: 50, drinkName: 'Cocktail Royal' });

    // Mocktail Lagon : 30 → 15 RC, bonus 50 % → 100 %.
    expect(useGameStore.getState().orderDrink('mocktail')).toBe(true);
    expect(useWallet.getState().balance).toBe(500 - 13 - 15);
    buff = useGameStore.getState().drinkXpBuff!;
    expect(buff.percent).toBe(100);
    expect(useGameStore.getState().applyDrinkXp(100, t + 2000)).toEqual({ bonus: 100, percent: 100, drinkName: 'Mocktail Lagon' });

    // Coupe de champagne : 45 → 23 RC, toujours offerte au client voisin.
    expect(useGameStore.getState().orderDrink('champagne')).toBe(true);
    expect(useWallet.getState().balance).toBe(500 - 13 - 15 - 23);
    expect(useGameStore.getState().barGiftDrinks).toBe(1);
    expect(useGameStore.getState().seatMessage).toContain('client voisin');

    // Café (15 → 8) et jus (10 → 5) : le débit suit le prix réduit.
    expect(useGameStore.getState().orderDrink('cafe')).toBe(true);
    expect(useGameStore.getState().drinkXpBuff?.percent).toBe(30);
    expect(useGameStore.getState().orderDrink('jus')).toBe(true);
    expect(useGameStore.getState().drinkXpBuff?.percent).toBe(20);
    expect(useWallet.getState().balance).toBe(500 - 13 - 15 - 23 - 8 - 5);

    // Le barman et le panneau du tabouret restent utilisables.
    useGameStore.getState().talkToBarman();
    expect(BAR_LINES).toContain(useGameStore.getState().seatMessage);
    useGameStore.getState().leaveSeat();
    expect(useGameStore.getState().seat).toBeNull();
    useGameStore.getState().sitAtBar(2);
    expect(useGameStore.getState().seat).toBe('bar');
    expect(useGameStore.getState().seatSpot).toBe(2);
  });

  it('hors événement : prix normal, bonus normal, aucun prix réduit', () => {
    for (const t of [at(14, 15), at(14, 45), at(15, 25)]) {
      freeze(t);
      neutraliseProfile(t);
      useWallet.setState({ balance: 500, ledger: [] });
      resetBar();
      useGameStore.getState().sitAtBar(1);
      expect(useGameStore.getState().orderDrink('cocktail')).toBe(true);
      expect(useWallet.getState().balance).toBe(500 - 25);
      expect(useGameStore.getState().drinkXpBuff?.percent).toBe(25);
      expect(useGameStore.getState().seatMessage).not.toContain('Happy Hour');
      expect(useWallet.getState().ledger[0]?.amount).toBe(-25);
    }
  });

  it('affichage du panneau du bar : prix barré + prix réduit pendant le Happy Hour, prix simple sinon', async () => {
    const t = at(14, 5);
    freeze(t);
    // Pendant le Happy Hour : chaque boisson expose l'ancien prix et le prix réduit,
    // et les libellés d'effet montrent le bonus d'XP doublé.
    for (const drink of BAR_DRINKS) {
      const view = barDrinkPriceView(drink, t);
      expect(view.discounted).toBe(true);
      expect(view.originalPrice).toBe(drink.price);
      expect(view.price).toBeLessThan(drink.price);
      expect(view.price).toBe(Math.max(1, Math.round(drink.price / 2)));
      if (drink.effect.kind === 'xp') {
        expect(view.effectLabel).toContain(`XP de carrière +${drink.effect.percent * 2} %`);
      }
    }
    expect(barDrinkPriceView(BAR_DRINKS[0]!, t)).toMatchObject({ originalPrice: 25, price: 13, discounted: true, effectLabel: 'XP de carrière +50 % pendant 5 min' });

    // Hors Happy Hour : prix normal, libellé normal, aucun prix barré.
    const calm = at(14, 15);
    for (const drink of BAR_DRINKS) {
      const view = barDrinkPriceView(drink, calm);
      expect(view.discounted).toBe(false);
      expect(view.price).toBe(drink.price);
      expect(view.originalPrice).toBe(drink.price);
      expect(view.effectLabel).toBe(drink.effectLabel);
    }

    // Le panneau du bar rend bien le prix barré, le prix réduit et le bouton du barman.
    // @ts-expect-error — types Node absents du projet front.
    const fs = await import('node:fs');
    // @ts-expect-error — types Node absents du projet front.
    const path = await import('node:path');
    const src = fs.readFileSync(path.join(process.cwd(), 'src/ui/seat/SeatOverlay.tsx'), 'utf8') as string;
    expect(src).toContain('barDrinkPriceView(drink, now)');
    expect(src).toContain('seat-drink__price-old');
    expect(src).toContain('seat-drink__price-new');
    expect(src).toContain('seat-drink-old-');
    expect(src).toContain('Discuter avec le barman');
    expect(src).toContain('seat-happy-hour');
  });
});

describe('Étape 2 — Heure du Jackpot : bonus de +25 % sur le jackpot et XP des machines ×1,5', () => {
  it('pendant l’Heure du Jackpot : le jackpot versé garde son montant et un bonus de +25 % est crédité à part', () => {
    const t = at(14, 46);
    freeze(t);
    neutraliseProfile(t);
    useWallet.setState({ balance: 1000, ledger: [], history: [], jackpots: {} });
    const outcome = fakeOutcome({ jackpotHit: true, jackpotAmount: 400, totalWin: 400, jackpotPoolBefore: 400, jackpotPoolAfter: 500 });

    settleSlotToken(31, outcome);
    expect(useSlotStore.getState().jackpotBonus).toBe(100);
    // Le gain du tour (jackpot inclus) ne change pas : 400 RC, comme hors événement.
    expect(useWallet.getState().history[0]?.totalWin).toBe(400);
    expect(useWallet.getState().history[0]?.jackpotWin).toBe(400);
    // Le bonus est un crédit séparé de 25 %.
    const bonusRows = useWallet.getState().ledger.filter((e) => e.label.includes('Heure du Jackpot'));
    expect(bonusRows).toHaveLength(1);
    expect(bonusRows[0]?.amount).toBe(100);
    expect(bonusRows[0]?.label).toContain('+25 %');
    expect(useProfile.getState().toasts.some((toast) => toast.text.includes('Heure du Jackpot : +100 RC bonus'))).toBe(true);
  });

  it('hors Heure du Jackpot : aucun bonus de jackpot, gain inchangé', () => {
    for (const t of [at(14, 15), at(14, 5)]) {
      freeze(t);
      neutraliseProfile(t);
      useWallet.setState({ balance: 1000, ledger: [], history: [], jackpots: {} });
      useSlotStore.setState({ spinToken: 0 });
      const outcome = fakeOutcome({ jackpotHit: true, jackpotAmount: 400, totalWin: 400, jackpotPoolBefore: 400, jackpotPoolAfter: 500 });
      settleSlotToken(40 + (t === at(14, 5) ? 1 : 0), outcome);
      expect(useSlotStore.getState().jackpotBonus).toBe(0);
      expect(useWallet.getState().history[0]?.totalWin).toBe(400);
      expect(useWallet.getState().ledger.some((e) => e.label.includes('Heure du Jackpot'))).toBe(false);
    }
  });

  it('pendant l’Heure du Jackpot : une partie de machine rapporte 1,5× plus d’XP de carrière ; les autres jeux ne changent pas', () => {
    const run = (t: number, game: 'slots' | 'roulette'): number => {
      freeze(t);
      neutraliseProfile(t);
      resetBar();
      useWallet.setState({ balance: 5000 });
      const before = useProfile.getState().profile.xp;
      useProfile.getState().recordGame({ game, label: 'Test', bet: 20, win: 20, detail: '', at: t, source: 'solo' });
      return useProfile.getState().profile.xp - before;
    };
    const slotsNormal = run(at(14, 15), 'slots');
    const slotsJackpot = run(at(14, 46), 'slots');
    expect(slotsNormal).toBeGreaterThan(0);
    expect(slotsJackpot).toBe(Math.round(slotsNormal * 1.5));

    const rouletteNormal = run(at(14, 15), 'roulette');
    const rouletteJackpot = run(at(14, 46), 'roulette');
    expect(rouletteJackpot).toBe(rouletteNormal);

    // Pendant le Happy Hour, les machines ne gagnent pas l'XP du jackpot.
    expect(run(at(14, 5), 'slots')).toBe(slotsNormal);
  });
});

describe('Étape 2 — Défi éclair branché sur les vraies actions, paiement unique', () => {
  it('tours de machine : progression 1 par tour, une main rejouée ne compte pas, récompense créditée une seule fois et survit au rechargement', () => {
    const now = at(17, 25); // cycle 16:00 → Défi éclair « Dix tours, ça tourne » (10 tours)
    freeze(now);
    const storage = memoryStorage();
    const events = () => useCasinoEventsStore.getState();
    events().resetForTests(storage);
    neutraliseProfile(now);
    useWallet.setState({ balance: 1000, ledger: [], history: [], tableHistory: [], jackpots: {} });

    const occ = activeFlashOccurrence(now)!;
    expect(occ.challenge?.id).toBe('flash-slots-10');
    expect(occ.challenge?.target).toBe(10);
    let xpBeforeReward = 0;
    let thirdSpinId = '';

    for (let i = 1; i <= 10; i += 1) {
      if (i === 10) xpBeforeReward = useProfile.getState().profile.xp;
      // Valeur aléatoire distincte par tour (identifiant d'historique unique) mais
      // toujours au-dessus du seuil de jackpot personnel ; aucun jackpot ici.
      settleSlotToken(100 + i, fakeOutcome({}), 0.99 - i * 0.01);
      const flash = events().flash;
      expect(flash.key).toBe(occ.key);
      expect(flash.progress).toBe(i);
      if (i < 10) {
        expect(flash.completed).toBe(false);
        expect(flash.rewarded).toBe(false);
      }
      if (i === 3) {
        thirdSpinId = useWallet.getState().history[0]!.id;
        // Rejouer le même tour (même identifiant) ne fait pas progresser le compteur.
        events().recordAction({ metric: 'slotSpins', sourceId: `spin:${thirdSpinId}` }, now);
        expect(events().flash.progress).toBe(3);
        // Rechargement simulé au milieu du défi : la progression revient du stockage.
        events().resetForTests(storage);
        expect(events().flash.progress).toBe(3);
        expect(events().flash.key).toBe(occ.key);
      }
    }

    const done = events().flash;
    expect(done.completed).toBe(true);
    expect(done.rewarded).toBe(true);
    expect(done.paidKeys).toEqual([occ.key]);
    expect(events().lastClaim).toMatchObject({ key: occ.key, rc: 120, xp: 80, title: 'Dix tours, ça tourne' });
    expect(useProfile.getState().profile.xp).toBeGreaterThanOrEqual(xpBeforeReward + 80);
    expect(useProfile.getState().toasts.some((toast) => toast.text.includes('Défi éclair réussi') && toast.text.includes('+120 RC') && toast.text.includes('+80 XP'))).toBe(true);

    const entries = challengeEntries();
    expect(entries).toEqual([{ amount: 120, label: 'Défi éclair — Dix tours, ça tourne' }]);

    // Rechargement après paiement : le défi reste payé, rien n'est crédité une seconde fois.
    events().resetForTests(storage);
    expect(events().flash.rewarded).toBe(true);
    expect(events().flash.paidKeys).toEqual([occ.key]);
    events().sync(now);
    settleSlotToken(200, fakeOutcome({}), 0.5);
    expect(challengeEntries()).toEqual(entries);
    expect(events().flash.progress).toBe(10);
    expect(events().flash.rewarded).toBe(true);
    // Rejouer le tour déjà compté une troisième fois ne change ni le compteur ni le solde.
    const balanceAfterReward = useWallet.getState().balance;
    events().recordAction({ metric: 'slotSpins', sourceId: `spin:${thirdSpinId}` }, now);
    expect(events().flash.progress).toBe(10);
    expect(useWallet.getState().balance).toBe(balanceAfterReward);
    expect(challengeEntries()).toEqual(entries);
  });

  it('Casino War : trois mains gagnantes d’affilée terminent le défi et créditent 150 RC + 100 XP une seule fois', () => {
    const now = at(11, 25); // cycle 10:00 → Défi éclair « Trois batailles d’affilée »
    freeze(now);
    const storage = memoryStorage();
    const events = () => useCasinoEventsStore.getState();
    events().resetForTests(storage);
    neutraliseProfile(now);
    useWallet.setState({ balance: 10_000, ledger: [], history: [], tableHistory: [] });
    useGameStore.setState({ cercle: null, paused: false });
    useCercleTableStore.getState().leave();

    const occ = activeFlashOccurrence(now)!;
    expect(occ.challenge?.id).toBe('flash-war-streak');
    expect(occ.challenge?.tableId).toBe('cercle-casinowar-1');
    const winSeed = findWarSeed('win');

    useCercleTableStore.getState().enter('casinowar', 'cercle-casinowar-1');
    for (let i = 1; i <= 3; i += 1) {
      setCercleRng(createRng(winSeed));
      useCercleTableStore.getState().deal();
      const st = useCercleTableStore.getState();
      expect(st.stage).toBe('result');
      expect(st.settled && 'result' in st.settled ? st.settled.result : null).toBe('win');
      expect(events().flash.progress).toBe(i);
      if (i < 3) useCercleTableStore.getState().nextHand();
    }

    const done = events().flash;
    expect(done.completed).toBe(true);
    expect(done.rewarded).toBe(true);
    expect(events().lastClaim).toMatchObject({ rc: 150, xp: 100, title: 'Trois batailles d’affilée' });
    expect(challengeEntries()).toEqual([{ amount: 150, label: 'Défi éclair — Trois batailles d’affilée' }]);

    // Rejouer une main déjà comptée (même identifiant) ne change rien ; une 4e main ne repaie pas.
    const before = events().flash;
    events().recordAction({ metric: 'tableWinStreak', tableId: 'cercle-casinowar-1', won: true, sourceId: `cercle:cercle-casinowar-1:${before.countedIds.length}` }, now);
    useCercleTableStore.getState().nextHand();
    setCercleRng(createRng(winSeed));
    useCercleTableStore.getState().deal();
    expect(events().flash.progress).toBe(3);
    expect(challengeEntries()).toEqual([{ amount: 150, label: 'Défi éclair — Trois batailles d’affilée' }]);
  });

  it('Caribbean Stud : cinq mains jouées terminent le défi et créditent 130 RC + 90 XP une seule fois', () => {
    const now = at(13, 25); // cycle 12:00 → Défi éclair « Cinq mains au Cercle »
    freeze(now);
    const storage = memoryStorage();
    const events = () => useCasinoEventsStore.getState();
    events().resetForTests(storage);
    neutraliseProfile(now);
    useWallet.setState({ balance: 10_000, ledger: [], history: [], tableHistory: [] });
    useGameStore.setState({ cercle: null, paused: false });
    useCercleTableStore.getState().leave();

    const occ = activeFlashOccurrence(now)!;
    expect(occ.challenge?.id).toBe('flash-caribbean-5');
    expect(occ.challenge?.tableId).toBe('cercle-caribbeanstud-1');

    useCercleTableStore.getState().enter('caribbeanstud', 'cercle-caribbeanstud-1');
    setCercleRng(createRng(5151));
    for (let i = 1; i <= 5; i += 1) {
      useCercleTableStore.getState().deal();
      expect(useCercleTableStore.getState().stage).toBe('decision');
      useCercleTableStore.getState().fold();
      expect(useCercleTableStore.getState().stage).toBe('result');
      expect(events().flash.progress).toBe(i);
      if (i < 5) useCercleTableStore.getState().nextHand();
    }

    const done = events().flash;
    expect(done.completed).toBe(true);
    expect(done.rewarded).toBe(true);
    expect(events().lastClaim).toMatchObject({ rc: 130, xp: 90, title: 'Cinq mains au Cercle' });
    expect(challengeEntries()).toEqual([{ amount: 130, label: 'Défi éclair — Cinq mains au Cercle' }]);

    // Une main supplémentaire ne paie pas une seconde fois.
    useCercleTableStore.getState().nextHand();
    useCercleTableStore.getState().deal();
    useCercleTableStore.getState().fold();
    expect(events().flash.progress).toBe(5);
    expect(challengeEntries()).toEqual([{ amount: 130, label: 'Défi éclair — Cinq mains au Cercle' }]);
  });

  it('Blackjack : cinq mains à la table 1 terminent le défi et créditent 120 RC + 80 XP une seule fois', () => {
    const now = at(15, 25); // cycle 14:00 → Défi éclair « La main du croupier » (table bj-1)
    freeze(now);
    const storage = memoryStorage();
    const events = () => useCasinoEventsStore.getState();
    events().resetForTests(storage);
    neutraliseProfile(now);
    useWallet.setState({ balance: 10_000, ledger: [], history: [], tableHistory: [] });
    resetBar();
    useGameStore.setState({ cercle: null, paused: false });
    useTableStore.getState().leaveTable();

    const occ = activeFlashOccurrence(now)!;
    expect(occ.challenge?.id).toBe('flash-blackjack-5');
    expect(occ.challenge?.tableId).toBe('bj-1');

    expect(useTableStore.getState().enterTable('bj-1')).toBe(true);
    for (let i = 1; i <= 5; i += 1) {
      useTableStore.getState().setBjBet(50);
      // Blackjack naturel immédiat : As + Roi contre 9 + 8.
      expect(useTableStore.getState().dealBlackjack(scripted([c('A'), c('9'), c('K'), c('8')]))).toBe(true);
      useTableStore.getState().bjStepDealer();
      expect(useTableStore.getState().bjRound?.phase).toBe('settled');
      expect(events().flash.progress).toBe(i);
    }

    const done = events().flash;
    expect(done.completed).toBe(true);
    expect(done.rewarded).toBe(true);
    expect(events().lastClaim).toMatchObject({ rc: 120, xp: 80, title: 'La main du croupier' });
    expect(challengeEntries()).toEqual([{ amount: 120, label: 'Défi éclair — La main du croupier' }]);

    // Une sixième main ne change plus la progression et ne repaie pas.
    useTableStore.getState().setBjBet(50);
    expect(useTableStore.getState().dealBlackjack(scripted([c('A'), c('9'), c('K'), c('8')]))).toBe(true);
    useTableStore.getState().bjStepDealer();
    expect(events().flash.progress).toBe(5);
    expect(challengeEntries()).toEqual([{ amount: 120, label: 'Défi éclair — La main du croupier' }]);
  });

  it('hors Défi éclair : aucune action ne fait progresser de compteur ni ne crédite de récompense', () => {
    const now = at(14, 15); // pause
    freeze(now);
    const storage = memoryStorage();
    const events = () => useCasinoEventsStore.getState();
    events().resetForTests(storage);
    neutraliseProfile(now);
    useWallet.setState({ balance: 1000, ledger: [], history: [], tableHistory: [] });

    settleSlotToken(7, fakeOutcome({}), 0.99);
    events().recordAction({ metric: 'tableWinStreak', tableId: 'cercle-casinowar-1', won: true, sourceId: 'x' }, now);
    expect(events().flash.key).toBeNull();
    expect(events().flash.progress).toBe(0);
    expect(challengeEntries()).toEqual([]);
    expect(events().lastClaim).toBeNull();
  });

  it('le raccourci du bandeau mène vers la salle de l’événement en cours', () => {
    expect(eventRoomFor(casinoEventAt(at(14, 5)).active!)).toBe('bar');
    expect(eventRoomFor(casinoEventAt(at(14, 45)).active!)).toBe('slots');
    // Défi éclair selon le cycle : 16:00 → machines, 10:00 → Le Cercle (War), 14:00 → blackjack, 12:00 → Le Cercle (Stud).
    expect(eventRoomFor(activeFlashOccurrence(at(17, 25))!)).toBe('slots');
    expect(eventRoomFor(activeFlashOccurrence(at(11, 25))!)).toBe('cercle');
    expect(eventRoomFor(activeFlashOccurrence(at(13, 25))!)).toBe('cercle');
    expect(eventRoomFor(activeFlashOccurrence(at(15, 25))!)).toBe('blackjack');
    expect(roomForFlashChallenge(undefined)).toBe('hall');
  });
});
