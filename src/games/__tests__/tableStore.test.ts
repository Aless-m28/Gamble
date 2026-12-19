import { beforeEach, describe, expect, it, vi, afterAll, beforeAll } from 'vitest';
import { ACHIEVEMENTS } from '../../progression/catalog';
import { useProfile } from '../../progression/profileStore';
import { CAREER_CHAPTERS } from '../phase20/career';
import { useCareerStore } from '../phase20/careerStore';
import { useWallet } from '../../economy/walletStore';
import type { Card, Rank } from '../blackjack';
import { rouletteBetNumbers } from '../roulette';
import { emptyCrapsBets } from '../craps';
import { legalActions } from '../poker';
import { POKER_BOT_STACK, POKER_SNG_BUY_IN, useTableStore } from '../tableStore';

// Heure fixe à midi : les limites de table ne dépendent pas de l'heure réelle de lancement des tests.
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

beforeEach(() => {
  // Les tests historiques vérifient le solde exact du portefeuille : on neutralise
  // les récompenses automatiques de succès et de carrière (testées ailleurs).
  const allAch = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, 999]));
  const p = useProfile.getState();
  useProfile.setState({ profile: { ...p.profile, achievements: allAch }, demoProfile: { ...p.demoProfile, achievements: allAch }, toasts: [] });
  useCareerStore.setState({
    completed: CAREER_CHAPTERS.map((c) => c.id),
    activeIndex: -1,
    replayId: null,
    replayBaseline: null,
    replayDone: false,
  });
  useWallet.getState().resetWallet();
  useTableStore.getState().leaveTable();
  useTableStore.setState({
    rouletteHistory: [],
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
    crapsHistory: [],
  });
});

/** Joue une main de poker au magasin : les bots agissent, le joueur suit ou parole. */
function playPokerHandOnce(): void {
  let guard = 0;
  while (guard < 300) {
    const hand = useTableStore.getState().pokerHand;
    if (!hand || hand.phase !== 'betting') break;
    if (hand.toAct > 0) {
      useTableStore.getState().pokerBotAct();
    } else {
      const legal = legalActions(hand, 0);
      useTableStore.getState().pokerAction(legal.canCheck ? { type: 'check' } : { type: 'call' });
    }
    guard += 1;
  }
}

describe('tableStore — roulette', () => {
  it('débite la mise, crédite le gain et enregistre l’historique', () => {
    expect(useTableStore.getState().enterTable('rl-1')).toBe(true);
    const store = useTableStore.getState();
    store.setChip(10);
    useTableStore.getState().placeRouletteBet('red', rouletteBetNumbers('red'));
    expect(useTableStore.getState().rouletteBets).toHaveLength(1);
    expect(useWallet.getState().balance).toBe(10_000);
    expect(useTableStore.getState().spinRoulette(19)).toBe(true);
    expect(useWallet.getState().balance).toBe(9_990);
    expect(useTableStore.getState().roulettePhase).toBe('spinning');
    useTableStore.getState().finishRoulette();
    expect(useWallet.getState().balance).toBe(10_010);
    expect(useTableStore.getState().roulettePhase).toBe('result');
    expect(useTableStore.getState().rouletteHistory[0]).toBe(19);
    expect(useTableStore.getState().banner?.won).toBe(true);
    const history = useWallet.getState().tableHistory;
    expect(history[0]?.game).toBe('roulette');
    expect(history[0]?.staked).toBe(10);
    expect(history[0]?.returned).toBe(20);
    expect(history[0]?.net).toBe(10);
    useTableStore.getState().finishRoulette();
    expect(useWallet.getState().balance).toBe(10_010);
  });

  it('le zéro fait perdre une chance simple et ne rend rien', () => {
    useTableStore.getState().enterTable('rl-1');
    useTableStore.getState().setChip(25);
    useTableStore.getState().placeRouletteBet('red', rouletteBetNumbers('red'));
    useTableStore.getState().spinRoulette(0);
    useTableStore.getState().finishRoulette();
    expect(useWallet.getState().balance).toBe(9_975);
    expect(useTableStore.getState().banner?.won).toBe(false);
    expect(useTableStore.getState().rouletteBets).toHaveLength(0);
    useTableStore.getState().repeatRouletteBets();
    expect(useTableStore.getState().rouletteBets[0]?.amount).toBe(25);
  });

  it('refuse une mise supérieure au solde', () => {
    useTableStore.getState().enterTable('rl-1');
    useWallet.setState({ balance: 5 });
    useTableStore.getState().setChip(10);
    useTableStore.getState().placeRouletteBet('red', rouletteBetNumbers('red'));
    expect(useTableStore.getState().rouletteBets).toHaveLength(0);
    expect(useTableStore.getState().notice).toContain('Solde insuffisant');
    expect(useTableStore.getState().spinRoulette(19)).toBe(false);
    expect(useWallet.getState().balance).toBe(5);
  });

  it('permet de quitter pendant la rotation : le tour est réglé proprement', () => {
    useTableStore.getState().enterTable('rl-1');
    useTableStore.getState().setChip(10);
    useTableStore.getState().placeRouletteBet('straight', [7]);
    useTableStore.getState().spinRoulette(7);
    expect(useTableStore.getState().leaveTable()).toBe(true);
    expect(useTableStore.getState().kind).toBeNull();
    // Le plein 7 sort : mise 10 RC rendue ×36 = 360 RC, solde crédité (10 000 - 10 + 360).
    expect(useWallet.getState().balance).toBe(10_350);
    expect(useTableStore.getState().rouletteHistory[0]).toBe(7);
  });
});

