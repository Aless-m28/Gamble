import type { RoomId } from '../rooms';

/**
 * Emplacements de la salle des machines (Phase 23) : 12 machines en 3 rangées
 * larges et aérées de 4 machines chacune (8 historiques + 4 nouvelles).
 */
export interface SlotRoomPlacement {
  /** Identifiant de la configuration (voir `src/data/machines`). */
  id: string;
  position: [number, number];
  rotationY: number;
  /** Rangée de la salle (pour les tests et la déco). */
  row: 'north' | 'island' | 'south';
}

const COLUMNS = [-36.9, -32.7, -27.3, -23.1] as const;

export const SLOT_ROOM_PLACEMENTS: readonly SlotRoomPlacement[] = [
  // Rangée nord (mur du fond), face au sud.
  { id: 'classic-slots', position: [COLUMNS[0], -24.8], rotationY: 0, row: 'north' },
  { id: 'golden-fortune', position: [COLUMNS[1], -24.8], rotationY: 0, row: 'north' },
  { id: 'lucky-seven', position: [COLUMNS[2], -24.8], rotationY: 0, row: 'north' },
  { id: 'royal-diamonds', position: [COLUMNS[3], -24.8], rotationY: 0, row: 'north' },
  // Îlot central, face au sud.
  { id: 'neon-nights', position: [COLUMNS[0], -16.5], rotationY: 0, row: 'island' },
  { id: 'cosmic-jackpot', position: [COLUMNS[1], -16.5], rotationY: 0, row: 'island' },
  { id: 'royal-five', position: [COLUMNS[2], -16.5], rotationY: 0, row: 'island' },
  { id: 'double-bonus', position: [COLUMNS[3], -16.5], rotationY: 0, row: 'island' },
  // Rangée sud, face au nord.
  { id: 'pirate-gold', position: [COLUMNS[0], -8.2], rotationY: Math.PI, row: 'south' },
  { id: 'las-vegas-retro', position: [COLUMNS[1], -8.2], rotationY: Math.PI, row: 'south' },
  { id: 'expanding-crown', position: [COLUMNS[2], -8.2], rotationY: Math.PI, row: 'south' },
  { id: 'shared-jackpot', position: [COLUMNS[3], -8.2], rotationY: Math.PI, row: 'south' },
];

/** Les 3 machines bonus historiques ne sont plus dans la salle (12 machines en Phase 23). */
export const BONUS_SLOT_ROOM_PLACEMENTS: readonly SlotRoomPlacement[] = [];

/** Toutes les machines présentes dans la salle : exactement 12. */
export const ALL_SLOT_ROOM_PLACEMENTS: readonly SlotRoomPlacement[] = [...SLOT_ROOM_PLACEMENTS, ...BONUS_SLOT_ROOM_PLACEMENTS];

export const SLOT_ROOM_ID: RoomId = 'slots';
