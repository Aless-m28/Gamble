/**
 * Plan du Royale Casino : données pures des 16 salles (10 historiques + Astral, Taverne, Prestige, Cabaret d'Or et Belvédère) et du couloir central.
 * Aucun import Three.js / React : utilisable par les tests, la carte du menu et la scène 3D.
 *
 * Repère : X vers l'est (droite), Z vers le sud (le joueur regarde vers -Z au départ).
 * - Couloir « Avenue Royale » : Z de -3 à 3, X de -40 à 40.
 * - Salles nord : Z de -27 à -3 (porte sur le mur z = -3).
 * - Salles sud : Z de 3 à 22 (porte sur le mur z = 3).
 */

import { placedBounds, placedSpawn, placementFor, isUpperRoom, UPPER_Y } from './roomPlacement';
export { UPPER_Y, UPPER_ROOM_IDS, roomLevel, roomFloorY, isUpperRoom } from './roomPlacement';

export type RoomId =
  | 'hall'
  | 'slots'
  | 'blackjack'
  | 'poker'
  | 'roulette'
  | 'craps'
  | 'tournaments'
  | 'vip'
  | 'bar'
  | 'social'
  | 'astral'
  | 'taverne'
  | 'prestige'
  | 'cabaret'
  | 'belvedere'
  | 'lagoon'
  | 'studio'
  | 'encheres'
  | 'neon80'
  | 'vista'
  | 'highroller'
  | 'stud'
  | 'turf'
  | 'cercle';

export type RoomZone = RoomId | 'corridor';

export interface RoomBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RoomDoor {
  /** Abscisse du centre de la porte sur le mur du couloir. */
  x: number;
  width: number;
  /** Côté du mur qui porte la porte (nord/sud pour l'Avenue Royale actuelle ; est/ouest pour les futures ailes). */
  side: 'north' | 'south' | 'east' | 'west';
}

export interface RoomDef {
  id: RoomId;
  name: string;
  shortName: string;
  tagline: string;
  /** Couleur d'accent de la salle (enseignes, néons, carte). */
  accent: string;
  bounds: RoomBounds;
  door: RoomDoor;
  /** Point d'arrivée (téléportation / entrée par la porte) et orientation du regard. */
  spawn: { x: number; z: number; yaw: number };
  /** Emplacement sur la carte du menu (grille 15 colonnes × 3 rangées, phase 39). */
  map: { col: number; row: number; span: number };
  /** Brume propre à la salle (Phase 13 : Salon Astral, Taverne du Pirate). */
  fog?: { color: string; density: number };
}

export const BUILDING = {
  minX: -100,
  maxX: 144,
  minZ: -110,
  maxZ: 22,
  roomHeight: 6.5,
  corridorHeight: 4.8,
  wallThickness: 0.4,
  doorHeight: 3.6,
} as const;

/** Parvis extérieur devant la façade sud du hall (zone « corridor » côté HUD). */
export const PARVIS = {
  minX: 2,
  maxX: 15,
  minZ: 22,
  maxZ: 36,
} as const;

export const CORRIDOR = {
  id: 'corridor' as const,
  name: 'Avenue Royale',
  minX: -40,
  maxX: 144,
  minZ: -3,
  maxZ: 3,
} as const;

