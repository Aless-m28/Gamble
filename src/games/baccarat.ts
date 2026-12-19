import type { Rng } from '../slots/rng';
import type { Card } from './blackjack';

/**
 * Baccarat Punto Banco — logique pure (Phase 4a, sabot 6 jeux et pas-à-pas Phase 21).
 * Sabot de 6 jeux (312 cartes), remélangé quand il reste moins de 52 cartes.
 * Le Joueur et le Banquier reçoivent 2 cartes ; une troisième carte est tirée
 * selon la table de tirage fixe (aucune décision de jeu).
 * Paiements : Joueur 1:1, Banquier 0,95:1 (commission de 5 %), Égalité 8:1.
 */

export const BACCARAT_DECKS = 6;
export const BACCARAT_RESHUFFLE_AT = 52;

/** RTP théoriques affichés (en %) pour un sabot de 6 jeux, commission 5 % comprise. */
export const BACCARAT_RTP = {
  player: 98.76,
  banker: 98.94,
  tie: 85.64,
} as const;

/** Explication du RTP affichée dans l’interface et les règles. */
export const BACCARAT_RTP_INFO = {
  fr: 'RTP théoriques sur 6 jeux : Joueur 98,76 %, Banque 98,94 % (commission de 5 % sur les gains), Égalité 85,64 % (paiement 8:1). En cas d’égalité, les mises Joueur et Banque sont rendues.',
  en: 'Theoretical RTP on 6 decks: Player 98.76%, Banker 98.94% (5% commission on winnings), Tie 85.64% (8:1 payout). On a tie, Player and Banker bets are returned.',
} as const;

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

/** Étapes de distribution du croupier : Joueur, Banque, Joueur, Banque puis 3e cartes éventuelles. */
export type BaccaratDealStep = 'player' | 'banker';

export function baccaratDealSteps(round: BaccaratRoundResult): BaccaratDealStep[] {
  const steps: BaccaratDealStep[] = ['player', 'banker', 'player', 'banker'];
  if (round.player.length >= 3) steps.push('player');
  if (round.banker.length >= 3) steps.push('banker');
  return steps;
}

export interface BaccaratReveal {
  playerCards: number;
  bankerCards: number;
  /** Nombre d’étapes déjà révélées. */
  step: number;
  totalSteps: number;
  done: boolean;
}

/** Cartes visibles après `step` étapes de distribution (0 = aucune carte retournée). */
export function baccaratReveal(round: BaccaratRoundResult, step: number): BaccaratReveal {
  const steps = baccaratDealSteps(round);
  const safe = Math.max(0, Math.min(steps.length, Math.floor(step)));
  let playerCards = 0;
  let bankerCards = 0;
  for (let i = 0; i < safe; i++) {
    if (steps[i] === 'player') playerCards += 1;
    else bankerCards += 1;
  }
  return { playerCards, bankerCards, step: safe, totalSteps: steps.length, done: safe >= steps.length };
}

export const BACCARAT_RULES =
  'Baccarat Punto Banco : sabot de 6 jeux (312 cartes), remélangé quand il reste moins de 52 cartes. ' +
  'Le Joueur et le Banquier reçoivent 2 cartes. Le Joueur tire à 5 ou moins et s’arrête à 6 ou 7 ; ' +
  'le Banquier tire à 5 ou moins, s’arrête à 6 ou 7 (et à 3 si la 3e carte du Joueur est un 8, etc. selon la table de tirage fixe). ' +
  'Le plus proche de 9 gagne. Joueur 1:1 (RTP 98,76 %), Banque 0,95:1 avec commission de 5 % (RTP 98,94 %), Égalité 8:1 (RTP 85,64 %). ' +
  'En cas d’Égalité, les mises Joueur et Banque sont rendues.';