describe('tableStore — blackjack', () => {
  it('blackjack naturel : mise débitée puis 3:2 crédité, historique enregistré', () => {
    useTableStore.getState().enterTable('bj-1');
    useTableStore.getState().setBjBet(50);
    expect(useTableStore.getState().dealBlackjack(scripted([c('A'), c('9'), c('K'), c('8')]))).toBe(true);
    expect(useWallet.getState().balance).toBe(9_950);
    expect(useTableStore.getState().bjRound?.phase).toBe('dealer');
    useTableStore.getState().bjStepDealer();
    expect(useTableStore.getState().bjRound?.phase).toBe('settled');
    // Mise 50 : blackjack naturel payé 3:2 → 125 rendus (50 + 75)
    expect(useWallet.getState().balance).toBe(10_075);
    expect(useTableStore.getState().banner?.title).toBe('Blackjack !');
    const entry = useWallet.getState().tableHistory[0];
    expect(entry?.game).toBe('blackjack');
    expect(entry?.staked).toBe(50);
    expect(entry?.returned).toBe(125);
  });

  it('assurance : débit supplémentaire et règlement correct', () => {
    useTableStore.getState().enterTable('bj-1');
    useTableStore.getState().setBjBet(100);
    useTableStore.getState().dealBlackjack(scripted([c('10'), c('A'), c('Q'), c('K')]));
    expect(useWallet.getState().balance).toBe(9_900);
    expect(useTableStore.getState().bjRound?.phase).toBe('insurance');
    useTableStore.getState().takeInsurance(true);
    expect(useTableStore.getState().bjRound?.phase).toBe('settled');
    // Mise 100 + assurance 50 débitées (9900 − 50), main perdue, assurance 50×3 = 150 rendus → 10 000
    expect(useWallet.getState().balance).toBe(10_000);
  });

  it('split : second débit, mains multiples et règlement', () => {
    useTableStore.getState().enterTable('bj-1');
    useTableStore.getState().setBjBet(50);
    useTableStore.getState().dealBlackjack(scripted([c('8'), c('6'), c('8'), c('10'), c('3'), c('4'), c('5'), c('9')]));
    expect(useTableStore.getState().bjRound?.phase).toBe('player');
    useTableStore.getState().bjSplit();
    expect(useWallet.getState().balance).toBe(9_900);
    expect(useTableStore.getState().bjRound?.hands).toHaveLength(2);
    useTableStore.getState().bjHit();
    useTableStore.getState().bjStand();
    useTableStore.getState().bjStand();
    expect(useTableStore.getState().bjRound?.phase).toBe('dealer');
    useTableStore.getState().bjStepDealer();
    expect(useTableStore.getState().bjRound?.phase).toBe('settled');
    // Croupier 16 tire 9 → 25 : dépasse, les deux mains (16 et 12) gagnent 1:1.
    const round = useTableStore.getState().bjRound;
    if (round) {
      for (const hand of round.hands) expect(hand.returned).toBe(100);
    }
    expect(useWallet.getState().balance).toBe(10_100);
  });
});

