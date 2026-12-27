import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACHIEVEMENTS } from '../../progression/catalog';
import { useProfile } from '../../progression/profileStore';
import { CAREER_CHAPTERS } from '../phase20/career';
import { useCareerStore } from '../phase20/careerStore';
import { useWallet } from '../../economy/walletStore';
import { useGameStore } from '../../game/store';
import { useTableStore } from '../tableStore';
import { usePolish } from '../../polish/polishStore';
import { DEMO_START_BALANCE } from '../../polish/polish';
import { barDrink } from '../../game/barDrinks';
import { drinkPriceAt } from '../../events/casinoEvents';
import { emptyCrapsBets } from '../craps';
import { POKER_BOT_STACK, tableLimitsFor } from '../tableStore';
import { startSwitchRound, switchStand } from '../blackjackSwitch';
import { createRng } from '../../slots/rng';
import type { Card, Rank } from '../blackjack';

const FIXED_NOON = new Date(2026, 5, 15, 12, 0, 0).getTime();
const CALM_NIGHT = new Date(2026, 5, 15, 3, 0, 0).getTime();

function c(rank: Rank, suit: Card['suit'] = '♠'): Card {
  return { rank, suit };
}

function scripted(drawOrder: Card[]): Card[] {
  return [...drawOrder].reverse();
}

let nowSpy: ReturnType<typeof vi.spyOn> | null = null;
beforeAll(() => {
  nowSpy = vi.spyOn(Date, 'now').mockReturnValue(FIXED_NOON);
});
afterAll(() => {
  nowSpy?.mockRestore();
  vi.restoreAllMocks();
});

beforeEach(() => {
  nowSpy?.mockReturnValue(FIXED_NOON);
  const allAch = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, 999]));
  const p = useProfile.getState();
  useProfile.setState({ profile: { ...p.profile, achievements: allAch }, demoProfile: { ...p.demoProfile, achievements: allAch }, toasts: [] });
  useCareerStore.setState({
    completed: CAREER_CHAPTERS.map((ch) => ch.id),
    activeIndex: -1,
    replayId: null,
    replayBaseline: null,
    replayDone: false,
  });
  usePolish.setState({ demo: { active: false, balance: DEMO_START_BALANCE, rounds: 0 } });
  useGameStore.setState({
    bank: false, phase4: null, p12: null, astral: null, fortuneWheel: false, p29: null, stud: null, cercle: null,
    quiz: false, bjSwitch: false, auction: false, cascades: false, baccaratRoyal: false, p41: null,
    seat: null, seatSpot: 1, poolRelax: false, barDrinks: 0, barGiftDrinks: 0, seatMessage: null,
  });
  useWallet.getState().resetWallet();
  useTableStore.getState().leaveTable();
  useTableStore.setState({
    roulettePhase: 'betting',
    baPhase: 'betting',
    baRound: null,
    bjRound: null,
    banner: null,
    pokerHand: null,
    pokerMode: 'cash',
    pokerBuyInPaid: false,
    pokerSngDone: false,
    pokerSngResult: null,
    pokerHandNumber: 0,
    pokerButton: 0,
    pokerStacks: [POKER_BOT_STACK, POKER_BOT_STACK, POKER_BOT_STACK, POKER_BOT_STACK, POKER_BOT_STACK],
    pokerOut: [false, false, false, false, false],
    crapsBets: emptyCrapsBets(),
    crapsPoint: null,
    crapsPhase: 'betting',
    crapsRoll: null,
  });
});

describe('Lot 51 — bar en mode démo', () => {
  it('un verre en démo débite le solde démo et jamais le vrai portefeuille', () => {
    useWallet.setState({ balance: 10_000 });
    usePolish.setState({ demo: { active: true, balance: 100, rounds: 0 } });
    useGameStore.getState().sitAtBar(0);
    const price = drinkPriceAt(barDrink('cocktail').price, Date.now());
    expect(useGameStore.getState().orderDrink('cocktail')).toBe(true);
    expect(usePolish.getState().demo.balance).toBe(100 - price);
    expect(useWallet.getState().balance).toBe(10_000);
    expect(useGameStore.getState().barDrinks).toBe(1);
  });

  it('un verre en démo est refusé si le solde démo est insuffisant, même avec un vrai solde élevé', () => {
    useWallet.setState({ balance: 10_000 });
    usePolish.setState({ demo: { active: true, balance: 5, rounds: 0 } });
    useGameStore.getState().sitAtBar(0);
    expect(useGameStore.getState().orderDrink('cocktail')).toBe(false);
    expect(usePolish.getState().demo.balance).toBe(5);
    expect(useWallet.getState().balance).toBe(10_000);
    expect(useGameStore.getState().seatMessage).toContain('Solde insuffisant');
  });
});

