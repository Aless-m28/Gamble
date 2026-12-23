/**
 * Repères géométriques de la table de poker 3D « entre amis » (multi P2P).
 * Module pur (aucun import Three.js) : utilisé par la scène 3D et par les tests
 * pour garantir des cartes du tableau droites, espacées et jamais empilées.
 */

/** Hauteur du tapis (m), identique aux autres tables du casino. */
export const POKER3D_TOP = 0.94;
/** Demi-axes de l'ellipse du feutre. */
export const FELT_RX = 1.72;
export const FELT_RZ = 1.14;
/** Demi-axes de la bordure rembourrée. */
export const RAIL_RX = 1.94;
export const RAIL_RZ = 1.36;

/** Dimensions d'une carte posée à plat (agrandies pour rester lisibles en vue du dessus). */
export const CARD_W = 0.36;
export const CARD_H = 0.52;

/** Positions des 5 cartes du tableau (flop, turn, rivière) : droites, côte à côte, espacées. */
export const BOARD_CARD_POSITIONS: ReadonlyArray<{ x: number; z: number; y: number }> = [0, 1, 2, 3, 4].map((i) => ({
  x: (i - 2) * 0.4,
  z: -0.36,
  y: POKER3D_TOP + 0.008 + i * 0.0012,
}));

export const POT_X = 0;
export const POT_Z = 0.18;
export const SHOE_X = -0.92;
export const SHOE_Z = -0.52;
export const SHOE_Y = POKER3D_TOP + 0.085;
export const DEALER_X = 0;
export const DEALER_Z = -2.12;

/** 7 emplacements autour de la table (le nord reste libre pour le croupier). */
export const SLOT_POSITIONS: ReadonlyArray<{ x: number; z: number }> = [
  { x: 0, z: 1.92 }, // 0 : sud (joueur local, caméra derrière lui)
  { x: 1.78, z: 1.36 }, // 1 : sud-est
  { x: 2.24, z: 0.1 }, // 2 : est
  { x: 1.66, z: -1.24 }, // 3 : nord-est (à côté du croupier)
  { x: -1.66, z: -1.24 }, // 4 : nord-ouest (à côté du croupier)
  { x: -2.24, z: 0.1 }, // 5 : ouest
  { x: -1.78, z: 1.36 }, // 6 : sud-ouest
];

/** Ordre d'occupation des emplacements pour 2 à 6 joueurs (le joueur local prend toujours le sud). */
export const SLOT_ORDER: Record<number, readonly number[]> = {
  1: [0],
  2: [0, 4],
  3: [0, 2, 5],
  4: [0, 1, 4, 5],
  5: [0, 1, 3, 4, 5],
  6: [0, 1, 2, 3, 4, 5],
};

/** Emplacement physique d'un siège de la main (index dans `poker.seats`). */
export function slotForSeat(seatIndex: number, myIndex: number, count: number): number {
  const n = Math.max(1, Math.min(6, count));
  const order = SLOT_ORDER[n] ?? SLOT_ORDER[6]!;
  const offset = myIndex >= 0 && myIndex < n ? myIndex : 0;
  const k = (((seatIndex - offset) % n) + n) % n;
  return order[k] ?? 0;
}

export function slotCenter(slot: number): { x: number; z: number } {
  return SLOT_POSITIONS[Math.max(0, Math.min(SLOT_POSITIONS.length - 1, slot))] ?? SLOT_POSITIONS[0]!;
}

function radial(slot: number): { ux: number; uz: number } {
  const p = slotCenter(slot);
  const len = Math.hypot(p.x, p.z) || 1;
  return { ux: p.x / len, uz: p.z / len };
}

/** Point sur l'ellipse intérieure (spot de cartes du joueur), devant son siège. */
export function holeSpot(slot: number): { x: number; z: number } {
  const { ux, uz } = radial(slot);
  return { x: ux * 1.3, z: uz * 0.86 };
}

/** Positions des deux cartes fermées d'un joueur, droites et côte à côte devant son siège. */
export function holeCardPositions(slot: number): Array<{ x: number; z: number }> {
  const c = holeSpot(slot);
  const { ux, uz } = radial(slot);
  // Vecteur tangent à la direction du siège : les deux cartes restent côte à côte, sans rotation.
  // Écart calculé selon l'empreinte de la carte le long de la tangente (aucun chevauchement).
  const tx = -uz;
  const tz = ux;
  const spread = Math.abs(tx) * (CARD_W / 2) + Math.abs(tz) * (CARD_H / 2) + 0.02;
  return [-1, 1].map((side) => ({ x: c.x + tx * spread * side, z: c.z + tz * spread * side }));
}

/** Spot de mise devant chaque joueur (sur la ligne de mise). */
export function betSpot(slot: number): { x: number; z: number } {
  const { ux, uz } = radial(slot);
  return { x: ux * 0.95, z: uz * 0.62 };
}

/** Zone de tas de jetons du joueur (à côté de son siège). */
export function stackSpot(slot: number): { x: number; z: number } {
  const { ux, uz } = radial(slot);
  const tx = -uz;
  const tz = ux;
  return { x: ux * 0.78 + tx * 0.22, z: uz * 0.52 + tz * 0.22 };
}

/** Décalage d'un jeton dans une colonne (pas de chevauchement). */
export function stackOffset(index: number): { x: number; z: number; level: number } {
  const col = index % 9;
  const level = Math.floor(index / 9);
  return {
    x: ((col % 3) - 1) * 0.115,
    z: (Math.floor(col / 3) - 1) * 0.1,
    level: Math.min(level, 6),
  };
}

/** Rotation Y pour qu'un personnage assis regarde le centre de la table. */
export function seatFacing(slot: number): number {
  const p = slotCenter(slot);
  return Math.atan2(-p.x, -p.z);
}
