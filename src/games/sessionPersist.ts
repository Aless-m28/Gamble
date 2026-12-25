import type { BlackjackRound, Card } from './blackjack';
import type { RouletteBet, RouletteRoundResult } from './roulette';

/**
 * Lot 36 — sauvegarde locale de la session en cours (blackjack, roulette,
 * classic-slots uniquement). Aucune opération bancaire n'est effectuée ici :
 * on ne fait que lire/écrire un instantané de table dans localStorage.
 */
export const TABLE_SESSION_KEY = 'royale-casino:v2:session-table';
export const SLOT_SESSION_KEY = 'royale-casino:v2:session-slot';

export interface PersistedRouletteSession {
  v: 1;
  kind: 'roulette';
  tableId: string;
  roulettePhase: 'betting' | 'spinning' | 'result';
  rouletteBets: RouletteBet[];
  rouletteLastBets: RouletteBet[];
  rouletteResult: RouletteRoundResult | null;
  roulettePendingStake: number;
  rouletteSpinToken: number;
  rouletteMode: string;
}

export interface PersistedBlackjackSession {
  v: 1;
  kind: 'blackjack';
  tableId: string;
  bjBet: number;
  bjLastBet: number;
  bjRound: BlackjackRound | null;
  bjShoe: Card[];
}

export type PersistedTableSession = PersistedRouletteSession | PersistedBlackjackSession;

export interface PersistedSlotSession {
  v: 1;
  kind: 'classic-slots';
  machineId: string;
  betPerLine: number;
  activeLines: number;
  lastSpinBet: { betPerLine: number; activeLines: number } | null;
  phase: 'idle' | 'spinning' | 'result';
}

function storage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return null;
    return localStorage;
  } catch {
    return null;
  }
}

function notifySessionChange(): void {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new Event('royale-session-change'));
    }
  } catch {
    /* ignoré */
  }
}

function readJson<T>(key: string): T | null {
  const s = storage();
  if (!s) return null;
  try {
    const raw = s.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function readTableSession(): PersistedTableSession | null {
  const v = readJson<PersistedTableSession>(TABLE_SESSION_KEY);
  if (!v || typeof v !== 'object' || v.v !== 1) return null;
  if (typeof v.tableId !== 'string' || !v.tableId) return null;
  if (v.kind !== 'blackjack' && v.kind !== 'roulette') return null;
  return v;
}

export function writeTableSession(session: PersistedTableSession | null): void {
  const s = storage();
  if (!s) return;
  try {
    if (!session) {
      s.removeItem(TABLE_SESSION_KEY);
      notifySessionChange();
      return;
    }
    s.setItem(TABLE_SESSION_KEY, JSON.stringify(session));
    // Une seule session active : une table remplace la machine sauvegardée.
    s.removeItem(SLOT_SESSION_KEY);
    notifySessionChange();
  } catch {
    /* quota / navigation privée : la sauvegarde est simplement ignorée */
  }
}

export function readSlotSession(): PersistedSlotSession | null {
  const v = readJson<PersistedSlotSession>(SLOT_SESSION_KEY);
  if (!v || typeof v !== 'object' || v.v !== 1) return null;
  if (v.kind !== 'classic-slots' || v.machineId !== 'classic-slots') return null;
  return v;
}

export function writeSlotSession(session: PersistedSlotSession | null): void {
  const s = storage();
  if (!s) return;
  try {
    if (!session) {
      s.removeItem(SLOT_SESSION_KEY);
      notifySessionChange();
      return;
    }
    s.setItem(SLOT_SESSION_KEY, JSON.stringify(session));
    // Une seule session active : une machine remplace la table sauvegardée.
    s.removeItem(TABLE_SESSION_KEY);
    notifySessionChange();
  } catch {
    /* quota / navigation privée : la sauvegarde est simplement ignorée */
  }
}

/** Session à restaurer au chargement (table prioritaire, sinon machine). */
export function readPersistedSession(): { tableId: string; kind: 'blackjack' | 'roulette' } | { machineId: string } | null {
  const table = readTableSession();
  if (table) return { tableId: table.tableId, kind: table.kind };
  const slot = readSlotSession();
  if (slot) return { machineId: slot.machineId };
  return null;
}

/** Utilitaire de test : efface les deux sauvegardes sans toucher au reste. */
export function clearPersistedSessions(): void {
  const s = storage();
  if (!s) return;
  try {
    s.removeItem(TABLE_SESSION_KEY);
    s.removeItem(SLOT_SESSION_KEY);
    notifySessionChange();
  } catch {
    /* ignoré */
  }
}
