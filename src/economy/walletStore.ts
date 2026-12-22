import { create } from 'zustand';
import { GAME_INFO } from '../config/settings';
import type { SpinOutcome } from '../slots/resolveSpin';
import { ROOM_JACKPOT_KEY, sharedJackpot } from '../data/machines';
import { useChallengesStore } from '../games/challengeStore';
import {
  browserStorage,
  makeHistoryId,
  loadWallet,
  saveWallet,
  HISTORY_LIMIT,
  type LedgerEntry,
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
  /** Crédite un bonus, une récompense ou un filet de sécurité (ajouté au journal). */
  creditChips: (amount: number, label: string, kind?: LedgerEntry['kind']) => void;
  /** Débite un achat boutique ; renvoie false si le solde est insuffisant. */
  spendChips: (amount: number, label: string, kind?: LedgerEntry['kind']) => boolean;
  /**
   * Synchronisation avec le solde serveur (serveur = source de vérité).
   * Les gains accumulés hors ligne depuis la dernière synchro sont conservés une seule fois
   * et renvoyés dans `claim` pour être réclamés au serveur (idempotent côté serveur).
   * Les pertes hors ligne ne sont pas reportées : le solde serveur le plus récent gagne.
   */
  syncWithServer: (serverBalance: number) => { claim: number; balance: number };
  /** Le serveur a crédité la réclamation hors ligne : on aligne la référence serveur. */
  confirmClaim: (serverBalance: number) => void;
  /** Le serveur fait foi (achat, récompense, mission en ligne) : le solde suit exactement, hors gains locaux non réclamés. */
  applyServerBalance: (serverBalance: number) => void;
  /**
   * Compte relié (première liaison ou connexion depuis un autre appareil) : le solde serveur
   * remplace intégralement le solde local, sans report hors ligne (anti-triche).
   */
  adoptServerBalance: (serverBalance: number) => void;
  /** Réinitialise le portefeuille (outil de développement). */
  resetWallet: () => void;
}

function snapshotOf(state: WalletState): WalletSnapshot {
  return {
    version: 2,
    balance: state.balance,
    syncedBalance: state.syncedBalance,
    pendingOffline: state.pendingOffline,
    ledger: state.ledger,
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
    const roomPool = state.jackpots[ROOM_JACKPOT_KEY] ?? sharedJackpot.jackpot.seed;
    const nextJackpots: Record<string, number> = { ...state.jackpots, [ROOM_JACKPOT_KEY]: roomPool + contribution };
    if (machineId === sharedJackpot.id) {
      // La machine « Jackpot Commun » alimente uniquement la cagnotte partagée.
      nextJackpots[machineId] = state.jackpots[machineId] ?? sharedJackpot.jackpot.seed;
    } else {
      const pool = state.jackpots[machineId] ?? 0;
      nextJackpots[machineId] = pool + contribution;
    }
    set({ balance: state.balance - bet, jackpots: nextJackpots });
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
    const poolKey = outcome.machineId === sharedJackpot.id ? ROOM_JACKPOT_KEY : outcome.machineId;
    set({
      balance: balanceAfter,
      totalWon: state.totalWon + outcome.totalWin,
      totalLost: state.totalLost + Math.max(0, outcome.bet - outcome.totalWin),
      jackpots: { ...state.jackpots, [poolKey]: outcome.jackpotPoolAfter },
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

  creditChips: (amount, label, kind = 'bonus') => {
    const credit = Math.round(amount);
    if (!Number.isFinite(credit) || credit <= 0) return;
    const state = get();
    const entry: LedgerEntry = { id: makeHistoryId(credit, Date.now()), at: Date.now(), label, kind, amount: credit };
    set({ balance: state.balance + credit, ledger: [entry, ...state.ledger].slice(0, HISTORY_LIMIT * 2) });
    persist(get());
  },

  spendChips: (amount, label, kind = 'purchase') => {
    const cost = Math.round(amount);
    const state = get();
    if (!Number.isFinite(cost) || cost <= 0 || state.balance < cost) return false;
    const entry: LedgerEntry = { id: makeHistoryId(cost, Date.now()), at: Date.now(), label, kind, amount: -cost };
    set({ balance: state.balance - cost, ledger: [entry, ...state.ledger].slice(0, HISTORY_LIMIT * 2) });
    persist(get());
    return true;
  },

  syncWithServer: (serverBalance) => {
    const state = get();
    const server = Math.max(0, Math.round(serverBalance));
    const local = Math.round(state.balance);
    // Part locale accumulée hors référence serveur (gains hors ligne non encore comptés).
    const localPart = state.syncedBalance === null ? Math.max(0, local - server) : Math.max(0, local - state.syncedBalance - state.pendingOffline);
    const pendingOffline = state.pendingOffline + localPart;
    const balance = server + pendingOffline;
    set({ balance, syncedBalance: server, pendingOffline });
    persist(get());
    return { claim: localPart, balance };
  },

  confirmClaim: (serverBalance) => {
    const server = Math.max(0, Math.round(serverBalance));
    const state = get();
    const expected = (state.syncedBalance ?? server) + state.pendingOffline;
    const pendingOffline = Math.max(0, expected - server);
    set({ syncedBalance: server, pendingOffline, balance: server + pendingOffline });
    persist(get());
  },

  applyServerBalance: (serverBalance) => {
    const server = Math.max(0, Math.round(serverBalance));
    const state = get();
    // Le serveur fait foi ; les gains hors ligne déjà crédités par le serveur sont soldés.
    const growth = state.syncedBalance === null ? 0 : Math.max(0, server - state.syncedBalance);
    const pendingOffline = Math.max(0, state.pendingOffline - growth);
    set({ balance: server + pendingOffline, syncedBalance: server, pendingOffline });
    persist(get());
  },

  adoptServerBalance: (serverBalance) => {
    const server = Math.max(0, Math.round(serverBalance));
    set({ balance: server, syncedBalance: server, pendingOffline: 0 });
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
