import { create } from 'zustand';

/**
 * Phase 25 — Le Cabaret d'Or : spectacle automatique de 40 secondes mené par
 * Léo, toutes les 6 minutes environ. Le premier spectacle commence 4 secondes
 * après la première entrée dans la salle, puis le cycle suivant reprend
 * 6 minutes après le début. Aucune boucle bloquante : tout est calculé à partir
 * de l'heure et de l'ancre de la salle.
 */
export const CABARET_CYCLE_MS = 360_000;
export const CABARET_SHOW_MS = 40_000;
export const CABARET_FIRST_DELAY_MS = 4_000;
export const CABARET_SHOW_TITLE = "Le Cabaret d'Or";
export const CABARET_SHOW_SUBTITLE = 'Léo et les Danseuses de l’Or';

export interface CabaretShowState {
  active: boolean;
  /** Temps écoulé depuis le début du spectacle (ms), 0 si inactif. */
  elapsed: number;
  /** Progression du spectacle, 0 à 1. */
  progress: number;
  /** Numéro du spectacle depuis l'ouverture de la salle (1, 2, ...). */
  index: number;
  /** Délai avant le prochain début (ms). */
  untilNext: number;
}

/** État du spectacle à un instant donné, pour une ancre (début du cycle 1). */
export function cabaretShowAt(now: number, anchor: number): CabaretShowState {
  if (!Number.isFinite(anchor)) {
    return { active: false, elapsed: 0, progress: 0, index: 0, untilNext: CABARET_FIRST_DELAY_MS };
  }
  const firstStart = anchor + CABARET_FIRST_DELAY_MS;
  if (now < firstStart) {
    return { active: false, elapsed: 0, progress: 0, index: 0, untilNext: firstStart - now };
  }
  const since = now - firstStart;
  const index = Math.floor(since / CABARET_CYCLE_MS) + 1;
  const inCycle = since % CABARET_CYCLE_MS;
  if (inCycle < CABARET_SHOW_MS) {
    return {
      active: true,
      elapsed: inCycle,
      progress: inCycle / CABARET_SHOW_MS,
      index,
      untilNext: CABARET_SHOW_MS - inCycle,
    };
  }
  return {
    active: false,
    elapsed: 0,
    progress: 0,
    index,
    untilNext: CABARET_CYCLE_MS - inCycle,
  };
}

/** Palier du spectacle (0 éveil, 1 danse, 2 apothéose, 3 salut) pour la lumière et la musique. */
export function cabaretShowScene(progress: number): 0 | 1 | 2 | 3 {
  if (progress < 0.15) return 0;
  if (progress < 0.7) return 1;
  if (progress < 0.9) return 2;
  return 3;
}

export const CABARET_TEXT = {
  title: CABARET_SHOW_TITLE,
  subtitle: CABARET_SHOW_SUBTITLE,
  hostFr: 'Léo, le meneur : « Mesdames et messieurs, bienvenue au Cabaret d’Or ! Les Danseuses de l’Or entrent en scène ! »',
  hostEn: 'Léo, the host: “Ladies and gentlemen, welcome to the Cabaret d’Or! The Golden Dancers take the stage!”',
  nextFr: 'Prochain spectacle',
  nextEn: 'Next show',
} as const;

interface CabaretStoreState {
  /** Ancre du cycle (ms), fixée à la première entrée dans la salle. */
  anchor: number | null;
  /** Incrémenté pour forcer un spectacle immédiat (outil de développement). */
  forceToken: number;
  /** Dernier numéro de spectacle annoncé (pour la musique, une seule fois). */
  announced: number;
  enter: (now?: number) => void;
  reset: () => void;
  startNow: (now?: number) => void;
  markAnnounced: (index: number) => void;
}

const nowMs = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export const useCabaretStore = create<CabaretStoreState>((set, get) => ({
  anchor: null,
  forceToken: 0,
  announced: 0,
  enter: (now = nowMs()) => {
    const s = get();
    if (s.anchor === null) {
      set({ anchor: now });
      return;
    }
    // Si le spectacle est terminé et que le suivant est loin, on recale un
    // nouveau cycle pour qu'une nouvelle visite ne reste pas sans spectacle.
    const st = cabaretShowAt(now, s.anchor);
    if (!st.active && st.untilNext > CABARET_SHOW_MS) set({ anchor: now - CABARET_FIRST_DELAY_MS + 0 });
  },
  reset: () => set({ anchor: null, forceToken: 0, announced: 0 }),
  startNow: (now = nowMs()) => set({ anchor: now - CABARET_FIRST_DELAY_MS, forceToken: get().forceToken + 1 }),
  markAnnounced: (index) => set({ announced: index }),
}));
