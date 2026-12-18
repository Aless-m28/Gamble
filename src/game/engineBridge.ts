import type { Game } from './Game';

/** Pont entre l'interface React et le moteur 3D (instance unique). */
let currentGame: Game | null = null;

export function setCurrentGame(game: Game | null): void {
  currentGame = game;
}

export function getCurrentGame(): Game | null {
  return currentGame;
}