export const ROOM_LIST: readonly RoomDef[] = [
  {
    id: 'hall',
    name: 'Hall Principal',
    shortName: 'Hall',
    tagline: 'Accueil, marbre et lustres — le cœur du casino.',
    accent: '#d4a53a',
    bounds: { minX: -16, maxX: 16, minZ: 3, maxZ: 22 },
    door: { x: 0, width: 5, side: 'south' },
    spawn: { x: 0, z: 17.5, yaw: 0 },
    map: { col: 2, row: 2, span: 2 },
  },
  {
    id: 'slots',
    name: 'Salle des Machines à Sous',
    shortName: 'Machines à sous',
    tagline: 'Douze machines, trois rangées, un jackpot commun.',
    accent: '#ff3d6e',
    bounds: { minX: -40, maxX: -20, minZ: -27, maxZ: -3 },
    door: { x: -30, width: 4, side: 'north' },
    spawn: { x: -30, z: -5.5, yaw: 0 },
    map: { col: 0, row: 0, span: 1 },
  },
  {
    id: 'blackjack',
    name: 'Salle de Blackjack',
    shortName: 'Blackjack',
    tagline: 'Trois tables de 21, croupiers et cartes prêtes.',
    accent: '#2fbf71',
    bounds: { minX: -20, maxX: -11, minZ: -27, maxZ: -3 },
    door: { x: -15.5, width: 3.6, side: 'north' },
    spawn: { x: -15.5, z: -5.5, yaw: 0 },
    map: { col: 1, row: 0, span: 1 },
  },
  {
    id: 'poker',
    name: 'Salle de Poker',
    shortName: 'Poker',
    tagline: 'Tables de Texas Hold’em sous les suspensions.',
    accent: '#3d8bff',
    bounds: { minX: -11, maxX: -2, minZ: -27, maxZ: -3 },
    door: { x: -6.5, width: 3.6, side: 'north' },
    spawn: { x: -6.5, z: -5.5, yaw: 0 },
    map: { col: 2, row: 0, span: 1 },
  },
  {
    id: 'roulette',
    name: 'Salle de Roulette',
    shortName: 'Roulette',
    tagline: 'Roulette européenne : la roue tourne, le zéro veille.',
    accent: '#e0362f',
    bounds: { minX: -2, maxX: 8, minZ: -27, maxZ: -3 },
    door: { x: 3, width: 3.6, side: 'north' },
    spawn: { x: 3, z: -5.5, yaw: 0 },
    map: { col: 3, row: 0, span: 1 },
  },
  {
    id: 'craps',
    name: 'Salle des Dés',
    shortName: 'Craps',
    tagline: 'Table de craps, dés porte-bonheur et ambiance bouillante.',
    accent: '#19b8c9',
    bounds: { minX: 8, maxX: 17, minZ: -27, maxZ: -3 },
    door: { x: 12.5, width: 3.6, side: 'north' },
    spawn: { x: 12.5, z: -5.5, yaw: 0 },
    map: { col: 4, row: 0, span: 1 },
  },
  {
    id: 'tournaments',
    name: 'Salle des Tournois',
    shortName: 'Tournois',
    tagline: 'Scène, tableau des tournois et gradins.',
    accent: '#a45cff',
    bounds: { minX: 17, maxX: 30, minZ: -27, maxZ: -3 },
    door: { x: 23.5, width: 4, side: 'north' },
    spawn: { x: 23.5, z: -5.5, yaw: 0 },
    map: { col: 5, row: 0, span: 1 },
  },
  {
    id: 'vip',
    name: 'Salon VIP',
    shortName: 'VIP',
    tagline: 'Salon privé : baccarat, fauteuils de velours et champagne.',
    accent: '#ffcc4d',
    bounds: { minX: 30, maxX: 40, minZ: -27, maxZ: -3 },
    door: { x: 35, width: 3.6, side: 'north' },
    spawn: { x: 35, z: -5.5, yaw: 0 },
    map: { col: 6, row: 0, span: 1 },
  },
  {
    id: 'social',
    name: 'Espace Social',
    shortName: 'Social',
    tagline: 'Coins salon, fontaine des vœux et rencontres.',
    accent: '#ff8a5c',
    bounds: { minX: -40, maxX: -16, minZ: 3, maxZ: 22 },
    door: { x: -28, width: 4, side: 'south' },
    spawn: { x: -28, z: 5.5, yaw: Math.PI },
    map: { col: 0, row: 2, span: 2 },
  },
  {
    id: 'bar',
    name: 'Bar Le Royale',
    shortName: 'Bar',
    tagline: 'Comptoir, tabourets et boissons virtuelles.',
    accent: '#ff9f43',
    bounds: { minX: 16, maxX: 40, minZ: 3, maxZ: 22 },
    door: { x: 28, width: 4, side: 'south' },
    spawn: { x: 28, z: 5.5, yaw: Math.PI },
    map: { col: 5, row: 2, span: 2 },
  },
  {
    id: 'astral',
    name: 'Salon Astral',
    shortName: 'Astral',
    tagline: 'Station orbitale, néons violets et gravité douce.',
    accent: '#8f7bff',
    bounds: { minX: 40, maxX: 54, minZ: -27, maxZ: -3 },
    door: { x: 47, width: 4, side: 'north' },
    spawn: { x: 47, z: -5.5, yaw: 0 },
    map: { col: 7, row: 0, span: 1 },
    fog: { color: '#080a1e', density: 0.024 },
  },
  {
    id: 'taverne',
    name: 'Taverne du Pirate',
    shortName: 'Taverne',
    tagline: 'Rhumerie enfumée, tonneaux et dés du Kraken.',
    accent: '#ffb25e',
    bounds: { minX: 54, maxX: 68, minZ: -27, maxZ: -3 },
    door: { x: 61, width: 4, side: 'north' },
    spawn: { x: 61, z: -5.5, yaw: 0 },
    map: { col: 8, row: 0, span: 1 },
    fog: { color: '#1a0f08', density: 0.022 },
  },
  {
    id: 'prestige',
    name: 'Salle Prestige',
    shortName: 'Prestige',
    tagline: 'Salon privé : marbre noir, cuir pourpre et trois tables à hautes limites.',
    accent: '#e6c15c',
    bounds: { minX: 40, maxX: 56, minZ: 3, maxZ: 22 },
    door: { x: 47, width: 4, side: 'south' },
    spawn: { x: 47, z: 5.5, yaw: Math.PI },
    map: { col: 7, row: 2, span: 1 },
    fog: { color: '#0b0a12', density: 0.018 },
  },
  {
    id: 'cabaret',
    name: "Le Cabaret d'Or",
    shortName: 'Cabaret',
    tagline: 'Scène, rideau, projecteurs et deux danseuses — le spectacle de Léo toutes les six minutes.',
    accent: '#f6c453',
    bounds: { minX: 56, maxX: 68, minZ: 3, maxZ: 22 },
    door: { x: 61, width: 4, side: 'south' },
    spawn: { x: 61, z: 5.5, yaw: Math.PI },
    map: { col: 8, row: 2, span: 1 },
    fog: { color: '#0a0705', density: 0.014 },
  },
  {
    id: 'lagoon',
    name: 'Le Lagon',
    shortName: 'Lagon',
    tagline: 'Bassin animé, transats, palmiers et bar à cocktails sous une lumière bleu-vert.',
    accent: '#19c7c0',
    bounds: { minX: 68, maxX: 84, minZ: 3, maxZ: 22 },
    door: { x: 76, width: 4, side: 'south' },
    spawn: { x: 76, z: 5.5, yaw: Math.PI },
    map: { col: 9, row: 2, span: 1 },
    fog: { color: '#041214', density: 0.016 },
  },
  {
    id: 'belvedere',
    name: 'Le Belvédère',
    shortName: 'Belvédère',
    tagline: 'La salle haute limite en haut du casino, vitrée sur la ville de nuit.',
    accent: '#7fb6ff',
    bounds: { minX: 68, maxX: 84, minZ: -27, maxZ: -3 },
    door: { x: 76, width: 4, side: 'north' },
    spawn: { x: 76, z: -5.5, yaw: 0 },
    map: { col: 9, row: 0, span: 1 },
    fog: { color: '#050914', density: 0.012 },
  },
  // Phase 34 — 17e salle : le plateau télévisé du Grand Quiz du Royal.
  {
    id: 'studio',
    name: 'Le Studio',
    shortName: 'Studio',
    tagline: 'Plateau télévisé : gradins, projecteurs, caméras, grand écran et Grand Quiz du Royal.',
    accent: '#ff4d8d',
    bounds: { minX: 84, maxX: 96, minZ: 3, maxZ: 22 },
    door: { x: 90, width: 4, side: 'south' },
    spawn: { x: 90, z: 5.5, yaw: Math.PI },
    map: { col: 4, row: 2, span: 1 },
    fog: { color: '#0b0714', density: 0.014 },
  },
  // Phase 35 — 18e salle : la salle de vente aux enchères, au nord du Studio.
  {
    id: 'encheres',
    name: 'Les Enchères',
    shortName: 'Enchères',
    tagline: 'Estrade, marteau, écrans de lots et trois enchérisseurs IA — la vente aux enchères du Royale.',
    accent: '#e0a13c',
    bounds: { minX: 84, maxX: 96, minZ: -27, maxZ: -3 },
    door: { x: 90, width: 4, side: 'north' },
    spawn: { x: 90, z: -5.5, yaw: 0 },
    map: { col: 10, row: 0, span: 1 },
    fog: { color: '#120b08', density: 0.013 },
  },
  // Phase 39 — 19e salle : Néon 80, la salle années 80 à l'est des Enchères.
  {
    id: 'neon80',
    name: 'Néon 80',
    shortName: 'Néon 80',
    tagline: 'Piste lumineuse, jukebox et néons magenta — la salle années 80 du Royale.',
    accent: '#ff2bd6',
    bounds: { minX: 96, maxX: 108, minZ: -27, maxZ: -3 },
    door: { x: 102, width: 4, side: 'north' },
    spawn: { x: 102, z: -5.5, yaw: 0 },
    map: { col: 11, row: 0, span: 1 },
    fog: { color: '#12041c', density: 0.015 },
  },
  // Phase 39 — 20e salle : La Terrasse Vista, ouverte sur la ville étoilée.
  {
    id: 'vista',
    name: 'La Terrasse Vista',
    shortName: 'Terrasse Vista',
    tagline: 'Terrasse ouverte sur la ville : skyline étoilée, long drink et télescope.',
    accent: '#38cfff',
    bounds: { minX: 108, maxX: 120, minZ: -27, maxZ: -3 },
    door: { x: 114, width: 4, side: 'north' },
    spawn: { x: 114, z: -5.5, yaw: 0 },
    map: { col: 12, row: 0, span: 1 },
    fog: { color: '#05101f', density: 0.011 },
  },
  // Phase 39 — 21e salle : Le Club High-Roller, cercle privé au sud-est du casino.
  {
    id: 'highroller',
    name: 'Le Club High-Roller',
    shortName: 'High-Roller',
    tagline: 'Cercle privé : baccara, roulette et suite dorée pour les gros joueurs.',
    accent: '#f2c14e',
    bounds: { minX: 96, maxX: 120, minZ: 3, maxZ: 22 },
    door: { x: 108, width: 4, side: 'south' },
    spawn: { x: 108, z: 5.5, yaw: Math.PI },
    map: { col: 10, row: 2, span: 2 },
    fog: { color: '#0b0810', density: 0.015 },
  },
  // Phase 48 — 22e salle : Le Stud, écrin Art déco nuit bleue et or (Three Card Poker et Let It Ride).
  {
    id: 'stud',
    name: 'Le Stud',
    shortName: 'Le Stud',
    tagline: 'Écrin Art déco nuit bleue et or : Three Card Poker et Let It Ride au comptoir.',
    accent: '#e6c15c',
    bounds: { minX: 120, maxX: 132, minZ: 3, maxZ: 22 },
    door: { x: 126, width: 4, side: 'south' },
    spawn: { x: 126, z: 5.5, yaw: Math.PI },
    map: { col: 12, row: 2, span: 1 },
    fog: { color: '#060b1a', density: 0.014 },
  },
  // Étape 2 (phase 50) — 23e salle : Le Turf, hippodrome couvert Art déco nuit, vert profond et or.
  {
    id: 'turf',
    name: 'Le Turf',
    shortName: 'Le Turf',
    tagline: 'Hippodrome couvert : piste de terre, 8 partants et une course toutes les minutes.',
    accent: '#d9b24a',
    bounds: { minX: 120, maxX: 132, minZ: -27, maxZ: -3 },
    door: { x: 126, width: 4, side: 'north' },
    spawn: { x: 126, z: -5.5, yaw: 0 },
    map: { col: 13, row: 0, span: 1 },
    fog: { color: '#050d09', density: 0.013 },
  },
  // Étape 2 — 24e salle : Le Cercle, club privé feutré années 20 (Caribbean Stud et Casino War).
  {
    id: 'cercle',
    name: 'Le Cercle',
    shortName: 'Le Cercle',
    tagline: 'Club privé des années 20 : boiseries sombres, cuir vert et laiton doré.',
    accent: '#c9a24b',
    bounds: { minX: 132, maxX: 144, minZ: -27, maxZ: -3 },
    door: { x: 138, width: 4, side: 'north' },
    spawn: { x: 138, z: -5.5, yaw: 0 },
    map: { col: 14, row: 0, span: 1 },
    fog: { color: '#07100c', density: 0.014 },
  },
];

