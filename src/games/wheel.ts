import { randomInt, type Rng } from '../slots/rng';

/**
 * Roue de la fortune (Phase 4c) : 38 secteurs (0 et 00 verts, 1 à 36 rouges ou noirs).
 * Six numéros portent un badge multiplicateur ×2. Les paiements sont en « pour 1 » :
 * une mise gagnante rend mise × (1 + cote).
 */
export type WheelColor = 'red' | 'black' | 'green';

export interface WheelSegment {
  index: number;
  number: number;
  color: WheelColor;
  multiplier: boolean;
}

/** Numéros qui portent le badge multiplicateur (le pari « Multiplicateur » paie 5:1). */
const MULTIPLIER_NUMBERS = new Set([5, 11, 17, 23, 29, 35]);

export const WHEEL_SEGMENTS: readonly WheelSegment[] = [
  { index: 0, number: 0, color: 'green', multiplier: false },
  ...Array.from({ length: 36 }, (_, i) => {
    const n = i + 1;
    return {
      index: i + 1,
      number: n,
      color: (n % 2 === 1 ? 'red' : 'black') as WheelColor,
      multiplier: MULTIPLIER_NUMBERS.has(n),
    };
  }),
  { index: 37, number: 37, color: 'green', multiplier: false },
];

export const WHEEL_CHIPS = [10, 20, 50, 100] as const;

export interface WheelBets {
  red: number;
  black: number;
  even: number;
  odd: number;
  multiplier: number;
  /** Numéro choisi (1 à 36) et montant misé dessus. */
  number: number;
  numberAmount: number;
}

export type WheelBetKey = 'red' | 'black' | 'even' | 'odd' | 'multiplier' | 'number';

export function emptyWheelBets(): WheelBets {
  return { red: 0, black: 0, even: 0, odd: 0, multiplier: 0, number: 1, numberAmount: 0 };
}

export function cloneWheelBets(bets: WheelBets): WheelBets {
  return { ...bets };
}

export function wheelAtRisk(bets: WheelBets): number {
  return bets.red + bets.black + bets.even + bets.odd + bets.multiplier + bets.numberAmount;
}

/** Retire une mise (remboursée) ; montant borné au solde de la case. */
export function removeWheelBet(bets: WheelBets, key: WheelBetKey, amount: number): WheelBets {
  const next = cloneWheelBets(bets);
  const take = Math.max(0, Math.round(amount));
  if (key === 'number') next.numberAmount = Math.max(0, next.numberAmount - take);
  else next[key] = Math.max(0, next[key] - take);
  return next;
}

export function addWheelBet(bets: WheelBets, key: WheelBetKey, amount: number): WheelBets {
  const next = cloneWheelBets(bets);
  const add = Math.max(0, Math.round(amount));
  if (key === 'number') next.numberAmount += add;
  else next[key] += add;
  return next;
}

export function spinWheelIndex(rng: Rng): number {
  return randomInt(rng, WHEEL_SEGMENTS.length);
}

export interface WheelLine {
  key: WheelBetKey;
  label: string;
  bet: number;
  returned: number;
  result: 'win' | 'lose';
}

export interface WheelOutcome {
  index: number;
  segment: WheelSegment;
  lines: WheelLine[];
  staked: number;
  returned: number;
  net: number;
}

export function segmentName(segment: WheelSegment): string {
  if (segment.number === 0) return '0';
  if (segment.number === 37) return '00';
  return String(segment.number);
}

function line(key: WheelBetKey, label: string, bet: number, win: boolean, oddsTo1: number): WheelLine | null {
  if (bet <= 0) return null;
  const returned = win ? bet * (1 + oddsTo1) : 0;
  return { key, label, bet, returned, result: win ? 'win' : 'lose' };
}

/** Évalue la roue pour un secteur donné. Les paris gagnants rendent la mise et le gain. */
export function evaluateWheel(bets: WheelBets, index: number): WheelOutcome {
  const segment = WHEEL_SEGMENTS[Math.max(0, Math.min(WHEEL_SEGMENTS.length - 1, Math.round(index)))] ?? WHEEL_SEGMENTS[0]!;
  const n = segment.number;
  const isNumber = n >= 1 && n <= 36;
  const lines: WheelLine[] = [];
  const push = (l: WheelLine | null) => {
    if (l) lines.push(l);
  };
  push(line('red', 'Rouge', bets.red, segment.color === 'red', 1));
  push(line('black', 'Noir', bets.black, segment.color === 'black', 1));
  push(line('even', 'Pair', bets.even, isNumber && n % 2 === 0, 1));
  push(line('odd', 'Impair', bets.odd, isNumber && n % 2 === 1, 1));
  push(line('multiplier', 'Multiplicateur ×2', bets.multiplier, segment.multiplier, 5));
  push(line('number', `Numéro ${bets.number}`, bets.numberAmount, bets.number >= 1 && bets.number <= 36 && n === bets.number, 35));
  const staked = lines.reduce((s, l) => s + l.bet, 0);
  const returned = lines.reduce((s, l) => s + l.returned, 0);
  return { index: segment.index, segment, lines, staked, returned, net: returned - staked };
}

export const WHEEL_RULES =
  'Roue de 38 secteurs : 0 et 00 (verts), 1 à 36 rouges ou noirs. Six numéros (5, 11, 17, 23, 29, 35) portent un badge ×2. ' +
  'Paris : Rouge ou Noir 1:1, Pair ou Impair 1:1 (0 et 00 perdent), Multiplicateur 5:1 (secteur badgé), Numéro précis 35:1. ' +
  'Chaque mise gagnante rend la mise plus le gain. La roue s’arrête sur un secteur tiré au hasard à chaque tour.';
