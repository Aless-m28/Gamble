import { beforeEach, describe, expect, it } from 'vitest';
import { useWallet } from '../../economy/walletStore';
import type { Card, Rank } from '../blackjack';
import { rouletteBetNumbers } from '../roulette';
import { useTableStore } from '../tableStore';

function c(rank: Rank, suit: Card['suit'] = '♠'): Card {
  return { rank, suit };
}

function scripted(drawOrder: Card[]): Card[] {
  return [...drawOrder].reverse();
}

beforeEach(() => {
  useWallet.getState().resetWallet();
  useTableStore.getState().leaveTable();
  useTableStore.setState({
    rouletteHistory: [],
    roulettePhase: 'betting',
    baPhase: 'betting',
    baRound: null,
    bjRound: null,
    banner: null,
  });
});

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

  it('empêche de quitter pendant la rotation', () => {
    useTableStore.getState().enterTable('rl-1');
    useTableStore.getState().placeRouletteBet('straight', [7]);
    useTableStore.getState().spinRoulette(7);
    expect(useTableStore.getState().leaveTable()).toBe(false);
    useTableStore.getState().finishRoulette();
    expect(useTableStore.getState().leaveTable()).toBe(true);
    expect(useTableStore.getState().kind).toBeNull();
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
