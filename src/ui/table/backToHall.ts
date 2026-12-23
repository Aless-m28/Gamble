import { getCurrentGame } from '../../game/engineBridge';
import { useGameStore } from '../../game/store';
import { useTableStore } from '../../games/tableStore';
import { useSlotStore } from '../../slots/slotStore';
import { useQuizStore } from '../../games/studio/quizStore';

/**
 * Phase 40 — ferme proprement toutes les surfaces de jeu (table classique,
 * machine, overlays du Studio, des Enchères, du Baccarat Royal et de Cascades),
 * puis téléporte le joueur dans le hall.
 */
export function closeTableSurfaces(): void {
  try {
    useQuizStore.getState().close();
  } catch {
    /* store de quiz non chargé */
  }
  const table = useTableStore.getState();
  if (table.tableId) {
    if (table.overlay) table.closeOverlay();
    table.leaveTable();
  }
  const slot = useSlotStore.getState();
  if (slot.machineId) slot.leaveMachine();
  const g = useGameStore.getState();
  if (g.panel) g.closePanel();
  if (g.phase4) g.closePhase4();
  if (g.p12) g.closeP12();
  if (g.astral) g.closeAstral();
  if (g.fortuneWheel) g.closeFortuneWheel();
  if (g.p29) g.closeP29();
  if (g.bank) g.closeBank();
  if (g.quiz) g.closeQuiz();
  if (g.bjSwitch) g.closeSwitch();
  if (g.auction) g.closeAuction();
  if (g.cascades) g.closeCascades();
  if (g.baccaratRoyal) g.closeBaccaratRoyal();
  if (g.stud) g.closeStud();
  if (g.cercle) g.closeCercle();
  if (g.seat) g.leaveSeat();
}

/** Retour clair vers le hall depuis n'importe quelle table, machine ou overlay. */
export function backToHall(): void {
  closeTableSurfaces();
  const game = getCurrentGame();
  if (game) {
    game.returnToHall();
    return;
  }
  // Repli sans moteur 3D (tests, menu) : on remet l'état de jeu dans le hall.
  const s = useGameStore.getState();
  if (s.screen === 'playing') useGameStore.setState({ room: 'hall', paused: false, panel: null });
}