describe('tableStore — baccarat', () => {
  it('Banque gagnante : commission 5 % prélevée, solde crédité', () => {
    useTableStore.getState().enterTable('vip-baccarat');
    useTableStore.getState().setChip(20);
    useTableStore.getState().placeBaccaratBet('banker');
    expect(useTableStore.getState().baBetting.banker).toBe(20);
    // Joueur 2+3=5 tire 10 (reste 5) ; Banque 6+2=8 reste → Banque gagne
    expect(useTableStore.getState().dealBaccarat(scripted([c('2'), c('3'), c('6'), c('2'), c('10'), c('9')]))).toBe(true);
    expect(useWallet.getState().balance).toBe(9_980);
    expect(useTableStore.getState().baPhase).toBe('dealing');
    useTableStore.getState().finishBaccarat();
    // Banque 20 : 0,95:1 → 39 rendus (19 de gain) → solde 10 019
    expect(useWallet.getState().balance).toBe(10_019);
    expect(useTableStore.getState().baPhase).toBe('result');
    const entry = useWallet.getState().tableHistory[0];
    expect(entry?.game).toBe('baccarat');
    expect(entry?.detail).toContain('Banque gagne');
    expect(entry?.returned).toBe(39);
    expect(entry?.net).toBe(19);
  });

  it('Égalité : Joueur et Banque récupèrent leur mise, Égalité payée 8:1', () => {
    useTableStore.getState().enterTable('vip-baccarat');
    useTableStore.getState().setChip(20);
    useTableStore.getState().placeBaccaratBet('player');
    useTableStore.getState().placeBaccaratBet('banker');
    useTableStore.getState().dealBaccarat(scripted([c('3'), c('4'), c('2'), c('5'), c('9'), c('9')]));
    useTableStore.getState().finishBaccarat();
    expect(useWallet.getState().balance).toBe(10_000);
    expect(useWallet.getState().tableHistory[0]?.net).toBe(0);
  });
});