describe('Lot 51 — quitter une table non reprise', () => {
  it('quitter en cours de lancer au craps rembourse les mises encore en jeu', () => {
    useTableStore.getState().enterTable('cr-1');
    useTableStore.getState().setChip(20);
    useTableStore.getState().placeCrapsBet('pass');
    expect(useWallet.getState().balance).toBe(9_980);
    expect(useTableStore.getState().leaveTable({ preserve: true })).toBe(true);
    expect(useTableStore.getState().kind).toBeNull();
    expect(useWallet.getState().balance).toBe(10_000);
  });

  it('quitter en cours de distribution au baccara règle et crédite la main', () => {
    useTableStore.getState().enterTable('vip-baccarat');
    useTableStore.getState().setChip(20);
    useTableStore.getState().placeBaccaratBet('banker');
    expect(useTableStore.getState().dealBaccarat(scripted([c('2'), c('3'), c('6'), c('2'), c('10'), c('9')]))).toBe(true);
    expect(useWallet.getState().balance).toBe(9_980);
    expect(useTableStore.getState().leaveTable({ preserve: true })).toBe(true);
    // Banque gagne : 39 RC rendus (20 + 19) crédités même en quittant en pleine donne.
    expect(useWallet.getState().balance).toBe(10_019);
    expect(useWallet.getState().tableHistory[0]?.game).toBe('baccarat');
  });

  it('quitter en cours de main au poker cash enregistre l’abandon (pas de mise perdue sans trace)', () => {
    useTableStore.getState().enterTable('pk-1');
    expect(useTableStore.getState().startPokerHand()).toBe(true);
    // Les adversaires jouent jusqu'au tour du joueur, qui suit la grosse blinde.
    let guard = 0;
    while (useTableStore.getState().pokerHand?.phase === 'betting' && (useTableStore.getState().pokerHand?.toAct ?? 0) > 0 && guard++ < 50) {
      useTableStore.getState().pokerBotAct();
    }
    expect(useTableStore.getState().pokerHand?.toAct).toBe(0);
    useTableStore.getState().pokerAction({ type: 'call' });
    const posted = useTableStore.getState().pokerHand?.players[0]?.totalBet ?? 0;
    expect(posted).toBeGreaterThan(0);
    expect(useTableStore.getState().leaveTable({ preserve: true })).toBe(true);
    const entry = useWallet.getState().tableHistory[0];
    expect(entry?.game).toBe('poker');
    expect(entry?.staked).toBe(posted);
    expect(entry?.returned).toBe(0);
  });

  it('le blackjack garde la reprise sans règlement (comportement Lot 38 inchangé)', () => {
    useTableStore.getState().enterTable('bj-1');
    useTableStore.getState().setBjBet(50);
    expect(useTableStore.getState().dealBlackjack(scripted([c('A'), c('9'), c('K'), c('8')]))).toBe(true);
    expect(useTableStore.getState().leaveTable({ preserve: true })).toBe(true);
    expect(useWallet.getState().balance).toBe(9_950);
    expect(useWallet.getState().tableHistory).toHaveLength(0);
  });
});

describe('Lot 51 — limites de mise au blackjack', () => {
  it('la mise est plafonnée au maximum de la table', () => {
    useTableStore.getState().enterTable('bj-1');
    useTableStore.getState().setBjBet(99_999);
    expect(useTableStore.getState().bjBet).toBe(500);
    useTableStore.getState().enterTable('prestige-blackjack');
    useTableStore.getState().setBjBet(99_999);
    expect(useTableStore.getState().bjBet).toBe(2500);
  });

  it('refuse une mise sous le minimum d’une table Prestige sans débiter', () => {
    useTableStore.getState().enterTable('prestige-blackjack');
    useTableStore.getState().setBjBet(10);
    expect(tableLimitsFor('blackjack', Date.now(), 'prestige-blackjack').min).toBe(50);
    expect(useTableStore.getState().dealBlackjack(scripted([c('A'), c('9'), c('K'), c('8')]))).toBe(false);
    expect(useTableStore.getState().notice).toContain('hors limites');
    expect(useWallet.getState().balance).toBe(10_000);
    expect(useTableStore.getState().bjRound).toBeNull();
  });

  it('« Mise max » respecte le maximum réduit de la Nuit calme', () => {
    nowSpy?.mockReturnValue(CALM_NIGHT);
    useTableStore.getState().enterTable('bj-1');
    expect(tableLimitsFor('blackjack', Date.now(), 'bj-1').max).toBe(250);
    useTableStore.getState().bjMaxBet();
    expect(useTableStore.getState().bjBet).toBe(250);
    useTableStore.getState().setBjBet(400);
    expect(useTableStore.getState().bjBet).toBe(250);
    expect(useTableStore.getState().dealBlackjack(scripted([c('10'), c('9'), c('10'), c('8')]))).toBe(true);
    expect(useWallet.getState().balance).toBe(9_750);
  });
});

describe('Lot 51 — Blackjack Switch : le croupier tire à 17 souple', () => {
  it('un croupier à 17 souple (As + 6) tire une carte et peut gagner', () => {
    const base = startSwitchRound(createRng(51), 10);
    const round = {
      ...base,
      dealer: [c('A', '♠'), c('6', '♥')],
      hands: [
        { ...base.hands[0], cards: [c('10', '♦'), c('10', '♣')], done: false },
        { ...base.hands[1], cards: [c('9', '♦'), c('9', '♣')], done: true },
      ] as typeof base.hands,
      shoe: [c('4', '♣')],
      holeHidden: true,
    };
    const settled = switchStand(round, createRng(1));
    expect(settled.phase).toBe('settled');
    expect(settled.dealer).toHaveLength(3);
    expect(settled.dealer[2]?.rank).toBe('4');
    // As + 6 + 4 = 21 : la main du joueur à 20 perd (le croupier ne reste plus à 17 souple).
    expect(settled.hands[0].result).toBe('lose');
  });
});