/** Soleil minimum d'accès au Cercle (en RC, hors mode démo). */
export const CERCLE_MIN_BALANCE = 20_000;

export const ROOM_MAP: Readonly<Record<RoomId, RoomDef>> = Object.fromEntries(
  ROOM_LIST.map((room) => [room.id, room]),
) as Record<RoomId, RoomDef>;

export function getRoom(id: RoomId): RoomDef {
  return ROOM_MAP[id];
}

/* ------------------------------------------------------------------ COQUE ÉTAPE 2
 * Rotonde d'accueil au nord du hall, trois ailes perpendiculaires (ouest, est,
 * nord) et une rotonde secondaire au bout de l'aile nord. Aucun couloir ne
 * traverse le bâtiment d'un bout à l'autre.
 */

export interface CorridorRect {
  id: 'hub' | 'west' | 'east' | 'north' | 'rotunda';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Rotonde d'accueil : prolonge le hall vers le nord et distribue les trois ailes. */
export const HUB: CorridorRect = { id: 'hub', minX: -7, maxX: 7, minZ: -13, maxZ: 3 };
/** Ailes : couloir ouest (gauche), est (droite), nord (tout droit). */
export const WING_CORRIDORS: readonly CorridorRect[] = [
  { id: 'west', minX: -83, maxX: -7, minZ: -8, maxZ: -2 },
  { id: 'east', minX: 7, maxX: 64, minZ: -8, maxZ: -2 },
  { id: 'north', minX: -3, maxX: 3, minZ: -88, maxZ: -13 },
];
/** Rotonde secondaire, au bout de l'aile nord. */
export const SECOND_ROTUNDA: CorridorRect = { id: 'rotunda', minX: -7, maxX: 7, minZ: -102, maxZ: -88 };
export const CORRIDOR_RECTS: readonly CorridorRect[] = [HUB, ...WING_CORRIDORS, SECOND_ROTUNDA];
/** Ouverture du hall vers la rotonde d'accueil (mur nord du hall, z = 3). */
export const HALL_NORTH_OPENING = { minX: -3, maxX: 3 } as const;

export function corridorRectAt(x: number, z: number): CorridorRect | null {
  for (const r of CORRIDOR_RECTS) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return r;
  }
  return null;
}

