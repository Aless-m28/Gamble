/**
 * Repères géométriques de la table de poker 3D « entre amis » (multi P2P).
 * Module pur (aucun import Three.js) : utilisé par la scène 3D et par les tests
 * pour garantir des cartes du tableau droites, espacées et jamais empilées.
 */

/** Hauteur du tapis (m), identique aux autres tables du casino. */
import { POKER_BET_SPOTS, POKER_BOARD_Z, POKER_POT_Z, POKER_SELF_CARD_Z } from '../models/tableSync';

export const POKER3D_TOP = 0.94;
/** Demi-axes de l'ellipse du feutre (table agrandie pour que les 6 joueurs et le tableau tiennent sans chevauchement). */
export const FELT_RX = 2.0;
export const FELT_RZ = 1.38;
/** Demi-axes de la bordure rembourrée. */
export const RAIL_RX = 2.16;
export const RAIL_RZ = 1.52;

/** Dimensions d'une carte posée à plat (agrandies pour rester lisibles en vue du dessus). */
export const CARD_W = 0.36;
export const CARD_H = 0.52;

/** Écart minimal entre les deux cartes fermées d'un même joueur. */
export const HOLE_CARD_GAP = 0.03;
/** Les cartes des adversaires sont un peu plus petites pour tenir autour du tapis. */
export const OPPONENT_CARD_SCALE = 0.75;

/**
 * Positions des 5 cartes du tableau (flop, turn, rivière) : droites, côte à côte,
 * espacées régulièrement, à leur place définitive dès la distribution.
 */
export const BOARD_CARD_SPACING = 0.4;
/** Lot 12 : mêmes lignes que la table solo (pot derrière le tableau, cartes du joueur devant). */
export const BOARD_CARD_Z = POKER_BOARD_Z;
export const BOARD_CARD_POSITIONS: ReadonlyArray<{ x: number; z: number; y: number }> = [0, 1, 2, 3, 4].map((i) => ({
  x: (i - 2) * BOARD_CARD_SPACING,
  z: BOARD_CARD_Z,
  y: POKER3D_TOP + 0.008 + i * 0.0012,
}));

/**
 * Étape 9 — positions des cartes du tableau pour le nombre réellement dévoilé :
 * 3 (flop), 4 (tour) ou 5 (rivière) cartes, toujours centrées et espacées
 * régulièrement ; la ligne grandit des deux côtés, jamais d'un seul côté.
 */
export function boardCardSpots(count: number): Array<{ x: number; z: number; y: number }> {
  const n = Math.max(0, Math.min(5, count));
  return Array.from({ length: n }, (_, i) => ({
    x: (i - (n - 1) / 2) * BOARD_CARD_SPACING,
    z: BOARD_CARD_Z,
    y: POKER3D_TOP + 0.008 + i * 0.0012,
  }));
}

export const POT_X = 0;
export const POT_Z = POKER_POT_Z;
/** Le sabot est devant le croupier, au centre nord du tapis, hors du tableau. */
export const SHOE_X = 0.38;
export const SHOE_Z = -0.92;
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

/**
 * Centre des deux cartes du joueur devant son siège.
 * Le joueur local garde ses grandes cartes en bas ; les adversaires sont placés
 * près de leur siège, hors du tableau, du pot et des mises.
 */
const HOLE_CENTERS: ReadonlyArray<{ x: number; z: number }> = [
  { x: 0, z: POKER_SELF_CARD_Z }, // 0 : sud (grandes cartes du joueur local)
  { x: 1.46, z: 0.56 }, // 1 : sud-est
  { x: 1.67, z: -0.07 }, // 2 : est
  { x: 1.34, z: -0.64 }, // 3 : nord-est
  { x: -1.34, z: -0.64 }, // 4 : nord-ouest
  { x: -1.67, z: -0.07 }, // 5 : ouest
  { x: -1.46, z: 0.56 }, // 6 : sud-ouest
];

export function holeSpot(slot: number): { x: number; z: number } {
  return HOLE_CENTERS[Math.max(0, Math.min(HOLE_CENTERS.length - 1, slot))] ?? HOLE_CENTERS[0]!;
}

/** Échelle des cartes fermées : grandes pour le joueur local, réduites pour les adversaires. */
export function holeCardScale(slot: number): number {
  return slot === 0 ? 1 : OPPONENT_CARD_SCALE;
}

/**
 * Orientation à plat d'une carte du joueur : le haut de la carte pointe vers le
 * centre de la table (texte à l'endroit pour le joueur assis à ce siège).
 * Renvoie l'angle autour de l'axe vertical (le vecteur « haut » de la carte
 * devient (-sin rot, 0, -cos rot)).
 */
export function holeCardRot(slot: number): number {
  if (slot === 0) return 0;
  const { ux, uz } = radial(slot);
  return Math.atan2(ux, uz);
}

/**
 * Positions des deux cartes fermées d'un joueur, côte à côte devant son siège.
 * Les deux cartes sont alignées sur la tangente du siège (aucune ne passe sous
 * l'autre) et l'ensemble reste dans le feutre, hors du tableau et du pot.
 */
export function onlineHoleCardSpots(slot: number, revealed: boolean): Array<{ x: number; z: number }> {
  if (slot !== 0 && !revealed) {
    const c = holeSpot(slot);
    return [{ x: c.x, z: c.z }];
  }
  return holeCardPositions(slot);
}

