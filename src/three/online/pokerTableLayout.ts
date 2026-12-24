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

/**
 * Lot 14 — 7 emplacements logiques des sièges sur le bord du rail (le nord reste
 * libre pour le croupier). Les cartes et les mises sont posées juste devant chaque
 * siège, dans le feutre, à moins de 0,5 m de ce repère (même règle que la table solo).
 * Les personnages et les chaises sont reculés hors du rail via `chairSpot`.
 */
export const SLOT_POSITIONS: ReadonlyArray<{ x: number; z: number }> = [
  { x: 0, z: 1.46 }, // 0 : sud (joueur local, caméra derrière lui)
  { x: 1.64, z: 0.9 }, // 1 : sud-est
  { x: 2.08, z: 0 }, // 2 : est
  { x: 1.64, z: -0.9 }, // 3 : nord-est (à côté du croupier)
  { x: -1.64, z: -0.9 }, // 4 : nord-ouest (à côté du croupier)
  { x: -2.08, z: 0 }, // 5 : ouest
  { x: -1.64, z: 0.9 }, // 6 : sud-ouest
];

/**
 * Lot 14 — place physique du personnage et de la chaise : 0,46 m en retrait du
 * siège logique, comme sur la table solo, pour que le corps ne traverse jamais le rail.
 */