/* ------------------------------------------------------------------ ÉTAGE (ÉTAPE 3)
 * Mezzanine dans le hall (nord), escalier réel côté est, ascenseur côté ouest,
 * couloir d'étage au-dessus de la rotonde d'accueil et de l'aile nord.
 */
export interface Rect2D { minX: number; maxX: number; minZ: number; maxZ: number }

/** Mezzanine qui domine le hall, le long du mur nord. */
export const MEZZANINE: Rect2D = { minX: -15.6, maxX: 15.6, minZ: 3, maxZ: 9.4 };
/** Emprise de l'ascenseur (réservée dans la mezzanine et le hall). */
export const ELEVATOR_SHAFT: Rect2D = { minX: -15.8, maxX: -13.4, minZ: 7.4, maxZ: 9.4 };
/** Ouverture de la porte de l'ascenseur (mur est de la cabine). */
export const ELEVATOR_DOOR = { x: ELEVATOR_SHAFT.maxX, minZ: 7.9, maxZ: 8.9 } as const;
/** Escalier praticable du hall (bas au sud, haut au nord sur la mezzanine). */
export const STAIR: Rect2D & { topZ: number; bottomZ: number } = {
  minX: 10.2,
  maxX: 13.2,
  minZ: 9.4,
  maxZ: 16.4,
  topZ: 9.4,
  bottomZ: 16.4,
};
export const STAIR_STEPS = 16;

