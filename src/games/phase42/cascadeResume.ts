import { bank, bankCredit } from '../../economy/bank';
import type { StorageLike } from '../../economy/walletPersistence';
import { useSessionStore } from '../../economy/session';
import { useCareerStore } from '../phase20/careerStore';
import { useChallengesStore } from '../challengeStore';
import { useProfile } from '../../progression/profileStore';
import { useCasinoLifeStore } from '../phase19/casinoLifeStore';
import { HALL_JACKPOT_MACHINE } from '../phase19/casinoLife';
import { useEvents41Store } from '../phase41/events41Store';
import { usePersonalJackpot } from '../personalJackpot';
import type { CascadeGrid, CascadeSpinResult } from '../cascade/cascadeSlot';
import type { SpinOutcome } from '../../slots/resolveSpin';

/**
 * Phase 42 — reprise après rechargement.
 *
 * Règle d'argent stricte :
 * - Cascades : la mise est débitée par `bankStake` au début du tour de base, le
 *   résultat est résolu immédiatement et le snapshot est écrit AVANT toute
 *   animation. `pendingWin` contient tout l'argent déjà gagné (tour de base +
 *   tours gratuits résolus) mais pas encore crédité. Le crédit final
 *   (`bankCredit`) et l'effacement du snapshot se font dans le même bloc
 *   synchrone, une seule fois (`commitCascade` / `abandonCascade` effacent
 *   d'abord le snapshot puis créditent).
 * - Machines à sous standards : le résultat du tour est tiré et la mise
 *   débitée dans `slotStore.spin()`. Le snapshot est écrit juste après le
 *   débit, puis effacé par `settlePendingSlotSpin()` au chargement du module
 *   (ou par `notifyReelStopped()` en fin d'animation). Un tour déjà réglé au
 *   chargement a un snapshot effacé : il ne peut pas être crédité deux fois.
 */

export const CASCADE_RESUME_KEY = 'royale-casino:v2:resume42-cascade';
export const SLOT_RESUME_KEY = 'royale-casino:v2:resume42-slot';

export interface CascadeSessionStats {
  spins: number;
  freeSpins: number;
  won: number;
  staked: number;
  bonus: number;
}

export interface CascadeResumeSnapshot {
  version: 1;
  phase: 'base' | 'free';
  bet: number;
  baseResult: CascadeSpinResult;
  /** Tour gratuit résolu dont l'animation et la comptabilisation UI restent à finir. */
  currentFreeResult: CascadeSpinResult | null;
  freeLeft: number;
  freeTotal: number;
  /** Gains déjà acquis (tour de base + tours gratuits résolus), non encore crédités. */
  pendingWin: number;
  sessionStats: CascadeSessionStats;
  freeCount: number;
  bonusTriggered: boolean;
  stepText?: string;
}

export interface CascadeResumeOffer {
  kind: 'cascade';
  phase: 'base' | 'free';
  bet: number;
  freeLeft: number;
  pendingWin: number;
  title: string;
  detail: string;
  snapshot: CascadeResumeSnapshot;
}

export interface CascadeSettlement {
  credited: number;
  stats: CascadeSessionStats;
  freeCount: number;
  bonusTriggered: boolean;
  bet: number;
}

export interface SlotResumeSnapshot {
  version: 1;
  outcome: SpinOutcome;
  machineName: string;
}

export interface SlotResumeOffer {
  kind: 'slot';
  machineId: string;
  machineName: string;
  win: number;
  bet: number;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function readRaw(key: string, storage: StorageLike | null): string | null {
  try {
    const raw = storage?.getItem(key);
    return raw && raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

function writeRaw(key: string, value: string, storage: StorageLike | null): void {
  try {
    storage?.setItem(key, value);
  } catch {
    /* stockage indisponible ou plein */
  }
}

function clearRaw(key: string, storage: StorageLike | null): void {
  try {
    if (storage && typeof (storage as { removeItem?: (k: string) => void }).removeItem === 'function') {
      (storage as unknown as Storage).removeItem(key);
    } else {
      storage?.setItem(key, '');
    }
  } catch {
    /* stockage indisponible */
  }
}

function notifyResumeChanged(): void {
  if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
    window.dispatchEvent(new CustomEvent('royale-resume-changed'));
  }
}

// ============================================================ CASCADES — assainissement

function num(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function int(value: unknown, fallback = 0): number {
  return Math.max(0, Math.round(num(value, fallback)));
}

function cleanStats(raw: unknown): CascadeSessionStats {
  const d = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    spins: int(d.spins),
    freeSpins: int(d.freeSpins),
    won: Math.max(0, num(d.won)),
    staked: Math.max(0, num(d.staked)),
    bonus: int(d.bonus),
  };
}

function isSpinResult(raw: unknown): raw is CascadeSpinResult {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.grid) || !Array.isArray(r.steps)) return false;
  if (!Number.isFinite(r.totalWin) || !Number.isFinite(r.bet)) return false;
  if (!Number.isFinite(r.freeSpinsAwarded)) return false;
  if (!Array.isArray(r.grid) || (r.grid as unknown[]).length === 0) return false;
  // Chaque colonne doit être une grille de symboles (tableau non vide).
  for (const col of r.grid as unknown[]) if (!Array.isArray(col) || col.length === 0) return false;
  return true;
}

