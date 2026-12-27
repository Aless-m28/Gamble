import type { Rng } from '../slots/rng';
import { createBlackjackShoe, drawCard, handValue, isBlackjack, type Card, type HandResult } from './blackjack';

/**
 * Phase 34 — Blackjack Switch (logique pure).
 * Le joueur joue DEUX mains contre le croupier et peut échanger la seconde carte
 * des deux mains une fois avant de jouer. Règles Switch : le blackjack paie 1:1,
 * le croupier tire jusqu'à 17 inclus (17 souple compris) et un total croupier
 * de 22 pousse les mains non sautées (sauf blackjack naturel du joueur, payé 1:1).
 */
export const SWITCH_LIMITS = { min: 10, max: 500 } as const;
export const SWITCH_DECKS = 6;

export interface SwitchHand {
  cards: Card[];
  bet: number;
  doubled: boolean;
  done: boolean;
  result?: HandResult | 'push22';
  returned?: number;
}

export interface SwitchRound {
  shoe: Card[];
  hands: [SwitchHand, SwitchHand];
  active: 0 | 1;
  dealer: Card[];
  holeHidden: boolean;
  swapped: boolean;
  phase: 'player' | 'settled';
  totalStaked: number;
  totalReturned: number;
}

export const SWITCH_RULES_FR =
  'Blackjack Switch : deux mains, mise identique. Avant de jouer, échangez la seconde carte des deux mains (une seule fois). ' +
  'Le blackjack paie 1:1, le croupier tire à 17 souple, et un total de 22 chez le croupier pousse les mains non sautées (sauf blackjack naturel). ' +
  'Double autorisé sur toute main de deux cartes.';

function cloneHand(h: SwitchHand): SwitchHand {
  return { ...h, cards: [...h.cards] };
}

function cloneRound(r: SwitchRound): SwitchRound {
  return {
    ...r,
    shoe: [...r.shoe],
    hands: [cloneHand(r.hands[0]), cloneHand(r.hands[1])],
    dealer: [...r.dealer],
  };
}

function newHand(bet: number): SwitchHand {
  return { cards: [], bet, doubled: false, done: false };
}

export function startSwitchRound(rng: Rng, wager: number): SwitchRound {
  const shoe = createBlackjackShoe(rng, SWITCH_DECKS);
  const hands: [SwitchHand, SwitchHand] = [newHand(wager), newHand(wager)];
  hands[0].cards.push(drawCard(shoe, rng), drawCard(shoe, rng));
  hands[1].cards.push(drawCard(shoe, rng), drawCard(shoe, rng));
  const dealer = [drawCard(shoe, rng), drawCard(shoe, rng)];
  return {
    shoe,
    hands,
    active: 0,
    dealer,
    holeHidden: true,
    swapped: false,
    phase: 'player',
    totalStaked: wager * 2,
    totalReturned: 0,
  };
}

/** Échange la seconde carte des deux mains (une fois par manche, avant tout coup). */
export function swapSecondCards(round: SwitchRound): SwitchRound {
  if (round.phase !== 'player' || round.swapped) return round;
  if (round.hands[0].cards.length !== 2 || round.hands[1].cards.length !== 2) return round;
  if (round.hands[0].done || round.hands[1].done) return round;
  const next = cloneRound(round);
  const a = next.hands[0].cards[1]!;
  next.hands[0].cards[1] = next.hands[1].cards[1]!;
  next.hands[1].cards[1] = a;
  next.swapped = true;
  return next;
}

export function canSwitchHit(round: SwitchRound, idx: 0 | 1): boolean {
  return round.phase === 'player' && round.active === idx && !round.hands[idx].done;
}

export function canSwitchDouble(round: SwitchRound, idx: 0 | 1): boolean {
  return canSwitchHit(round, idx) && round.hands[idx]!.cards.length === 2;
}

function advance(round: SwitchRound, rng: Rng): SwitchRound {
  if (!round.hands[0].done) {
    round.active = 0;
    return round;
  }
  if (!round.hands[1].done) {
    round.active = 1;
    return round;
  }
  return dealerPlay(round, rng);
}

export function switchHit(round: SwitchRound, rng: Rng): SwitchRound {
  if (round.phase !== 'player') return round;
  const idx = round.active;
  if (round.hands[idx]!.done) return round;
  const next = cloneRound(round);
  const hand = next.hands[idx]!;
  hand.cards.push(drawCard(next.shoe, rng));
  const total = handValue(hand.cards).total;
  if (total >= 21) {
    hand.done = true;
    return advance(next, rng);
  }
  return next;
}

export function switchStand(round: SwitchRound, rng: Rng = Math.random): SwitchRound {
  if (round.phase !== 'player') return round;
  const next = cloneRound(round);
  next.hands[next.active]!.done = true;
  return advance(next, rng);
}

export function switchDouble(round: SwitchRound, rng: Rng): SwitchRound {
  if (!canSwitchDouble(round, round.active)) return round;
  const next = cloneRound(round);
  const idx = next.active;
  const hand = next.hands[idx]!;
  hand.bet *= 2;
  hand.doubled = true;
  next.totalStaked += round.hands[idx]!.bet;
  hand.cards.push(drawCard(next.shoe, rng));
  hand.done = true;
  return advance(next, rng);
}

