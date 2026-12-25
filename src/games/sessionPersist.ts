import type { BlackjackRound, Card } from './blackjack';
import type { RouletteBet, RouletteRoundResult } from './roulette';
import type { CaribbeanStudState, CaribbeanStudSettlement } from './caribbeanStud';
import type { CasinoWarState, CasinoWarSettlement } from './casinoWar';
import type { ThreeCardSettlement } from './threeCardPoker';
import type { LetItRideSettlement } from './letItRide';
import type { SpinOutcome } from '../slots/resolveSpin';
import type { TurfMarket } from './turf/turf';
import type { TurfSettlementView } from './turf/turfRoomStore';

/**
 * Lot 36/37/38/39 — sauvegarde locale de la session en cours (tables classiques,
 * machines classic-slots et royal-five, Cercle et Stud). Aucune opération
 * bancaire n'est effectuée ici : on ne fait que lire/écrire un instantané.
 * Une seule partie est sauvegardée à la fois : écrire une session efface les autres.
 */
export const TABLE_SESSION_KEY = 'royale-casino:v2:session-table';
export const SLOT_SESSION_KEY = 'royale-casino:v2:session-slot';
export const CERCLE_SESSION_KEY = 'royale-casino:v2:session-cercle';
export const STUD_SESSION_KEY = 'royale-casino:v2:session-stud';
export const TURF_SESSION_KEY = 'royale-casino:v2:session-turf';

const ALL_SESSION_KEYS = [TABLE_SESSION_KEY, SLOT_SESSION_KEY, CERCLE_SESSION_KEY, STUD_SESSION_KEY, TURF_SESSION_KEY] as const;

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

/** Machines à sous prises en charge par la reprise (classic-slots et royal-five). */
export const PERSISTABLE_SLOT_IDS = ['classic-slots', 'royal-five'] as const;
export type PersistableSlotId = (typeof PERSISTABLE_SLOT_IDS)[number];

export interface PersistedSlotSession {
  v: 1;
  kind: PersistableSlotId;
  machineId: PersistableSlotId;
  betPerLine: number;
  activeLines: number;
  lastSpinBet: { betPerLine: number; activeLines: number } | null;
  phase: 'idle' | 'spinning' | 'result';
  /** Lot 47 — résultat du tour en cours pour reprendre les rouleaux sans rejouer la mise. */
  outcome?: SpinOutcome | null;
}

export interface PersistedCercleSession {
  v: 1;
  kind: 'cercle';
  game: 'caribbeanstud' | 'casinowar';
  tableId: string;
  chip: number;
  ante: number;
  tieBet: number;
  stage: 'betting' | 'decision' | 'tie' | 'result';
  playerCards: Card[];
  dealerCards: Card[];
  dealerRevealed: number;
  csState: CaribbeanStudState | null;
  cwState: CasinoWarState | null;
  settled: CaribbeanStudSettlement | CasinoWarSettlement | null;
  roundKey: number;
  notice: string;
  lastAnte: number;
  lastTieBet: number;
}

export interface PersistedTurfSession {
  v: 1;
  kind: 'turf';
  seedBase: number;
  raceIndex: number;
  seed: number;
  phase: 'betting' | 'racing' | 'result';
  phaseTime: number;
  market: TurfMarket;
  lastSettlement: TurfSettlementView | null;
}

export interface PersistedStudSession {
  v: 1;
  kind: 'stud';
  game: 'threecard' | 'letitride';
  tableId: string;
  chip: number;
  ante: number;
  pairPlus: number;
  stage: 'betting' | 'decision' | 'decision2' | 'result';
  playerCards: Card[];
  dealerCards: Card[];
  dealerRevealed: number;
  settled: ThreeCardSettlement | LetItRideSettlement | null;
  keepSecond: boolean | null;
  keepThird: boolean | null;
  roundKey: number;
  notice: string;
  lastAnte: number;
  lastPairPlus: number;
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

function removeOtherSessions(s: Storage, keep: string): void {
  for (const key of ALL_SESSION_KEYS) {
    if (key !== keep) s.removeItem(key);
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
    removeOtherSessions(s, TABLE_SESSION_KEY);
    s.setItem(TABLE_SESSION_KEY, JSON.stringify(session));
    notifySessionChange();
  } catch {
    /* quota / navigation privée : la sauvegarde est simplement ignorée */
  }
}

export function readSlotSession(): PersistedSlotSession | null {
  const v = readJson<PersistedSlotSession>(SLOT_SESSION_KEY);
  if (!v || typeof v !== 'object' || v.v !== 1) return null;
  if (v.kind !== v.machineId) return null;
  if (v.kind !== 'classic-slots' && v.kind !== 'royal-five') return null;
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
    removeOtherSessions(s, SLOT_SESSION_KEY);
    s.setItem(SLOT_SESSION_KEY, JSON.stringify(session));
    notifySessionChange();
  } catch {
    /* quota / navigation privée : la sauvegarde est simplement ignorée */
  }
}

