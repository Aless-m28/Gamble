import type { Rng } from '../slots/rng';

/**
 * Blackjack — logique pure (Phase 4a).
 * Sabot de 6 jeux (312 cartes) mélangé par Fisher-Yates.
 * Règles : le croupier tire jusqu'à 16 et reste à 17 (y compris 17 souple).
 * Blackjack naturel payé 3:2. Assurance payée 2:1 (moitié de la mise initiale).
 * Règle européenne « sans trou noir » : si aucune assurance n'est prise, le
 * croupier ne vérifie pas sa carte cachée avant la fin des actions du joueur.
 * Double sur toute main de deux cartes ; split jusqu'à 4 mains ; as séparés = une carte chacun.
 */

export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';
export type Suit = '♠' | '♥' | '♦' | '♣';

export interface Card {
  rank: Rank;
  suit: Suit;
}

export const BLACKJACK_DECKS = 6;
export const BLACKJACK_RESHUFFLE_AT = 78;
export const BLACKJACK_MAX_HANDS = 4;
export const BLACKJACK_RANK_VALUE: Readonly<Record<Rank, number>> = {
  A: 11,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  J: 10,
  Q: 10,
  K: 10,
};

const RANKS: readonly Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS: readonly Suit[] = ['♠', '♥', '♦', '♣'];

export function createBlackjackShoe(rng: Rng, decks = BLACKJACK_DECKS): Card[] {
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

/** Valeur d'une carte (l'as vaut 11 avant ajustement). */
export function cardValue(card: Card): number {
  return BLACKJACK_RANK_VALUE[card.rank];
}

/** Total d'une main : les as valent 11 puis 1 si nécessaire. `soft` = un as compte encore 11. */
export function handValue(cards: readonly Card[]): { total: number; soft: boolean } {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    if (card.rank === 'A') {
      aces += 1;
      total += 11;
    } else {
      total += cardValue(card);
    }
  }
  let softAces = aces;
  while (total > 21 && softAces > 0) {
    total -= 10;
    softAces -= 1;
  }
  return { total, soft: softAces > 0 };
}

export function isBlackjack(cards: readonly Card[]): boolean {
  return cards.length === 2 && handValue(cards).total === 21;
}

export function drawCard(shoe: Card[], rng: Rng): Card {
  if (shoe.length === 0) {
    shoe.push(...createBlackjackShoe(rng));
  }
  return shoe.pop() as Card;
}

export type HandResult = 'blackjack' | 'win' | 'push' | 'lose';

export interface BlackjackHand {
  cards: Card[];
  bet: number;
  doubled: boolean;
  fromSplit: boolean;
  done: boolean;
  result?: HandResult;
  /** Montant total crédité pour cette main (mise incluse) ; 0 si perdue. */
  returned?: number;
}

export type BlackjackPhase = 'insurance' | 'player' | 'dealer' | 'settled';

export interface BlackjackRound {
  initialBet: number;
  shoe: Card[];
  hands: BlackjackHand[];
  active: number;
  dealer: Card[];
  holeHidden: boolean;
  phase: BlackjackPhase;
  insuranceBet: number;
  insuranceResult?: 'win' | 'lose';
  dealerBlackjack: boolean;
  totalStaked: number;
  totalReturned: number;
}

function cloneHand(hand: BlackjackHand): BlackjackHand {
  return { ...hand, cards: [...hand.cards] };
}

function cloneRound(round: BlackjackRound): BlackjackRound {
  return {
    ...round,
    shoe: [...round.shoe],
    hands: round.hands.map(cloneHand),
    dealer: [...round.dealer],
  };
}

function advance(round: BlackjackRound): void {
  const next = round.hands.findIndex((h) => !h.done);
  if (next === -1) {
    round.phase = 'dealer';
  } else {
    round.active = next;
    round.phase = 'player';
  }
}