describe('tableStore — poker', () => {
  it('cash game : la main se déroule et le solde reste cohérent avec le tapis', () => {
    useTableStore.getState().enterTable('pk-1');
    expect(useWallet.getState().balance).toBe(10_000);
    expect(useTableStore.getState().startPokerHand()).toBe(true);
    const started = useTableStore.getState().pokerHand;
    expect(started).not.toBeNull();
    expect(started?.players).toHaveLength(5);
    expect(started?.players.slice(1).map((p) => p.style)).toEqual(['prudent', 'agressif', 'bluffeur', 'mathematique']);
    // Depuis la Phase 18, quitter en cours de main est autorisé (main abandonnée) ;
    // on poursuit ici la main normalement pour vérifier les invariants de tapis.
    playPokerHandOnce();
    const hand = useTableStore.getState().pokerHand;
    expect(hand?.phase).toBe('complete');
    // Invariant : solde du portefeuille = tapis du joueur ; jetons conservés.
    expect(useWallet.getState().balance).toBe(hand?.players[0]?.stack);
    const total = useWallet.getState().balance + (hand?.players.slice(1).reduce((sum, p) => sum + p.stack, 0) ?? 0);
    expect(total).toBe(10_000 + 4 * POKER_BOT_STACK);
    const entry = useWallet.getState().tableHistory[0];
    expect(entry?.game).toBe('poker');
    expect(entry?.tableId).toBe('pk-1');
    expect(entry?.staked).toBe(hand?.players[0]?.totalBet);
    expect(entry?.returned).toBe(hand?.outcome?.winnings[0] ?? 0);
    expect(useWallet.getState().balance).toBe(10_000 - (entry?.staked ?? 0) + (entry?.returned ?? 0));
    // Une fois la main terminée, on peut quitter.
    expect(useTableStore.getState().leaveTable()).toBe(true);
  });

  it('Sit & Go : inscription débitée, tapis de tournoi, abandon sans remboursement', () => {
    useTableStore.getState().enterTable('pk-1');
    useTableStore.getState().setPokerMode('sng');
    expect(useTableStore.getState().startPokerHand()).toBe(true);
    expect(useWallet.getState().balance).toBe(10_000 - POKER_SNG_BUY_IN);
    const hand = useTableStore.getState().pokerHand;
    expect(hand?.players.every((p) => p.stack <= 1000)).toBe(true);
    expect(useTableStore.getState().pokerBuyInPaid).toBe(true);
    // Le Sit & Go n'écrit pas d'entrée d'historique à chaque main.
    playPokerHandOnce();
    const historyAfterHand = useWallet.getState().tableHistory.filter((e) => e.game === 'poker');
    expect(useWallet.getState().balance).toBe(10_000 - POKER_SNG_BUY_IN);
    expect(historyAfterHand.length).toBe(useTableStore.getState().pokerSngDone ? 1 : 0);
    // Abandon (ou fin) : si le tournoi n'est pas fini, l'inscription est perdue.
    if (!useTableStore.getState().pokerSngDone) {
      expect(useTableStore.getState().leaveTable()).toBe(true);
      const entry = useWallet.getState().tableHistory[0];
      expect(entry?.game).toBe('poker');
      expect(entry?.staked).toBe(POKER_SNG_BUY_IN);
      expect(entry?.returned).toBe(0);
      expect(entry?.detail).toContain('Sit & Go');
    }
    expect(useWallet.getState().balance).toBeLessThanOrEqual(10_000);
    expect(useWallet.getState().balance).toBeGreaterThanOrEqual(0);
  });

  it('refuse de s’asseoir en Sit & Go avec un solde insuffisant', () => {
    useTableStore.getState().enterTable('pk-1');
    useWallet.setState({ balance: 100 });
    useTableStore.getState().setPokerMode('sng');
    expect(useTableStore.getState().startPokerHand()).toBe(false);
    expect(useWallet.getState().balance).toBe(100);
    expect(useTableStore.getState().notice).toContain('Solde insuffisant');
  });
});

