import { create } from 'zustand';
import { bankCredit, bankStake, bankBalance } from '../../economy/bank';
import { useSessionStore } from '../../economy/session';
import { createRng, randomSeed, type Rng } from '../../slots/rng';
import { useCareerStore } from '../phase20/careerStore';
import {
  TRENTE_DEFAULT_STAKE,
  TRENTE_MAX_STAKE,
  TRENTE_MIN_STAKE,
  TRENTE_SHOE_CUT,
  clampTrenteStake,
  createTrenteShoe,
  resolveTrenteRound,
  settleTrenteBet,
  type TrenteBet,
  type TrenteCard,
  type TrentePayout,
  type TrenteRoundResult,
} from './trente';

/**
 * Phase 42 — Session de Trente & Quarante Royal.
 *
 * Chaque donne est ATOMIQUE : la mise est débitée, la donne est résolue et le
 * gain éventuel est crédité dans le même appel synchrone `deal()`. Aucune mise
 * ne reste donc en suspens entre deux appels : un rechargement entre deux
 * donnes ne perd ni ne duplique jamais d'argent, et il n'y a pas de « main en
 * cours » à reprendre pour ce jeu.
 */
export const TRENTE_HISTORY_LIMIT = 12;

export interface TrenteHistoryEntry {
  id: number;
  at: number;
  bet: TrenteBet;
  stake: number;
  outcome: TrenteRoundResult['outcome'];
  noirTotal: number;
  rougeTotal: number;
  payout: number;
  net: number;
}

export interface TrenteState {
  bet: TrenteBet;
  stake: number;
  shoe: TrenteCard[];
  lastRound: TrenteRoundResult | null;
  lastPayout: TrentePayout | null;
  history: TrenteHistoryEntry[];
  roundsPlayed: number;
  totalStaked: number;
  totalWon: number;
  wins: number;
  ties: number;
  notice: 'insufficient' | null;

  setBet: (bet: TrenteBet) => void;
  setStake: (stake: number) => void;
  deal: (forced?: TrenteRoundResult) => TrenteHistoryEntry | null;
  resetShoe: () => void;
  clearNotice: () => void;
  resetForTests: (seed?: number) => void;
}

let rng: Rng = createRng(randomSeed());
let historySeq = 1;

function freshShoe(): TrenteCard[] {
  return createTrenteShoe(rng);
}

function initialSlice() {
  return {
    bet: 'noir' as TrenteBet,
    stake: TRENTE_DEFAULT_STAKE,
    shoe: freshShoe(),
    lastRound: null as TrenteRoundResult | null,
    lastPayout: null as TrentePayout | null,
    history: [] as TrenteHistoryEntry[],
    roundsPlayed: 0,
    totalStaked: 0,
    totalWon: 0,
    wins: 0,
    ties: 0,
    notice: null as TrenteState['notice'],
  };
}

export const useTrenteStore = create<TrenteState>((set, get) => ({
  ...initialSlice(),

  setBet: (bet) => {
    if (bet !== 'noir' && bet !== 'rouge' && bet !== 'egalite') return;
    set({ bet, notice: null });
  },

  setStake: (stake) => {
    set({ stake: clampTrenteStake(stake), notice: null });
  },

  deal: (forced) => {
    const s = get();
    const stake = clampTrenteStake(s.stake);
    if (!Number.isFinite(stake) || stake < TRENTE_MIN_STAKE || stake > TRENTE_MAX_STAKE) {
      set({ notice: 'insufficient' });
      return null;
    }
    // La donne est calculée d'abord sur une copie (aucun débit tant qu'elle n'est pas prête).
    let round: TrenteRoundResult;
    let nextShoe = s.shoe;
    if (forced) {
      round = forced;
    } else {
      const baseShoe = s.shoe.length < TRENTE_SHOE_CUT ? freshShoe() : s.shoe;
      const resolved = resolveTrenteRound(rng, baseShoe);
      round = resolved.round;
      nextShoe = resolved.shoe;
    }
    if (bankBalance() < stake) {
      set({ notice: 'insufficient' });
      return null;
    }
    // Débit de la mise puis règlement immédiat et synchrone (aucun await entre les deux).
    if (!bankStake(stake)) {
      set({ notice: 'insufficient' });
      return null;
    }
    const payout = settleTrenteBet(s.bet, stake, round);
    if (payout.payout > 0) bankCredit(payout.payout, 'Trente & Quarante · gain', 'bonus');
    useSessionStore.getState().record(stake, payout.payout);
    const career = useCareerStore.getState() as unknown as {
      recordTrenteRound?: (input: { net: number; staked: number }) => void;
    };
    career.recordTrenteRound?.({ net: payout.net, staked: stake });

    const entry: TrenteHistoryEntry = {
      id: historySeq++,
      at: Date.now(),
      bet: s.bet,
      stake,
      outcome: round.outcome,
      noirTotal: round.noirTotal,
      rougeTotal: round.rougeTotal,
      payout: payout.payout,
      net: payout.net,
    };
    set({
      shoe: nextShoe,
      stake,
      lastRound: round,
      lastPayout: payout,
      history: [entry, ...s.history].slice(0, TRENTE_HISTORY_LIMIT),
      roundsPlayed: s.roundsPlayed + 1,
      totalStaked: s.totalStaked + stake,
      totalWon: s.totalWon + payout.payout,
      wins: s.wins + (payout.net > 0 ? 1 : 0),
      ties: s.ties + (round.outcome === 'egalite' ? 1 : 0),
      notice: null,
    });
    return entry;
  },

  resetShoe: () => set({ shoe: freshShoe(), notice: null }),
  clearNotice: () => set({ notice: null }),

  resetForTests: (seed) => {
    rng = createRng(seed ?? 0x42424242);
    historySeq = 1;
    set({ ...initialSlice() });
  },
}));

/** Pour les tests : fixe le générateur du store. */
export function setTrenteRngForTests(seed: number): void {
  rng = createRng(seed);
}
