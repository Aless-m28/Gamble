import type { StorageLike } from '../../economy/walletPersistence';
import { getTable } from '../../data/tables';
import { crapsAtRisk, emptyCrapsBets } from '../craps';
import type { TableGameKind, TableSessionState } from '../tableStore';

/**
 * Phase 42 — persistance de la partie de table en cours (poker, blackjack,
 * roulette, baccara, craps). Le snapshot n'est écrit que lorsqu'une mise ou
 * des jetons sont réellement engagés ; il ne contient aucune opération
 * d'argent : la reprise restaure l'état exact, l'abandon passe par les règles
 * de sortie habituelles (`leaveTable`), donc aucun crédit/débit n'est rejoué.
 */
export const TABLE_RESUME_KEY = 'royale-casino:v2:resume42-table';

export interface TableResumeSnapshot {
  version: 1;
  at: number;
  tableId: string;
  kind: TableGameKind;
  tableName: string;
  roomName: string;
  chip: number;
  cameraView: 'top' | 'seat';
  banner: TableSessionState['banner'];
  roundToken: number;
  // Poker
  pokerMode: TableSessionState['pokerMode'];
  pokerHand: TableSessionState['pokerHand'];
  pokerStacks: number[];
  pokerOut: boolean[];
  pokerButton: number;
  pokerHandNumber: number;
  pokerBuyInPaid: boolean;
  pokerSngDone: boolean;
  pokerSngResult: TableSessionState['pokerSngResult'];
  // Blackjack
  bjBet: number;
  bjLastBet: number;
  bjShoe: TableSessionState['bjShoe'];
  bjRound: TableSessionState['bjRound'];
  bjBusy: boolean;
  // Roulette
  roulettePhase: TableSessionState['roulettePhase'];
  rouletteBets: TableSessionState['rouletteBets'];
  rouletteLastBets: TableSessionState['rouletteLastBets'];
  rouletteMode: TableSessionState['rouletteMode'];
  rouletteResult: TableSessionState['rouletteResult'];
  rouletteHistory: number[];
  rouletteSpinToken: number;
  roulettePendingStake: number;
  // Baccara
  baBetting: TableSessionState['baBetting'];
  baLastBets: TableSessionState['baLastBets'];
  baShoe: TableSessionState['baShoe'];
  baPhase: TableSessionState['baPhase'];
  baRound: TableSessionState['baRound'];
  baPayouts: TableSessionState['baPayouts'];
  baDealToken: number;
  baPendingStake: number;
  baStep: number;
  baHistory: TableSessionState['baHistory'];
  baShoeSerial: number;
  // Craps
  crapsPhase: TableSessionState['crapsPhase'];
  crapsPoint: number | null;
  crapsBets: TableSessionState['crapsBets'];
  crapsRoll: TableSessionState['crapsRoll'];
  crapsRollToken: number;
  crapsHistory: TableSessionState['crapsHistory'];
}

const KINDS: readonly TableGameKind[] = ['roulette', 'blackjack', 'baccarat', 'poker', 'craps'];

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function removeKey(storage: StorageLike | null, key: string): void {
  if (!storage) return;
  const s = storage as StorageLike & { removeItem?: (k: string) => void };
  if (typeof s.removeItem === 'function') s.removeItem(key);
  else storage.setItem(key, '');
}

/** Vrai si l'état courant contient une manche/des jetons engagés à reprendre. */
export function tableNeedsResume(s: TableSessionState): boolean {
  if (!s.tableId || !s.kind) return false;
  if (s.kind === 'poker') {
    if (!s.pokerHand) return false;
    if (s.pokerHand.phase === 'betting') return true;
    // Sit & Go entre deux mains : l'inscription est toujours en jeu.
    return s.pokerMode === 'sng' && s.pokerBuyInPaid && !s.pokerSngDone;
  }
  if (s.kind === 'blackjack') return !!s.bjRound && s.bjRound.phase !== 'settled';
  if (s.kind === 'roulette') return s.roulettePhase === 'spinning' && !!s.rouletteResult;
  if (s.kind === 'baccarat') return s.baPhase === 'dealing' && !!s.baRound && !!s.baPayouts;
  if (s.kind === 'craps') {
    if (s.crapsPhase === 'rolling' && s.crapsRoll) return true;
    return crapsAtRisk(s.crapsBets) > 0;
  }
  return false;
}

