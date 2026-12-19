import { randomInt, type Rng } from '../slots/rng';

/**
 * Roulette européenne — logique pure (Phase 4a).
 * 37 numéros (0 à 36), règle de la perte simple : le zéro fait perdre
 * toutes les mises, y compris les chances simples (pas de mise en prison).
 * Paiements (gain net pour 1 chip misé) : plein 35:1, cheval 17:1,
 * transversale 11:1 et carré 8:1, douzaine et colonne 2:1, chances simples 1:1.
 */

export const ROULETTE_NUMBERS = 37;
export const ZERO_RULE_TEXT =
  'Règle de la perte simple : le zéro fait perdre toutes les mises, y compris rouge/noir, pair/impair, manque/passe (pas de mise en prison).';

/** Ordre réel des numéros sur la roue européenne. */
export const ROULETTE_WHEEL_ORDER: readonly number[] = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7,
  28, 12, 35, 3, 26,
];

const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export type RouletteBetType =
  | 'straight'
  | 'split'
  | 'street'
  | 'corner'
  | 'red'
  | 'black'
  | 'odd'
  | 'even'
  | 'low'
  | 'high'
  | 'dozen'
  | 'column';

/** Gain net pour 1 Royal Chip misé (la mise est rendue en plus en cas de gain). */
export const ROULETTE_PAYOUTS: Readonly<Record<RouletteBetType, number>> = {
  straight: 35,
  split: 17,
  street: 11,
  corner: 8,
  red: 1,
  black: 1,
  odd: 1,
  even: 1,
  low: 1,
  high: 1,
  dozen: 2,
  column: 2,
};

export interface RouletteBet {
  /** Clé unique de la zone (type + numéros). */
  key: string;
  type: RouletteBetType;
  numbers: number[];
  amount: number;
  label: string;
}

export interface RouletteLineResult {
  key: string;
  label: string;
  type: RouletteBetType;
  amount: number;
  multiplier: number;
  won: boolean;
  /** Montant crédité (mise + gain) ; 0 si perdu. */
  returned: number;
}

export interface RouletteRoundResult {
  result: number;
  totalBet: number;
  totalReturned: number;
  net: number;
  lines: RouletteLineResult[];
}

export function isRed(n: number): boolean {
  return REDS.has(n);
}

export function rouletteColor(n: number): 'red' | 'black' | 'green' {
  if (n === 0) return 'green';
  return REDS.has(n) ? 'red' : 'black';
}

function range(from: number, to: number): number[] {
  const out: number[] = [];
  for (let i = from; i <= to; i++) out.push(i);
  return out;
}

function sameSet(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort((x, y) => x - y);
  const sb = [...b].sort((x, y) => x - y);
  return sa.every((v, i) => v === sb[i]);
}

/** Numéros couverts par une mise (sélecteur : numéro, 2 numéros, début de rangée, douzaine/colonne 1..3…). */
export function rouletteBetNumbers(type: RouletteBetType, selector: number | number[] = 0): number[] {
  switch (type) {
    case 'straight':
      return [typeof selector === 'number' ? selector : selector[0] ?? 0];
    case 'split':
      return Array.isArray(selector) ? [...selector] : [selector, selector + 1];
    case 'street':
      if (Array.isArray(selector)) return [...selector];
      return [selector, selector + 1, selector + 2];
    case 'corner':
      if (Array.isArray(selector)) return [...selector];
      return [selector, selector + 1, selector + 3, selector + 4];
    case 'red':
      return [...REDS].sort((a, b) => a - b);
    case 'black':
      return range(1, 36).filter((n) => !REDS.has(n));
    case 'odd':
      return range(1, 36).filter((n) => n % 2 === 1);
    case 'even':
      return range(2, 36).filter((n) => n % 2 === 0);
    case 'low':
      return range(1, 18);
    case 'high':
      return range(19, 36);
    case 'dozen': {
      const d = typeof selector === 'number' ? selector : 1;
      const start = (Math.min(3, Math.max(1, d)) - 1) * 12 + 1;
      return range(start, start + 11);
    }
    case 'column': {
      const c = typeof selector === 'number' ? selector : 1;
      const base = Math.min(3, Math.max(1, c));
      return range(1, 36).filter((n) => ((n - 1) % 3) + 1 === base);
    }
  }
}

/**
 * Vérifie qu'une combinaison de numéros correspond à une vraie mise de roulette :
 * plein, cheval adjacent (y compris 0-1, 0-2, 0-3), transversale (3 numéros),
 * carré (4 numéros en bloc), douzaine, colonne ou chance simple.
 */
