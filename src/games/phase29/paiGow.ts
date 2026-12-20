import { compareHands, evaluateFive, type Card, type HandValue, type Suit, type Rank } from '../poker';
import type { Rng } from '../../slots/rng';

/**
 * Phase 29 — Pai Gow Poker : 7 cartes + 1 joker (53 cartes), partagées en
 * une main de 5 (haute) et une main de 2 (basse). Le joker remplace n'importe
 * quelle carte. Règle de la maison : la main basse est prioritaire, puis la
 * haute ; la banque gagne les égalités (copies). Commission de 5 % sur les gains.
 */
export const PAI_GOW_LIMITS = { min: 10, max: 2_000 } as const;
export const PAI_GOW_COMMISSION = 0.05;
export const PAI_GOW_HOUSE_RULE_FR =
  '7 cartes + joker (remplace n’importe quelle carte). Séparez en 5 cartes (haute) et 2 cartes (basse) : la basse doit être plus faible ou égale. La banque gagne les égalités. Gain net : 0,95 pour 1 (commission 5 %), égalité rendue. Règle de la maison : basse maximisée, puis haute.';

const STANDARD_CARDS: readonly Card[] = (() => {
  const out: Card[] = [];
  for (const suit of ['♠', '♥', '♦', '♣'] as Suit[]) {
    for (const rank of ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as Rank[]) out.push({ rank, suit });
  }
  return out;
})();

export interface PaiGowCard extends Card {
  joker?: boolean;
}

export function createPaiGowDeck(rng: Rng): PaiGowCard[] {
  // 52 cartes + joker = 53 cartes.
  const full: PaiGowCard[] = [...STANDARD_CARDS.map((c) => ({ ...c })), { rank: 'A', suit: '♠', joker: true }];
  for (let i = full.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    const tmp = full[i]!;
    full[i] = full[j]!;
    full[j] = tmp;
  }
  return full;
}

/** Valeur de la main haute (5 cartes) : le joker essaie les 52 cartes. */
export function highValue(cards: readonly PaiGowCard[]): HandValue {
  const idx = cards.findIndex((c) => c.joker);
  if (idx < 0) return evaluateFive(cards as Card[]);
  let best: HandValue | null = null;
  for (const sub of STANDARD_CARDS) {
    const trial = cards.map((c, i) => (i === idx ? sub : c));
    const v = evaluateFive(trial as Card[]);
    if (!best || compareHands(v, best) > 0) best = v;
  }
  return best as HandValue;
}

/** Comparaison de la main basse (2 cartes) : paire (joker = paire), sinon plus haute carte. */
export function lowValue(cards: readonly PaiGowCard[]): number[] {
  const [a, b] = cards;
  const rank = (c: PaiGowCard): number => (c.joker ? 14 : rankOf(c.rank));
  if (a!.joker || b!.joker) {
    const other = a!.joker ? b! : a!;
    return [1, rank(other), 0];
  }
  const ra = rank(a!);
  const rb = rank(b!);
  const hi = Math.max(ra, rb);
  const lo = Math.min(ra, rb);
  if (ra === rb) return [1, ra, 0];
  return [0, hi, lo];
}

function rankOf(rank: Rank): number {
  if (rank === 'A') return 14;
  if (rank === 'K') return 13;
  if (rank === 'Q') return 12;
  if (rank === 'J') return 11;
  return Number(rank);
}

function cmpLow(a: number[], b: number[]): number {
  for (let i = 0; i < 3; i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) - (b[i] ?? 0);
  }
  return 0;
}

export interface PaiGowSplit {
  high: PaiGowCard[];
  low: PaiGowCard[];
  highValue: HandValue;
  lowValue: number[];
}

/** Règle de la maison : meilleure basse possible, puis meilleure haute. */
export function houseWaySplit(cards: readonly PaiGowCard[]): PaiGowSplit {
  if (cards.length !== 7) throw new Error('Pai Gow : 7 cartes attendues');
  let best: PaiGowSplit | null = null;
  let bestLow: number[] = [];
  for (let a = 0; a < 7; a++) {
    for (let b = a + 1; b < 7; b++) {
      const low = [cards[a]!, cards[b]!];
      const high = cards.filter((_, i) => i !== a && i !== b);
      const lv = lowValue(low);
      if (best && cmpLow(lv, bestLow) < 0) continue;
      const hv = highValue(high);
      if (!best || cmpLow(lv, bestLow) > 0 || compareHands(hv, best.highValue) > 0) {
        best = { high, low, highValue: hv, lowValue: lv };
        bestLow = lv;
      }
    }
  }
  return best as PaiGowSplit;
}

export type PaiGowOutcome = 'win' | 'lose' | 'push';

/** Compare joueur et banque (égalités = banque). */
export function comparePaiGow(player: PaiGowSplit, banker: PaiGowSplit): { high: number; low: number; outcome: PaiGowOutcome } {
  const low = cmpLow(player.lowValue, banker.lowValue);
  const high = compareHands(player.highValue, banker.highValue);
  const pl = low > 0;
  const ph = high > 0;
  const bl = low < 0;
  const bh = high < 0;
  // Une égalité sur une main est gagnée par la banque.
  if (pl && ph) return { high, low, outcome: 'win' };
  if (bl && bh) return { high, low, outcome: 'lose' };
  const pw = pl || ph;
  const bw = bl || bh;
  if (pw && bw) return { high, low, outcome: 'push' };
  if (!pw && !bw) return { high, low, outcome: 'push' };
  return { high, low, outcome: pw ? 'win' : 'lose' };
}

export interface PaiGowRound {
  player: PaiGowCard[];
  banker: PaiGowCard[];
  playerSplit: PaiGowSplit;
  bankerSplit: PaiGowSplit;
  outcome: PaiGowOutcome;
  high: number;
  low: number;
  /** Profit net pour une mise de 1 (commission comprise). */
  net: number;
}

export function playPaiGow(rng: Rng): PaiGowRound {
  const deck = createPaiGowDeck(rng);
  const player = deck.slice(0, 7);
  const banker = deck.slice(7, 14);
  const playerSplit = houseWaySplit(player);
  const bankerSplit = houseWaySplit(banker);
  const cmp = comparePaiGow(playerSplit, bankerSplit);
  const net = cmp.outcome === 'win' ? 1 - PAI_GOW_COMMISSION : cmp.outcome === 'lose' ? -1 : 0;
  return { player, banker, playerSplit, bankerSplit, outcome: cmp.outcome, high: cmp.high, low: cmp.low, net };
}

/** RTP mesuré sur n mains avec une mise fixe (par défaut 100 000). */
export function measurePaiGowRtp(rng: Rng, hands = 100_000): { rtp: number; wins: number; losses: number; pushes: number } {
  let sum = 0;
  let wins = 0;
  let losses = 0;
  let pushes = 0;
  for (let i = 0; i < hands; i++) {
    const r = playPaiGow(rng);
    sum += r.net;
    if (r.outcome === 'win') wins++;
    else if (r.outcome === 'lose') losses++;
    else pushes++;
  }
  return { rtp: (1 + sum / hands) * 100, wins, losses, pushes };
}
