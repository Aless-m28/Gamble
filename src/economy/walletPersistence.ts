import { GAME_INFO } from '../config/settings';
import { PHASE23_SLOT_MACHINE_LIST, ROOM_JACKPOT_KEY, SLOT_MACHINE_LIST, sharedJackpot } from '../data/machines';
import { SLOT_REELS } from '../slots/types';

/**
 * Sauvegarde locale du portefeuille (localStorage). Fonctions pures autour d'un
 * objet de stockage injecté, pour rester testables sans navigateur.
 */

export const WALLET_STORAGE_KEY = 'royale-casino:v2:wallet';
export const HISTORY_LIMIT = 60;

export interface SpinHistoryEntry {
  id: string;
  /** Horodatage (ms). */
  at: number;
  machineId: string;
  machineName: string;
  bet: number;
  betPerLine: number;
  activeLines: number;
  lineWin: number;
  jackpotWin: number;
  totalWin: number;
  /** Variation nette du solde sur ce tour (gain − mise). */
  net: number;
  balanceAfter: number;
  /** Entrée du mode démo (historique séparé, jamais le vrai portefeuille). */
  demo?: boolean;
}

/** Partie terminée à un jeu de table (roulette, blackjack, baccarat). */
export interface TableHistoryEntry {
  id: string;
  at: number;
  game:
    | 'roulette'
    | 'blackjack'
    | 'baccarat'
    | 'poker'
    | 'craps'
    | 'wheel'
    | 'highcard'
    | 'sicbo'
    | 'keno'
    | 'lottery'
    | 'precision'
    | 'challenge'
    | 'videopoker'
    | 'bingo'
    | 'tournament'
    | 'chest';
  tableId: string;
  tableName: string;
  /** Résumé court du tour (numéro sorti, main du joueur, résultat…). */
  detail: string;
  /** Total misé sur la partie (mise, double, split, assurance…). */
  staked: number;
  /** Total crédité (mises rendues + gains). */
  returned: number;
  /** Variation nette du solde (returned − staked). */
  net: number;
  balanceAfter: number;
  /** Entrée du mode démo (historique séparé). */
  demo?: boolean;
}

/** Mouvement hors jeu : bonus, récompense, achat boutique, filet de sécurité. */
export interface LedgerEntry {
  id: string;
  at: number;
  label: string;
  kind: 'bonus' | 'reward' | 'purchase' | 'safety' | 'loan' | 'repay';
  /** Montant signé (positif = crédit, négatif = débit). */
  amount: number;
  /** Entrée du mode démo (journal séparé). */
  demo?: boolean;
}

export interface WalletSnapshot {
  version: 2;
  balance: number;
  /** Dernier solde serveur connu (null = compte jamais synchronisé). Permet de calculer les gains hors ligne. */
  syncedBalance: number | null;
  /** Gains hors ligne déjà réclamés au serveur mais pas encore reflétés dans syncedBalance. */
  pendingOffline: number;
  ledger: LedgerEntry[];
  totalWon: number;
  totalLost: number;
  /** Cagnotte du jackpot par identifiant de machine. */
  jackpots: Record<string, number>;
  history: SpinHistoryEntry[];
  /** Historique des parties de table (tous jeux confondus). */
  tableHistory: TableHistoryEntry[];
  betPerLine: number;
  activeLines: number;
  muted: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const DEFAULT_BET_PER_LINE = 10;
const DEFAULT_ACTIVE_LINES = 1;

export function defaultJackpots(): Record<string, number> {
  const pools: Record<string, number> = {};
  for (const config of SLOT_MACHINE_LIST) pools[config.id] = config.jackpot.seed;
  for (const config of PHASE23_SLOT_MACHINE_LIST) {
    pools[config.id] = config.jackpot.seed;
  }
  pools[ROOM_JACKPOT_KEY] = sharedJackpot.jackpot.seed;
  return pools;
}

export function defaultWallet(): WalletSnapshot {
  return {
    version: 2,
    balance: GAME_INFO.startingChips,
    syncedBalance: null,
    pendingOffline: 0,
    ledger: [],
    totalWon: 0,
    totalLost: 0,
    jackpots: defaultJackpots(),
    history: [],
    tableHistory: [],
    betPerLine: DEFAULT_BET_PER_LINE,
    activeLines: DEFAULT_ACTIVE_LINES,
    muted: false,
  };
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function sanitizeHistory(raw: unknown): SpinHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: SpinHistoryEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Record<string, unknown>;
    if (typeof e.id !== 'string' || typeof e.machineId !== 'string') continue;
    entries.push({
      id: e.id,
      at: finiteNumber(e.at, 0),
      machineId: e.machineId,
      machineName: typeof e.machineName === 'string' ? e.machineName : e.machineId,
      bet: Math.max(0, Math.round(finiteNumber(e.bet, 0))),
      betPerLine: Math.max(0, Math.round(finiteNumber(e.betPerLine, 0))),
      activeLines: Math.max(1, Math.round(finiteNumber(e.activeLines, 1))),
      lineWin: Math.max(0, Math.round(finiteNumber(e.lineWin, 0))),
      jackpotWin: Math.max(0, Math.round(finiteNumber(e.jackpotWin, 0))),
      totalWin: Math.max(0, Math.round(finiteNumber(e.totalWin, 0))),
      net: Math.round(finiteNumber(e.net, 0)),
      balanceAfter: Math.max(0, Math.round(finiteNumber(e.balanceAfter, 0))),
    });
    if (entries.length >= HISTORY_LIMIT) break;
  }
  return entries;
}

