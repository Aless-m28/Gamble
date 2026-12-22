import { describe, expect, it, beforeEach } from 'vitest';
import { createRng } from '../../../slots/rng';
import { useWallet } from '../../../economy/walletStore';
import {
  TRENTE_CHIPS,
  TRENTE_DEFAULT_STAKE,
  TRENTE_MAX_STAKE,
  TRENTE_MIN_STAKE,
  TRENTE_SHOE_CUT,
  clampTrenteStake,
  createTrenteShoe,
  createTrenteStackedShoe,
  resolveTrenteRound,
  simulateTrenteAll,
  trenteCardValue,
  trenteOutcome,
  trentePayout,
  type TrenteCard,
  type TrenteRank,
  type TrenteRoundResult,
  type TrenteSuit,
} from '../trente';
import { setTrenteRngForTests, useTrenteStore } from '../trenteStore';

function card(suit: TrenteSuit, rank: TrenteRank): TrenteCard {
  return { suit, rank, value: trenteCardValue(rank), id: `${suit}-${rank}-test` };
}
const TEN: TrenteCard = card('spades', 10);
const TEN_R: TrenteCard = card('hearts', 10);
const ACE: TrenteCard = card('spades', 1);

function forced(outcome: TrenteRoundResult['outcome']): TrenteRoundResult {
  if (outcome === 'egalite') return { noir: [card('spades', 7)], rouge: [card('hearts', 7)], noirTotal: 32, rougeTotal: 32, outcome };
  if (outcome === 'noir') return { noir: [card('spades', 7)], rouge: [card('hearts', 8)], noirTotal: 32, rougeTotal: 35, outcome };
  return { noir: [card('spades', 8)], rouge: [card('hearts', 7)], noirTotal: 35, rougeTotal: 32, outcome };
}

describe('Phase 42 — Trente & Quarante : règles pures', () => {
  it('sabot de 6 jeux (312 cartes), valeurs classiques et bornes de mise', () => {
    const shoe = createTrenteShoe(createRng(1234));
    expect(shoe).toHaveLength(312);
    expect(new Set(shoe.map((c) => c.id)).size).toBe(312);
    expect(shoe.filter((c) => c.suit === 'hearts' && c.rank === 10)).toHaveLength(6);
    expect(trenteCardValue(1)).toBe(1);
    expect(trenteCardValue(9)).toBe(9);
    expect(trenteCardValue(10)).toBe(10);
    expect(trenteCardValue('J')).toBe(10);
    expect(trenteCardValue('Q')).toBe(10);
    expect(trenteCardValue('K')).toBe(10);
    expect(TRENTE_CHIPS).toEqual([10, 20, 50, 100]);
    expect(TRENTE_DEFAULT_STAKE).toBe(25);
    expect(clampTrenteStake(1)).toBe(TRENTE_MIN_STAKE);
    expect(clampTrenteStake(9999)).toBe(TRENTE_MAX_STAKE);
    expect(clampTrenteStake(25)).toBe(25);
  });

  it('chaque ligne s’arrête dès que son total dépasse 30 (total 31 à 40)', () => {
    // Alternance : N10, R10, N10, R10, N10, R10, N1 (N=31 > 30, s'arrête), R10 (R=40).
    const shoe = createTrenteStackedShoe([TEN, TEN_R, TEN, TEN_R, TEN, TEN_R, ACE, TEN_R]);
    const before = shoe.length;
    const { round, shoe: rest } = resolveTrenteRound(createRng(1), shoe);
    expect(shoe).toHaveLength(before); // le sabot d'entrée n'est pas muté
    expect(rest).toHaveLength(before - 8);
    expect(round.noirTotal).toBe(31);
    expect(round.rougeTotal).toBe(40);
    expect(round.noir).toHaveLength(4);
    expect(round.rouge).toHaveLength(4);
    expect(round.outcome).toBe('noir');
    expect(trenteOutcome(32, 32)).toBe('egalite');
    expect(trenteOutcome(40, 31)).toBe('rouge');
  });

  it('égalité parfaite avec huit 10 et remélange automatique d’un sabot vide', () => {
    const shoe = createTrenteStackedShoe([TEN, TEN_R, TEN, TEN_R, TEN, TEN_R, TEN, TEN_R]);
    const { round, shoe: rest } = resolveTrenteRound(createRng(2), shoe);
    expect(round.noirTotal).toBe(40);
    expect(round.rougeTotal).toBe(40);
    expect(round.outcome).toBe('egalite');
    expect(rest.length).toBe(60);
    // Sabot vide : la donne se résout quand même (remélange complet).
    const fresh = resolveTrenteRound(createRng(3), []);
    expect(fresh.round.noirTotal).toBeGreaterThanOrEqual(31);
    expect(fresh.round.noirTotal).toBeLessThanOrEqual(40);
    expect(fresh.round.rougeTotal).toBeGreaterThanOrEqual(31);
    expect(fresh.round.rougeTotal).toBeLessThanOrEqual(40);
    expect(fresh.shoe.length).toBeGreaterThan(250);
  });

  it('paiements : Noir/Rouge 1:1, égalité rembourse 80 %, Égalité 8:1', () => {
    expect(trentePayout('noir', 100, 'noir')).toMatchObject({ payout: 200, net: 100, won: true });
    expect(trentePayout('rouge', 50, 'rouge')).toMatchObject({ payout: 100, net: 50, won: true });
    expect(trentePayout('noir', 100, 'rouge')).toMatchObject({ payout: 0, net: -100, won: false });
    expect(trentePayout('noir', 100, 'egalite')).toMatchObject({ payout: 80, net: -20, won: false, tie: true });
    expect(trentePayout('rouge', 25, 'egalite')).toMatchObject({ payout: 20, net: -5, won: false });
    expect(trentePayout('egalite', 20, 'egalite')).toMatchObject({ payout: 180, net: 160, won: true });
    expect(trentePayout('egalite', 20, 'noir')).toMatchObject({ payout: 0, net: -20, won: false });
  });

  it('simulation 200 000 donnes : RTP de tous les paris entre 95 % et 100 %', () => {
    const sim = simulateTrenteAll(200_000, 0x42424242, 10);
    expect(sim.rounds).toBe(200_000);
    expect(sim.tieRate).toBeGreaterThan(0.09);
    expect(sim.tieRate).toBeLessThan(0.13);
    expect(sim.results.noir.rtp).toBeGreaterThanOrEqual(0.95);
    expect(sim.results.noir.rtp).toBeLessThanOrEqual(1);
    expect(sim.results.rouge.rtp).toBeGreaterThanOrEqual(0.95);
    expect(sim.results.rouge.rtp).toBeLessThanOrEqual(1);
    expect(sim.results.egalite.rtp).toBeGreaterThanOrEqual(0.95);
    expect(sim.results.egalite.rtp).toBeLessThanOrEqual(1);
    expect(sim.results.noir.staked).toBe(2_000_000);
    expect(TRENTE_SHOE_CUT).toBeLessThan(312);
  });
});

