import { create } from 'zustand';
import { browserStorage } from '../economy/walletPersistence';
import {
  applyChallengeEvent,
  dailyChallenge,
  dateKey,
  defaultChallengeState,
  isChallengeComplete,
  loadChallengeState,
  saveChallengeState,
  type ChallengeState,
} from './challenges';

interface ChallengeStoreState {
  state: ChallengeState;
  now: number;
  /** Vérifie le changement de jour (minuit) et met à jour l'horloge. */
  tick: () => void;
  /** Enregistre un événement de jeu pour le défi du jour. */
  record: (key: string, value?: number) => void;
  /** Réclame la récompense si le défi est terminé ; renvoie le montant (0 sinon). */
  claim: () => number;
}

const start = Date.now();

function persist(state: ChallengeState): void {
  saveChallengeState(browserStorage(), state);
}

export const useChallengesStore = create<ChallengeStoreState>((set, get) => ({
  state: loadChallengeState(browserStorage(), start),
  now: start,

  tick: () => {
    const at = Date.now();
    const current = get().state;
    if (current.day !== dateKey(at)) {
      const fresh = defaultChallengeState(at);
      persist(fresh);
      set({ state: fresh, now: at });
    } else {
      set({ now: at });
    }
  },

  record: (key, value = 1) => {
    const at = Date.now();
    const current = get().state;
    const next = applyChallengeEvent(current, at, key, value);
    if (next.day === current.day && next.progress === current.progress && next.claimed === current.claimed) return;
    persist(next);
    set({ state: next, now: at });
  },

  claim: () => {
    const at = Date.now();
    const current = get().state;
    if (current.day !== dateKey(at)) {
      const fresh = defaultChallengeState(at);
      persist(fresh);
      set({ state: fresh, now: at });
      return 0;
    }
    if (current.claimed || !isChallengeComplete(current, at)) return 0;
    const def = dailyChallenge(at);
    const next: ChallengeState = { ...current, claimed: true };
    persist(next);
    set({ state: next, now: at });
    return def.reward;
  },
}));