export function isValidRouletteBet(type: RouletteBetType, numbers: readonly number[]): boolean {
  const validNumber = (n: number) => Number.isInteger(n) && n >= 0 && n <= 36;
  if (numbers.length === 0 || !numbers.every(validNumber)) return false;
  if (new Set(numbers).size !== numbers.length) return false;
  switch (type) {
    case 'straight':
      return numbers.length === 1;
    case 'red':
    case 'black':
    case 'odd':
    case 'even':
    case 'low':
    case 'high':
      return sameSet(numbers, rouletteBetNumbers(type));
    case 'dozen':
      return [1, 2, 3].some((d) => sameSet(numbers, rouletteBetNumbers('dozen', d)));
    case 'column':
      return [1, 2, 3].some((c) => sameSet(numbers, rouletteBetNumbers('column', c)));
    case 'split': {
      if (numbers.length !== 2) return false;
      const [a, b] = [...numbers].sort((x, y) => x - y) as [number, number];
      if (a === 0) return b >= 1 && b <= 3; // 0-1, 0-2, 0-3
      if (b - a === 3) return true; // même colonne (1-4, 2-5, …)
      // Même rangée : (1,2), (2,3), (4,5)… sauf passage de colonne.
      return b - a === 1 && (a - 1) % 3 !== 2;
    }
    case 'street': {
      if (numbers.length !== 3) return false;
      if (sameSet(numbers, [0, 1, 2]) || sameSet(numbers, [0, 2, 3])) return true;
      const sorted = [...numbers].sort((x, y) => x - y);
      const start = sorted[0] ?? 0;
      return start >= 1 && start <= 34 && (start - 1) % 3 === 0 && sameSet(sorted, [start, start + 1, start + 2]);
    }
    case 'corner': {
      if (numbers.length !== 4) return false;
      const sorted = [...numbers].sort((x, y) => x - y);
      const start = sorted[0] ?? 0;
      if (start < 1 || start > 32) return false;
      return (start - 1) % 3 !== 2 && sameSet(sorted, [start, start + 1, start + 3, start + 4]);
    }
  }
}

export function rouletteBetLabel(type: RouletteBetType, numbers: readonly number[]): string {
  const sorted = [...numbers].sort((a, b) => a - b);
  switch (type) {
    case 'straight':
      return `Plein ${sorted[0]}`;
    case 'split':
      return `Cheval ${sorted.join('-')}`;
    case 'street':
      return `Transversale ${sorted.join('-')}`;
    case 'corner':
      return `Carré ${sorted.join('-')}`;
    case 'red':
      return 'Rouge';
    case 'black':
      return 'Noir';
    case 'odd':
      return 'Impair';
    case 'even':
      return 'Pair';
    case 'low':
      return 'Manque (1-18)';
    case 'high':
      return 'Passe (19-36)';
    case 'dozen': {
      const start = Math.min(...sorted);
      return start <= 12 ? '1re douzaine' : start <= 24 ? '2e douzaine' : '3e douzaine';
    }
    case 'column': {
      const sortedNums = [...sorted].sort((a, b) => a - b);
      return `Colonne ${((sortedNums[0] ?? 1) - 1) % 3 + 1}`;
    }
  }
}

export function makeRouletteBetKey(type: RouletteBetType, numbers: readonly number[]): string {
  return `${type}:${[...numbers].sort((a, b) => a - b).join(',')}`;
}

/** Ajoute une mise (ou complète une mise existante sur la même zone). */
export function addRouletteBet(bets: readonly RouletteBet[], type: RouletteBetType, numbers: readonly number[], amount: number): RouletteBet[] {
  if (!Number.isFinite(amount) || amount <= 0 || !isValidRouletteBet(type, numbers)) return [...bets];
  const key = makeRouletteBetKey(type, numbers);
  const existing = bets.find((b) => b.key === key);
  if (existing) {
    return bets.map((b) => (b.key === key ? { ...b, amount: b.amount + amount } : b));
  }
  return [...bets, { key, type, numbers: [...numbers], amount, label: rouletteBetLabel(type, numbers) }];
}

export function totalRouletteBet(bets: readonly RouletteBet[]): number {
  return bets.reduce((sum, b) => sum + b.amount, 0);
}

/** Tire un numéro gagnant (0 à 36) de façon uniforme. */
export function drawRouletteNumber(rng: Rng): number {
  return randomInt(rng, ROULETTE_NUMBERS);
}

/** Calcule le résultat complet d'un tour : une mise gagne si le numéro sorti est dans ses numéros. */
export function evaluateRoulette(bets: readonly RouletteBet[], result: number): RouletteRoundResult {
  if (!Number.isInteger(result) || result < 0 || result > 36) {
    throw new Error(`Numéro de roulette invalide : ${result}`);
  }
  const lines: RouletteLineResult[] = bets.map((bet) => {
    const multiplier = ROULETTE_PAYOUTS[bet.type];
    const won = bet.numbers.includes(result);
    return {
      key: bet.key,
      label: bet.label,
      type: bet.type,
      amount: bet.amount,
      multiplier,
      won,
      returned: won ? bet.amount * (multiplier + 1) : 0,
    };
  });
  const totalBet = lines.reduce((sum, l) => sum + l.amount, 0);
  const totalReturned = lines.reduce((sum, l) => sum + l.returned, 0);
  return { result, totalBet, totalReturned, net: totalReturned - totalBet, lines };
}

/** Texte de la règle du jeu (affiché dans l'interface et l'historique). */
export const ROULETTE_RULES =
  'Roulette européenne à 37 numéros. Plein 35:1, cheval 17:1, transversale 11:1 et carré 8:1, douzaine et colonne 2:1, chances simples 1:1. ' +
  ZERO_RULE_TEXT;
