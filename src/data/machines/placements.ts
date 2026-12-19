import type { RoomId } from '../rooms';

/**
 * Emplacements des 10 machines à sous dans la salle des machines (Phase 3).
 * Chaque machine utilise sa configuration propre (thème, symboles, jackpot, mises).
 */
export interface SlotRoomPlacement {
  /** Identifiant de la configuration (voir `src/data/machines`). */
  id: string;
  position: [number, number];
  rotationY: number;
  /** Rangée de la salle (pour les tests et la déco). */
  row: 'north' | 'island' | 'south';
}

export const SLOT_ROOM_PLACEMENTS: readonly SlotRoomPlacement[] = [
  // Rangée nord (mur du fond), face au sud.
  { id: 'classic-slots', position: [-36.6, -25.7], rotationY: 0, row: 'north' },
  { id: 'golden-fortune', position: [-33.4, -25.7], rotationY: 0, row: 'north' },
  { id: 'lucky-seven', position: [-30.2, -25.7], rotationY: 0, row: 'north' },
  { id: 'dragon-treasure', position: [-27.0, -25.7], rotationY: 0, row: 'north' },
  { id: 'royal-diamonds', position: [-23.8, -25.7], rotationY: 0, row: 'north' },
  // Îlot central, face au sud.
  { id: 'neon-nights', position: [-34.5, -15.5], rotationY: 0, row: 'island' },
  { id: 'ancient-egypt', position: [-30.0, -15.5], rotationY: 0, row: 'island' },
  { id: 'cosmic-jackpot', position: [-25.5, -15.5], rotationY: 0, row: 'island' },
  // Rangée sud, de part et d'autre de la porte, face au nord.
  { id: 'pirate-gold', position: [-37.6, -4.5], rotationY: Math.PI, row: 'south' },
  { id: 'mythic-legends', position: [-22.4, -4.5], rotationY: Math.PI, row: 'south' },
];

/**
 * Phase bonus 9 : les 3 machines exclusives (Las Vegas Retro, Wild West, Atlantide)
 * sont désormais placées dans la salle des machines, sur une rangée dédiée face au sud.
 */
export const BONUS_SLOT_ROOM_PLACEMENTS: readonly SlotRoomPlacement[] = [
  { id: 'las-vegas-retro', position: [-33.6, -20.5], rotationY: 0, row: 'north' },
  { id: 'wild-west', position: [-30.0, -20.5], rotationY: 0, row: 'north' },
  { id: 'atlantis', position: [-26.4, -20.5], rotationY: 0, row: 'north' },
];

/** Toutes les machines présentes dans la salle : les 10 de la spécification + les 3 exclusives. */
export const ALL_SLOT_ROOM_PLACEMENTS: readonly SlotRoomPlacement[] = [...SLOT_ROOM_PLACEMENTS, ...BONUS_SLOT_ROOM_PLACEMENTS];

export const SLOT_ROOM_ID: RoomId = 'slots';
