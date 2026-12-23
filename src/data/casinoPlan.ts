import { ROOM_LIST, type RoomId, type RoomZone } from './rooms';

/**
 * Plan « bâtiment » du Royale Casino : regroupe les 24 salles en ailes thématiques,
 * numérote les portes et donne les repères de la façade et du parvis.
 * Module pur (aucun import Three.js / React) : utilisé par la coque 3D, le plan (M)
 * et les tests.
 */

export type WingId = 'entree' | 'machines' | 'tables' | 'saveurs' | 'prestige';

export interface WingDef {
  id: WingId;
  name: string;
  shortName: string;
  tagline: string;
  /** Couleur d'accent de l'aile (bandeaux, plan, portails). */
  accent: string;
  /** Icône lisible dans le plan et les panneaux. */
  icon: string;
  /** Direction depuis le hall (pour les panneaux directionnels). */
  arrow: string;
}

export const WINGS: readonly WingDef[] = [
  {
    id: 'entree',
    name: 'Entrée & Hall d’accueil',
    shortName: 'Hall & Accueil',
    tagline: 'Façade, parvis, réception, Banque Royale et Roue de la Fortune.',
    accent: '#d4a53a',
    icon: '🏛️',
    arrow: '↓',
  },
  {
    id: 'machines',
    name: 'Aile Ouest · Machines à sous & Arcade',
    shortName: 'Machines & Arcade',
    tagline: 'Douze machines à sous, jackpot commun et salle Néon 80.',
    accent: '#ff3d6e',
    icon: '🎰',
    arrow: '←',
  },
  {
    id: 'tables',
    name: 'Aile des Tables & Tournois',
    shortName: 'Tables & Tournois',
    tagline: 'Blackjack, poker, roulette, craps, tournois et clubs de jeux de table.',
    accent: '#3d8bff',
    icon: '🃏',
    arrow: '→',
  },
  {
    id: 'saveurs',
    name: 'Aile Loisirs & Saveurs',
    shortName: 'Loisirs & Saveurs',
    tagline: 'Bar Le Royale, espace social, taverne, cabaret et Lagon.',
    accent: '#ff9f43',
    icon: '🍸',
    arrow: '→',
  },
  {
    id: 'prestige',
    name: 'Aile Prestige & Spectacles',
    shortName: 'Prestige & Spectacles',
    tagline: 'Salons privés, Belvédère, Studio, Terrasse Vista et High-Roller.',
    accent: '#8f7bff',
    icon: '✨',
    arrow: '→',
  },
];

export const WING_MAP: Readonly<Record<WingId, WingDef>> = Object.fromEntries(
  WINGS.map((w) => [w.id, w]),
) as Record<WingId, WingDef>;

const ROOM_WING: Record<RoomId, WingId> = {
  hall: 'entree',
  slots: 'machines',
  neon80: 'machines',
  blackjack: 'tables',
  poker: 'tables',
  roulette: 'tables',
  craps: 'tables',
  tournaments: 'tables',
  vip: 'tables',
  stud: 'tables',
  cercle: 'tables',
  encheres: 'tables',
  turf: 'tables',
  bar: 'saveurs',
  social: 'saveurs',
  taverne: 'saveurs',
  cabaret: 'saveurs',
  lagoon: 'saveurs',
  astral: 'prestige',
  prestige: 'prestige',
  belvedere: 'prestige',
  vista: 'prestige',
  studio: 'prestige',
  highroller: 'prestige',
};

/** Numéro de porte de chaque salle (01..24 ; le hall n'est pas numéroté). */
export const ROOM_NUMBER: Readonly<Record<RoomId, string>> = (() => {
  const out = {} as Record<RoomId, string>;
  let n = 0;
  for (const room of ROOM_LIST) {
    if (room.id === 'hall') out[room.id] = 'HALL';
    else {
      n += 1;
      out[room.id] = String(n).padStart(2, '0');
    }
  }
  return out;
})();

export function wingOfRoom(roomId: RoomId): WingDef {
  return WING_MAP[ROOM_WING[roomId] ?? 'tables'];
}

/** Aile affichée pour une zone (couloir / parvis : hall & accueil). */
export function wingOfZone(zone: RoomZone | null | undefined): WingDef {
  if (!zone || zone === 'corridor') return WING_MAP.entree;
  return wingOfRoom(zone);
}

export function roomsOfWing(wing: WingId): RoomId[] {
  return ROOM_LIST.filter((r) => ROOM_WING[r.id] === wing).map((r) => r.id);
}

/** Façade et parvis : entrée principale au sud du hall (x = 8.5, hors comptoir d'accueil et banque). */
export const ENTRANCE = {
  x: 8.5,
  z: 22,
  width: 5.2,
  height: 3.6,
  parvisMinX: 2,
  parvisMaxX: 15,
  parvisMinZ: 22,
  parvisMaxZ: 36,
} as const;

/** Libellé lisible d'une porte : « N° 07 · POKER ». */
export function doorLabel(roomId: RoomId): string {
  const room = ROOM_LIST.find((r) => r.id === roomId);
  if (!room) return '';
  const num = ROOM_NUMBER[roomId];
  return `${num === 'HALL' ? '' : `N° ${num} · `}${room.shortName.toUpperCase()}`;
}

/** Titre du portail d'aile survolé en marchant dans le couloir (bornes X). */
export function wingAtCorridorX(x: number): WingDef {
  if (x < -16) return WING_MAP.machines;
  if (x < 40) return WING_MAP.tables;
  if (x < 84) return WING_MAP.saveurs;
  return WING_MAP.prestige;
}