function sanitizeCascadeSnapshot(raw: unknown): CascadeResumeSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  if (d.version !== 1) return null;
  if (d.phase !== 'base' && d.phase !== 'free') return null;
  if (!isSpinResult(d.baseResult)) return null;
  const bet = Math.max(1, Math.round(num(d.bet, d.baseResult.bet)));
  const base = d.baseResult;
  const freeTotal = int(d.freeTotal);
  const freeLeft = int(d.freeLeft);
  const currentFreeResult = isSpinResult(d.currentFreeResult) ? d.currentFreeResult : null;
  const pendingWin = Math.max(0, num(d.pendingWin, base.totalWin));
  return {
    version: 1,
    phase: d.phase,
    bet,
    baseResult: base,
    currentFreeResult,
    freeLeft: Math.min(freeLeft, Math.max(freeLeft, freeTotal) + 10),
    freeTotal,
    pendingWin,
    sessionStats: cleanStats(d.sessionStats),
    freeCount: int(d.freeCount),
    bonusTriggered: d.bonusTriggered === true,
    stepText: typeof d.stepText === 'string' ? d.stepText : undefined,
  };
}

// ============================================================ CASCADES — machine pure

function snapshotFrom(baseResult: CascadeSpinResult, bet: number, stats: CascadeSessionStats): CascadeResumeSnapshot {
  return {
    version: 1,
    phase: 'base',
    bet,
    baseResult,
    currentFreeResult: null,
    freeLeft: 0,
    freeTotal: 0,
    pendingWin: Math.max(0, baseResult.totalWin),
    sessionStats: {
      ...stats,
      spins: stats.spins + 1,
      staked: stats.staked + bet,
      bonus: stats.bonus + (baseResult.freeSpinsAwarded > 0 ? 1 : 0),
    },
    freeCount: 0,
    bonusTriggered: baseResult.freeSpinsAwarded > 0,
  };
}

function saveCascadeSnapshot(snapshot: CascadeResumeSnapshot, storage: StorageLike | null): void {
  writeRaw(CASCADE_RESUME_KEY, JSON.stringify(snapshot), storage);
  notifyResumeChanged();
}

/**
 * Début d'un tour de base : la mise vient d'être débitée, le résultat est
 * résolu. Le snapshot est écrit immédiatement (avant toute animation).
 */
export function beginBaseSpin(
  bet: number,
  result: CascadeSpinResult,
  stats: CascadeSessionStats,
  storage: StorageLike | null = defaultStorage(),
): CascadeResumeSnapshot {
  const snap = snapshotFrom(result, bet, stats);
  saveCascadeSnapshot(snap, storage);
  return snap;
}

/** Le tour de base est animé : on passe aux tours gratuits s'il y en a. */
export function enterFreePhase(
  snapshot: CascadeResumeSnapshot,
  storage: StorageLike | null = defaultStorage(),
): CascadeResumeSnapshot {
  if (snapshot.phase === 'free' || snapshot.baseResult.freeSpinsAwarded <= 0) return snapshot;
  const next: CascadeResumeSnapshot = {
    ...snapshot,
    phase: 'free',
    freeLeft: snapshot.baseResult.freeSpinsAwarded,
    freeTotal: snapshot.baseResult.freeSpinsAwarded,
    bonusTriggered: true,
  };
  saveCascadeSnapshot(next, storage);
  return next;
}

/**
 * Résout un tour gratuit : consomme un tour restant, ajoute son gain à
 * `pendingWin`, applique un éventuel re-déclenchement et écrit le snapshot
 * AVANT d'animer le résultat. Un refresh pendant l'animation retrouve donc
 * exactement ce résultat gagné, sans le rejouer ni le compter deux fois.
 */
