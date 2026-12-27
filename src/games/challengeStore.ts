import { create } from 'zustand';
import { browserStorage, type StorageLike } from '../economy/walletPersistence';
import {
  CHALLENGE_POOL,
  applyChallengeEvent,
  dailyChallenge,
  dateKey,
  defaultChallengeState,
  isChallengeComplete,
  loadChallengeState,
  saveChallengeState,
  type ChallengeState,
} from './challenges';

/** Phase 39 — clé de la variante de défi (relance achetée à la boutique). */
export const CHALLENGE_VARIANT_STORAGE_KEY = 'royale-casino:v2:challenge-variant';

interface ChallengeStoreState {
  state: ChallengeState;
  now: number;
  /** Variante du défi du jour (0 = défi historique ; +1 par relance boutique). */
  variant: number;
  /** Vérifie le changement de jour (minuit) et met à jour l'horloge. */
  tick: () => void;
  /** Enregistre un événement de jeu pour le défi du jour. */
  record: (key: string, value?: number) => void;
  /** Réclame la récompense si le défi est terminé ; renvoie le montant (0 sinon). */
  claim: () => number;
  /** Relance le défi du jour : autre défi du pool, progression remise à zéro. */
  reroll: () => boolean;
}

const start = Date.now();

function persist(state: ChallengeState): void {
  saveChallengeState(browserStorage(), state);
}

/** Relance du jour : `{ day, variant }`. La relance ne vaut que pour le jour où elle a été achetée. */
function loadVariant(at: number, storage: StorageLike | null = browserStorage()): number {
  if (!storage) return 0;
  try {
    const raw = storage.getItem(CHALLENGE_VARIANT_STORAGE_KEY);
    if (!raw) return 0;
    const today = dateKey(at);
    if (raw.trim().startsWith('{')) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const v = Number(parsed.variant);
      if (parsed.day !== today) return 0;
      return Number.isFinite(v) ? Math.max(0, Math.trunc(v)) : 0;
    }
    // Ancien format (nombre seul) : on le garde pour aujourd'hui, il expire au changement de jour.
    const n = Number(raw);
    return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
  } catch {
    return 0;
  }
}

function persistVariant(variant: number, at: number = Date.now()): void {
  const storage = browserStorage();
  if (!storage) return;
  try {
    storage.setItem(CHALLENGE_VARIANT_STORAGE_KEY, JSON.stringify({ day: dateKey(at), variant }));
  } catch {
    // stockage indisponible : la variante reste en mémoire
  }
}

const initialVariant = loadVariant(start);

export const useChallengesStore = create<ChallengeStoreState>((set, get) => ({
  state: loadChallengeState(browserStorage(), start, initialVariant),
  now: start,
  variant: initialVariant,

  tick: () => {
    const at = Date.now();
    const current = get().state;
    if (current.day !== dateKey(at)) {
      const fresh = defaultChallengeState(at);
      persist(fresh);
      // Nouveau jour = défi historique du jour : la relance de la veille ne s'applique pas.
      persistVariant(0, at);
      set({ state: fresh, variant: 0, now: at });
    } else {
      set({ now: at });
    }
  },

  record: (key, value = 1) => {
    const at = Date.now();
    const current = get().state;
    const sameDay = current.day === dateKey(at);
    const variant = sameDay ? get().variant : 0;
    const next = applyChallengeEvent(current, at, key, value, variant);
    if (next.day === current.day && next.progress === current.progress && next.claimed === current.claimed) return;
    persist(next);
    if (!sameDay) persistVariant(0, at);
    set({ state: next, variant, now: at });
  },

  claim: () => {
    const at = Date.now();
    const current = get().state;
    if (current.day !== dateKey(at)) {
      const fresh = defaultChallengeState(at);
      persist(fresh);
      persistVariant(0, at);
      set({ state: fresh, variant: 0, now: at });
      return 0;
    }
    const variant = get().variant;
    if (current.claimed || !isChallengeComplete(current, at, variant)) return 0;
    const def = dailyChallenge(at, variant);
    const next: ChallengeState = { ...current, claimed: true };
    persist(next);
    set({ state: next, now: at });
    return def.reward;
  },

  reroll: () => {
    const at = Date.now();
    const variant = (get().variant + 1) % CHALLENGE_POOL.length;
    const fresh = defaultChallengeState(at);
    persistVariant(variant, at);
    persist(fresh);
    set({ state: fresh, variant, now: at });
    return true;
  },
}));