/** Démarre une main : mise débitée par l'appelant. La carte cachée reste cachée. */
export function startBlackjackRound(shoe: Card[], bet: number, rng: Rng): BlackjackRound {
  if (!Number.isFinite(bet) || bet <= 0) throw new Error('Mise invalide');
  const round: BlackjackRound = {
    initialBet: bet,
    shoe: [...shoe],
    hands: [{ cards: [], bet, doubled: false, fromSplit: false, done: false }],
    active: 0,
    dealer: [],
    holeHidden: true,
    phase: 'player',
    insuranceBet: 0,
    dealerBlackjack: false,
    totalStaked: bet,
    totalReturned: 0,
  };
  const hand = round.hands[0] as BlackjackHand;
  hand.cards.push(drawCard(round.shoe, rng));
  round.dealer.push(drawCard(round.shoe, rng));
  hand.cards.push(drawCard(round.shoe, rng));
  round.dealer.push(drawCard(round.shoe, rng));

  const up = round.dealer[0] as Card;
  if (up.rank === 'A') {
    round.phase = 'insurance';
  } else if (isBlackjack(hand.cards)) {
    round.phase = 'dealer';
  } else {
    round.phase = 'player';
  }
  return round;
}

/** L'assureur mise la moitié de la mise initiale, puis vérifie la carte cachée du croupier. */
export function takeInsurance(round: BlackjackRound): BlackjackRound {
  if (round.phase !== 'insurance') return round;
  const next = cloneRound(round);
  next.insuranceBet = next.initialBet / 2;
  next.totalStaked = round.initialBet + next.insuranceBet;
  const dealerBJ = handValue(next.dealer).total === 21;
  if (dealerBJ) {
    next.dealerBlackjack = true;
    next.holeHidden = false;
    settle(next);
  } else {
    const hand = next.hands[0] as BlackjackHand;
    next.phase = isBlackjack(hand.cards) ? 'dealer' : 'player';
  }
  return next;
}

/** Refuse l'assurance : le croupier ne vérifie pas sa carte cachée (règle sans trou noir). */
export function declineInsurance(round: BlackjackRound): BlackjackRound {
  if (round.phase !== 'insurance') return round;
  const next = cloneRound(round);
  const hand = next.hands[0] as BlackjackHand;
  next.phase = isBlackjack(hand.cards) ? 'dealer' : 'player';
  return next;
}

export function activeHand(round: BlackjackRound): BlackjackHand | null {
  if (round.phase !== 'player') return null;
  return round.hands[round.active] ?? null;
}

export function canDouble(round: BlackjackRound): boolean {
  const hand = activeHand(round);
  return hand !== null && hand.cards.length === 2 && !hand.doubled;
}

export function canSplit(round: BlackjackRound): boolean {
  const hand = activeHand(round);
  if (!hand || hand.cards.length !== 2 || round.hands.length >= BLACKJACK_MAX_HANDS) return false;
  const [a, b] = hand.cards as [Card, Card];
  if (cardValue(a) !== cardValue(b)) return false;
  // Un as séparé ne peut pas être re-séparé.
  if (hand.fromSplit && a.rank === 'A') return false;
  return true;
}

export function playerHit(round: BlackjackRound, rng: Rng): BlackjackRound {
  if (round.phase !== 'player') return round;
  const next = cloneRound(round);
  const hand = next.hands[next.active] as BlackjackHand;
  if (hand.done) return round;
  hand.cards.push(drawCard(next.shoe, rng));
  const value = handValue(hand.cards);
  if (value.total > 21) {
    hand.result = 'lose';
    hand.returned = 0;
    hand.done = true;
  } else if (value.total === 21) {
    hand.done = true;
  }
  if (hand.done) advance(next);
  return next;
}

export function playerStand(round: BlackjackRound): BlackjackRound {
  if (round.phase !== 'player') return round;
  const next = cloneRound(round);
  const hand = next.hands[next.active] as BlackjackHand;
  hand.done = true;
  advance(next);
  return next;
}

/** Double : la mise de la main est doublée, une seule carte est tirée, puis la main s'arrête. */
export function playerDouble(round: BlackjackRound, rng: Rng): BlackjackRound {
  if (round.phase !== 'player' || !canDouble(round)) return round;
  const next = cloneRound(round);
  const hand = next.hands[next.active] as BlackjackHand;
  next.totalStaked += hand.bet;
  hand.bet *= 2;
  hand.doubled = true;
  hand.cards.push(drawCard(next.shoe, rng));
  hand.done = true;
  if (handValue(hand.cards).total > 21) {
    hand.result = 'lose';
    hand.returned = 0;
  }
  advance(next);
  return next;
}

