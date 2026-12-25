import { getCurrentGame } from '../../game/engineBridge';
import { useGameStore } from '../../game/store';

/**
 * Lot 32 — bouton retour Android (et Échap) : ferme le panneau ou l'overlay
 * ouvert, sinon revient au hall. Ne quitte jamais la partie ni la page par
 * surprise. Un seul niveau est traité par appui.
 */

/** Vrai si un appui retour doit être intercepté (partie en cours ou surface ouverte). */
export function isBackGuarded(): boolean {
  const s = useGameStore.getState();
  if (s.screen === 'playing') return true;
  return (
    s.panel !== null ||
    s.p41 !== null ||
    s.bank ||
    s.phase4 !== null ||
    s.p12 !== null ||
    s.astral !== null ||
    s.fortuneWheel ||
    s.p29 !== null ||
    s.stud !== null ||
    s.cercle !== null ||
    s.quiz ||
    s.bjSwitch ||
    s.auction ||
    s.cascades ||
    s.baccaratRoyal
  );
}

/** Repli sans moteur 3D : ferme la surface ouverte, sinon renvoie dans le hall. */
function fallbackBack(): boolean {
  const s = useGameStore.getState();
  if (s.p41) {
    s.closeP41();
    return true;
  }
  if (s.bank) {
    s.closeBank();
    return true;
  }
  if (s.phase4) {
    s.closePhase4();
    return true;
  }
  if (s.p29) {
    s.closeP29();
    return true;
  }
  if (s.stud) {
    s.closeStud();
    return true;
  }
  if (s.cercle) {
    s.closeCercle();
    return true;
  }
  if (s.quiz) {
    s.closeQuiz();
    return true;
  }
  if (s.bjSwitch) {
    s.closeSwitch();
    return true;
  }
  if (s.auction) {
    s.closeAuction();
    return true;
  }
  if (s.cascades) {
    s.closeCascades();
    return true;
  }
  if (s.baccaratRoyal) {
    s.closeBaccaratRoyal();
    return true;
  }
  if (s.fortuneWheel) {
    s.closeFortuneWheel();
    return true;
  }
  if (s.p12) {
    s.closeP12();
    return true;
  }
  if (s.astral) {
    s.closeAstral();
    return true;
  }
  if (s.panel) {
    s.closePanel();
    return true;
  }
  if (s.seat) {
    s.leaveSeat();
    return true;
  }
  if (s.screen === 'playing') {
    useGameStore.setState({ room: 'hall', panel: null, paused: false });
    return true;
  }
  return false;
}

/** Exécute une action « retour » (Échap ou bouton Android). Retourne true si quelque chose a été fermé / ramené au hall. */
export function performBack(): boolean {
  const game = getCurrentGame();
  if (game) {
    game.handleBackButton();
    return true;
  }
  return fallbackBack();
}

/**
 * Branche le bouton retour Android / navigateur (`popstate`).
 * Une entrée d'historique sentinelle est posée dès qu'une partie ou surface est
 * ouverte ; un retour consomme cette entrée, exécute `performBack()`, puis repose
 * une sentinelle tant que la partie reste ouverte. Sans partie ouverte, le
 * retour redevient le comportement normal du navigateur.
 */
export function installBackNavigation(win: Window | undefined = typeof window === 'undefined' ? undefined : window): () => void {
  if (!win) return () => {};
  let pushed = false;

  const sync = () => {
    const need = isBackGuarded();
    if (need && !pushed) {
      if (!win.history.state || win.history.state.__royaleBack !== true) {
        win.history.pushState({ ...(win.history.state ?? {}), __royaleBack: true }, '', win.location.href);
      }
      pushed = true;
    } else if (!need) {
      pushed = false;
    }
  };

  const onPop = () => {
    if (!isBackGuarded()) {
      pushed = false;
      return;
    }
    performBack();
    if (isBackGuarded()) {
      win.history.pushState({ ...(win.history.state ?? {}), __royaleBack: true }, '', win.location.href);
      pushed = true;
    } else {
      pushed = false;
    }
  };

  const unsubscribe = useGameStore.subscribe(sync);
  sync();
  win.addEventListener('popstate', onPop);
  return () => {
    win.removeEventListener('popstate', onPop);
    unsubscribe();
  };
}
