import type { Rng } from '../slots/rng';

/**
 * Sic Bo (Phase 4c) : trois dés, mises classiques.
 * Petit / Grand 1:1 (hors brelan), Somme précise, Brelan (tous 30:1, spécifique 180:1),
 * Paire spécifique 10:1, Simple numéro 1:1 / 2:1 / 3:1.
 */
export type SicboDice = [number, number, number];

export type SicboSpot =
  | { type: 'small' }
  | { type: 'big' }
  | { type: 'anyTriple' }
  | { type: 'sum'; value: number }
  | { type: 'triple'; value: number }
  | { type: 'pair'; value: number }
  | { type: 'single'; value: number };

export interface SicboBets {
  small: number;
  big: number;
  anyTriple: number;
  sums: Record<number, number>;
  triples: Record<number, number>;
  pairs: Record<number, number>;
  singles: Record<number, number>;
}

/** Cotes « pour 1 » des sommes (4 à 17). */
export const SICBO_SUM_ODDS: Readonly<Record<number, number>> = {
  4: 60,
  5: 30,
  6: 17,
  7: 12,
  8: 8,
  9: 6,
  10: 6,
  11: 6,
  12: 6,
  13: 8,
  14: 12,
  15: 17,
  16: 30,
  17: 60,
};

export const SICBO_SMALL = 1;
export const SICBO_BIG = 1;
export const SICBO_ANY_TRIPLE = 30;
export const SICBO_SPECIFIC_TRIPLE = 180;
export const SICBO_PAIR = 10;
export const SICBO_SINGLE_ODDS = [0, 1, 2, 3] as const;

export function emptySicboBets(): SicboBets {
  return { small: 0, big: 0, anyTriple: 0, sums: {}, triples: {}, pairs: {}, singles: {} };
}

export function cloneSicboBets(bets: SicboBets): SicboBets {
  return {
    small: bets.small,
    big: bets.big,
    anyTriple: bets.anyTriple,
    sums: { ...bets.sums },
    triples: { ...bets.triples },
    pairs: { ...bets.pairs },
    singles: { ...bets.singles },
  };
}

function recordSum(record: Record<number, number>): number {
  return Object.values(record).reduce((s, v) => s + Math.max(0, v), 0);
}

export function sicboAtRisk(bets: SicboBets): number {
  return bets.small + bets.big + bets.anyTriple + recordSum(bets.sums) + recordSum(bets.triples) + recordSum(bets.pairs) + recordSum(bets.singles);
}

export function spotKey(spot: SicboSpot): string {
  return 'value' in spot ? `${spot.type}:${spot.value}` : spot.type;
}

export function spotAmount(bets: SicboBets, spot: SicboSpot): number {
  if (spot.type === 'small') return bets.small;
  if (spot.type === 'big') return bets.big;
  if (spot.type === 'anyTriple') return bets.anyTriple;
  const bucket = spot.type === 'sum' ? bets.sums : spot.type === 'triple' ? bets.triples : spot.type === 'pair' ? bets.pairs : bets.singles;
  return bucket[spot.value] ?? 0;
}

export function addSicboBet(bets: SicboBets, spot: SicboSpot, amount: number): SicboBets {
  const add = Math.max(0, Math.round(amount));
  if (add <= 0) return cloneSicboBets(bets);
  const next = cloneSicboBets(bets);
  if (spot.type === 'small') next.small += add;
  else if (spot.type === 'big') next.big += add;
  else if (spot.type === 'anyTriple') next.anyTriple += add;
  else {
    const bucket = spot.type === 'sum' ? next.sums : spot.type === 'triple' ? next.triples : spot.type === 'pair' ? next.pairs : next.singles;
    bucket[spot.value] = (bucket[spot.value] ?? 0) + add;
  }
  return next;
}

export function clearSicboSpot(bets: SicboBets, spot: SicboSpot): SicboBets {
  const next = cloneSicboBets(bets);
  if (spot.type === 'small') next.small = 0;
  else if (spot.type === 'big') next.big = 0;
  else if (spot.type === 'anyTriple') next.anyTriple = 0;
  else {
    const bucket = spot.type === 'sum' ? next.sums : spot.type === 'triple' ? next.triples : spot.type === 'pair' ? next.pairs : next.singles;
    delete bucket[spot.value];
  }
  return next;
}

export function rollSicboDice(rng: Rng): SicboDice {
  return [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)];
}

export function sicboTotal(dice: SicboDice): number {
  return dice[0] + dice[1] + dice[2];
}

export function isTriple(dice: SicboDice): boolean {
  return dice[0] === dice[1] && dice[1] === dice[2];
}

export function sicboSpotLabel(spot: SicboSpot): string {
  switch (spot.type) {
    case 'small':
      return 'Petit (4-10)';
    case 'big':
      return 'Grand (11-17)';
    case 'anyTriple':
      return 'Brelan (tous)';
    case 'sum':
      return `Somme ${spot.value}`;
    case 'triple':
      return `Brelan de ${spot.value}`;
    case 'pair':
      return `Paire de ${spot.value}`;
    case 'single':
      return `Simple ${spot.value}`;
  }
}

