import { rouletteColor } from './roulette';

/**
 * Phase 18 — Statistiques de table de roulette : dernier numéro sorti,
 * numéros chauds (les plus fréquents) et froids (les moins fréquents).
 * Fonctions pures, testées.
 */
export interface RouletteStats {
  spins: number;
  last: number | null;
  lastColor: 'red' | 'black' | 'green' | null;
  hot: Array<{ number: number; count: number }>;
  cold: Array<{ number: number; count: number }>;
  reds: number;
  blacks: number;
  greens: number;
  evens: number;
  odds: number;
}

export function rouletteStats(history: readonly number[]): RouletteStats {
  const counts = new Map<number, number>();
  for (let n = 0; n <= 36; n++) counts.set(n, 0);
  let reds = 0;
  let blacks = 0;
  let greens = 0;
  let evens = 0;
  let odds = 0;
  for (const n of history) {
    if (!Number.isInteger(n) || n < 0 || n > 36) continue;
    counts.set(n, (counts.get(n) ?? 0) + 1);
    const c = rouletteColor(n);
    if (c === 'red') reds += 1;
    else if (c === 'black') blacks += 1;
    else greens += 1;
    if (n > 0) {
      if (n % 2 === 0) evens += 1;
      else odds += 1;
    }
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  const hot = sorted.slice(0, 3).map(([number, count]) => ({ number, count }));
  const cold = [...sorted].reverse().slice(0, 3).map(([number, count]) => ({ number, count }));
  const last = history.length > 0 ? (history[0] ?? null) : null;
  const validLast = last !== null && Number.isInteger(last) && last >= 0 && last <= 36 ? last : null;
  return {
    spins: history.length,
    last: validLast,
    lastColor: validLast === null ? null : rouletteColor(validLast),
    hot,
    cold,
    reds,
    blacks,
    greens,
    evens,
    odds,
  };
}

/** Texte court « chaud / froid » pour l'écran de table. */
export function rouletteStatsLabel(history: readonly number[]): string {
  const s = rouletteStats(history);
  if (s.spins === 0) return '';
  const hot = s.hot.filter((x) => x.count > 0).map((x) => `${x.number}×${x.count}`).join(', ');
  const cold = s.cold.map((x) => String(x.number)).join(', ');
  return `Chaud : ${hot || '—'} · Froid : ${cold}`;
}
