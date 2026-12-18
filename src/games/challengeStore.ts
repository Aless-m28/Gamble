import { create } from 'zustand';
import {
  addChallengeProgress,
  dailyChallenge,
  dayNumber,
  type ChallengeMetric,
} from './challenges';

/**
 * État des défis quotidiens, sauvegardé dans localStorage.
 * Clé dédiée et rétrocompatible : un état absent ou illisible repart sur le défi du jour à 0.
 */
export const CHALLENGES_STORAGE_KEY = 'royale-casino:v2:challenges';

export interface ChallengesState {
  /** Jour civil local (dayNumber) auquel se rapporte l'état. */
  day: number;
  /** Identifiant du défi du jour. */
  id: string;
  progress: number;
  claimed: boolean;
  /** Horodatage du dernier rafraîchissement (ms). */
  now: number;
  tick: (at?: number) => void;
  record: (metric: ChallengeMetric, value?: number) => void;
  claim: (id: string, day: number) => boolean;
  reset: () => void;
}

interface Persisted {
  day: number;
  id: string;
  progress: number;
  claimed: boolean;
}

function fresh(at: number): Persisted {
  const def = dailyChallenge(at);
  return { day: dayNumber(at), id: def.id, progress: 0, claimed: false };
}

function sanitize(value: unknown, at: number): Persisted {
  const base = fresh(at);
  if (!value || typeof value !== 'object') return base;
  const v = value as Partial<Persisted>;
  if (v.day !== base.day || v.id !== base.id) return base;
  return {
    day: base.day,
    id: base.id,
    progress: typeof v.progress === 'number' && Number.isFinite(v.progress) ? Math.max(0, Math.floor(v.progress)) : 0,
    claimed: v.claimed === true,
  };
}

function load(at: number): Persisted {
  try {
    const raw = localStorage.getItem(CHALLENGES_STORAGE_KEY);
    if (!raw) return fresh(at);
    return sanitize(JSON.parse(raw), at);
  } catch {
    return fresh(at);
  }
}

function save(state: Persisted): void {
  try {
    localStorage.setItem(CHALLENGES_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // stockage indisponible : l'état reste en mémoire
  }
}

const start = Date.now();
const initial = load(start);

export const useChallengesStore = create<ChallengesState>((set, get) => ({
  ...initial,
  now: start,
  tick: (at = Date.now()) => {
    const def = dailyChallenge(at);
    const day = dayNumber(at);
    const cur = get();
    if (cur.day === day && cur.id === def.id) {
      if (cur.now !== at) set({ now: at });
      return;
    }
    const next = fresh(at);
    save(next);
    set({ ...next, now: at });
  },
  record: (metric, value = 1) => {
    const at = Date.now();
    const def = dailyChallenge(at);
    const day = dayNumber(at);
    const cur = get();
    if (cur.day !== day || cur.id !== def.id) {
      const reset = fresh(at);
      save(reset);
      set({ ...reset, now: at });
    }
    const state = get();
    if (state.claimed) return;
    const progress = addChallengeProgress(def, state.progress, metric, value);
    if (progress === state.progress) return;
    const next = { day: state.day, id: state.id, progress, claimed: state.claimed };
    save(next);
    set({ progress, now: at });
  },
  claim: (id, day) => {
    const cur = get();
    const def = dailyChallenge(cur.now);
    if (cur.day !== day || cur.id !== id || cur.id !== def.id || cur.claimed) return false;
    const progress = Math.max(0, Math.min(def.target, cur.progress));
    if (progress < def.target) return false;
    save({ day: cur.day, id: cur.id, progress, claimed: true });
    set({ claimed: true });
    return true;
  },
  reset: () => {
    const at = Date.now();
    const next = fresh(at);
    save(next);
    set({ ...next, now: at });
  },
}));
