import type { Rng } from '../slots/rng';
import { createPokerDeck, type Card, type Rank } from './poker';

/**
 * Three Card Poker — moteur de règles pur (aucune dépendance au rendu).
 * - Ante + Play (mise Play = Ante), cote joueur 1:1.
 * - Le croupier se qualifie avec Dame ou mieux (carte haute Dame incluse, ou toute paire+).
 * - Croupier non qualifié : le Play est payé 1:1 et l'Ante est rendu.
 * - Fold : l'Ante est perdu (le Pair Plus éventuel reste réglé sur les cartes du joueur).
 * - Bonus Ante (table standard 5-4-1) : quinte flush 5:1, brelan 4:1, suite 1:1
 *   (payé si le joueur joue, quelle que soit la main du croupier).
 *   Note : la table « couleur 4:1, suite 3:1 » donne un RTP de 123,7 % (avantage joueur),
 *   incompatible avec le RTP cible de ~97,4 % ; la table standard est donc utilisée.
 * - Pair Plus (optionnel) : paire 1:1, couleur 4:1, suite 6:1, brelan 30:1, quinte flush 40:1.
 * Ordre des mains à 3 cartes : quinte flush > brelan > suite > couleur > paire > carte haute.
 */

export type { Card };
export type ThreeCardCategory = 0 | 1 | 2 | 3 | 4 | 5;

export const THREE_CARD_CATEGORY_LABEL: Record<ThreeCardCategory, string> = {
  0: 'Carte haute',
  1: 'Paire',
  2: 'Couleur',
  3: 'Suite',
  4: 'Brelan',
  5: 'Quinte flush',
};

export interface ThreeCardValue {
  category: ThreeCardCategory;
  /** Départage lexicographique (du plus fort au plus faible). */
  tiebreak: number[];
  name: string;
}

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

function rankLabel(value: number): string {
  if (value === 14) return 'as';
  if (value === 13) return 'roi';
  if (value === 12) return 'dame';
  if (value === 11) return 'valet';
  return String(value);
}

/** Évalue une main de 3 cartes (règle du Three Card Poker : la suite bat la couleur). */
export function evaluateThreeCards(cards: readonly Card[]): ThreeCardValue {
  if (cards.length !== 3) throw new Error('evaluateThreeCards attend 3 cartes');
  const values = cards.map((c) => RANK_ORDER[c.rank]).sort((a, b) => b - a) as [number, number, number];
  const [hi, mid, lo] = values;
  const flush = cards.every((c) => c.suit === cards[0]!.suit);
  const trips = hi === mid && mid === lo;
  const pair = !trips && (hi === mid || mid === lo);
  let straightHigh = 0;
  if (hi - lo === 2 && hi > mid && mid > lo) straightHigh = hi;
  else if (hi === 14 && mid === 3 && lo === 2) straightHigh = 3; // A-2-3
  if (straightHigh > 0 && flush) {
    return { category: 5, tiebreak: [straightHigh], name: `Quinte flush (${rankLabel(straightHigh)} haut)` };
  }
  if (trips) {
    return { category: 4, tiebreak: [hi], name: `Brelan de ${rankLabel(hi)}s` };
  }
  if (straightHigh > 0) {
    return { category: 3, tiebreak: [straightHigh], name: `Suite (${rankLabel(straightHigh)} haut)` };
  }
  if (flush) {
    return { category: 2, tiebreak: [hi, mid, lo], name: `Couleur (${rankLabel(hi)} haut)` };
  }
  if (pair) {
    if (hi === mid) return { category: 1, tiebreak: [hi, lo], name: `Paire de ${rankLabel(hi)}s` };
    return { category: 1, tiebreak: [mid, hi], name: `Paire de ${rankLabel(mid)}s` };
  }
  return { category: 0, tiebreak: [hi, mid, lo], name: `Carte haute (${rankLabel(hi)} haut)` };
}