/** Cote « pour 1 » d'une case pour un lancer donné (0 = perd). */
export function sicboOdds(spot: SicboSpot, dice: SicboDice): number {
  const total = sicboTotal(dice);
  const triple = isTriple(dice);
  switch (spot.type) {
    case 'small':
      return !triple && total >= 4 && total <= 10 ? 1 : 0;
    case 'big':
      return !triple && total >= 11 && total <= 17 ? 1 : 0;
    case 'anyTriple':
      return triple ? SICBO_ANY_TRIPLE : 0;
    case 'sum':
      return total === spot.value ? (SICBO_SUM_ODDS[spot.value] ?? 0) : 0;
    case 'triple':
      return dice[0] === spot.value && dice[1] === spot.value && dice[2] === spot.value ? SICBO_SPECIFIC_TRIPLE : 0;
    case 'pair': {
      if (spot.value < 1 || spot.value > 6) return 0;
      const count = dice.filter((d) => d === spot.value).length;
      return count >= 2 ? SICBO_PAIR : 0;
    }
    case 'single': {
      if (spot.value < 1 || spot.value > 6) return 0;
      const count = dice.filter((d) => d === spot.value).length;
      return SICBO_SINGLE_ODDS[count] ?? 0;
    }
  }
}

export interface SicboLine {
  key: string;
  label: string;
  bet: number;
  returned: number;
  result: 'win' | 'lose';
}

export interface SicboOutcome {
  dice: SicboDice;
  total: number;
  triple: boolean;
  lines: SicboLine[];
  staked: number;
  returned: number;
  net: number;
}

export function resolveSicbo(bets: SicboBets, dice: SicboDice): SicboOutcome {
  const allSpots: SicboSpot[] = [{ type: 'small' }, { type: 'big' }, { type: 'anyTriple' }];
  for (let v = 4; v <= 17; v++) allSpots.push({ type: 'sum', value: v });
  for (let v = 1; v <= 6; v++) {
    allSpots.push({ type: 'triple', value: v });
    allSpots.push({ type: 'pair', value: v });
    allSpots.push({ type: 'single', value: v });
  }
  const lines: SicboLine[] = [];
  for (const spot of allSpots) {
    const bet = spotAmount(bets, spot);
    if (bet <= 0) continue;
    const odds = sicboOdds(spot, dice);
    lines.push({
      key: spotKey(spot),
      label: sicboSpotLabel(spot),
      bet,
      returned: odds > 0 ? bet * (1 + odds) : 0,
      result: odds > 0 ? 'win' : 'lose',
    });
  }
  const staked = lines.reduce((s, l) => s + l.bet, 0);
  const returned = lines.reduce((s, l) => s + l.returned, 0);
  return { dice, total: sicboTotal(dice), triple: isTriple(dice), lines, staked, returned, net: returned - staked };
}

/** RTP exact d'une case, par énumération des 216 lancers équiprobables. */
export function sicboRtp(spot: SicboSpot): number {
  let total = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 6; c++) {
    const odds = sicboOdds(spot, [a, b, c]);
    if (odds > 0) total += 1 + odds;
  }
  return total / 216;
}

/** RTP mesuré sur `rolls` lancers pour une mise fixe (1 RC) — utilisé par les tests 100 000 lancers. */
export function sicboMeasuredRtp(spot: SicboSpot, rolls: number, rng: Rng): number {
  let returned = 0;
  for (let i = 0; i < rolls; i++) {
    const odds = sicboOdds(spot, rollSicboDice(rng));
    if (odds > 0) returned += 1 + odds;
  }
  return returned / rolls;
}

/** RTP exacts des grandes familles de mises (affichés dans l’écran Sic Bo). */
export const SICBO_RTP_EXACT = {
  smallBig: sicboRtp({ type: 'small' }),
  anyTriple: sicboRtp({ type: 'anyTriple' }),
  specificTriple: sicboRtp({ type: 'triple', value: 1 }),
  pair: sicboRtp({ type: 'pair', value: 1 }),
  single: sicboRtp({ type: 'single', value: 1 }),
  sum4: sicboRtp({ type: 'sum', value: 4 }),
  sum7: sicboRtp({ type: 'sum', value: 7 }),
  sum9: sicboRtp({ type: 'sum', value: 9 }),
} as const;

export const SICBO_RULES =
  'Trois dés à six faces. Petit (somme 4 à 10) et Grand (somme 11 à 17) paient 1:1, mais perdent sur un brelan. ' +
  'Somme exacte : 4 ou 17 → 60:1, 5 ou 16 → 30:1, 6 ou 15 → 17:1, 7 ou 14 → 12:1, 8 ou 13 → 8:1, 9 à 12 → 6:1. ' +
  'Brelan (n’importe lequel) 30:1, brelan précis 180:1. Paire précise (au moins deux dés identiques) 10:1. ' +
  'Simple numéro : 1:1 si le numéro sort une fois, 2:1 deux fois, 3:1 trois fois. Chaque gain rend la mise plus le gain.';
