import type { Rng } from '../slots/rng';
import { createPokerDeck, evaluateFive, type Card, type HandValue, type Rank } from './poker';

/**
 * Let It Ride — moteur de règles pur (aucune dépendance au rendu).
 * - Trois mises égales (1, 2, 3). La mise 1 reste toujours.
 * - Après les 3 premières cartes, le joueur peut retirer la mise 2.
 * - Après la 4e carte (1re carte du croupier), il peut retirer la mise 3.
 * - Le croupier reçoit 2 cartes, partagées ; le paiement se fait sur les cartes du joueur seulement
 *   (3 cartes du joueur + 2 cartes du croupier), avec l'évaluateur de poker existant (evaluateFive).
 * - Table standard : paire de 10 ou mieux 1:1, deux paires 2:1, brelan 3:1, suite 5:1,
 *   couleur 8:1, full 11:1, carré 50:1, quinte flush 200:1, quinte flush royale 1000:1.
 *   En dessous : perdu. (La table réduite 200/50/25 donne un RTP de ~94,8 %, incompatible
 *   avec le RTP cible de ~97,2 % ; la table standard est donc utilisée.)
 */

export type { Card };
export const LET_IT_RIDE_PAYTABLE = {
  pairOfTensOrBetter: 1,
  twoPair: 2,
  threeOfAKind: 3,
  straight: 5,
  flush: 8,
  fullHouse: 11,
  fourOfAKind: 50,
  straightFlush: 200,
  royalFlush: 1000,
} as const;

