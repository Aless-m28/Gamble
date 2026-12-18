import { createRng } from './rng';

/**
 * Construit une bande de rouleau déterministe à partir de poids par symbole.
 * Utilisé par les configurations des machines pour éviter d'écrire à la main
 * des bandes de 12 à 20 symboles. Résultat reproductible pour une graine donnée.
 */
export function buildStrip(
  weights: ReadonlyArray<readonly [string, number]>,
  length: number,
  seed: number,
): string[] {
  if (length < 3) throw new Error('Une bande doit contenir au moins 3 symboles');
  const symbols = weights.map(([id]) => id);
  if (new Set(symbols).size !== symbols.length) throw new Error('Symbole en double dans les poids');
  const totalWeight = weights.reduce((sum, [, w]) => sum + Math.max(0, w), 0);
  if (totalWeight <= 0) throw new Error('Poids invalides');

  // 1) Répartir les places au prorata des poids (plancher), puis compléter par reste décroissant.
  const counts = weights.map(([, w]) => Math.floor((Math.max(0, w) / totalWeight) * length));
  // Chaque symbole de poids > 0 doit apparaître au moins une fois si la place le permet.
  weights.forEach(([, w], i) => {
    if (w > 0 && counts[i] === 0 && symbols.length <= length) counts[i] = 1;
  });
  let assigned = counts.reduce((sum, c) => sum + c, 0);
  const fractions = weights.map(([, w], i) => ({ i, frac: (Math.max(0, w) / totalWeight) * length - Math.floor((Math.max(0, w) / totalWeight) * length) }));
  fractions.sort((a, b) => b.frac - a.frac || a.i - b.i);
  let cursor = 0;
  while (assigned < length) {
    const idx = fractions[cursor % fractions.length]?.i ?? 0;
    counts[idx] = (counts[idx] ?? 0) + 1;
    assigned += 1;
    cursor += 1;
  }
  while (assigned > length) {
    // Retire en priorité aux symboles les plus représentés (sans passer sous 1).
    let best = -1;
    for (let i = 0; i < counts.length; i++) {
      const c = counts[i] ?? 0;
      if (c > 1 && (best === -1 || c > (counts[best] ?? 0))) best = i;
    }
    if (best === -1) break;
    counts[best] = (counts[best] ?? 1) - 1;
    assigned -= 1;
  }

  const bag: string[] = [];
  counts.forEach((c, i) => {
    for (let k = 0; k < c; k++) bag.push(symbols[i] as string);
  });

  // 2) Mélanger et éviter trois symboles identiques consécutifs (bord de bande inclus).
  const rng = createRng(seed);
  const hasTriple = (arr: string[]): boolean => {
    const n = arr.length;
    for (let i = 0; i < n; i++) {
      const a = arr[i];
      if (a === arr[(i + 1) % n] && a === arr[(i + 2) % n]) return true;
    }
    return false;
  };
  const result = [...bag];
  for (let attempt = 0; attempt < 80; attempt++) {
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [result[i], result[j]] = [result[j] as string, result[i] as string];
    }
    if (!hasTriple(result)) return result;
  }
  return result;
}
