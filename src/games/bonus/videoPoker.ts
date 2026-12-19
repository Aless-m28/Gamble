import { randomInt, type Rng } from '../../slots/rng';

/**
 * Poker vidéo « Jacks or Better » (Phase bonus 8) : machine solo à 5 cartes.
 * Le joueur reçoit 5 cartes, choisit celles à garder, remplace les autres,
 * puis la main finale est payée selon la table ci-dessous (multiplicateur de
 * la mise, mise comprise).
 */
export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface PlayingCard {
  rank: Rank;
  suit: Suit;
}

export type VideoPokerHand =
  | 'royal-flush'
  | 'straight-flush'
  | 'four-of-a-kind'
  | 'full-house'
  | 'flush'
  | 'straight'
  | 'three-of-a-kind'
  | 'two-pair'
  | 'jacks-or-better'
  | 'nothing';

export const VIDEO_POKER_HANDS: ReadonlyArray<{ hand: VideoPokerHand; label: string; multiplier: number }> = [
  { hand: 'royal-flush', label: 'Quinte royale', multiplier: 250 },
  { hand: 'straight-flush', label: 'Quinte couleur', multiplier: 50 },
  { hand: 'four-of-a-kind', label: 'Carré', multiplier: 25 },
  { hand: 'full-house', label: 'Full', multiplier: 9 },
  { hand: 'flush', label: 'Couleur', multiplier: 6 },
  { hand: 'straight', label: 'Suite', multiplier: 4 },
  { hand: 'three-of-a-kind', label: 'Brelan', multiplier: 3 },
  { hand: 'two-pair', label: 'Deux paires', multiplier: 2 },
  { hand: 'jacks-or-better', label: 'Paire de Valets ou mieux', multiplier: 1 },
  { hand: 'nothing', label: 'Rien', multiplier: 0 },
];

export const VIDEO_POKER_BETS = [10, 20, 50, 100] as const;
export const VIDEO_POKER_DEFAULT_BET = 10;

export function videoPokerMultiplier(hand: VideoPokerHand): number {
  return VIDEO_POKER_HANDS.find((h) => h.hand === hand)?.multiplier ?? 0;
}

export function videoPokerLabel(hand: VideoPokerHand): string {
  return VIDEO_POKER_HANDS.find((h) => h.hand === hand)?.label ?? 'Rien';
}

export function cardLabel(card: PlayingCard): string {
  const names: Record<number, string> = { 11: 'V', 12: 'D', 13: 'R', 14: 'A' };
  return `${names[card.rank] ?? String(card.rank)}${card.suit === 'spades' ? '♠' : card.suit === 'hearts' ? '♥' : card.suit === 'diamonds' ? '♦' : '♣'}`;
}

/** Jeu de 52 cartes dans un ordre déterministe. */
export function createDeck(): PlayingCard[] {
  const suits: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
  const deck: PlayingCard[] = [];
  for (const suit of suits) {
    for (let rank = 2; rank <= 14; rank += 1) deck.push({ rank: rank as Rank, suit });
  }
  return deck;
}

/** Mélange de Fisher–Yates avec le RNG fourni. */
export function shuffleDeck(rng: Rng): PlayingCard[] {
  const deck = createDeck();
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = randomInt(rng, i + 1);
    const tmp = deck[i]!;
    deck[i] = deck[j]!;
    deck[j] = tmp;
  }
  return deck;
}

function isStraight(sorted: readonly number[]): boolean {
  const uniq = Array.from(new Set(sorted));
  if (uniq.length !== 5) return false;
  const ascending = uniq.every((v, i) => i === 0 || v === uniq[i - 1]! + 1);
  if (ascending) return true;
  // As bas : A, 2, 3, 4, 5.
  return uniq[0] === 2 && uniq[1] === 3 && uniq[2] === 4 && uniq[3] === 5 && uniq[4] === 14;
}

/** Évalue une main de 5 cartes (Jacks or Better : seuls les valets ou mieux paient une paire). */
export function evaluateVideoPoker(cards: readonly PlayingCard[]): VideoPokerHand {
  if (cards.length !== 5) return 'nothing';
  const ranks = cards.map((c) => c.rank).sort((a, b) => a - b);
  const counts = new Map<number, number>();
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
  const groups = Array.from(counts.values()).sort((a, b) => b - a);
  const flush = cards.every((c) => c.suit === cards[0]!.suit);
  const straight = isStraight(ranks);
  if (flush && straight && ranks[0] === 10) return 'royal-flush';
  if (flush && straight) return 'straight-flush';
  if (groups[0] === 4) return 'four-of-a-kind';
  if (groups[0] === 3 && groups[1] === 2) return 'full-house';
  if (flush) return 'flush';
  if (straight) return 'straight';
  if (groups[0] === 3) return 'three-of-a-kind';
  if (groups[0] === 2 && groups[1] === 2) return 'two-pair';
  if (groups[0] === 2) {
    const pairRank = Array.from(counts.entries()).find(([, n]) => n === 2)?.[0] ?? 0;
    if (pairRank >= 11) return 'jacks-or-better';
  }
  return 'nothing';
}