export function holeCardPositions(slot: number): Array<{ x: number; z: number }> {
  const c = holeSpot(slot);
  const scale = holeCardScale(slot);
  const { ux, uz } = radial(slot);
  // Axe de largeur de la carte une fois posée à plat (perpendiculaire à la direction du siège).
  const wx = slot === 0 ? 1 : uz;
  const wz = slot === 0 ? 0 : -ux;
  const half = (CARD_W * scale + HOLE_CARD_GAP) / 2;
  return [-1, 1].map((side) => ({ x: c.x + wx * half * side, z: c.z + wz * half * side }));
}

/**
 * Spot de mise devant chaque joueur : une pile compacte de jetons, placée entre
 * ses cartes et le pot, sans toucher le tableau, le pot ni les cartes.
 */
const BET_SPOTS: ReadonlyArray<{ x: number; z: number }> = [
  POKER_BET_SPOTS[0]!, // 0 : sud (emplacement de la table solo)
  POKER_BET_SPOTS[4]!, // 1 : sud-est
  { x: 1.25, z: 0.1 }, // 2 : est (lot 12 : décalé pour ne pas passer devant le tableau ni les cartes)
  POKER_BET_SPOTS[3]!, // 3 : nord-est
  POKER_BET_SPOTS[2]!, // 4 : nord-ouest
  POKER_BET_SPOTS[1]!, // 5 : ouest
  { x: -1.25, z: 0.1 }, // 6 : sud-ouest (secours)
];

export function betSpot(slot: number): { x: number; z: number } {
  return BET_SPOTS[Math.max(0, Math.min(BET_SPOTS.length - 1, slot))] ?? BET_SPOTS[0]!;
}

/** Zone de la pile de jetons (cave) du joueur : à côté de ses cartes, jamais dessous. */
const STACK_SPOTS: ReadonlyArray<{ x: number; z: number }> = [
  { x: -1.02, z: 0.86 }, // 0 : sud (cave à gauche, la mise est à droite)
  { x: 0.86, z: 0.92 }, // 1 : sud-est
  { x: 1.44, z: 0.35 }, // 2 : est
  { x: 1.44, z: -0.28 }, // 3 : nord-est
  { x: -1.44, z: -0.28 }, // 4 : nord-ouest
  { x: -1.44, z: 0.35 }, // 5 : ouest
  { x: -0.86, z: 0.92 }, // 6 : sud-ouest
];

export function stackSpot(slot: number): { x: number; z: number } {
  return STACK_SPOTS[Math.max(0, Math.min(STACK_SPOTS.length - 1, slot))] ?? STACK_SPOTS[0]!;
}

/** Décalage d'un jeton du pot (grille de 3 × 3 colonnes, empilement vertical). */
export function stackOffset(index: number): { x: number; z: number; level: number } {
  const col = index % 9;
  const level = Math.floor(index / 9);
  return {
    x: ((col % 3) - 1) * 0.115,
    z: (Math.floor(col / 3) - 1) * 0.1,
    level: Math.min(level, 6),
  };
}

/** Décalage d'un jeton d'une pile compacte (mise ou cave) : une seule colonne empilée. */
export function pileOffset(index: number): { x: number; z: number; level: number } {
  return { x: 0, z: 0, level: Math.min(Math.max(0, index), 6) };
}

/** Blackjack en ligne : la mise du joueur local est devant ses cartes (main jusqu'à 5+ cartes). */
export function bjBetSpot(slot: number): { x: number; z: number } {
  if (slot === 0) return { x: 0.9, z: 0.56 };
  // Les places nord-est / nord-ouest passent derrière la ligne du croupier (5 cartes).
  if (slot === 3) return { x: 0.56, z: -1.28 };
  if (slot === 4) return { x: -0.56, z: -1.28 };
  return betSpot(slot);
}

/** Blackjack en ligne : lignes de cartes du croupier et des joueurs (lot 12). */
export const BJ_DEALER_Z = -0.72;
export const BJ_DEALER_SCALE = 0.92;
export const BJ_DEALER_SPACING = 0.36;

export function bjDealerSpots(count: number): Array<{ x: number; z: number; y: number; rot: number; scale: number }> {
  const n = Math.max(0, Math.min(8, count));
  return Array.from({ length: n }, (_, i) => ({
    x: (i - (n - 1) / 2) * BJ_DEALER_SPACING,
    z: BJ_DEALER_Z,
    y: POKER3D_TOP + 0.009 + i * 0.0012,
    rot: 0,
    scale: BJ_DEALER_SCALE,
  }));
}

/** Positions des cartes d'une main de blackjack : côte à côte, sans chevauchement même à 3+ cartes. */
export function bjPlayerCardSpots(slot: number, count: number): Array<{ x: number; z: number; rot: number; scale: number }> {
  const n = Math.max(0, Math.min(10, count));
  const c = holeSpot(slot);
  const scale = holeCardScale(slot) * (n > 2 ? 0.82 : 1);
  const rot = holeCardRot(slot);
  // Axe de largeur tangent au siège (identique à holeCardPositions).
  const { ux, uz } = radial(slot);
  const wx = slot === 0 ? 1 : uz;
  const wz = slot === 0 ? 0 : -ux;
  const spacing = CARD_W * scale + 0.02;
  return Array.from({ length: n }, (_, i) => {
    const off = (i - (n - 1) / 2) * spacing;
    return { x: c.x + wx * off, z: c.z + wz * off, rot, scale };
  });
}

/** Rotation Y pour qu'un personnage assis regarde le centre de la table. */
export function seatFacing(slot: number): number {
  const p = slotCenter(slot);
  return Math.atan2(-p.x, -p.z);
}
