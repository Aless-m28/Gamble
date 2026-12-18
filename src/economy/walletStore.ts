import { create } from 'zustand';
import { GAME_INFO } from '../config/settings';
import type { SpinOutcome } from '../slots/resolveSpin';
import {
  browserStorage,
  makeHistoryId,
  loadWallet,
  saveWallet,
  HISTORY_LIMIT,
  type SpinHistoryEntry,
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
    return entry;
  },

  setBetting: (betPerLine, activeLines) => {
    set({ betPerLine, activeLines });
    persist(get());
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
