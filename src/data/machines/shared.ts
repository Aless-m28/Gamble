import { buildStrip } from '../../slots/stripBuilder';

/** Construit les 3 bandes d'une machine à partir des mêmes poids et de graines distinctes. */
export function makeStrips(
  weights: ReadonlyArray<readonly [string, number]>,
  length: number,
  seeds: readonly [number, number, number],
): [string[], string[], string[]] {
  return [
    buildStrip(weights, length, seeds[0]),
    buildStrip(weights, length, seeds[1]),
    buildStrip(weights, length, seeds[2]),
  ];
}

export const STANDARD_BET_STEPS = [5, 10, 25, 50, 100, 250] as const;

export const STANDARD_PAYLINES = [
  { id: 1, name: 'Milieu', rows: [1, 1, 1] },
  { id: 2, name: 'Haut', rows: [0, 0, 0] },
  { id: 3, name: 'Bas', rows: [2, 2, 2] },
  { id: 4, name: 'V', rows: [0, 1, 2] },
  { id: 5, name: 'Λ', rows: [2, 1, 0] },
] as const;