/** Couloirs du niveau 1 : au-dessus de la rotonde d'accueil et de l'aile nord. */
export const UPPER_CORRIDOR_RECTS: readonly CorridorRect[] = [
  { id: 'hub', minX: -7, maxX: 7, minZ: -13, maxZ: 3 },
  { id: 'north', minX: -3, maxX: 3, minZ: -88, maxZ: -13 },
];

export function upperCorridorRectAt(x: number, z: number): CorridorRect | null {
  for (const r of UPPER_CORRIDOR_RECTS) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return r;
  }
  return null;
}

export function inMezzanine(x: number, z: number): boolean {
  return x >= MEZZANINE.minX && x <= MEZZANINE.maxX && z >= MEZZANINE.minZ && z <= MEZZANINE.maxZ;
}

export function inElevatorShaft(x: number, z: number): boolean {
  return x >= ELEVATOR_SHAFT.minX && x <= ELEVATOR_SHAFT.maxX && z >= ELEVATOR_SHAFT.minZ && z <= ELEVATOR_SHAFT.maxZ;
}

export function inStair(x: number, z: number): boolean {
  return x >= STAIR.minX && x <= STAIR.maxX && z >= STAIR.topZ && z <= STAIR.bottomZ;
}

/** Hauteur du sol sur l'escalier (0 en bas, UPPER_Y en haut). */
export function stairHeightAt(x: number, z: number): number {
  if (!inStair(x, z)) return 0;
  const t = (STAIR.bottomZ - z) / (STAIR.bottomZ - STAIR.topZ);
  return Math.max(0, Math.min(UPPER_Y, t * UPPER_Y));
}

