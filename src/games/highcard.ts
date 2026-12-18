import type { Rng } from '../slots/rng';

/**
 * High Card (Phase 4c) : duel de cartes contre le croupier.
 * Une carte est tirée de chaque côté ; la plus haute gagne (As fort), égalité = mise remboursée.
 */
export type HighCardSuit = '♠' | '♥' | '♦' | '♣';

export interface HighCardCard {
  rank: number; // 2..14 (14 = As)
  suit: HighCardSuit;
}

export type HighCardResult = 'win' | 'lose' | 'push';

export interface HighCardRound {
  player: HighCardCard;
  dealer: HighCardCard;
  result: HighCardResult;
  staked: number;
  returned: number;
  net: number;
}

const SUITS: readonly HighCardSuit[] = ['♠', '♥', '♦', '♣'];
const RANK_LABELS: Record<number, string> = { 11: 'V', 12: 'D', 13: 'R', 14: 'A' };

export function rankLabel(rank: number): string {
  return RANK_LABELS[rank] ?? String(rank);
}

export function cardLabel(card: HighCardCard): string {
  return `${rankLabel(card.rank)}${card.suit}`;
}

/** Tire deux cartes distinctes (le croupier ne peut pas avoir la même carte que le joueur). */
export function dealHighCard(rng: Rng): { player: HighCardCard; dealer: HighCardCard } {
  const draw = (): HighCardCard => ({
    rank: 2 + Math.floor(rng() * 13),
    suit: SUITS[Math.floor(rng() * 4)] ?? '♠',
  });
  const player = draw();
  let dealer = draw();
  let guard = 0;
  while (dealer.rank === player.rank && dealer.suit === player.suit && guard < 20) {
    dealer = draw();
    guard += 1;
  }
  return { player, dealer };
}

export function compareHighCard(player: HighCardCard, dealer: HighCardCard): HighCardResult {
  if (player.rank > dealer.rank) return 'win';
  if (player.rank < dealer.rank) return 'lose';
  return 'push';
}

/** Règle une manche : victoire 1:1 (retour 2×), égalité remboursée, défaite 0. */
export function resolveHighCard(stake: number, player: HighCardCard, dealer: HighCardCard): HighCardRound {
  const bet = Math.max(0, Math.round(stake));
  const result = compareHighCard(player, dealer);
  const returned = result === 'win' ? bet * 2 : result === 'push' ? bet : 0;
  return { player, dealer, result, staked: bet, returned, net: returned - bet };
}

export const HIGH_CARD_RULES =
  'Une carte face visible pour vous, une pour le croupier. La plus haute carte gagne : As > Roi > Dame > Valet > 10 … > 2. ' +
  'Les couleurs ne départagent pas. Victoire : gain 1:1 (vous récupérez le double de votre mise). Égalité : mise remboursée. ' +
  'Défaite : mise perdue.';
