import { create } from 'zustand';
import { GAME_INFO } from '../config/settings';
import type { SpinOutcome } from '../slots/resolveSpin';
import { useChallengesStore } from '../games/challengeStore';
import {
  browserStorage,
  makeHistoryId,
  loadWallet,
  saveWallet,
  HISTORY_LIMIT,
  type SpinHistoryEntry,
  type TableHistoryEntry,
  type WalletSnapshot,
} from './walletPersistence';

/**
 * Portefeuille virtuel du joueur, sauvegardé dans le navigateur (localStorage).
 * Source de vérité côté client pour l'instant ; en Phase 5 (multijoueur),
 * le solde et les cagnottes feront autorité sur le serveur.
 */
export interface WalletState extends WalletSnapshot {
  currency: string;
  /** Débite la mise et verse la part de jackpot (appelé au lancement du tour). */
  applySpinStart: (machineId: string, bet: number, contribution: number) => void;
  /** Crédite le gain, met à jour cagnotte, totaux et historique (appelé à la fin du tour). */
  applySpinSettle: (outcome: SpinOutcome, machineName: string) => SpinHistoryEntry;
  setBetting: (betPerLine: number, activeLines: number) => void;
  /** Débite une mise de table ; refuse (false) si le solde est insuffisant. */
  stakeChips: (amount: number) => boolean;
  /** Rend au solde une mise annulée avant règlement (effacer une mise de craps non lancée). */
  refundChips: (amount: number) => void;
  /** Crédite le retour d'une partie de table et enregistre l'entrée d'historique. */
  settleTableRound: (round: {
    game: TableHistoryEntry['game'];
    tableId: string;
    tableName: string;
    detail: string;
    staked: number;
    returned: number;
  }) => TableHistoryEntry;
  setMuted: (muted: boolean) => void;
  /** Réinitialise le portefeuille (outil de développement). */
  resetWallet: () => void;
}

function snapshotOf(state: WalletState): WalletSnapshot {
  return {
    version: 2,
    balance: state.balance,
    totalWon: state.totalWon,
    totalLost: state.totalLost,
    jackpots: state.jackpots,
    history: state.history,
    tableHistory: state.tableHistory,
    betPerLine: state.betPerLine,
    activeLines: state.activeLines,
    muted: state.muted,
  };
}

function persist(state: WalletState): void {
  saveWallet(browserStorage(), snapshotOf(state));
}

const initial = loadWallet(browserStorage());

export const useWallet = create<WalletState>((set, get) => ({
  ...initial,
  currency: GAME_INFO.currency,

  applySpinStart: (machineId, bet, contribution) => {
    const state = get();
    const pool = state.jackpots[machineId] ?? 0;
    set({
      balance: state.balance - bet,
      jackpots: { ...state.jackpots, [machineId]: pool + contribution },
    });
    persist(get());
  },

  applySpinSettle: (outcome, machineName) => {
    const state = get();
    const balanceAfter = state.balance + outcome.totalWin;
    const entry: SpinHistoryEntry = {
      id: makeHistoryId(outcome.totalWin + outcome.bet, Date.now()),
      at: Date.now(),
      machineId: outcome.machineId,
      machineName,
      bet: outcome.bet,
      betPerLine: outcome.betPerLine,
      activeLines: outcome.activeLines,
      lineWin: outcome.lineWinTotal,
      jackpotWin: outcome.jackpotAmount,
      totalWin: outcome.totalWin,
      net: outcome.totalWin - outcome.bet,
      balanceAfter,
    };
    const history = [entry, ...state.history].slice(0, HISTORY_LIMIT);
    set({
      balance: balanceAfter,
      totalWon: state.totalWon + outcome.totalWin,
      totalLost: state.totalLost + Math.max(0, outcome.bet - outcome.totalWin),
      jackpots: { ...state.jackpots, [outcome.machineId]: outcome.jackpotPoolAfter },
      history,
    });
    persist(get());
    if (outcome.totalWin > 0) useChallengesStore.getState().record('slots-win', outcome.totalWin);
    return entry;
  },

  setBetting: (betPerLine, activeLines) => {
    set({ betPerLine, activeLines });
    persist(get());
  },

  stakeChips: (amount) => {
    const state = get();
    const stake = Math.round(amount);
    if (!Number.isFinite(stake) || stake <= 0 || state.balance < stake) return false;
    set({ balance: state.balance - stake });
    persist(get());
    return true;
  },

  refundChips: (amount) => {
    const state = get();
    const credit = Math.round(amount);
    if (!Number.isFinite(credit) || credit <= 0) return;
    set({ balance: state.balance + credit });
    persist(get());
  },

  settleTableRound: (round) => {
    const state = get();
    const returned = Math.max(0, Math.round(round.returned));
    const balanceAfter = state.balance + returned;
    const entry: TableHistoryEntry = {
      id: makeHistoryId(round.staked + returned, Date.now()),
      at: Date.now(),
      game: round.game,
      tableId: round.tableId,
      tableName: round.tableName,
      detail: round.detail,
      staked: Math.max(0, Math.round(round.staked)),
      returned,
      net: returned - Math.max(0, Math.round(round.staked)),
      balanceAfter,
    };
    set({
      balance: balanceAfter,
      totalWon: state.totalWon + returned,
      totalLost: state.totalLost + Math.max(0, Math.round(round.staked) - returned),
      tableHistory: [entry, ...state.tableHistory].slice(0, HISTORY_LIMIT),
    });
    persist(get());
    return entry;
  },

  setMuted: (muted) => {
    set({ muted });
    persist(get());
  },

  resetWallet: () => {
    const fresh = loadWallet(null);
    set({ ...fresh });
    persist(get());
  },
}));

const formatter = new Intl.NumberFormat('fr-FR');

export function formatChips(value: number): string {
  return formatter.format(Math.round(value));
}
