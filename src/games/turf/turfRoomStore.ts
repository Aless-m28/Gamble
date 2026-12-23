import { create } from 'zustand';
import type { TurfOddsRow, TurfFinishRow, TurfRoomPhase, TurfStanding } from './turfRoom';

/** Caméra du Turf : vue joueur, poursuite de la tête de course, ou vue large des tribunes. */
export type TurfCamMode = 'player' | 'follow' | 'stands';

/** Position monde de la tête de course (pour la caméra qui la suit). */
export interface TurfLeaderPose {
  x: number;
  z: number;
  /** Vecteur avant (normalisé) du cheval de tête dans le plan de la piste. */
  fx: number;
  fz: number;
}

export interface TurfLiveSnapshot {
  cycle: number;
  seed: number;
  phase: TurfRoomPhase;
  /** Secondes restantes avant le départ (entier, 0 hors des paris). */
  bettingLeft: number;
  raceTime: number;
  progress: number;
  odds: TurfOddsRow[];
  standings: TurfStanding[];
  results: TurfFinishRow[];
  leader: TurfLeaderPose | null;
  running: boolean;
}

export interface TurfRoomStore extends TurfLiveSnapshot {
  cam: TurfCamMode;
  setCam: (cam: TurfCamMode) => void;
  cycleCam: () => void;
  publish: (snapshot: TurfLiveSnapshot) => void;
}

const EMPTY: TurfLiveSnapshot = {
  cycle: 0,
  seed: 0,
  phase: 'betting',
  bettingLeft: 0,
  raceTime: 0,
  progress: 0,
  odds: [],
  standings: [],
  results: [],
  leader: null,
  running: false,
};

/**
 * État publié par l'animation 3D de la salle Le Turf (environ 4 fois par seconde).
 * Le panneau DOM et la caméra de course le lisent ; hors de la salle, il reste figé.
 */
export const useTurfRoomStore = create<TurfRoomStore>((set, get) => ({
  ...EMPTY,
  cam: 'player',
  setCam: (cam) => set({ cam }),
  cycleCam: () => {
    const order: TurfCamMode[] = ['player', 'follow', 'stands'];
    const next = order[(order.indexOf(get().cam) + 1) % order.length]!;
    set({ cam: next });
  },
  publish: (snapshot) => set(snapshot),
}));

/** Publie un instantané (appelé par l'animation de la salle). */
export function publishTurfLive(snapshot: TurfLiveSnapshot): void {
  useTurfRoomStore.getState().publish(snapshot);
}
