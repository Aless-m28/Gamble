import type { Card } from '../games/blackjack';
import { evaluateRoulette, type RouletteBet } from '../games/roulette';
import type { useTableStore } from '../games/tableStore';

/**
 * Phase 47 (lot 9) — mise au point par URL pour voir les réactions de gain sans dépendre
 * du hasard : `?table=roulette&force=win` (numéro gagnant pour les mises posées) et
 * `?table=blackjack&force=payout` (main gagnante du joueur, blackjack naturel).
 * Réservé aux vérifications : sans le paramètre `force`, rien n'est modifié.
 */
export type ForceMode = 'win' | 'payout';

export function parseForce(search: string): ForceMode | null {
  const raw = new URLSearchParams(search).get('force');
  if (!raw) return null;
  const key = raw.trim().toLowerCase();
  return key === 'win' || key === 'payout' ? key : null;
}

/** Premier numéro (0 à 36) qui fait gagner au moins une mise posée ; null sans mise gagnante. */
export function rouletteWinningNumber(bets: readonly RouletteBet[]): number | null {
  for (let n = 0; n <= 36; n++) {
    if (evaluateRoulette(bets, n).totalReturned > 0) return n;
  }
  return null;
}

/**
 * Sabot fixe pour `force=payout` : la carte tirée est la dernière du tableau.
 * Ordre de tirage : A♠ (joueur), 9♥ (croupier visible), K♣ (joueur), 8♦ (croupier cachée).
 * Le joueur a un blackjack naturel (21 en deux cartes), le croupier 17 : le joueur gagne.
 */
export const BLACKJACK_PAYOUT_SHOE: readonly Card[] = [
  { rank: '8', suit: '♦' },
  { rank: 'K', suit: '♣' },
  { rank: '9', suit: '♥' },
  { rank: 'A', suit: '♠' },
];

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
