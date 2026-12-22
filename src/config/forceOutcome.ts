import type { Card } from '../games/blackjack';
import { evaluateRoulette, type RouletteBet } from '../games/roulette';
import type { useTableStore } from '../games/tableStore';

/**
 * Phase 47 (lot 9/10) — mise au point par URL pour voir les réactions de gain et de perte
 * sans dépendre du hasard : `?table=roulette&force=win`, `?table=blackjack&force=payout`,
 * `?table=baccarat&force=payout`, `?table=craps&force=payout` et `?table=craps&force=seven-out`.
 * Réservé aux vérifications : sans le paramètre `force`, rien n'est modifié.
 */
export type ForceMode = 'win' | 'payout' | 'seven-out';

export function parseForce(search: string): ForceMode | null {
  const raw = new URLSearchParams(search).get('force');
  if (!raw) return null;
  const key = raw.trim().toLowerCase();
  return key === 'win' || key === 'payout' || key === 'seven-out' ? key : null;
}

/** Premier numéro (0 à 36) qui fait gagner au moins une mise posée ; null sans mise gagnante. */
export function rouletteWinningNumber(bets: readonly RouletteBet[]): number | null {
  for (let n = 0; n <= 36; n++) {
    if (evaluateRoulette(bets, n).totalReturned > 0) return n;
  }
  return null;
}

/**
 * Sabot fixe pour `force=payout` au blackjack : la carte tirée est la dernière du tableau.
 * Ordre de tirage : A♠ (joueur), 9♥ (croupier visible), K♣ (joueur), 8♦ (croupier cachée).
 * Le joueur a un blackjack naturel (21 en deux cartes), le croupier 17 : le joueur gagne.
 */
export const BLACKJACK_PAYOUT_SHOE: readonly Card[] = [
  { rank: '8', suit: '♦' },
  { rank: 'K', suit: '♣' },
  { rank: '9', suit: '♥' },
  { rank: 'A', suit: '♠' },
];

/**
 * Sabot fixe pour `force=payout` au baccara : la carte tirée est la dernière du tableau.
 * Ordre de tirage : Joueur 9♠ puis K♥ (total 9, naturel), Banque 4♦ puis 2♣ (total 6).
 * Les deux premières cartes du tableau restent dans le sabot après la donne.
 */
export const BACCARAT_PAYOUT_SHOE: readonly Card[] = [
  { rank: '3', suit: '♣' },
  { rank: '3', suit: '♦' },
  { rank: '2', suit: '♣' },
  { rank: '4', suit: '♦' },
  { rank: 'K', suit: '♥' },
  { rank: '9', suit: '♠' },
];

/** Dé aux sommes gagnantes pour un Pass Line quand un point est établi (point répété). */
const CRAPS_POINT_DICE: Readonly<Record<number, [number, number]>> = {
  4: [2, 2],
  5: [2, 3],
  6: [3, 3],
  8: [4, 4],
  9: [4, 5],
  10: [5, 5],
};

/**
 * Dé imposés aux craps pour les tests : `payout` = 7 au lancer d'ouverture puis point répété ;
 * `seven-out` = 7 quand un point est établi (perte Pass), sinon 3 (craps, perte Pass au come-out).
 */
export function crapsForceDice(point: number | null, mode: 'payout' | 'seven-out'): [number, number] {
  if (mode === 'seven-out') return point === null ? [1, 2] : [3, 4];
  if (point === null) return [3, 4];
  return CRAPS_POINT_DICE[point] ?? [3, 4];
}

type TableStore = typeof useTableStore;

/** Sans numéro imposé par l'appelant, `force=win` choisit un numéro gagnant pour les mises en cours. */
export function applyRouletteWinForce(store: TableStore): void {
  const original = store.getState().spinRoulette;
  store.setState({
    spinRoulette: (forcedResult?: number) => {
      if (forcedResult !== undefined) return original(forcedResult);
      const n = rouletteWinningNumber(store.getState().rouletteBets);
      return original(n ?? undefined);
    },
  });
}

/** Sans sabot imposé par l'appelant, `force=payout` distribue le sabot gagnant fixe. */
export function applyBlackjackPayoutForce(store: TableStore): void {
  const original = store.getState().dealBlackjack;
  store.setState({
    dealBlackjack: (forcedShoe?: Card[]) => original(forcedShoe ?? [...BLACKJACK_PAYOUT_SHOE]),
  });
}

/** Sans sabot imposé par l'appelant, `force=payout` au baccara distribue le sabot Joueur 9 / Banque 6. */
export function applyBaccaratPayoutForce(store: TableStore): void {
  const original = store.getState().dealBaccarat;
  store.setState({
    dealBaccarat: (forcedShoe?: Card[]) => original(forcedShoe ?? [...BACCARAT_PAYOUT_SHOE]),
  });
}

/** Aux craps, `force=payout` ou `force=seven-out` choisit les dés ; un dé imposé par l'appelant reste prioritaire. */
export function applyCrapsForce(store: TableStore, mode: 'payout' | 'seven-out'): void {
  const original = store.getState().rollCraps;
  store.setState({
    rollCraps: (forcedDice?: [number, number]) => {
      if (forcedDice !== undefined) return original(forcedDice);
      return original(crapsForceDice(store.getState().crapsPoint, mode));
    },
  });
}