/** Split : deux cartes de même valeur → deux mains ; jusqu'à 4 mains ; as séparés = une carte chacun. */
export function playerSplit(round: BlackjackRound, rng: Rng): BlackjackRound {
  if (round.phase !== 'player' || !canSplit(round)) return round;
  const next = cloneRound(round);
  const hand = next.hands[next.active] as BlackjackHand;
  const [first, second] = hand.cards as [Card, Card];
  const isAces = first.rank === 'A';
  hand.cards = [first, drawCard(next.shoe, rng)];
  hand.fromSplit = true;
  hand.done = isAces;
  const extra: BlackjackHand = {
    cards: [second, drawCard(next.shoe, rng)],
    bet: hand.bet,
    doubled: false,
    fromSplit: true,
    done: isAces,
  };
  next.totalStaked += hand.bet;
  next.hands.splice(next.active + 1, 0, extra);
  next.hands[next.active] = hand;
  if (isAces) advance(next);
  return next;
}

/** Joue le croupier (tire à 16, reste à 17) puis règle toutes les mains. */
export function playDealer(round: BlackjackRound, rng: Rng): BlackjackRound {
  if (round.phase !== 'dealer') return round;
  const next = cloneRound(round);
  next.holeHidden = false;
  next.dealerBlackjack = isBlackjack(next.dealer);
  // Règle sans trou noir : si le croupier a un blackjack naturel, il ne tire pas.
  while (!next.dealerBlackjack && handValue(next.dealer).total < 17) {
    next.dealer.push(drawCard(next.shoe, rng));
  }
  settle(next);
  return next;
}

/**
 * Phase 18 — étape de croupier : retourne la carte cachée, tire UNE carte si le
 * total est inférieur à 17, puis règle la main dès que le croupier reste (17+).
 * Permet une annonce progressive des totaux (une carte toutes les ~900 ms).
 */
export function dealerStep(round: BlackjackRound, rng: Rng): BlackjackRound {
  if (round.phase !== 'dealer') return round;
  const next = cloneRound(round);
  next.holeHidden = false;
  next.dealerBlackjack = isBlackjack(next.dealer);
  if (!next.dealerBlackjack && handValue(next.dealer).total < 17) {
    next.dealer.push(drawCard(next.shoe, rng));
  }
  if (next.dealerBlackjack || handValue(next.dealer).total >= 17) {
    settle(next);
  }
  return next;
}

/** Vrai si le croupier doit encore tirer une carte (pour l'interface pas-à-pas). */
export function dealerMustDraw(round: BlackjackRound): boolean {
  return round.phase === 'dealer' && !isBlackjack(round.dealer) && handValue(round.dealer).total < 17;
}

function settle(round: BlackjackRound): void {
  const dealerValue = handValue(round.dealer);
  const dealerBust = dealerValue.total > 21;
  let returned = 0;
  for (const hand of round.hands) {
    const value = handValue(hand.cards);
    const natural = isBlackjack(hand.cards) && !hand.fromSplit && !hand.doubled;
    let result: HandResult;
    let amount = 0;
    if (hand.result === 'lose' || value.total > 21) {
      result = 'lose';
    } else if (round.dealerBlackjack) {
      if (natural) {
        result = 'push';
        amount = hand.bet;
      } else {
        result = 'lose';
      }
    } else if (natural) {
      result = 'blackjack';
      amount = hand.bet * 2.5;
    } else if (dealerBust) {
      result = 'win';
      amount = hand.bet * 2;
    } else if (value.total > dealerValue.total) {
      result = 'win';
      amount = hand.bet * 2;
    } else if (value.total === dealerValue.total) {
      result = 'push';
      amount = hand.bet;
    } else {
      result = 'lose';
    }
    hand.result = result;
    hand.returned = amount;
    returned += amount;
  }
  if (round.insuranceBet > 0) {
    if (round.dealerBlackjack) {
      round.insuranceResult = 'win';
      returned += round.insuranceBet * 3;
    } else {
      round.insuranceResult = 'lose';
    }
  }
  round.totalReturned = returned;
  round.phase = 'settled';
}

/** Indique si une nouvelle main peut être jouée (le sabot est mélangé sous 78 cartes). */
export function shouldReshuffle(shoe: readonly Card[]): boolean {
  return shoe.length < BLACKJACK_RESHUFFLE_AT;
}

export const BLACKJACK_RULES =
  'Sabot de 6 jeux. Le croupier tire à 16 et reste à 17. Blackjack naturel payé 3:2. Assurance pays 2:1. ' +
  'Double et split autorisés (jusqu’à 4 mains, as séparés = une carte). Règle européenne sans trou noir : sans assurance, le croupier ne vérifie sa carte cachée qu’à la fin.';