export function tableSnapshotFromState(s: TableSessionState, now = Date.now()): TableResumeSnapshot | null {
  if (!tableNeedsResume(s) || !s.tableId || !s.kind) return null;
  return {
    version: 1,
    at: now,
    tableId: s.tableId,
    kind: s.kind,
    tableName: s.tableName,
    roomName: s.roomName,
    chip: s.chip,
    cameraView: s.cameraView,
    banner: s.banner,
    roundToken: s.roundToken,
    pokerMode: s.pokerMode,
    pokerHand: s.pokerHand,
    pokerStacks: [...s.pokerStacks],
    pokerOut: [...s.pokerOut],
    pokerButton: s.pokerButton,
    pokerHandNumber: s.pokerHandNumber,
    pokerBuyInPaid: s.pokerBuyInPaid,
    pokerSngDone: s.pokerSngDone,
    pokerSngResult: s.pokerSngResult,
    bjBet: s.bjBet,
    bjLastBet: s.bjLastBet,
    bjShoe: [...s.bjShoe],
    bjRound: s.bjRound,
    bjBusy: false,
    roulettePhase: s.roulettePhase,
    rouletteBets: s.rouletteBets.map((b) => ({ ...b, numbers: [...b.numbers] })),
    rouletteLastBets: s.rouletteLastBets.map((b) => ({ ...b, numbers: [...b.numbers] })),
    rouletteMode: s.rouletteMode,
    rouletteResult: s.rouletteResult,
    rouletteHistory: [...s.rouletteHistory],
    rouletteSpinToken: s.rouletteSpinToken,
    roulettePendingStake: s.roulettePendingStake,
    baBetting: { ...s.baBetting },
    baLastBets: { ...s.baLastBets },
    baShoe: [...s.baShoe],
    baPhase: s.baPhase,
    baRound: s.baRound,
    baPayouts: s.baPayouts,
    baDealToken: s.baDealToken,
    baPendingStake: s.baPendingStake,
    baStep: s.baStep,
    baHistory: s.baHistory.slice(0, 30),
    baShoeSerial: s.baShoeSerial,
    crapsPhase: s.crapsPhase,
    crapsPoint: s.crapsPoint,
    crapsBets: { ...s.crapsBets },
    crapsRoll: s.crapsRoll,
    crapsRollToken: s.crapsRollToken,
    crapsHistory: s.crapsHistory.slice(0, 16),
  };
}

/** Valide un snapshot relu du stockage (objet + table connue + type cohérent). */
export function sanitizeTableResume(raw: unknown): TableResumeSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  if (d.version !== 1) return null;
  if (typeof d.tableId !== 'string' || typeof d.kind !== 'string') return null;
  if (!(KINDS as readonly string[]).includes(d.kind)) return null;
  const def = getTable(d.tableId);
  if (!def || def.kind !== d.kind) return null;
  if (typeof d.roomName !== 'string' || typeof d.tableName !== 'string') return null;
  // Champs numériques critiques : bornés et finis.
  for (const key of ['chip', 'pokerButton', 'pokerHandNumber', 'bjBet', 'bjLastBet', 'roulettePendingStake', 'baPendingStake', 'baStep', 'baShoeSerial']) {
    if (typeof d[key] !== 'number' || !Number.isFinite(d[key] as number)) return null;
  }
  const rawOut = Array.isArray(d.pokerOut) ? (d.pokerOut as unknown[]).filter((x) => typeof x === 'boolean') : [];
  const rawStacks = Array.isArray(d.pokerStacks) ? (d.pokerStacks as unknown[]).filter((x): x is number => typeof x === 'number' && Number.isFinite(x)) : [];
  return {
    ...(d as unknown as TableResumeSnapshot),
    at: typeof d.at === 'number' && Number.isFinite(d.at) ? d.at : 0,
    cameraView: d.cameraView === 'seat' ? 'seat' : 'top',
    pokerStacks: rawStacks.length === 5 ? rawStacks : [0, 1000, 1000, 1000, 1000],
    pokerOut: rawOut.length === 5 ? rawOut : [false, false, false, false, false],
    rouletteBets: Array.isArray(d.rouletteBets) ? (d.rouletteBets as TableResumeSnapshot['rouletteBets']) : [],
    rouletteLastBets: Array.isArray(d.rouletteLastBets) ? (d.rouletteLastBets as TableResumeSnapshot['rouletteLastBets']) : [],
    rouletteHistory: Array.isArray(d.rouletteHistory) ? (d.rouletteHistory as number[]).filter((n) => typeof n === 'number') : [],
    baHistory: Array.isArray(d.baHistory) ? (d.baHistory as TableResumeSnapshot['baHistory']).slice(0, 30) : [],
    baBetting: d.baBetting && typeof d.baBetting === 'object' ? (d.baBetting as TableResumeSnapshot['baBetting']) : { player: 0, banker: 0, tie: 0 },
    baLastBets: d.baLastBets && typeof d.baLastBets === 'object' ? (d.baLastBets as TableResumeSnapshot['baLastBets']) : { player: 0, banker: 0, tie: 0 },
    crapsBets: d.crapsBets && typeof d.crapsBets === 'object' ? (d.crapsBets as TableResumeSnapshot['crapsBets']) : emptyCrapsBets(),
    crapsHistory: Array.isArray(d.crapsHistory) ? (d.crapsHistory as TableResumeSnapshot['crapsHistory']).slice(0, 16) : [],
  };
}

