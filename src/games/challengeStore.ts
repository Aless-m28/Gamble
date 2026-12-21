import { create } from 'zustand';
import { browserStorage } from '../economy/walletPersistence';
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

function loadVariant(): number {
  const storage = browserStorage();
  if (!storage) return 0;
  try {
    const raw = storage.getItem(CHALLENGE_VARIANT_STORAGE_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
  } catch {
    return 0;
  }
}

function persistVariant(variant: number): void {
  const storage = browserStorage();
  if (!storage) return;
  try {
    storage.setItem(CHALLENGE_VARIANT_STORAGE_KEY, String(variant));
  } catch {
    // stockage indisponible : la variante reste en mémoire
  }
}

const initialVariant = loadVariant();

export const useChallengesStore = create<ChallengeStoreState>((set, get) => ({
  state: loadChallengeState(browserStorage(), start, initialVariant),
  now: start,
  variant: initialVariant,

  tick: () => {
    const at = Date.now();
    const current = get().state;
    const variant = get().variant;
    if (current.day !== dateKey(at)) {
      const fresh = defaultChallengeState(at);
      persist(fresh);
      set({ state: fresh, now: at });
    } else {
      set({ now: at });
    }
    void variant;
  },

  record: (key, value = 1) => {
    const at = Date.now();
    const current = get().state;
    const variant = get().variant;
    const next = applyChallengeEvent(current, at, key, value, variant);
    if (next.day === current.day && next.progress === current.progress && next.claimed === current.claimed) return;
    persist(next);
    set({ state: next, now: at });
  },

  claim: () => {
    const at = Date.now();
    const current = get().state;
    const variant = get().variant;
    if (current.day !== dateKey(at)) {
      const fresh = defaultChallengeState(at);
      persist(fresh);
      set({ state: fresh, now: at });
      return 0;
    }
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
    persistVariant(variant);
    persist(fresh);
    set({ state: fresh, variant, now: at });
    return true;
  },
}));