export function beginFreeSpin(
  snapshot: CascadeResumeSnapshot,
  result: CascadeSpinResult,
  storage: StorageLike | null = defaultStorage(),
): CascadeResumeSnapshot {
  const retrigger = Math.max(0, result.freeSpinsAwarded);
  const next: CascadeResumeSnapshot = {
    ...snapshot,
    phase: 'free',
    currentFreeResult: result,
    freeLeft: Math.max(0, snapshot.freeLeft - 1) + retrigger,
    freeTotal: snapshot.freeTotal + retrigger,
    pendingWin: snapshot.pendingWin + Math.max(0, result.totalWin),
    sessionStats: {
      ...snapshot.sessionStats,
      freeSpins: snapshot.sessionStats.freeSpins + 1,
    },
    freeCount: snapshot.freeCount + 1,
  };
  saveCascadeSnapshot(next, storage);
  return next;
}

/** Animation du tour gratuit courant terminée : il reste acquis dans `pendingWin`. */
export function completeFreeSpinAnimation(
  snapshot: CascadeResumeSnapshot,
  storage: StorageLike | null = defaultStorage(),
): CascadeResumeSnapshot {
  if (!snapshot.currentFreeResult) return snapshot;
  const next: CascadeResumeSnapshot = { ...snapshot, currentFreeResult: null };
  saveCascadeSnapshot(next, storage);
  return next;
}

// ============================================================ CASCADES — persistance / règlement

export function peekCascadeResume(storage: StorageLike | null = defaultStorage()): CascadeResumeOffer | null {
  const raw = readRaw(CASCADE_RESUME_KEY, storage);
  if (!raw) return null;
  try {
    const snapshot = sanitizeCascadeSnapshot(JSON.parse(raw));
    if (!snapshot) return null;
    const free = snapshot.freeLeft;
    return {
      kind: 'cascade',
      phase: snapshot.phase,
      bet: snapshot.bet,
      freeLeft: free,
      pendingWin: snapshot.pendingWin,
      title: snapshot.phase === 'free' ? 'Tours gratuits Cascades en cours' : 'Tour Cascades en cours',
      detail:
        snapshot.phase === 'free'
          ? `${free} tour${free > 1 ? 's' : ''} gratuit${free > 1 ? 's' : ''} restant${free > 1 ? 's' : ''} · ${Math.round(snapshot.pendingWin)} RC en attente`
          : `Mise de ${snapshot.bet} RC déjà débitée · ${Math.round(snapshot.pendingWin)} RC en attente`,
      snapshot,
    };
  } catch {
    return null;
  }
}

/**
 * Prépare la reprise : l'overlay Cascades, dès son montage, détecte le snapshot
 * via `peekCascadeResume()` et poursuit automatiquement. Renvoie true s'il y a
 * quelque chose à reprendre.
 */
export function resumeCascade(): boolean {
  return peekCascadeResume() !== null;
}

function recordCascadeStatsOnce(snapshot: CascadeResumeSnapshot, win: number): void {
  useCareerStore.getState().recordCascade({
    bet: snapshot.bet,
    win,
    freeSpins: snapshot.freeCount,
    bonusTriggered: snapshot.bonusTriggered,
  });
  useChallengesStore.getState().record('cascade-play', 1);
  useProfile.getState().refreshAchievements();
}

/**
 * Règle le snapshot courant : efface D'ABORD le snapshot (idempotence : un
 * second appel ne trouve plus rien), puis crédite `pendingWin` exactement une
 * fois et enregistre les statistiques de carrière/défi/succès une seule fois.
 */
function settleCascadeCurrent(storage: StorageLike | null): CascadeSettlement | null {
  const offer = peekCascadeResume(storage);
  if (!offer) return null;
  const snap = offer.snapshot;
  clearRaw(CASCADE_RESUME_KEY, storage);
  notifyResumeChanged();
  const credited = Math.max(0, Math.round(snap.pendingWin));
  if (credited > 0) bankCredit(credited, 'Cascades · gain', 'bonus');
  recordCascadeStatsOnce(snap, credited);
  const stats: CascadeSessionStats = { ...snap.sessionStats, won: snap.sessionStats.won + credited };
  return { credited, stats, freeCount: snap.freeCount, bonusTriggered: snap.bonusTriggered, bet: snap.bet };
}

/** Fin normale : tous les tours gratuits restants ont été joués. */
export function commitCascade(storage: StorageLike | null = defaultStorage()): CascadeSettlement | null {
  return settleCascadeCurrent(storage);
}

/**
 * Abandon : crédite l'argent déjà gagné (`pendingWin` inclut le tour de base
 * et chaque tour gratuit déjà résolu) sans jouer les tours gratuits restants.
 * Ne vole jamais un gain déjà acquis et ne crédite jamais deux fois.
 */
export function abandonCascade(storage: StorageLike | null = defaultStorage()): { credited: number } {
  const res = settleCascadeCurrent(storage);
  return { credited: res?.credited ?? 0 };
}

