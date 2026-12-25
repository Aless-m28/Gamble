import { getTable } from '../data/tables';
import { getCurrentGame } from '../game/engineBridge';
import { useGameStore } from '../game/store';
import { useProfile, withResumeGuard } from '../progression/profileStore';
import {
  readCercleSession,
  readPersistedSession,
  readSlotSession,
  readStudSession,
  readTableSession,
  writeCercleSession,
  writeSlotSession,
  writeStudSession,
  writeTableSession,
} from './sessionPersist';

/**
 * Lot 37/38/39/47 — reprise de la session sauvegardée (tables classiques, machines
 * classic-slots/royal-five, Cercle, Stud et Le Turf). Utilisée par « Reprendre ta partie ».
 * Aucun crédit/débit : on remet l'instantané juste après la téléportation (qui
 * appelle leaveTable/leaveMachine) puis on ouvre la surface avec la main prête.
 * Les vérifications de succès sont suspendues pendant la reprise pour ne jamais
 * verser une récompense en attente ; seul le succès « Retour au tapis » (XP, 0 RC)
 * est enregistré.
 */
export async function resumeSavedSession(): Promise<'table' | 'slot' | 'cercle' | 'stud' | 'turf' | null> {
  const saved = readPersistedSession();
  if (!saved) return null;
  if ('turf' in saved) {
    return withResumeGuard(async () => {
      const gs = useGameStore.getState();
      if (gs.screen === 'menu') gs.enterGame();
      const game = getCurrentGame();
      if (game) game.teleportToRoom('turf');
      useProfile.getState().recordSessionResume();
      return 'turf' as const;
    });
  }
  if ('cercleGame' in saved) {
    const { cercleGame, tableId } = saved;
    const def = getTable(tableId);
    if (!def || (def.kind !== 'caribbeanstud' && def.kind !== 'casinowar')) return null;
    if (def.kind !== cercleGame) return null;
    return withResumeGuard(async () => {
      const snapshot = readCercleSession();
      const gs = useGameStore.getState();
      if (gs.screen === 'menu') gs.enterGame();
      const game = getCurrentGame();
      if (game) game.teleportToRoom('cercle');
      if (snapshot) writeCercleSession(snapshot);
      const { useCercleTableStore } = await import('./cercle/cercleTableStore');
      useCercleTableStore.getState().enter(cercleGame, tableId);
      useGameStore.getState().openCercle(cercleGame, tableId);
      useProfile.getState().recordSessionResume();
      return 'cercle' as const;
    });
  }
  if ('studGame' in saved) {
    const { studGame, tableId } = saved;
    const def = getTable(tableId);
    if (!def || (def.kind !== 'threecard' && def.kind !== 'letitride')) return null;
    if (def.kind !== studGame) return null;
    return withResumeGuard(async () => {
      const snapshot = readStudSession();
      const gs = useGameStore.getState();
      if (gs.screen === 'menu') gs.enterGame();
      const game = getCurrentGame();
      if (game) game.teleportToRoom('stud');
      if (snapshot) writeStudSession(snapshot);
      const { useStudTableStore } = await import('./stud/studTableStore');
      useStudTableStore.getState().enter(studGame, tableId);
      useGameStore.getState().openStud(studGame, tableId);
      useProfile.getState().recordSessionResume();
      return 'stud' as const;
    });
  }
  if ('tableId' in saved) {
    const tableId = saved.tableId;
    const def = getTable(tableId);
    if (!def || (def.kind !== 'blackjack' && def.kind !== 'roulette')) return null;
    return withResumeGuard(async () => {
      const snapshot = readTableSession();
      const gs = useGameStore.getState();
      if (gs.screen === 'menu') gs.enterGame();
      const game = getCurrentGame();
      if (game) game.teleportToRoom(def.room);
      if (snapshot) writeTableSession(snapshot);
      const { useTableStore } = await import('./tableStore');
      useTableStore.getState().enterTable(tableId);
      useProfile.getState().recordSessionResume();
      return 'table' as const;
    });
  }
  const machineId = saved.machineId;
  return withResumeGuard(async () => {
    const snapshot = readSlotSession();
    const gs = useGameStore.getState();
    if (gs.screen === 'menu') gs.enterGame();
    const game = getCurrentGame();
    if (game) game.teleportToRoom('slots');
    if (snapshot) writeSlotSession(snapshot);
    const { useSlotStore } = await import('../slots/slotStore');
    useSlotStore.getState().enterMachine(machineId);
    useProfile.getState().recordSessionResume();
    return 'slot' as const;
  });
}
