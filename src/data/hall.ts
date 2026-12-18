import { getRoom } from './rooms';

/**
 * Données historiques du hall principal. Le plan complet des salles et le point
 * d'apparition du joueur vivent dans `src/data/rooms.ts`.
 */
export const PLAYER_SPAWN = getRoom('hall').spawn;