export function clearCascadeResume(storage: StorageLike | null = defaultStorage()): void {
  clearRaw(CASCADE_RESUME_KEY, storage);
  notifyResumeChanged();
}

/** Pour les tests : remplace le snapshot stocké (sans toucher au solde). */
export function writeCascadeResumeForTests(
  snapshot: CascadeResumeSnapshot,
  storage: StorageLike | null = defaultStorage(),
): void {
  saveCascadeSnapshot(snapshot, storage);
}

// ============================================================ MACHINES À SOUS — tour en attente

export function saveSlotResume(
  outcome: SpinOutcome,
  machineName: string,
  storage: StorageLike | null = defaultStorage(),
): void {
  const snapshot: SlotResumeSnapshot = { version: 1, outcome, machineName };
  writeRaw(SLOT_RESUME_KEY, JSON.stringify(snapshot), storage);
  notifyResumeChanged();
}

function sanitizeSlotSnapshot(raw: unknown): SlotResumeSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  if (d.version !== 1) return null;
  const outcome = d.outcome as Record<string, unknown> | undefined;
  if (!outcome || typeof outcome !== 'object') return null;
  if (typeof outcome.machineId !== 'string' || !Array.isArray(outcome.grid) || !Array.isArray(outcome.lineWins)) return null;
  if (!Number.isFinite(outcome.totalWin) || !Number.isFinite(outcome.bet)) return null;
  return {
    version: 1,
    outcome: outcome as unknown as SpinOutcome,
    machineName: typeof d.machineName === 'string' ? d.machineName : 'Machine à sous',
  };
}

export function peekSlotResume(storage: StorageLike | null = defaultStorage()): SlotResumeOffer | null {
  const raw = readRaw(SLOT_RESUME_KEY, storage);
  if (!raw) return null;
  try {
    const snap = sanitizeSlotSnapshot(JSON.parse(raw));
    if (!snap) return null;
    return {
      kind: 'slot',
      machineId: snap.outcome.machineId,
      machineName: snap.machineName,
      win: Math.max(0, Math.round(snap.outcome.totalWin)),
      bet: Math.max(0, Math.round(snap.outcome.bet)),
    };
  } catch {
    return null;
  }
}

/**
 * Règle un tour de machine dont la mise a été débitée avant un rechargement.
 * Efface d'abord le snapshot (idempotent), puis crédite le gain avec
 * `bank().applySpinSettle` et applique les mêmes mises à jour qu'un tour
 * normal (carrière, événement, jackpot personnel, jackpot du hall).
 */
export function settlePendingSlotSpin(
  storage: StorageLike | null = defaultStorage(),
): { machineName: string; win: number; outcome: SpinOutcome } | null {
  const raw = readRaw(SLOT_RESUME_KEY, storage);
  if (!raw) return null;
  let snap: SlotResumeSnapshot | null = null;
  try {
    snap = sanitizeSlotSnapshot(JSON.parse(raw));
  } catch {
    snap = null;
  }
  clearRaw(SLOT_RESUME_KEY, storage);
  notifyResumeChanged();
  if (!snap) return null;
  const { outcome, machineName } = snap;
  bank().applySpinSettle(outcome, machineName);
  let hallBonus = 0;
  if (outcome.jackpotHit && outcome.machineId === HALL_JACKPOT_MACHINE) {
    hallBonus = useCasinoLifeStore.getState().hitHallJackpot();
    if (hallBonus > 0) {
      bank().creditChips(hallBonus, 'Jackpot progressif du hall', 'bonus');
      useSessionStore.getState().record(0, hallBonus);
    }
  }
  useCareerStore.getState().recordSlots({
    win: outcome.totalWin + hallBonus,
    bet: outcome.bet,
    jackpot: outcome.jackpotHit || hallBonus > 0,
  });
  useEvents41Store.getState().recordActivity('spin', 1);
  usePersonalJackpot.getState().registerSpin(outcome.bet);
  return { machineName, win: outcome.totalWin + hallBonus, outcome };
}

/**
 * Abandon d'un tour de machine en attente : la mise est déjà débitée et le
 * résultat déjà tiré, donc on crédite le gain dû (jamais volé) exactement une
 * fois, puis on efface le snapshot.
 */
export function abandonSlotResume(storage: StorageLike | null = defaultStorage()): { win: number } {
  const res = settlePendingSlotSpin(storage);
  return { win: res?.win ?? 0 };
}

export function clearSlotResume(storage: StorageLike | null = defaultStorage()): void {
  clearRaw(SLOT_RESUME_KEY, storage);
  notifyResumeChanged();
}

export type { CascadeGrid };
