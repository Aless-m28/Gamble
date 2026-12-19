import { randomInt, type Rng } from '../slots/rng';

/**
 * Keno (Phase 4c) : grille de 80 numéros, le joueur coche 1 à 10 numéros,
 * 20 numéros sont tirés. Le tableau de gains donne un multiplicateur de retour
 * (mise × multiplicateur, mise comprise) selon le nombre de numéros trouvés.
 */
export const KENO_MIN_SPOTS = 1;
export const KENO_MAX_SPOTS = 10;
export const KENO_NUMBERS = 80;
export const KENO_DRAWS = 20;

/**
 * Table des gains : KENO_PAYTABLE[spots][hits] = multiplicateur de retour (0 = perdu).
 * Les indices sans valeur sont à 0.
 */
export const KENO_PAYTABLE: Readonly<Record<number, readonly number[]>> = {
  1: [0, 3],
  2: [0, 0, 10],
  3: [0, 0, 2, 45],
  4: [0, 0, 1, 5, 110],
  5: [0, 0, 0, 2, 20, 600],
  6: [0, 0, 0, 1, 4, 55, 2000],
  7: [0, 0, 0, 0, 2, 25, 150, 5000],
  8: [0, 0, 0, 0, 2, 12, 60, 500, 20000],
  9: [0, 0, 0, 0, 0, 4, 50, 300, 4000, 25000],
  10: [0, 0, 0, 1, 1, 2, 5, 25, 120, 1500, 50000],
};

export const KENO_CHIPS = [10, 20, 50, 100] as const;

export function kenoMultiplier(spots: number, hits: number): number {
  const row = KENO_PAYTABLE[spots];
  if (!row) return 0;
  return row[Math.max(0, Math.min(row.length - 1, Math.round(hits)))] ?? 0;
}

/** Nombre de numéros communs entre la sélection et le tirage. */
export function kenoHits(picks: readonly number[], draw: readonly number[]): number {
  const set = new Set(draw);
  let hits = 0;
  for (const n of picks) if (set.has(n)) hits += 1;
  return hits;
}

/** Retour total (mise comprise) d'un ticket Keno. */
export function kenoReturn(picks: readonly number[], draw: readonly number[], bet: number): number {
  const stake = Math.max(0, Math.round(bet));
  return stake * kenoMultiplier(picks.length, kenoHits(picks, draw));
}

/** Tirage de 20 numéros distincts entre 1 et 80, triés. */
export function drawKeno(rng: Rng): number[] {
  const pool = Array.from({ length: KENO_NUMBERS }, (_, i) => i + 1);
  for (let i = 0; i < KENO_DRAWS; i++) {
    const j = i + randomInt(rng, KENO_NUMBERS - i);
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  return pool.slice(0, KENO_DRAWS).sort((a, b) => a - b);
}

/** Probabilité d'obtenir exactement `hits` numéros avec `spots` cochés (loi hypergéométrique). */
export function kenoProbability(spots: number, hits: number): number {
  if (spots < KENO_MIN_SPOTS || spots > KENO_MAX_SPOTS || hits < 0 || hits > spots) return 0;
  const c = (n: number, k: number): number => {
    if (k < 0 || k > n) return 0;
    let r = 1;
    for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
    return r;
  };
  return (c(spots, hits) * c(KENO_NUMBERS - spots, KENO_DRAWS - hits)) / c(KENO_NUMBERS, KENO_DRAWS);
}

/** Retour théorique (RTP) d'un ticket à `spots` numéros, en fraction de la mise. */
export function kenoRtp(spots: number): number {
  let rtp = 0;
  for (let h = 0; h <= spots; h++) rtp += kenoProbability(spots, h) * kenoMultiplier(spots, h);
  return rtp;
}

/** RTP mesuré sur `rounds` tickets à `spots` numéros (mise 1 RC) — utilisé par le test 100 000 parties. */
export function kenoMeasuredRtp(spots: number, rounds: number, rng: Rng): number {
  const picks = Array.from({ length: spots }, (_, i) => i + 1);
  let returned = 0;
  for (let i = 0; i < rounds; i++) returned += kenoReturn(picks, drawKeno(rng), 1);
  return returned / rounds;
}

export const KENO_RULES =
  'Grille de 80 numéros. Cochez de 1 à 10 numéros, choisissez votre mise, puis lancez le tirage de 20 numéros. ' +
  'Plus vous trouvez de numéros, plus le gain est élevé (par exemple 10 numéros cochés : 4 trouvés rendent 1×, 5 → 2×, 6 → 5×, 7 → 25×, 8 → 120×, 9 → 1 500×, 10 → 50 000×). ' +
  'Un ticket sans gain perd sa mise. Le tableau complet des gains est affiché dans l’écran Keno.';