const RANK_ORDER: Readonly<Record<Rank, number>> = {
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

function rankOf(card: Card): number {
  return RANK_ORDER[card.rank];
}

/** Multiplicateur de gain (hors mise) pour une main de 5 cartes du joueur. */
export function letItRideMultiplier(hand: HandValue): number {
  switch (hand.category) {
    case 9:
      return LET_IT_RIDE_PAYTABLE.royalFlush;
    case 8:
      return LET_IT_RIDE_PAYTABLE.straightFlush;
    case 7:
      return LET_IT_RIDE_PAYTABLE.fourOfAKind;
    case 6:
      return LET_IT_RIDE_PAYTABLE.fullHouse;
    case 5:
      return LET_IT_RIDE_PAYTABLE.flush;
    case 4:
      return LET_IT_RIDE_PAYTABLE.straight;
    case 3:
      return LET_IT_RIDE_PAYTABLE.threeOfAKind;
    case 2:
      return LET_IT_RIDE_PAYTABLE.twoPair;
    case 1:
      return (hand.tiebreak[0] ?? 0) >= 10 ? LET_IT_RIDE_PAYTABLE.pairOfTensOrBetter : 0;
    default:
      return 0;
  }
}

/**
 * Décision de la mise 2 après les 3 premières cartes (stratégie optimale) :
 * - main déjà payante (paire de 10 ou mieux, brelan) ;
 * - 3 cartes à une quinte flush royale ;
 * - 3 cartes de même couleur consécutives (3-4-5 et plus, sauf A-2-3 et 2-3-4) ;
 * - 3 cartes de même couleur avec 1 trou et au moins 1 carte haute (10+) ;
 * - 3 cartes de même couleur avec 2 trous et au moins 2 cartes hautes (10+).
 * Un as pris en bas (A-2-4, A-3-4) ne compte pas comme carte haute.
 */
export function shouldKeepSecondBet(cards: readonly Card[]): boolean {
  if (cards.length !== 3) throw new Error('shouldKeepSecondBet attend 3 cartes');
  const ranks = cards.map(rankOf).sort((a, b) => a - b) as [number, number, number];
  const [r1, r2, r3] = ranks;
  const suited = cards.every((c) => c.suit === cards[0]!.suit);

  // Main déjà payante : brelan, ou paire de 10 ou mieux.
  if (r1 === r2 && r2 === r3) return true;
  if ((r1 === r2 && r1 >= 10) || (r2 === r3 && r2 >= 10)) return true;
  if (!suited) return false;

  // Cartes de même couleur : tirage de quinte flush.
  const span = r3 - r1;
  if (span === 2) {
    // Consécutif : 3-4-5 jusqu'à Q-K-A (A-2-3 et 2-3-4 retirés).
    return r1 >= 3;
  }
  // Un as en bas (A-2-4, A-3-4) ne compte pas comme carte haute.
  const aceLow = r1 === 2 && r3 === 14 && (r2 === 3 || r2 === 4);
  const highCards = cards.filter((c) => rankOf(c) >= 10 && !(aceLow && c.rank === 'A')).length;
  if (span === 3) return highCards >= 1;
  if (span === 4) return highCards >= 2;
  return false;
}

/**
 * Décision de la mise 3 après la 4e carte (cartes du joueur + 1re carte du croupier) :
 * - main déjà payante (paire de 10 ou mieux, deux paires, brelan ou mieux) ;
 * - 4 cartes de même couleur (tirage couleur) ;
 * - 4 cartes consécutives à quinte ouverte (les deux bouts) avec au moins une carte haute (10+).
 */
export function shouldKeepThirdBet(cards: readonly Card[]): boolean {
  if (cards.length !== 4) throw new Error('shouldKeepThirdBet attend 4 cartes');
  const ranks = cards.map(rankOf).sort((a, b) => a - b);
  const suited = cards.every((c) => c.suit === cards[0]!.suit);

  const counts = new Map<number, number>();
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const top = groups[0]!;
  if (top[1] >= 3) return true; // brelan ou carré
  if (top[1] === 2) {
    if (groups[1]?.[1] === 2) return true; // deux paires
    if (top[0] >= 10) return true; // paire de 10 ou mieux
  }
  if (suited) return true; // 4 cartes de même couleur

  // Quinte ouverte : 4 rangs consécutifs complétables par le bas et par le haut.
  const unique = [...new Set(ranks)];
  if (unique.length !== 4) return false;
  if (unique[3]! - unique[0]! !== 3) return false;
  const lowEnd = unique[0]! - 1; // 1 = as pris en bas
  const highEnd = unique[3]! + 1;
  const openEnded = highEnd <= 14 && (lowEnd >= 2 || unique[0] === 2);
  if (!openEnded) return false;
  return unique.some((r) => r >= 10);
}

export interface LetItRideDeal {
  /** Sabot mélangé de 52 cartes (les cartes distribuées en sont les 5 premières). */
  deck: Card[];
  /** 3 cartes du joueur. */
  playerCards: Card[];
  /** 2 cartes du croupier, partagées et révélées une par une. */
  dealerCards: Card[];
}

/** Distribue 3 cartes au joueur puis 2 cartes au croupier depuis un sabot de 52 cartes mélangé. */
export function dealLetItRide(rng: Rng): LetItRideDeal {
  const deck = createPokerDeck(rng);
  const playerCards = [deck[0] as Card, deck[1] as Card, deck[2] as Card];
  const dealerCards = [deck[3] as Card, deck[4] as Card];
  return { deck, playerCards, dealerCards };
}

export interface LetItRideKeep {
  /** La mise 2 reste-t-elle en jeu après les 3 premières cartes ? */
  second: boolean;
  /** La mise 3 reste-t-elle en jeu après la 4e carte ? */
  third: boolean;
}

export interface LetItRideSettlement {
  hand: HandValue;
  multiplier: number;
  /** Mises conservées : la mise 1 reste toujours. */
  kept: [boolean, boolean, boolean];
  /** Total des mises conservées. */
  wagered: number;
  /** Somme totale rendue (mises conservées + gains, 0 si main perdante). */
  returned: number;
  /** Profit net du joueur. */
  net: number;
}

/** Paiement rendu par rendu d'une main de Let It Ride. */
export function settleLetItRide(
  playerCards: readonly Card[],
  dealerCards: readonly Card[],
  bets: readonly [number, number, number],
  keep: LetItRideKeep,
): LetItRideSettlement {
  if (playerCards.length !== 3) throw new Error('settleLetItRide attend 3 cartes du joueur');
  if (dealerCards.length !== 2) throw new Error('settleLetItRide attend 2 cartes du croupier');
  const hand = evaluateFive([...playerCards, ...dealerCards]);
  const multiplier = letItRideMultiplier(hand);
  const kept: [boolean, boolean, boolean] = [true, keep.second, keep.third];
  const wagered = bets.reduce((sum, bet, i) => sum + (kept[i] ? bet : 0), 0);
  const returned = multiplier > 0 ? wagered * (1 + multiplier) : 0;
  return { hand, multiplier, kept, wagered, returned, net: returned - wagered };
}

export interface LetItRideRound extends LetItRideSettlement {
  playerCards: Card[];
  dealerCards: Card[];
}

/** Joue une main complète avec la stratégie optimale (mises égales, 1 par défaut). */
export function playLetItRide(
  rng: Rng,
  bets: readonly [number, number, number] = [1, 1, 1],
): LetItRideRound {
  const { playerCards, dealerCards } = dealLetItRide(rng);
  const second = shouldKeepSecondBet(playerCards);
  const third = shouldKeepThirdBet([...playerCards, dealerCards[0] as Card]);
  const settlement = settleLetItRide(playerCards, dealerCards, bets, { second, third });
  return { playerCards, dealerCards, ...settlement };
}

export interface LetItRideRtpResult {
  /** RTP en pourcentage : total rendu / total des mises conservées (stratégie optimale). */
  rtp: number;
  hands: number;
  totalWagered: number;
  totalReturned: number;
  totalNet: number;
}

/** Simulation RTP avec stratégie optimale sur `hands` mains (100 000 par défaut), trois mises égales de 1. */
export function measureLetItRideRtp(rng: Rng, hands = 100_000): LetItRideRtpResult {
  let totalWagered = 0;
  let totalReturned = 0;
  let totalNet = 0;
  for (let i = 0; i < hands; i++) {
    const round = playLetItRide(rng);
    totalWagered += round.wagered;
    totalReturned += round.returned;
    totalNet += round.net;
  }
  return {
    rtp: totalWagered > 0 ? (totalReturned / totalWagered) * 100 : 0,
    hands,
    totalWagered,
    totalReturned,
    totalNet,
  };
}
