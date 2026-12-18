/**
 * Données du hall principal : dimensions, apparition du joueur et emplacements
 * des machines à sous. Les apparences viennent des configurations de machines
 * (`src/data/machines`).
 */

export interface HallMachinePlacement {
  /** Identifiant de la configuration de machine (voir `src/data/machines`). */
  id: string;
  position: [number, number];
  rotationY: number;
}

export const HALL_SIZE = {
  width: 30, // axe X : -15 → 15
  depth: 44, // axe Z : -22 → 22
  height: 7.5,
} as const;

export const PLAYER_SPAWN = { x: 0, z: 17.5, yaw: 0 } as const;

/** Les trois machines exposées dans le hall principal. */
export const HALL_MACHINES: HallMachinePlacement[] = [
  { id: 'classic-slots', position: [5.6, 1.5], rotationY: -0.42 },
  { id: 'golden-fortune', position: [8.4, 3.4], rotationY: -0.42 },
  { id: 'lucky-seven', position: [-5.6, 1.5], rotationY: 0.42 },
];
