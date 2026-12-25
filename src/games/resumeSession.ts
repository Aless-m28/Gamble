import { getTable } from '../data/tables';
import { getCurrentGame } from '../game/engineBridge';
import { useGameStore } from '../game/store';
import {
  readPersistedSession,
  readSlotSession,
  readTableSession,
  writeSlotSession,
  writeTableSession,
} from './sessionPersist';

/**
 * Lot 37 — reprise de la session sauvegardée (blackjack, roulette ou classic-slots).
 * Utilisée au chargement (App) et par le bouton « Reprendre ta partie » de l'accueil.
 * Aucun crédit/débit : on remet l'instantané juste après la téléportation (qui
 * appelle leaveTable/leaveMachine) puis on ouvre la table avec la mise déjà prête.
 */
export async function resumeSavedSession(): Promise<'table' | 'slot' | null> {
  const saved = readPersistedSession();
  if (!saved) return null;
  if ('tableId' in saved) {
    const tableId = saved.tableId;
    const def = getTable(tableId);
    if (!def || (def.kind !== 'blackjack' && def.kind !== 'roulette')) return null;
    const snapshot = readTableSession();
    const gs = useGameStore.getState();
    if (gs.screen === 'menu') gs.enterGame();
    const game = getCurrentGame();
    if (game) game.teleportToRoom(def.room);
    if (snapshot) writeTableSession(snapshot);
    const { useTableStore } = await import('./tableStore');
    useTableStore.getState().enterTable(tableId);
    return 'table';
  }
  const machineId = saved.machineId;
  const snapshot = readSlotSession();
  const gs = useGameStore.getState();
  if (gs.screen === 'menu') gs.enterGame();
  const game = getCurrentGame();
  if (game) game.teleportToRoom('slots');
  if (snapshot) writeSlotSession(snapshot);
  const { useSlotStore } = await import('../slots/slotStore');
  useSlotStore.getState().enterMachine(machineId);
  return 'slot';
}
