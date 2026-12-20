import { createBaccaratShoe, playBaccarat, baccaratTotal, isNatural, type BaccaratRoundResult } from '../baccarat';
import type { Card } from '../blackjack';
import type { Rng } from '../../slots/rng';

/**
 * Phase 29 — Baccarat Chemin de fer : sabot de 8 jeux (416 cartes), la banque
 * tourne entre 4 sièges (vous + 3 pontes) à chaque coup. Vous pariez soit pour
 * la Banque (paiement 0,95:1, commission 5 %) soit pour le Ponte (1:1).
 * Égalité : mises rendues. Tirage : table classique du baccara (réutilisée).
 */
export const CHEMIN_SHOE_CARDS = 416;
export const CHEMIN_SHOE_DECKS = 8;
export const CHEMIN_BANKERS = ['Vous', 'Comtesse Vera', 'Marco « Lux »', 'Dorian Bluff'] as const;
export const CHEMIN_LIMITS = { min: 10, max: 2_000 } as const;
export const CHEMIN_RULES_FR =
  'Sabot de 8 jeux (416 cartes). La banque tourne entre 4 sièges à chaque coup. Misez Banque (gain 0,95:1, commission 5 %) ou Ponte (1:1). Égalité : mises rendues. Le Ponte tire à 5 ou moins ; la Banque suit la table de tirage classique.';

export type CheminSide = 'banque' | 'ponte';

export interface CheminShoe {
  cards: Card[];
  /** Index du siège qui tient la banque. */
  bankerSeat: number;
  /** Nombre de coups joués depuis le mélange. */
  coups: number;
}

export function createCheminShoe(rng: Rng): CheminShoe {
  const cards = createBaccaratShoe(rng, CHEMIN_SHOE_DECKS);
  return { cards, bankerSeat: 0, coups: 0 };
}

export function shouldReshuffleChemin(shoe: CheminShoe): boolean {
  return shoe.cards.length < 52;
}

export interface CheminCoup {
  shoe: CheminShoe;
  round: BaccaratRoundResult;
  bankerSeat: number;
  bankerName: string;
  /** Siège du prochain coup. */
  nextBankerSeat: number;
  netFor: (side: CheminSide, wager: number) => number;
}

/** Joue un coup : prend les cartes du dessus, fait tourner la banque. */
export function playCheminCoup(shoe: CheminShoe): CheminCoup {
  // playBaccarat retire depuis la fin du tableau (pop) : on lui passe une copie.
  const deal = playBaccarat(shoe.cards);
  const cards = [...deal.shoe];
  const bankerSeat = shoe.bankerSeat;
  const nextBankerSeat = (bankerSeat + 1) % CHEMIN_BANKERS.length;
  const next: CheminShoe = { cards, bankerSeat: nextBankerSeat, coups: shoe.coups + 1 };
  const outcome = deal.round.outcome;
  const netFor = (side: CheminSide, wager: number): number => {
    if (outcome === 'tie') return 0;
    const won = (side === 'banque' && outcome === 'banker') || (side === 'ponte' && outcome === 'player');
    if (!won) return -wager;
    return side === 'banque' ? wager * 0.95 : wager;
  };
  return { shoe: next, round: deal.round, bankerSeat, bankerName: CHEMIN_BANKERS[bankerSeat]!, nextBankerSeat, netFor };
}

export const CHEMIN_SIDE_LABEL: Record<CheminSide, string> = { banque: 'Banque', ponte: 'Ponte' };

/** RTP mesuré sur n coups (mise fixe) pour un côté donné. */
export function measureCheminRtp(rng: Rng, side: CheminSide, coups = 100_000): { rtp: number; wins: number; losses: number; ties: number } {
  let shoe = createCheminShoe(rng);
  let sum = 0;
  let wins = 0;
  let losses = 0;
  let ties = 0;
  for (let i = 0; i < coups; i++) {
    if (shouldReshuffleChemin(shoe)) shoe = createCheminShoe(rng);
    const c = playCheminCoup(shoe);
    shoe = c.shoe;
    const net = c.netFor(side, 1);
    sum += net;
    if (net > 0) wins++;
    else if (net < 0) losses++;
    else ties++;
  }
  return { rtp: (1 + sum / coups) * 100, wins, losses, ties };
}

export { baccaratTotal, isNatural };
