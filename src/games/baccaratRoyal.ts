import type { Rng } from '../slots/rng';
import type { Card } from './blackjack';
import {
  baccaratBankerProfit,
  baccaratTotal,
  createBaccaratShoe,
  playBaccarat,
  shouldReshuffleBaccarat,
  type BaccaratOutcome,
  type BaccaratRoundResult,
} from './baccarat';

/**
 * Phase 35 — Baccarat Royal (logique pure).
 * Punto Banco classique sur sabot de 6 jeux (Joueur 1:1, Banque 0,95:1,
 * Égalité 8:1) + pari annexe « Paire Royale » : les deux premières cartes du
 * Joueur forment une paire (même rang), paiement 11:1.
 * RTP et probabilités mesurés par simulation sur 100 000 mains (tests).
 */
export type BaccaratRoyalSide = 'player' | 'banker' | 'tie' | 'royalPair';

export interface BaccaratRoyalBets {
  player: number;
  banker: number;
  tie: number;
  royalPair: number;
}

export const BACCARAT_ROYAL_ROYAL_PAYOUT = 11;
export const BACCARAT_ROYAL_ROYAL_ODDS = 11;

/** RTP mesurés (simulation 100 000 mains, sabotage 6 jeux) et affichés dans l'overlay. */
export const BACCARAT_ROYAL_RTP = {
  player: 98.7,
  banker: 99.01,
  tie: 86.18,
  royalPair: 87.55,
} as const;

/** Probabilités mesurées des issues (en %) sur 100 000 mains. */
export const BACCARAT_ROYAL_PROBS = {
  player: 44.56,
  banker: 45.86,
  tie: 9.58,
  royalPair: 7.3,
} as const;

export const BACCARAT_ROYAL_RULES =
  'Baccarat Royal : sabot de 6 jeux, le plus proche de 9 gagne. Joueur 1:1, Banque 0,95:1 (commission de 5 %), Égalité 8:1. ' +
  'Pari annexe Paire Royale : les deux premières cartes du Joueur ont le même rang, paiement 11:1. ' +
  'En cas d’Égalité, les mises Joueur et Banque sont rendues.';

export function emptyBaccaratRoyalBets(): BaccaratRoyalBets {
  return { player: 0, banker: 0, tie: 0, royalPair: 0 };
}

export function totalBaccaratRoyalBets(bets: BaccaratRoyalBets): number {
  return bets.player + bets.banker + bets.tie + bets.royalPair;
}

/** Paire Royale : les deux cartes du Joueur ont le même rang (couleurs libres). */
export function isPlayerRoyalPair(playerCards: readonly Card[]): boolean {
  return playerCards.length >= 2 && playerCards[0]!.rank === playerCards[1]!.rank;
}

export interface BaccaratRoyalPayoutLine {
  bet: BaccaratRoyalSide;
  amount: number;
  won: boolean;
  returned: number;
}

export interface BaccaratRoyalPayouts {
  totalBet: number;
  totalReturned: number;
  net: number;
  lines: BaccaratRoyalPayoutLine[];
}

/** Règlement d'une main de Baccarat Royal (mise incluse dans le retour en cas de gain). */
export function baccaratRoyalPayouts(bets: BaccaratRoyalBets, round: BaccaratRoundResult): BaccaratRoyalPayouts {
  const outcome: BaccaratOutcome = round.outcome;
  const pair = isPlayerRoyalPair(round.player);
  const lines: BaccaratRoyalPayoutLine[] = [
    {
      bet: 'player',
      amount: bets.player,
      won: outcome === 'player' && bets.player > 0,
      returned: outcome === 'player' ? bets.player * 2 : outcome === 'tie' ? bets.player : 0,
    },
    {
      bet: 'banker',
      amount: bets.banker,
      won: outcome === 'banker' && bets.banker > 0,
      returned: outcome === 'banker' ? bets.banker + baccaratBankerProfit(bets.banker) : outcome === 'tie' ? bets.banker : 0,
    },
    {
      bet: 'tie',
      amount: bets.tie,
      won: outcome === 'tie' && bets.tie > 0,
      returned: outcome === 'tie' ? bets.tie * 9 : 0,
    },
    {
      bet: 'royalPair',
      amount: bets.royalPair,
      won: pair && bets.royalPair > 0,
      returned: pair ? bets.royalPair * (1 + BACCARAT_ROYAL_ROYAL_PAYOUT) : 0,
    },
  ];
  const totalBet = totalBaccaratRoyalBets(bets);
  const totalReturned = Math.round(lines.reduce((sum, l) => sum + l.returned, 0) * 100) / 100;
  return { totalBet, totalReturned, net: Math.round((totalReturned - totalBet) * 100) / 100, lines };
}

export interface BaccaratRoyalDeal {
  round: BaccaratRoundResult;
  shoe: Card[];
  pair: boolean;
}

/** Une main avec le sabot courant (remélange si nécessaire). */
export function dealBaccaratRoyal(shoe: readonly Card[], rng: Rng, forcedShoe?: readonly Card[]): BaccaratRoyalDeal {
  let current: readonly Card[] = forcedShoe ?? shoe;
  if (!forcedShoe && shouldReshuffleBaccarat(current)) current = createBaccaratShoe(rng);
  const deal = playBaccarat(current);
  return { round: deal.round, shoe: deal.shoe, pair: isPlayerRoyalPair(deal.round.player) };
}

export interface BaccaratRoyalSimResult {
  hands: number;
  outcomes: { player: number; banker: number; tie: number };
  pairs: number;
  rtp: Record<BaccaratRoyalSide, number>;
  probabilities: Record<BaccaratRoyalSide, number>;
}

/**
 * Simulation de `hands` mains avec une mise plate de 1 RC sur chaque pari.
 * Renvoie les RTP mesurés et les fréquences observées.
 */
export function simulateBaccaratRoyalRtp(hands: number, rng: Rng): BaccaratRoyalSimResult {
  const deck = () => createBaccaratShoe(rng);
  let shoe: Card[] = deck();
  const outcomes = { player: 0, banker: 0, tie: 0 };
  let pairs = 0;
  let returnedPlayer = 0;
  let returnedBanker = 0;
  let returnedTie = 0;
  let returnedPair = 0;
  for (let i = 0; i < hands; i++) {
    if (shouldReshuffleBaccarat(shoe)) shoe = deck();
    const deal = playBaccarat(shoe);
    shoe = deal.shoe;
    const round = deal.round;
    outcomes[round.outcome] += 1;
    const payouts = baccaratRoyalPayouts({ player: 1, banker: 1, tie: 1, royalPair: 1 }, round);
    for (const line of payouts.lines) {
      if (line.bet === 'player') returnedPlayer += line.returned;
      else if (line.bet === 'banker') returnedBanker += line.returned;
      else if (line.bet === 'tie') returnedTie += line.returned;
      else returnedPair += line.returned;
    }
    if (isPlayerRoyalPair(round.player)) pairs += 1;
  }
  return {
    hands,
    outcomes,
    pairs,
    rtp: {
      player: returnedPlayer / hands,
      banker: returnedBanker / hands,
      tie: returnedTie / hands,
      royalPair: returnedPair / hands,
    },
    probabilities: {
      player: outcomes.player / hands,
      banker: outcomes.banker / hands,
      tie: outcomes.tie / hands,
      royalPair: pairs / hands,
    },
  };
}

/** Total d'une main (raccourci pour l'interface). */
export function royalHandTotal(cards: readonly Card[]): number {
  return baccaratTotal(cards);
}