/** Le croupier tire à 17 souple inclus, puis règle les deux mains. */
function dealerPlay(round: SwitchRound, rng: Rng): SwitchRound {
  const next = cloneRound(round);
  next.holeHidden = false;
  // Règle Switch : le croupier tire jusqu'à 17 inclus, 17 souple compris.
  for (;;) {
    const v = handValue(next.dealer);
    if (v.total < 17 || (v.total === 17 && v.soft)) next.dealer.push(drawCard(next.shoe, rng));
    else break;
  }
  settleSwitch(next);
  return next;
}

export function settleSwitch(round: SwitchRound): void {
  const dealerValue = handValue(round.dealer);
  const dealerTotal = dealerValue.total;
  const dealerNatural = round.dealer.length === 2 && dealerTotal === 21;
  let returned = 0;
  for (const hand of round.hands) {
    const value = handValue(hand.cards);
    const natural = isBlackjack(hand.cards) && !hand.doubled;
    let amount = 0;
    let result: SwitchHand['result'];
    if (value.total > 21) {
      result = 'lose';
    } else if (natural) {
      if (dealerNatural) {
        result = 'push';
        amount = hand.bet;
      } else {
        // Règle Switch : le blackjack naturel paie 1:1.
        result = 'blackjack';
        amount = hand.bet * 2;
      }
    } else if (dealerNatural) {
      result = 'lose';
    } else if (dealerTotal === 22) {
      // Règle du 22 : le croupier pousse toutes les mains non sautées.
      result = 'push22';
      amount = hand.bet;
    } else if (dealerTotal > 21) {
      result = 'win';
      amount = hand.bet * 2;
    } else if (value.total > dealerTotal) {
      result = 'win';
      amount = hand.bet * 2;
    } else if (value.total === dealerTotal) {
      result = 'push';
      amount = hand.bet;
    } else {
      result = 'lose';
    }
    hand.result = result;
    hand.returned = amount;
    returned += amount;
  }
  round.totalReturned = returned;
  round.phase = 'settled';
}

/**
 * Stratégie de base simplifiée pour la simulation et le bouton « conseil » :
 * échange la seconde carte si elle améliore la main la plus faible sans casser
 * l'autre, puis tire sous 17 (17 souple inclus) et double à 11.
 */
export function switchStrategySwap(round: SwitchRound): boolean {
  const [a, b] = round.hands;
  if (a.cards.length !== 2 || b.cards.length !== 2) return false;
  const h1a = a.cards[0]!, h1b = a.cards[1]!;
  const h2a = b.cards[0]!, h2b = b.cards[1]!;
  // Deux mains « faites » (17+) ne se cassent pas pour améliorer l'autre.
  if (handValue(a.cards).total >= 17 && handValue(b.cards).total >= 17) return false;
  const score = (cards: Card[]): number => {
    const v = handValue(cards);
    if (v.total > 21) return -0.25;
    if (v.total === 21 && cards.length === 2) return 0.96;
    if (v.total >= 20) return 0.82;
    if (v.total === 19) return 0.73;
    if (v.total === 18) return 0.63;
    if (v.total === 17) return 0.53;
    if (v.total >= 12) return 0.36;
    return 0.44;
  };
  const cur = score([h1a, h1b]) + score([h2a, h2b]);
  const swp = score([h1a, h2b]) + score([h2a, h1b]);
  return swp > cur + 0.02;
}

/**
 * Simule `hands` manches avec la stratégie de base (échange évalué, double 9-11)
 * et renvoie le RTP mesuré (retour total / mises totales).
 */
export function simulateSwitchRtp(hands = 100_000, rng: Rng = Math.random): { hands: number; staked: number; returned: number; rtp: number } {
  let staked = 0;
  let returned = 0;
  for (let i = 0; i < hands; i++) {
    let round = startSwitchRound(rng, 10);
    if (switchStrategySwap(round)) round = swapSecondCards(round);
    let guard = 0;
    const up = handValue([round.dealer[0]!]).total;
    while (round.phase === 'player' && guard++ < 40) {
      const idx = round.active;
      const hand = round.hands[idx]!;
      const v = handValue(hand.cards);
      let action: 'hit' | 'stand' | 'double';
      if (v.soft) {
        // Stratégie de base : 19+ on reste ; 18 reste contre 2-8 ; en dessous on tire.
        if (v.total >= 19) action = 'stand';
        else if (v.total === 18) action = (up >= 2 && up <= 8) ? 'stand' : 'hit';
        else action = 'hit';
      } else if (v.total >= 17) action = 'stand';
      else if (v.total >= 12 && v.total <= 16) action = (up >= 2 && up <= 6) ? 'stand' : 'hit';
      else action = 'hit';
      // Double : 11 toujours, 10 contre 2-9, 9 contre 3-6 (main de deux cartes).
      if (hand.cards.length === 2 && !v.soft) {
        if (v.total === 11 || (v.total === 10 && up <= 9) || (v.total === 9 && up >= 3 && up <= 6)) action = 'double';
      }
      if (action === 'double' && canSwitchDouble(round, idx)) round = switchDouble(round, rng);
      else if (action === 'hit') round = switchHit(round, rng);
      else round = switchStand(round, rng);
    }
    // Sécurité : si le croupier a fini sans régler (ne doit pas arriver), on règle.
    if (round.phase !== 'settled') settleSwitch(round);
    staked += round.totalStaked;
    returned += round.totalReturned;
  }
  return { hands, staked, returned, rtp: staked > 0 ? returned / staked : 0 };
}