export const CHAIR_OFFSET = 0.46;
export function chairSpot(slot: number): { x: number; z: number } {
  const p = slotCenter(slot);
  const len = Math.hypot(p.x, p.z) || 1;
  return { x: p.x + (p.x / len) * CHAIR_OFFSET, z: p.z + (p.z / len) * CHAIR_OFFSET };
}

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
 * Lot 14 — cartes du joueur local : même règle que la table solo (devant le siège,
 * hors de l'anneau de mise). `POKER_SELF_CARD_Z` (0,92 m) est décalé de la même
 * marge que sur la table solo (0,26 m devant le siège), soit 1,08 m ici.
 */
export const ONLINE_SELF_CARD_Z = POKER_SELF_CARD_Z + 0.16;
/** Marge entre le bord du feutre et le centre de la paire adverse (lot 16 : les deux cartes tournées tiennent dans le feutre). */
const OPPONENT_CARD_INSET = 0.35;

/**
 * Centre des cartes d'un siège : le joueur local devant lui au bord du feutre ;
 * chaque adversaire juste devant son siège, à l'intérieur du feutre et hors de
 * l'anneau central. Chaque carte reste à moins de 0,5 m de son siège logique.
 */
export function holeSpot(slot: number): { x: number; z: number } {
  const s = Math.max(0, Math.min(SLOT_POSITIONS.length - 1, slot));
  if (s === 0) return { x: 0, z: ONLINE_SELF_CARD_Z };
  const p = slotCenter(s);
  const boundary = 1 / Math.sqrt((p.x / FELT_RX) ** 2 + (p.z / FELT_RZ) ** 2);
  const len = Math.hypot(p.x, p.z) || 1;
  return {
    x: p.x * boundary - (p.x / len) * OPPONENT_CARD_INSET,
    z: p.z * boundary - (p.z / len) * OPPONENT_CARD_INSET,
  };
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
 * Lot 16 — positions des deux cartes de chaque joueur, côte à côte devant son siège.
 * Même règle que la table solo : deux cartes par siège, masquées tant que
 * l'adversaire n'est pas dévoilé. Les deux cartes sont alignées sur la tangente
 * du siège (aucune ne passe sous l'autre) et restent dans le feutre, hors du
 * tableau et du pot. Le paramètre `revealed` est conservé pour compatibilité.
 */
export function onlineHoleCardSpots(slot: number, _revealed = false): Array<{ x: number; z: number }> {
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
  POKER_BET_SPOTS[0]!, // 0 : sud (emplacement exact de la table solo)
  { x: 0.86, z: 0.58 }, // 1 : sud-est (lot 16 : décalé vers le centre, hors des deux cartes)
  { x: 1.28, z: 0.02 }, // 2 : est
  { x: 0.92, z: -0.5 }, // 3 : nord-est
  { x: -0.92, z: -0.5 }, // 4 : nord-ouest
  { x: -1.28, z: 0.02 }, // 5 : ouest
  { x: -0.86, z: 0.58 }, // 6 : sud-ouest (secours)
];

export function betSpot(slot: number): { x: number; z: number } {
  return BET_SPOTS[Math.max(0, Math.min(BET_SPOTS.length - 1, slot))] ?? BET_SPOTS[0]!;
}

/** Zone de la pile de jetons (cave) du joueur : à côté de ses cartes, jamais dessous. */
const STACK_SPOTS: ReadonlyArray<{ x: number; z: number }> = [
  { x: -1.62, z: 0.45 }, // 0 : sud (cave à gauche, la mise est à droite)
  { x: 1.62, z: 0.36 }, // 1 : sud-est
  { x: 1.8, z: -0.48 }, // 2 : est
  { x: 1.35, z: -0.35 }, // 3 : nord-est
  { x: -1.35, z: -0.35 }, // 4 : nord-ouest
  { x: -1.8, z: -0.42 }, // 5 : ouest
  { x: -1.8, z: 0.55 }, // 6 : sud-ouest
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

/**
 * Lot 13 — caméra des tables entre amis (poker et blackjack).
 * Vue du dessus : identique au lot 12. Vue au siège : reculée sur écran étroit
 * pour que toute la table, les cartes latérales et les cartes du joueur restent
 * dans le cadre (390 px de large notamment).
 */
export interface OnlineCameraPose {
  fov: number;
  position: { x: number; y: number; z: number };
  look: { x: number; y: number; z: number };
  up: { x: number; y: number; z: number };
  /** Lot 18 — étirement horizontal de la caméra en paysage très large (la scène remplit la largeur). */
  stretchX?: number;
}

export function onlineCameraPose(view: 'top' | 'seat', aspectRaw: number, game: 'poker' | 'blackjack' = 'poker'): OnlineCameraPose {
  const aspect = Math.max(0.35, Number.isFinite(aspectRaw) && aspectRaw > 0 ? aspectRaw : 1.6);
  if (view === 'top') {
    const fov = 45;
    const tan = Math.tan((Math.PI / 180) * (fov / 2));
    // Lot 17 — cadrage adapté à la forme de la scène :
    // - portrait mobile : tapis agrandi et recentré vers le bas, sans grande bande de sol vide ;
    // - paysage mobile très large : toute la table (bord proche et croupier) tient dans la hauteur ;
    // - bureau : cadrage large existant (salle, moquette et joueurs entiers).
    if (aspect < 0.8) {
      const halfW = 2.02;
      const lookZ = -1.25;
      const dist = Math.max(1.7 / tan, halfW / (tan * aspect));
      return {
        fov,
        position: { x: 0, y: POKER3D_TOP + dist, z: lookZ },
        look: { x: 0, y: POKER3D_TOP, z: lookZ },
        up: { x: 0, y: 0, z: -1 },
      };
    }
    if (aspect >= 2.15) {
      // Focale plus longue : la table reste grande tout en gardant le bord proche
      // et la tête du croupier entiers dans la scène.
      const teleFov = 36;
      const teleTan = Math.tan((Math.PI / 180) * (teleFov / 2));
      const halfH = 2.1;
      const halfW = 3.1;
      const lookZ = -0.45;
      const dist = Math.max(halfH / teleTan, halfW / (teleTan * aspect));
      return {
        fov: teleFov,
        position: { x: 0, y: POKER3D_TOP + dist, z: lookZ },
        look: { x: 0, y: POKER3D_TOP, z: lookZ },
        up: { x: 0, y: 0, z: -1 },
        // Lot 18 — la table entière reste dans la hauteur et occupe la largeur disponible.
        stretchX: 2.2,
      };
    }
    const wide = aspect >= 1.45;
    const halfH = wide ? 1.9 : 1.85;
    const halfW = wide ? 2.95 : 2.3;
    const lookZ = wide ? -0.25 : -0.25;
    const dist = Math.max(halfH / tan, halfW / (tan * aspect));
    return {
      fov,
      position: { x: 0, y: POKER3D_TOP + dist, z: lookZ },
      look: { x: 0, y: POKER3D_TOP, z: lookZ },
      up: { x: 0, y: 0, z: -1 },
    };
  }
  // Lot 15 : vue au siège identique à la table solo (profils de tableCamera.ts) :
  // œil à hauteur d'assise côté joueur, regard sur le tapis et vers le croupier.
  const seat =
    game === 'blackjack'
      ? { eyeY: 1.72, dist: 2.55, lookY: 0.88, lookZ: -0.48, fov: 58 }
      : { eyeY: 1.76, dist: 2.75, lookY: 0.88, lookZ: -0.48, fov: 58 };
  const look = { x: 0, y: seat.lookY, z: seat.lookZ };
  return {
    fov: seat.fov,
    position: { x: 0, y: seat.eyeY, z: seat.dist },
    look,
    up: { x: 0, y: 1, z: 0 },
  };
}

/**
 * Lot 13 — ancres écran des étiquettes de siège, hors des cartes.
 * Les adversaires sont rangés en une ou deux rangées sous la barre du haut ;
 * le joueur local reste en bas à gauche. Les colonnes sont en pourcentage pour
 * que tout le texte reste lisible à 1024 px comme à 390 px de large.
 */
export function onlineSeatLabelAnchors(
  width: number,
  height: number,
  activeSlots: readonly number[],
): Array<{ slot: number; x: number; y: number }> {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const compact = w < 520 || h < 380;
  const out: Array<{ slot: number; x: number; y: number }> = [];
  const localY = h - (compact ? 22 : 30);
  const localX = compact ? Math.max(38, w * 0.17) : Math.max(96, Math.min(112, w * 0.1));
  out.push({ slot: 0, x: Math.round(localX), y: Math.round(localY) });
  const order = [4, 3, 5, 1, 2, 6];
  const opp = order.filter((s) => activeSlots.includes(s));
  if (opp.length === 0) return out;
  const rows: number[][] = opp.length <= 3 ? [opp] : [opp.slice(0, 3), opp.slice(3)];
  // Lot 14 : deux rangées compactes sous la barre du haut, au-dessus des cartes.
  const row1 = compact ? 54 : 60;
  const rowY = [row1, compact ? 82 : 90];
  rows.forEach((row, ri) => {
    const cols = row.length <= 1 ? [0.5] : row.length === 2 ? [0.3, 0.7] : [0.17, 0.5, 0.83];
    row.forEach((slot, i) => {
      out.push({ slot, x: Math.round(w * cols[i]!), y: Math.round(rowY[Math.min(ri, rowY.length - 1)]!) });
    });
  });
  return out;
}