/** Renvoie la salle (ou le couloir) qui contient le point, ou null hors du bâtiment.
 * `level` absent : cherche les deux niveaux (compatibilité tests et outils) ;
 * `0` : rez-de-chaussée ; `1` : étage (mezzanine, couloir d'étage, salles du haut).
 */
export function getZoneAt(x: number, z: number, level?: 0 | 1): RoomZone | null {
  const testGround = level === undefined || level === 0;
  const testUpper = level === undefined || level === 1;
  for (const room of ROOM_LIST) {
    const upper = isUpperRoom(room.id);
    if (upper ? !testUpper : !testGround) continue;
    const b = placedBounds(room);
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return room.id;
  }
  if (testUpper && (inMezzanine(x, z) || upperCorridorRectAt(x, z))) return 'corridor';
  if (testGround && corridorRectAt(x, z)) return 'corridor';
  // Parvis extérieur devant la façade du hall (même zone que le couloir pour le HUD et l'ambiance).
  if (testGround && x >= PARVIS.minX && x <= PARVIS.maxX && z > PARVIS.minZ && z <= PARVIS.maxZ) return 'corridor';
  return null;
}

/** Franchissement de marche/descente toléré pour suivre l'escalier. */
export const STEP_UP = 0.38;
export const STEP_DOWN = 0.5;

/**
 * Surface praticable la plus haute sous les pieds du joueur (y courant).
 * Le sol du rez-de-chaussée (0) est toujours candidat ; l'escalier, la mezzanine,
 * le couloir d'étage et les salles du haut ne le sont que si le joueur est déjà
 * à leur hauteur ou à moins d'une marche. Hors de l'emprise de la cabine,
 * l'ascenseur est géré par la scène (cabine mobile).
 */
export function floorHeightAt(x: number, z: number, currentY = 0): number {
  let best = 0;
  const consider = (h: number) => {
    if (h <= currentY + STEP_UP + 1e-4 && h > best) best = h;
  };
  if (inStair(x, z)) consider(stairHeightAt(x, z));
  if (inMezzanine(x, z) && !inElevatorShaft(x, z)) consider(UPPER_Y);
  if (upperCorridorRectAt(x, z)) consider(UPPER_Y);
  for (const room of ROOM_LIST) {
    if (!isUpperRoom(room.id)) continue;
    const b = placedBounds(room);
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) consider(UPPER_Y);
  }
  return best;
}

export function zoneName(zone: RoomZone): string {
  return zone === 'corridor' ? CORRIDOR.name : ROOM_MAP[zone].name;
}

export function roomCenter(room: RoomDef): { x: number; z: number } {
  const b = placedBounds(room);
  return { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 };
}

/** Destination de téléportation (plan du casino, outils de développement) : point d'arrivée de la salle. */
export function teleportDestination(roomId: RoomId): { x: number; z: number; yaw: number } {
  const spawn = placedSpawn(getRoom(roomId));
  return { x: spawn.x, z: spawn.z, yaw: spawn.yaw };
}

/** Point d'entrée par la porte, côté couloir (utilisé pour placer les enseignes et les PNJ). */
export function doorCorridorPoint(room: RoomDef): { x: number; z: number } {
  // Repère local : la porte donne sur le couloir (mur nord z = CORRIDOR.minZ ou sud z = CORRIDOR.maxZ).
  const localX = room.door.x;
  const localZ = room.door.side === 'north' ? CORRIDOR.minZ : CORRIDOR.maxZ;
  if (placementFor(room.id).rotation === 0 && placementFor(room.id).x === 0 && placementFor(room.id).z === 0) {
    return { x: localX, z: localZ };
  }
  const p = placementFor(room.id);
  // Placements futurs (étape 2) : la porte et le couloir seront recalculés par la nouvelle coque.
  return { x: localX + p.x, z: localZ + p.z };
}