export function readCercleSession(): PersistedCercleSession | null {
  const v = readJson<PersistedCercleSession>(CERCLE_SESSION_KEY);
  if (!v || typeof v !== 'object' || v.v !== 1) return null;
  if (typeof v.tableId !== 'string' || !v.tableId) return null;
  if (v.game !== 'caribbeanstud' && v.game !== 'casinowar') return null;
  return v;
}

export function writeCercleSession(session: PersistedCercleSession | null): void {
  const s = storage();
  if (!s) return;
  try {
    if (!session) {
      s.removeItem(CERCLE_SESSION_KEY);
      notifySessionChange();
      return;
    }
    removeOtherSessions(s, CERCLE_SESSION_KEY);
    s.setItem(CERCLE_SESSION_KEY, JSON.stringify(session));
    notifySessionChange();
  } catch {
    /* quota / navigation privée : la sauvegarde est simplement ignorée */
  }
}

export function readTurfSession(): PersistedTurfSession | null {
  const v = readJson<PersistedTurfSession>(TURF_SESSION_KEY);
  if (!v || typeof v !== 'object' || v.v !== 1 || v.kind !== 'turf') return null;
  if (!Number.isFinite(v.seedBase) || !Number.isFinite(v.seed)) return null;
  if (!Number.isFinite(v.raceIndex) || v.raceIndex < 0) return null;
  if (v.phase !== 'betting' && v.phase !== 'racing' && v.phase !== 'result') return null;
  if (!Number.isFinite(v.phaseTime) || v.phaseTime < 0) return null;
  if (!v.market || typeof v.market !== 'object' || !Array.isArray(v.market.tickets)) return null;
  if (!v.market.race || !Array.isArray(v.market.race.runners)) return null;
  if (v.market.phase !== 'betting' && v.market.phase !== 'running' && v.market.phase !== 'settled') return null;
  return v;
}

export function writeTurfSession(session: PersistedTurfSession | null): void {
  const s = storage();
  if (!s) return;
  try {
    if (!session) {
      s.removeItem(TURF_SESSION_KEY);
      notifySessionChange();
      return;
    }
    removeOtherSessions(s, TURF_SESSION_KEY);
    s.setItem(TURF_SESSION_KEY, JSON.stringify(session));
    notifySessionChange();
  } catch {
    /* quota / navigation privée : la sauvegarde est simplement ignorée */
  }
}

export function readStudSession(): PersistedStudSession | null {
  const v = readJson<PersistedStudSession>(STUD_SESSION_KEY);
  if (!v || typeof v !== 'object' || v.v !== 1) return null;
  if (typeof v.tableId !== 'string' || !v.tableId) return null;
  if (v.game !== 'threecard' && v.game !== 'letitride') return null;
  return v;
}

export function writeStudSession(session: PersistedStudSession | null): void {
  const s = storage();
  if (!s) return;
  try {
    if (!session) {
      s.removeItem(STUD_SESSION_KEY);
      notifySessionChange();
      return;
    }
    removeOtherSessions(s, STUD_SESSION_KEY);
    s.setItem(STUD_SESSION_KEY, JSON.stringify(session));
    notifySessionChange();
  } catch {
    /* quota / navigation privée : la sauvegarde est simplement ignorée */
  }
}

/** Session à restaurer au chargement (une seule partie active). */
export function readPersistedSession():
  | { tableId: string; kind: 'blackjack' | 'roulette' }
  | { machineId: string }
  | { cercleGame: 'caribbeanstud' | 'casinowar'; tableId: string }
  | { studGame: 'threecard' | 'letitride'; tableId: string }
  | { turf: true }
  | null {
  const table = readTableSession();
  if (table) return { tableId: table.tableId, kind: table.kind };
  const slot = readSlotSession();
  if (slot) return { machineId: slot.machineId };
  const cercle = readCercleSession();
  if (cercle) return { cercleGame: cercle.game, tableId: cercle.tableId };
  const stud = readStudSession();
  if (stud) return { studGame: stud.game, tableId: stud.tableId };
  const turf = readTurfSession();
  if (turf) return { turf: true };
  return null;
}

/** Utilitaire de test / « Jouer » : efface toutes les sauvegardes sans toucher au reste. */
export function clearPersistedSessions(): void {
  const s = storage();
  if (!s) return;
  try {
    for (const key of ALL_SESSION_KEYS) s.removeItem(key);
    notifySessionChange();
  } catch {
    /* ignoré */
  }
}