describe('Phase 42 — Trente & Quarante : store atomique', () => {
  beforeEach(() => {
    useWallet.getState().resetWallet();
    setTrenteRngForTests(0x12345678);
    useTrenteStore.getState().resetForTests(0x12345678);
  });

  it('débite la mise et crédite le gain exactement une fois (forcée gagnante)', () => {
    const start = useWallet.getState().balance;
    useTrenteStore.getState().setBet('noir');
    useTrenteStore.getState().setStake(50);
    const entry = useTrenteStore.getState().deal(forced('noir'));
    expect(entry).not.toBeNull();
    expect(entry).toMatchObject({ bet: 'noir', stake: 50, outcome: 'noir', payout: 100, net: 50 });
    expect(useWallet.getState().balance).toBe(start + 50);
    const s = useTrenteStore.getState();
    expect(s.history).toHaveLength(1);
    expect(s.roundsPlayed).toBe(1);
    expect(s.totalStaked).toBe(50);
    expect(s.totalWon).toBe(100);
    expect(s.wins).toBe(1);
    expect(s.lastPayout?.payout).toBe(100);
  });

  it('Égalité 8:1 et remboursement 80 % sont appliqués comme prévu', () => {
    const start = useWallet.getState().balance;
    useTrenteStore.getState().setBet('egalite');
    useTrenteStore.getState().setStake(20);
    useTrenteStore.getState().deal(forced('egalite'));
    expect(useWallet.getState().balance).toBe(start - 20 + 180);
    useTrenteStore.getState().setBet('rouge');
    useTrenteStore.getState().setStake(25);
    useTrenteStore.getState().deal(forced('egalite'));
    expect(useWallet.getState().balance).toBe(start - 20 + 180 - 25 + 20);
    const s = useTrenteStore.getState();
    expect(s.ties).toBe(2);
    expect(s.roundsPlayed).toBe(2);
    expect(s.history).toHaveLength(2);
  });

  it('solde insuffisant : aucun débit, aucune donne, notice claire', () => {
    useWallet.setState({ balance: 5 });
    useTrenteStore.getState().setStake(50);
    const entry = useTrenteStore.getState().deal(forced('noir'));
    expect(entry).toBeNull();
    expect(useWallet.getState().balance).toBe(5);
    expect(useTrenteStore.getState().notice).toBe('insufficient');
    expect(useTrenteStore.getState().history).toHaveLength(0);
    expect(useTrenteStore.getState().roundsPlayed).toBe(0);
  });

  it('donne naturelle : le sabot avance, le bilan reste cohérent au centime près', () => {
    const start = useWallet.getState().balance;
    useTrenteStore.getState().setStake(10);
    const entry = useTrenteStore.getState().deal();
    expect(entry).not.toBeNull();
    const s = useTrenteStore.getState();
    expect(entry!.noirTotal).toBeGreaterThanOrEqual(31);
    expect(entry!.noirTotal).toBeLessThanOrEqual(40);
    expect(entry!.rougeTotal).toBeGreaterThanOrEqual(31);
    expect(entry!.rougeTotal).toBeLessThanOrEqual(40);
    expect(useWallet.getState().balance).toBe(start - 10 + entry!.payout);
    expect(s.totalWon).toBe(entry!.payout);
    expect(s.shoe.length).toBeLessThan(312);
    expect(s.notice).toBeNull();
  });
});
