import type { Rng } from '../slots/rng';
import type { Card } from './blackjack';

/**
 * Baccarat Punto Banco — logique pure (Phase 4a).
 * Sabot de 8 jeux. Le Joueur et le Banquier reçoivent 2 cartes ; une troisième
 * carte est tirée selon la table de tirage fixe (aucune décision de jeu).
 * Paiements : Joueur 1:1, Banquier 0,95:1 (commission de 5 %), Égalité 8:1.
 */

export const BACCARAT_DECKS = 8;
export const BACCARAT_RESHUFFLE_AT = 40;

const RANKS: readonly Card['rank'][] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS: readonly Card['suit'][] = ['♠', '♥', '♦', '♣'];

export function createBaccaratShoe(rng: Rng, decks = BACCARAT_DECKS): Card[] {
  const shoe: Card[] = [];
  for (let d = 0; d < decks; d++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) shoe.push({ rank, suit });
    }
  }
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    const tmp = shoe[i] as Card;
    shoe[i] = shoe[j] as Card;
    shoe[j] = tmp;
  }
  return shoe;
}

/** Valeur baccarat d'une carte : as = 1, figures et 10 = 0, sinon la valeur faciale. */
export function baccaratCardValue(card: Card): number {
  if (card.rank === 'A') return 1;
  if (card.rank === '10' || card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') return 0;
  return Number(card.rank);
}

/** Total modulo 10 d'une main (0 à 9). */
export function baccaratTotal(cards: readonly Card[]): number {
  return cards.reduce((sum, card) => sum + baccaratCardValue(card), 0) % 10;
}

export function isNatural(cards: readonly Card[]): boolean {
  return cards.length === 2 && (baccaratTotal(cards) === 8 || baccaratTotal(cards) === 9);
}

/** Le Joueur tire une troisième carte sur 0 à 5, reste sur 6 ou 7. */
export function playerDraws(playerTotal: number): boolean {
  return playerTotal <= 5;
}

/**
 * Table de tirage complète du Banquier.
 * `playerThird` vaut la valeur (0 à 9) de la 3e carte du Joueur, ou null si le Joueur est resté.
 */
export function bankerDraws(bankerTotal: number, playerThird: number | null): boolean {
  if (bankerTotal >= 8) return false;
  if (playerThird === null) return bankerTotal <= 5;
  switch (bankerTotal) {
    case 0:
    case 1:
    case 2:
      return true;
    case 3:
      return playerThird !== 8;
    case 4:
      return playerThird >= 2 && playerThird <= 7;
    case 5:
      return playerThird >= 4 && playerThird <= 7;
    case 6:
      return playerThird === 6 || playerThird === 7;
    default:
      return false; // 7 : reste
  }
}

export type BaccaratOutcome = 'player' | 'banker' | 'tie';

export interface BaccaratRoundResult {
  player: Card[];
  banker: Card[];
  playerTotal: number;
  bankerTotal: number;
  outcome: BaccaratOutcome;
  natural: boolean;
  playerThirdValue: number | null;
}

export interface BaccaratDealResult {
  round: BaccaratRoundResult;
  /** Sabot restant après la donne. */
  shoe: Card[];
}

/** Donne une main complète de baccarat à partir du sabot fourni. */
export function playBaccarat(shoe: readonly Card[]): BaccaratDealResult {
  const deck = [...shoe];
  if (deck.length < 6) throw new Error('Sabot insuffisant pour une main de baccarat');
  const draw = () => deck.pop() as Card;
  const player: Card[] = [draw(), draw()];
  const banker: Card[] = [draw(), draw()];
  const natural = isNatural(player) || isNatural(banker);
  let playerThirdValue: number | null = null;
  if (!natural) {
    const pTotal = baccaratTotal(player);
    if (playerDraws(pTotal)) {
      const third = draw();
      player.push(third);
      playerThirdValue = baccaratCardValue(third);
    }
    const bTotal = baccaratTotal(banker);
    if (bankerDraws(bTotal, playerThirdValue)) {
      banker.push(draw());
    }
  }
  const playerTotal = baccaratTotal(player);
  const bankerTotal = baccaratTotal(banker);
  const outcome: BaccaratOutcome = playerTotal > bankerTotal ? 'player' : bankerTotal > playerTotal ? 'banker' : 'tie';
  return {
    round: { player, banker, playerTotal, bankerTotal, outcome, natural, playerThirdValue },
    shoe: deck,
  };
}

export interface BaccaratBets {
  player: number;
  banker: number;
  tie: number;
}

export interface BaccaratPayoutLine {
  bet: 'player' | 'banker' | 'tie';
  amount: number;
  won: boolean;
  /** Montant total crédité (mise incluse). */
  returned: number;
}

export interface BaccaratPayouts {
  totalBet: number;
  totalReturned: number;
  net: number;
  lines: BaccaratPayoutLine[];
}

export function baccaratBankerProfit(bet: number): number {
  // Commission de 5 % : 0,95 × mise. Arrondi au centième pour rester exact.
  return Math.round(bet * 0.95 * 100) / 100;
}

/** Calcule les paiements : Joueur 1:1, Banque 0,95:1, Égalité 8:1. */
export function baccaratPayouts(bets: BaccaratBets, outcome: BaccaratOutcome): BaccaratPayouts {
  const lines: BaccaratPayoutLine[] = [
    {
      bet: 'player',
      amount: bets.player,
      won: outcome === 'player' && bets.player > 0,
      // Égalité : la mise Joueur est rendue (push).
      returned: outcome === 'player' ? bets.player * 2 : outcome === 'tie' ? bets.player : 0,
    },
    {
      bet: 'banker',
      amount: bets.banker,
      won: outcome === 'banker' && bets.banker > 0,
      // Égalité : la mise Banque est rendue (push).
      returned: outcome === 'banker' ? bets.banker + baccaratBankerProfit(bets.banker) : outcome === 'tie' ? bets.banker : 0,
    },
    {
      bet: 'tie',
      amount: bets.tie,
      won: outcome === 'tie' && bets.tie > 0,
      returned: outcome === 'tie' ? bets.tie * 9 : 0,
    },
  ];
  const totalBet = bets.player + bets.banker + bets.tie;
  const totalReturned = Math.round(lines.reduce((sum, l) => sum + l.returned, 0) * 100) / 100;
  return { totalBet, totalReturned, net: Math.round((totalReturned - totalBet) * 100) / 100, lines };
}

export function shouldReshuffleBaccarat(shoe: readonly Card[]): boolean {
  return shoe.length < BACCARAT_RESHUFFLE_AT;
}

export const BACCARAT_RULES =
  'Baccarat Punto Banco : le Joueur et le Banquier reçoivent 2 cartes, la 3e suit la table de tirage fixe. ' +
  'Le plus proche de 9 gagne. Joueur 1:1, Banque 0,95:1 (commission 5 %), Égalité 8:1. ' +
  'En cas d’Égalité, les mises Joueur et Banque sont rendues.';