/** Compare deux mains de 3 cartes : > 0 si a gagne, < 0 si b gagne, 0 si égalité. */
export function compareThreeCards(a: ThreeCardValue, b: ThreeCardValue): number {
  if (a.category !== b.category) return a.category - b.category;
  const len = Math.max(a.tiebreak.length, b.tiebreak.length);
  for (let i = 0; i < len; i++) {
    const d = (a.tiebreak[i] ?? 0) - (b.tiebreak[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** Le croupier se qualifie avec Dame ou mieux (carte haute Dame incluse, ou paire ou mieux). */
export function dealerQualifies(value: ThreeCardValue): boolean {
  return value.category >= 1 || (value.tiebreak[0] ?? 0) >= 12;
}

/** Stratégie optimale Ante + Play : jouer Q-6-4 ou mieux, sinon se coucher. */
export function shouldPlayThreeCard(value: ThreeCardValue): boolean {
  const threshold: ThreeCardValue = { category: 0, tiebreak: [12, 6, 4], name: 'Q-6-4' };
  return compareThreeCards(value, threshold) >= 0;
}

/** Bonus Ante (table standard 5-4-1) : multiplicateur de gain (hors mise) selon la main du joueur. */
export function anteBonusMultiplier(value: ThreeCardValue): number {
  switch (value.category) {
    case 5:
      return 5;
    case 4:
      return 4;
    case 3:
      return 1;
    default:
      return 0;
  }
}

/** Pair Plus : multiplicateur de gain (hors mise) selon la main du joueur. */
export function pairPlusMultiplier(value: ThreeCardValue): number {
  switch (value.category) {
    case 5:
      return 40;
    case 4:
      return 30;
    case 3:
      return 6;
    case 2:
      return 4;
    case 1:
      return 1;
    default:
      return 0;
  }
}

export interface ThreeCardDeal {
  /** Sabot mélangé de 52 cartes (les cartes distribuées en sont les 6 premières). */
  deck: Card[];
  playerCards: Card[];
  dealerCards: Card[];
}

/** Distribue 3 cartes au joueur et 3 au croupier, une par une, depuis un sabot de 52 cartes mélangé. */
export function dealThreeCard(rng: Rng): ThreeCardDeal {
  const deck = createPokerDeck(rng);
  const playerCards = [deck[0] as Card, deck[2] as Card, deck[4] as Card];
  const dealerCards = [deck[1] as Card, deck[3] as Card, deck[5] as Card];
  return { deck, playerCards, dealerCards };
}

export type ThreeCardAction = 'fold' | 'play';

export interface ThreeCardBets {
  ante: number;
  /** Mise Play ; par défaut égale à l'Ante. */
  play?: number;
  /** Mise Pair Plus optionnelle (0 ou absente = pas de Pair Plus). */
  pairPlus?: number;
}

export interface ThreeCardSettlement {
  action: ThreeCardAction;
  qualified: boolean;
  /** Résultat global de la main. */
  result: 'win' | 'lose' | 'push' | 'fold';
  anteOutcome: 'win' | 'lose' | 'push' | 'fold';
  playOutcome: 'win' | 'lose' | 'push' | 'none';
  anteBonusMultiplier: number;
  /** Gain du bonus Ante (hors mise). */
  anteBonus: number;
  pairPlusMultiplier: number;
  /** Somme totale rendue sur le Pair Plus (mise comprise, 0 si perdu). */
  pairPlusReturn: number;
  /** Profit net du Pair Plus. */
  pairPlusProfit: number;
  /** Total des mises engagées (l'Ante seul en cas de Fold). */
  wagered: number;
  /** Somme totale rendue au joueur (mises rendues + gains). */
  returned: number;
  /** Profit net du joueur (returned - wagered). */
  net: number;
}

/** Règle de paiement rendu par rendu pour une main terminée. */
export function settleThreeCard(
  action: ThreeCardAction,
  playerCards: readonly Card[],
  dealerCards: readonly Card[],
  bets: ThreeCardBets,
): ThreeCardSettlement {
  const playerValue = evaluateThreeCards(playerCards);
  const dealerValue = evaluateThreeCards(dealerCards);
  const qualified = dealerQualifies(dealerValue);
  const ante = bets.ante;
  const pairPlus = bets.pairPlus ?? 0;
  const play = action === 'play' ? (bets.play ?? ante) : 0;
  const wagered = ante + play + pairPlus;

  let returned = 0;
  let anteOutcome: ThreeCardSettlement['anteOutcome'];
  let playOutcome: ThreeCardSettlement['playOutcome'];
  let result: ThreeCardSettlement['result'];

  if (action === 'fold') {
    anteOutcome = 'fold';
    playOutcome = 'none';
    result = 'fold';
  } else if (!qualified) {
    // Croupier non qualifié : l'Ante est rendu, le Play est payé 1:1.
    returned += ante;
    anteOutcome = 'push';
    returned += play * 2;
    playOutcome = 'win';
    result = 'win';
  } else {
    const cmp = compareThreeCards(playerValue, dealerValue);
    if (cmp > 0) {
      returned += ante * 2 + play * 2;
      anteOutcome = 'win';
      playOutcome = 'win';
      result = 'win';
    } else if (cmp === 0) {
      returned += ante + play;
      anteOutcome = 'push';
      playOutcome = 'push';
      result = 'push';
    } else {
      anteOutcome = 'lose';
      playOutcome = 'lose';
      result = 'lose';
    }
  }

  // Bonus Ante : payé sur la main du joueur si le joueur a joué (pas en cas de Fold).
  const anteBonusMult = action === 'play' ? anteBonusMultiplier(playerValue) : 0;
  const anteBonus = ante * anteBonusMult;
  returned += anteBonus;

  // Pair Plus : réglé sur les cartes du joueur uniquement, même en cas de Fold.
  const ppMult = pairPlusMultiplier(playerValue);
  const pairPlusReturn = pairPlus > 0 && ppMult > 0 ? pairPlus * (1 + ppMult) : 0;
  returned += pairPlusReturn;

  return {
    action,
    qualified,
    result,
    anteOutcome,
    playOutcome,
    anteBonusMultiplier: anteBonusMult,
    anteBonus,
    pairPlusMultiplier: ppMult,
    pairPlusReturn,
    pairPlusProfit: pairPlusReturn - pairPlus,
    wagered,
    returned,
    net: returned - wagered,
  };
}

export interface ThreeCardRound {
  playerCards: Card[];
  dealerCards: Card[];
  playerValue: ThreeCardValue;
  dealerValue: ThreeCardValue;
  qualified: boolean;
  action: ThreeCardAction;
  settlement: ThreeCardSettlement;
}

export type ThreeCardDecision = (value: ThreeCardValue, cards: readonly Card[]) => ThreeCardAction;

/** Joue une main complète : distribution, décision (Q-6-4 par défaut) et paiement. */
export function playThreeCard(
  rng: Rng,
  options: { ante?: number; pairPlus?: number; decision?: ThreeCardDecision } = {},
): ThreeCardRound {
  const ante = options.ante ?? 1;
  const { playerCards, dealerCards } = dealThreeCard(rng);
  const playerValue = evaluateThreeCards(playerCards);
  const dealerValue = evaluateThreeCards(dealerCards);
  const decision = options.decision ?? ((value: ThreeCardValue) => (shouldPlayThreeCard(value) ? 'play' : 'fold'));
  const action = decision(playerValue, playerCards);
  const settlement = settleThreeCard(action, playerCards, dealerCards, { ante, pairPlus: options.pairPlus ?? 0 });
  return {
    playerCards,
    dealerCards,
    playerValue,
    dealerValue,
    qualified: settlement.qualified,
    action,
    settlement,
  };
}

export interface ThreeCardRtpResult {
  /** RTP en pourcentage sur le total misé (Ante + Play) : total rendu / total misés. */
  rtp: number;
  /** RTP en pourcentage par unité d'Ante : 100 + profit net / total des Antes. */
  rtpPerAnte: number;
  hands: number;
  plays: number;
  folds: number;
  totalAnte: number;
  totalWagered: number;
  totalReturned: number;
  totalNet: number;
}

/** Simulation RTP Ante + Play, sans Pair Plus, stratégie Q-6-4, sur `hands` mains (100 000 par défaut). */
export function measureThreeCardRtp(rng: Rng, hands = 100_000): ThreeCardRtpResult {
  let totalAnte = 0;
  let totalWagered = 0;
  let totalReturned = 0;
  let totalNet = 0;
  let plays = 0;
  let folds = 0;
  for (let i = 0; i < hands; i++) {
    const round = playThreeCard(rng);
    totalAnte += 1;
    totalWagered += round.settlement.wagered;
    totalReturned += round.settlement.returned;
    totalNet += round.settlement.net;
    if (round.action === 'play') plays++;
    else folds++;
  }
  return {
    rtp: totalWagered > 0 ? (totalReturned / totalWagered) * 100 : 0,
    rtpPerAnte: totalAnte > 0 ? 100 + (totalNet / totalAnte) * 100 : 0,
    hands,
    plays,
    folds,
    totalAnte,
    totalWagered,
    totalReturned,
    totalNet,
  };
}