describe('tableStore — craps', () => {
  it('come-out gagnant : mise débitée, gain 1:1 crédité, historique enregistré', () => {
    useTableStore.getState().enterTable('cr-1');
    useTableStore.getState().setChip(20);
    useTableStore.getState().placeCrapsBet('pass');
    expect(useTableStore.getState().crapsBets.pass).toBe(20);
    expect(useWallet.getState().balance).toBe(9_980);
    expect(useTableStore.getState().rollCraps([3, 4])).toBe(true);
    expect(useTableStore.getState().crapsPhase).toBe('rolling');
    useTableStore.getState().finishCrapsRoll();
    expect(useTableStore.getState().crapsPhase).toBe('result');
    expect(useWallet.getState().balance).toBe(10_020);
    expect(useTableStore.getState().crapsPoint).toBeNull();
    expect(useTableStore.getState().crapsBets.pass).toBe(0);
    const entry = useWallet.getState().tableHistory[0];
    expect(entry?.game).toBe('craps');
    expect(entry?.staked).toBe(20);
    expect(entry?.returned).toBe(40);
    expect(entry?.net).toBe(20);
    expect(useTableStore.getState().crapsHistory[0]?.total).toBe(7);
    // Aucune mise en jeu : on peut quitter.
    expect(useTableStore.getState().leaveTable()).toBe(true);
  });

  it('point établi puis répété : Pass + Odds Pass crédités au bon tarif', () => {
    useTableStore.getState().enterTable('cr-1');
    useTableStore.getState().setChip(20);
    useTableStore.getState().placeCrapsBet('pass');
    useTableStore.getState().rollCraps([2, 4]); // 6 → point établi
    useTableStore.getState().finishCrapsRoll();
    expect(useTableStore.getState().crapsPoint).toBe(6);
    expect(useWallet.getState().balance).toBe(9_980);
    // Les Odds sont refusées sans point ou sans Pass ; ici elles sont valides.
    useTableStore.getState().placeCrapsBet('oddsPass');
    expect(useTableStore.getState().crapsBets.oddsPass).toBe(20);
    expect(useWallet.getState().balance).toBe(9_960);
    useTableStore.getState().rollCraps([3, 3]); // 6 → point répété
    useTableStore.getState().finishCrapsRoll();
    // Pass : 40 rendus ; Odds Pass 6/8 : 20 + 24 = 44 rendus → +84
    expect(useWallet.getState().balance).toBe(9_960 + 84);
    expect(useTableStore.getState().crapsPoint).toBeNull();
    expect(useTableStore.getState().crapsBets.pass).toBe(0);
    expect(useTableStore.getState().crapsBets.oddsPass).toBe(0);
    const entry = useWallet.getState().tableHistory[0];
    expect(entry?.game).toBe('craps');
    expect(entry?.staked).toBe(40);
    expect(entry?.returned).toBe(84);
    expect(entry?.net).toBe(44);
  });

  it('Odds refusées hors point, effacement remboursé, mises perdues sur 7-out', () => {
    useTableStore.getState().enterTable('cr-1');
    useTableStore.getState().setChip(20);
    useTableStore.getState().placeCrapsBet('oddsPass');
    expect(useTableStore.getState().crapsBets.oddsPass).toBe(0);
    expect(useTableStore.getState().notice).toContain('Odds Pass');
    useTableStore.getState().placeCrapsBet('pass');
    useTableStore.getState().clearCrapsBets();
    expect(useTableStore.getState().crapsBets.pass).toBe(0);
    expect(useWallet.getState().balance).toBe(10_000);
    // Point 5 puis 7-out : la mise Pass est perdue.
    useTableStore.getState().placeCrapsBet('pass');
    useTableStore.getState().rollCraps([2, 3]);
    useTableStore.getState().finishCrapsRoll();
    expect(useTableStore.getState().crapsPoint).toBe(5);
    useTableStore.getState().rollCraps([3, 4]);
    useTableStore.getState().finishCrapsRoll();
    expect(useTableStore.getState().crapsPoint).toBeNull();
    expect(useWallet.getState().balance).toBe(9_980);
    const entry = useWallet.getState().tableHistory[0];
    expect(entry?.staked).toBe(20);
    expect(entry?.returned).toBe(0);
    expect(entry?.detail).toContain('7-out');
  });

  it('refuse un lancer sans mise et un second lancer pendant l’animation', () => {
    useTableStore.getState().enterTable('cr-1');
    expect(useTableStore.getState().rollCraps([3, 4])).toBe(false);
    expect(useTableStore.getState().notice).toContain('mise');
    useTableStore.getState().placeCrapsBet('come');
    expect(useTableStore.getState().rollCraps([3, 4])).toBe(true);
    expect(useTableStore.getState().rollCraps([1, 1])).toBe(false);
    useTableStore.getState().finishCrapsRoll();
    expect(useWallet.getState().balance).toBe(10_000 - 20 + 40);
    useTableStore.getState().finishCrapsRoll(); // double appel ignoré
    expect(useWallet.getState().balance).toBe(10_020);
  });
});