export function loadTableResume(storage: StorageLike | null = defaultStorage()): TableResumeSnapshot | null {
  try {
    const raw = storage?.getItem(TABLE_RESUME_KEY);
    if (!raw) return null;
    return sanitizeTableResume(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function saveTableResume(snapshot: TableResumeSnapshot, storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.setItem(TABLE_RESUME_KEY, JSON.stringify(snapshot));
  } catch {
    /* stockage indisponible : la partie continue sans reprise */
  }
}

export function clearTableResume(storage: StorageLike | null = defaultStorage()): void {
  try {
    removeKey(storage, TABLE_RESUME_KEY);
  } catch {
    /* stockage indisponible */
  }
}

/** Champs à réappliquer au store pour reprendre exactement la table. */
export function tableResumePatch(snap: TableResumeSnapshot): Partial<TableSessionState> {
  return {
    tableId: snap.tableId,
    kind: snap.kind,
    tableName: snap.tableName,
    roomName: snap.roomName,
    chip: snap.chip,
    cameraView: snap.cameraView,
    banner: snap.banner,
    roundToken: snap.roundToken,
    overlay: null,
    notice: null,
    pokerMode: snap.pokerMode,
    pokerHand: snap.pokerHand,
    pokerStacks: [...snap.pokerStacks],
    pokerOut: [...snap.pokerOut],
    pokerButton: snap.pokerButton,
    pokerHandNumber: snap.pokerHandNumber,
    pokerBuyInPaid: snap.pokerBuyInPaid,
    pokerSngDone: snap.pokerSngDone,
    pokerSngResult: snap.pokerSngResult,
    bjBet: snap.bjBet,
    bjLastBet: snap.bjLastBet,
    bjShoe: [...snap.bjShoe],
    bjRound: snap.bjRound,
    bjBusy: false,
    roulettePhase: snap.roulettePhase,
    rouletteBets: snap.rouletteBets,
    rouletteLastBets: snap.rouletteLastBets,
    rouletteMode: snap.rouletteMode,
    rouletteResult: snap.rouletteResult,
    rouletteHistory: [...snap.rouletteHistory],
    rouletteSpinToken: snap.rouletteSpinToken,
    roulettePendingStake: snap.roulettePendingStake,
    baBetting: { ...snap.baBetting },
    baLastBets: { ...snap.baLastBets },
    baShoe: [...snap.baShoe],
    baPhase: snap.baPhase,
    baRound: snap.baRound,
    baPayouts: snap.baPayouts,
    baDealToken: snap.baDealToken,
    baPendingStake: snap.baPendingStake,
    baStep: snap.baStep,
    baHistory: snap.baHistory,
    baShoeSerial: snap.baShoeSerial,
    crapsPhase: snap.crapsPhase,
    crapsPoint: snap.crapsPoint,
    crapsBets: { ...snap.crapsBets },
    crapsRoll: snap.crapsRoll,
    crapsRollToken: snap.crapsRollToken,
    crapsHistory: snap.crapsHistory,
  };
}

/** Description lisible pour la modale de reprise. */
export function describeTableResume(snap: TableResumeSnapshot): { title: string; detail: string } {
  return {
    title: `Table · ${snap.tableName}`,
    detail: `${snap.roomName} — ${snap.kind}${snap.kind === 'poker' ? (snap.pokerMode === 'sng' ? ' · Sit & Go' : ' · Cash game') : ''}`,
  };
}