const TABLE_GAMES = new Set([
  'roulette',
  'blackjack',
  'baccarat',
  'poker',
  'craps',
  'wheel',
  'highcard',
  'sicbo',
  'keno',
  'lottery',
  'precision',
  'challenge',
]);

function sanitizeTableHistory(raw: unknown): TableHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: TableHistoryEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Record<string, unknown>;
    if (typeof e.id !== 'string' || typeof e.game !== 'string' || !TABLE_GAMES.has(e.game)) continue;
    entries.push({
      id: e.id,
      at: finiteNumber(e.at, 0),
      game: e.game as TableHistoryEntry['game'],
      tableId: typeof e.tableId === 'string' ? e.tableId : '',
      tableName: typeof e.tableName === 'string' ? e.tableName : 'Table',
      detail: typeof e.detail === 'string' ? e.detail : '',
      staked: Math.max(0, Math.round(finiteNumber(e.staked, 0))),
      returned: Math.max(0, Math.round(finiteNumber(e.returned, 0))),
      net: Math.round(finiteNumber(e.net, 0)),
      balanceAfter: Math.max(0, Math.round(finiteNumber(e.balanceAfter, 0))),
    });
    if (entries.length >= HISTORY_LIMIT) break;
  }
  return entries;
}

/** Nettoie des données lues du stockage ; toute valeur invalide retombe sur un défaut sûr. */
export function sanitizeWallet(raw: unknown): WalletSnapshot {
  const base = defaultWallet();
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Record<string, unknown>;

  const balance = Math.max(0, Math.floor(finiteNumber(data.balance, base.balance)));

  const jackpots = defaultJackpots();
  if (data.jackpots && typeof data.jackpots === 'object') {
    const stored = data.jackpots as Record<string, unknown>;
    for (const config of [...SLOT_MACHINE_LIST, ...PHASE23_SLOT_MACHINE_LIST]) {
      const value = stored[config.id];
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        jackpots[config.id] = Math.floor(value);
      }
    }
    const roomPool = stored[ROOM_JACKPOT_KEY];
    if (typeof roomPool === 'number' && Number.isFinite(roomPool) && roomPool >= 0) {
      jackpots[ROOM_JACKPOT_KEY] = Math.floor(roomPool);
    }
  }

  // Mise par ligne : doit exister dans Classic Slots (référence), sinon valeur par défaut.
  const reference = SLOT_MACHINE_LIST[0];
  const steps = reference?.betSteps ?? [DEFAULT_BET_PER_LINE];
  const storedBet = finiteNumber(data.betPerLine, DEFAULT_BET_PER_LINE);
  const betPerLine = steps.includes(storedBet) ? storedBet : DEFAULT_BET_PER_LINE;
  const maxLines = reference?.paylines.length ?? 5;
  const storedLines = Math.round(finiteNumber(data.activeLines, DEFAULT_ACTIVE_LINES));
  const activeLines = Math.min(maxLines, Math.max(1, storedLines));

  const ledger: LedgerEntry[] = [];
  if (Array.isArray(data.ledger)) {
    for (const item of data.ledger) {
      if (!item || typeof item !== 'object') continue;
      const e = item as Record<string, unknown>;
      if (typeof e.id !== 'string' || typeof e.label !== 'string') continue;
      const kind = e.kind === 'reward' || e.kind === 'purchase' || e.kind === 'safety' || e.kind === 'loan' || e.kind === 'repay' ? e.kind : 'bonus';
      ledger.push({ id: e.id, at: finiteNumber(e.at, 0), label: e.label, kind, amount: Math.round(finiteNumber(e.amount, 0)) });
      if (ledger.length >= HISTORY_LIMIT * 2) break;
    }
  }

  return {
    version: 2,
    balance,
    syncedBalance: typeof data.syncedBalance === 'number' && Number.isFinite(data.syncedBalance) ? Math.max(0, Math.round(data.syncedBalance)) : null,
    pendingOffline: Math.max(0, Math.round(finiteNumber(data.pendingOffline, 0))),
    ledger,
    totalWon: Math.max(0, Math.round(finiteNumber(data.totalWon, 0))),
    totalLost: Math.max(0, Math.round(finiteNumber(data.totalLost, 0))),
    jackpots,
    history: sanitizeHistory(data.history),
    tableHistory: sanitizeTableHistory(data.tableHistory),
    betPerLine,
    activeLines,
    muted: data.muted === true,
  };
}

export function loadWallet(storage: StorageLike | null): WalletSnapshot {
  if (!storage) return defaultWallet();
  try {
    const raw = storage.getItem(WALLET_STORAGE_KEY);
    if (!raw) return defaultWallet();
    return sanitizeWallet(JSON.parse(raw) as unknown);
  } catch {
    return defaultWallet();
  }
}

export function saveWallet(storage: StorageLike | null, snapshot: WalletSnapshot): void {
  if (!storage) return;
  try {
    storage.setItem(WALLET_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Stockage plein ou bloqué (navigation privée) : le jeu continue en mémoire.
  }
}

/** Accès sûr au localStorage du navigateur. */
export function browserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Clé unique d'une entrée d'historique. */
export function makeHistoryId(seed: number, at: number): string {
  return `${at.toString(36)}-${Math.floor(seed).toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export const HISTORY_LINES = SLOT_REELS;
