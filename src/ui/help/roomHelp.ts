/** Identifiants d'aide des salles et résolution légère (sans le contenu d'aide). */
export const ROOM_HELP_IDS = [
  'room-hall',
  'room-slots',
  'room-blackjack',
  'room-poker',
  'room-roulette',
  'room-craps',
  'room-tournaments',
  'room-vip',
  'room-social',
  'room-bar',
  'room-astral',
  'room-taverne',
  'room-prestige',
  'room-cabaret',
  'room-belvedere',
  'room-turf',
] as const;

export type RoomHelpId = (typeof ROOM_HELP_IDS)[number];

/** Identifiant d'aide à utiliser pour une salle (HUD 3D). */
export function roomHelpId(room: string): RoomHelpId {
  const id = `room-${room}`;
  return (ROOM_HELP_IDS as readonly string[]).includes(id) ? (id as RoomHelpId) : 'room-hall';
}
