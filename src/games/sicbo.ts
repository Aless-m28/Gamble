import { randomInt, type Rng } from '../slots/rng';

/**
 * Sic Bo (Phase 4c) : trois dés, paris classiques.
 *  - Petit (4–10) / Grand (11–17) : 1:1, perdu sur brelan.
 *  - Somme précise : cotes classiques (4/17 60:1, 5/16 30:1, 6/15 17:1, 7/14 12:1, 8/13 8:1, 9–12 6:1).
 *  - Brelan (tous) : 30:1 ; brelan spécifique : 180:1.
 *  - Paire spécifique : 10:1 (au moins deux dés du numéro choisi).
 *  - Simple numéro : 1:1 pour un dé, 2:1 pour deux, 3:1 pour trois.
 */
export type DieFace = 1 | 2 | 3 | 4 | 5 | 6;
export type SicBoBetKey = 'small' | 'big' | 'sum' | 'tripleAny' | 'triple' | 'pair' | 'single';

export interface SicBoBets {
  small: number;
  big: number;
  /** Somme précise visée (4 à 17) et montant. */
  sum: number;
  sumAmount: number;
  tripleAny: number;
  /** Brelan spécifique (1 à 6) et montant. */
  triple: number;
  tripleAmount: number;
  /** Paire spécifique (1 à 6) et montant. */
  pair: number;
  pairAmount: number;
  /** Simple numéro (1 à 6) et montant. */
  single: number;
  singleAmount: number;
}

export const SICBO_CHIPS = [10, 20, 50, 100] as const;

export const SICBO_SUM_ODDS: Readonly<Record<number, number>> = {
  4: 60, 5: 30, 6: 17, 7: 12, 8: 8, 9: 6, 10: 6, 11: 6, 12: 6, 13: 8, 14: 12, 15: 17, 16: 30, 17: 60,
};
export const SICBO_TRIPLE_ANY_ODDS = 30;
export const SICBO_TRIPLE_ODDS = 180;
export const SICBO_PAIR_ODDS = 10;
export const SICBO_SINGLE_ODDS = [1, 1, 2, 3] as const; // index = nombre de dés montrant le numéro

export function emptySicBoBets(): SicBoBets {
  return {
    small: 0, big: 0, sum: 9, sumAmount: 0, tripleAny: 0, triple: 1, tripleAmount: 0, pair: 1, pairAmount: 0, single: 1, singleAmount: 0,
  };
}

export function cloneSicBoBets(bets: SicBoBets): SicBoBets {
  return { ...bets };
}

export function sicBoAtRisk(bets: SicBoBets): number {
  return bets.small + bets.big + bets.sumAmount + bets.tripleAny + bets.tripleAmount + bets.pairAmount + bets.singleAmount;
}

export function addSicBoBet(bets: SicBoBets, key: SicBoBetKey, amount: number): SicBoBets {
  const next = cloneSicBoBets(bets);
  const add = Math.max(0, Math.round(amount));
  switch (key) {
    case 'small': next.small += add; break;
    case 'big': next.big += add; break;
    case 'sum': next.sumAmount += add; break;
    case 'tripleAny': next.tripleAny += add; break;
    case 'triple': next.tripleAmount += add; break;
    case 'pair': next.pairAmount += add; break;
    case 'single': next.singleAmount += add; break;
  }
  return next;
}

export function removeSicBoBet(bets: SicBoBets, key: SicBoBetKey, amount: number): SicBoBets {
  const next = cloneSicBoBets(bets);
  const take = Math.max(0, Math.round(amount));
  switch (key) {
    case 'small': next.small = Math.max(0, next.small - take); break;
    case 'big': next.big = Math.max(0, next.big - take); break;
    case 'sum': next.sumAmount = Math.max(0, next.sumAmount - take); break;
    case 'tripleAny': next.tripleAny = Math.max(0, next.tripleAny - take); break;
    case 'triple': next.tripleAmount = Math.max(0, next.tripleAmount - take); break;
    case 'pair': next.pairAmount = Math.max(0, next.pairAmount - take); break;
    case 'single': next.singleAmount = Math.max(0, next.singleAmount - take); break;
  }
  return next;
}

export function rollSicBo(rng: Rng): [DieFace, DieFace, DieFace] {
  const d = (): DieFace => (1 + randomInt(rng, 6)) as DieFace;
  return [d(), d(), d()];
}

export interface SicBoLine {
  key: string;
  label: string;
  bet: number;
  returned: number;
  result: 'win' | 'lose';
}

export interface SicBoOutcome {
  dice: [DieFace, DieFace, DieFace];
  total: number;
  isTriple: boolean;
  lines: SicBoLine[];
  staked: number;
  returned: number;
  net: number;
}

/** Évalue tous les paris pour un résultat de trois dés. Retour = mise × (1 + cote) si gagnant. */
export function evaluateSicBo(bets: SicBoBets, dice: readonly [DieFace, DieFace, DieFace]): SicBoOutcome {
  const [a, b, c] = dice;
  const total = a + b + c;
  const isTriple = a === b && b === c;
  const lines: SicBoLine[] = [];
  const push = (key: string, label: string, bet: number, win: boolean, oddsTo1: number) => {
    if (bet <= 0) return;
    lines.push({ key, label, bet, returned: win ? bet * (1 + oddsTo1) : 0, result: win ? 'win' : 'lose' });
  };
  push('small', 'Petit (4–10)', bets.small, !isTriple && total >= 4 && total <= 10, 1);
  push('big', 'Grand (11–17)', bets.big, !isTriple && total >= 11 && total <= 17, 1);
  const sumOdds = SICBO_SUM_ODDS[bets.sum] ?? 0;
  push('sum', `Somme ${bets.sum}`, bets.sumAmount, sumOdds > 0 && total === bets.sum, sumOdds);
  push('tripleAny', 'Brelan (tous)', bets.tripleAny, isTriple, SICBO_TRIPLE_ANY_ODDS);
  push('triple', `Brelan de ${bets.triple}`, bets.tripleAmount, isTriple && a === bets.triple, SICBO_TRIPLE_ODDS);
  const count = (n: number) => (a === n ? 1 : 0) + (b === n ? 1 : 0) + (c === n ? 1 : 0);
  const pairHits = bets.pair >= 1 && bets.pair <= 6 ? count(bets.pair) : 0;
  push('pair', `Paire de ${bets.pair}`, bets.pairAmount, pairHits >= 2, SICBO_PAIR_ODDS);
  const singleHits = bets.single >= 1 && bets.single <= 6 ? count(bets.single) : 0;
  push('single', `Simple ${bets.single}`, bets.singleAmount, singleHits >= 1, SICBO_SINGLE_ODDS[Math.min(3, singleHits)] ?? 0);
  const staked = lines.reduce((s, l) => s + l.bet, 0);
  const returned = lines.reduce((s, l) => s + l.returned, 0);
  return { dice: [a, b, c], total, isTriple, lines, staked, returned, net: returned - staked };
}

export const SICBO_RULES =
  'Trois dés sont lancés. Petit (somme 4–10) et Grand (somme 11–17) paient 1:1 mais perdent sur un brelan. ' +
  'Somme précise : 4 ou 17 → 60:1, 5 ou 16 → 30:1, 6 ou 15 → 17:1, 7 ou 14 → 12:1, 8 ou 13 → 8:1, 9 à 12 → 6:1. ' +
  'Brelan (tous) 30:1, brelan précis 180:1, paire précise 10:1, simple numéro 1:1 (un dé), 2:1 (deux dés), 3:1 (trois dés). ' +
  'Chaque pari gagnant rend la mise plus le gain.';
