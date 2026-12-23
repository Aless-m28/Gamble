import { useProfile } from '../../progression/profileStore';
import { setCareerSnapshot } from '../phase20/careerSnapshot';

/**
 * Phase 48 — compteurs carrière du Stud (quinte flush royale au Let It Ride,
 * paire de 10 ou moins gagnante au Three Card Poker). Stockés à part pour ne pas
 * toucher aux métriques des jeux existants ; ils alimentent l'instantané carrière
 * lu par le moteur de succès, puis refreshAchievements débloque et notifie.
 */
export interface StudCareerCounters {
  royalFlushes: number;
  lowPairWins: number;
}

const KEY = 'royale-casino:v2:stud';

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function readInt(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

function load(): StudCareerCounters {
  try {
    const raw = storage()?.getItem(KEY);
    if (!raw) return { royalFlushes: 0, lowPairWins: 0 };
    const d = JSON.parse(raw) as Record<string, unknown>;
    return { royalFlushes: readInt(d.royalFlushes), lowPairWins: readInt(d.lowPairWins) };
  } catch {
    return { royalFlushes: 0, lowPairWins: 0 };
  }
}

let counters: StudCareerCounters = load();
setCareerSnapshot({ studRoyalFlushes: counters.royalFlushes, studLowPairWins: counters.lowPairWins });

export function getStudCounters(): StudCareerCounters {
  return { ...counters };
}

export function resetStudCounters(): void {
  counters = { royalFlushes: 0, lowPairWins: 0 };
  try {
    storage()?.removeItem(KEY);
  } catch {
    /* stockage indisponible */
  }
  setCareerSnapshot({ studRoyalFlushes: 0, studLowPairWins: 0 });
}

export function recordStudHand(info: {
  game: 'threecard' | 'letitride';
  won: boolean;
  staked: number;
  net: number;
  royalFlush?: boolean;
  lowPairWin?: boolean;
}): void {
  let changed = false;
  if (info.royalFlush) {
    counters = { ...counters, royalFlushes: counters.royalFlushes + 1 };
    changed = true;
  }
  if (info.lowPairWin) {
    counters = { ...counters, lowPairWins: counters.lowPairWins + 1 };
    changed = true;
  }
  if (!changed) return;
  try {
    storage()?.setItem(KEY, JSON.stringify(counters));
  } catch {
    /* stockage indisponible */
  }
  setCareerSnapshot({ studRoyalFlushes: counters.royalFlushes, studLowPairWins: counters.lowPairWins });
  useProfile.getState().refreshAchievements();
}