export interface VideoPokerDeal {
  hand: PlayingCard[];
  deck: PlayingCard[];
}

/** Distribue 5 cartes depuis un jeu mélangé ; le reste du jeu sert au tirage. */
export function dealVideoPoker(rng: Rng): VideoPokerDeal {
  const deck = shuffleDeck(rng);
  return { hand: deck.slice(0, 5), deck: deck.slice(5) };
}

/** Remplace les cartes non gardées par les premières du jeu restant. */
export function drawVideoPoker(
  hand: readonly PlayingCard[],
  held: readonly boolean[],
  deck: readonly PlayingCard[],
): { hand: PlayingCard[]; used: number } {
  const next = [...hand];
  let used = 0;
  for (let i = 0; i < 5; i += 1) {
    if (!held[i]) {
      const card = deck[used];
      if (card) next[i] = card;
      used += 1;
    }
  }
  return { hand: next, used };
}

/**
 * Stratégie de base Jacks or Better 9/6 (Phase 18) : cartes à garder pour une
 * main initiale. RTP mesuré ≈ 96,8 % (optimal 99,54 %). Fonction pure, testée.
 */
export function chooseVideoPokerHolds(hand: readonly PlayingCard[]): boolean[] {
  const held = [false, false, false, false, false];
  if (hand.length !== 5) return held;
  const pre = evaluateVideoPoker(hand);
  const counts = new Map<number, number>();
  for (const c of hand) counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
  const maxCount = Math.max(...counts.values());
  const ranks = hand.map((c) => c.rank);
  const HIGH = [11, 12, 13, 14];
  const bySuit = new Map<Suit, number[]>();
  hand.forEach((c, idx) => {
    const arr = bySuit.get(c.suit) ?? [];
    arr.push(idx);
    bySuit.set(c.suit, arr);
  });
  if (pre !== 'nothing') {
    if (pre === 'two-pair') return hand.map((c) => (counts.get(c.rank) ?? 0) >= 2);
    if (pre === 'jacks-or-better' || pre === 'three-of-a-kind' || pre === 'four-of-a-kind') {
      return hand.map((c) => (counts.get(c.rank) ?? 0) === maxCount);
    }
    return [true, true, true, true, true];
  }
  // 4 cartes de la même couleur (couleur ou quinte flush potentielles).
  for (const arr of bySuit.values()) {
    if (arr.length === 4) return hand.map((_, idx) => arr.includes(idx));
  }
  // 4 cartes d'une suite ouverte (ou A-2-3-4-5).
  const uniq = [...new Set(ranks)].sort((a, b) => a - b);
  if (uniq.length === 4) {
    const asc = uniq.every((v, i) => i === 0 || v === uniq[i - 1]! + 1);
    const aceLow = uniq[0] === 2 && uniq[1] === 3 && uniq[2] === 4 && uniq[3] === 14;
    const openEnd = asc && uniq[0]! >= 2 && uniq[0]! <= 10 && uniq[3]! <= 13;
    if (openEnd || aceLow) return hand.map((c) => uniq.includes(c.rank));
  }
  // 3 cartes d'une quinte royale (même couleur, 10/V/D/R/A).
  for (const arr of bySuit.values()) {
    const royal = arr.filter((idx) => (hand[idx]?.rank ?? 0) >= 10);
    if (royal.length >= 3) return hand.map((_c, idx) => arr.includes(idx) && royal.includes(idx));
  }
  // Paire (y compris petite paire : mieux que tout défausser).
  const pair = [...counts.entries()].find(([, n]) => n === 2)?.[0];
  if (pair !== undefined) return hand.map((c) => c.rank === pair);
  // Deux cartes hautes (V, D, R, A) ou une seule carte haute.
  const highIdx = hand.map((c, idx) => ({ c, idx })).filter(({ c }) => HIGH.includes(c.rank));
  if (highIdx.length >= 2) {
    const sorted = [...highIdx].sort((a, b) => b.c.rank - a.c.rank).slice(0, 2);
    return hand.map((_, idx) => sorted.some((x) => x.idx === idx));
  }
  if (highIdx.length === 1) return hand.map((_, idx) => idx === highIdx[0]!.idx);
  return held;
}

/** Gain total (mise comprise) d'une main finale pour une mise donnée. */
export function videoPokerPayout(
  cards: readonly PlayingCard[],
  bet: number,
): { hand: VideoPokerHand; multiplier: number; win: number } {
  const hand = evaluateVideoPoker(cards);
  const multiplier = videoPokerMultiplier(hand);
  const stake = Math.max(0, Math.round(bet));
  return { hand, multiplier, win: stake * multiplier };
}
