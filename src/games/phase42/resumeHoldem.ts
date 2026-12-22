import type { StorageLike } from '../../economy/walletPersistence';
import type { PokerHand } from '../poker';
import type { HoldemState } from '../phase19/holdemStore';

/**
 * Phase 42 — persistance de la session Hold'em 6-max (Salle des Cartes,
 * Phase 19). L'achat de session est débité au démarrage ; une main en cours
 * ou une session active (même entre deux mains) est donc proposée à la reprise.
 * L'abandon passe par `leave()` qui encaisse les jetons restants selon la
 * règle existante, sans double crédit.
 */
export const HOLDEM_RESUME_KEY = 'royale-casino:v2:resume42-holdem';

export interface HoldemResumeSnapshot {
  version: 1;
  at: number;
  handNumber: number;
  button: number;
  stacks: number[];
  out: boolean[];
  hand: PokerHand;
  banner: HoldemState['banner'];
  notice: string | null;
  exhibition: boolean;
}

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

export function holdemSnapshotFromState(s: HoldemState, now = Date.now()): HoldemResumeSnapshot | null {
  if (!s.active || s.finished || !s.hand) return null;
  if (s.hand.phase !== 'betting' && s.hand.phase !== 'complete') return null;
  return {
    version: 1,
    at: now,
    handNumber: s.handNumber,
    button: s.button,
    stacks: [...s.stacks],
    out: [...s.out],
    hand: s.hand,
    banner: s.banner,
    notice: s.notice,
    exhibition: s.exhibition,
  };
}

export function sanitizeHoldemResume(raw: unknown): HoldemResumeSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  if (d.version !== 1) return null;
  if (typeof d.handNumber !== 'number' || typeof d.button !== 'number') return null;
  if (!Array.isArray(d.stacks) || d.stacks.length !== 6) return null;
  if (!Array.isArray(d.out) || d.out.length !== 6) return null;
  const hand = d.hand as Partial<PokerHand> | null | undefined;
  if (!hand || !Array.isArray(hand.players) || hand.players.length !== 6) return null;
  if (hand.phase !== 'betting' && hand.phase !== 'complete') return null;
  return {
    version: 1,
    at: typeof d.at === 'number' && Number.isFinite(d.at) ? d.at : 0,
    handNumber: Math.max(1, Math.round(d.handNumber)),
    button: Math.max(0, Math.min(5, Math.round(d.button))),
    stacks: (d.stacks as unknown[]).map((n) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0)),
    out: (d.out as unknown[]).map((b) => !!b),
    hand: hand as PokerHand,
    banner: (d.banner as HoldemResumeSnapshot['banner']) ?? null,
    notice: typeof d.notice === 'string' ? d.notice : null,
    exhibition: !!d.exhibition,
  };
}

export function loadHoldemResume(storage: StorageLike | null = defaultStorage()): HoldemResumeSnapshot | null {
  try {
    const raw = storage?.getItem(HOLDEM_RESUME_KEY);
    if (!raw) return null;
    return sanitizeHoldemResume(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function saveHoldemResume(snapshot: HoldemResumeSnapshot, storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.setItem(HOLDEM_RESUME_KEY, JSON.stringify(snapshot));
  } catch {
    /* stockage indisponible */
  }
}

export function clearHoldemResume(storage: StorageLike | null = defaultStorage()): void {
  try {
    removeKey(storage, HOLDEM_RESUME_KEY);
  } catch {
    /* stockage indisponible */
  }
}

export function describeHoldemResume(snap: HoldemResumeSnapshot): { title: string; detail: string } {
  const chips = snap.stacks[0] ?? 0;
  return {
    title: 'Hold’em 6-max · session en cours',
    detail: `Main #${snap.handNumber} — ${chips} jetons devant vous${snap.exhibition ? ' · Soir d’exhibition' : ''}`,
  };
}
