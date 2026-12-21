import type { Rng } from '../../slots/rng';

/**
 * Phase 35 — Machine à sous « Cascades » (logique pure, testable).
 * 5 rouleaux × 3 rangées, 10 lignes de paiement. Les symboles gagnants
 * disparaissent, les symboles du dessus tombent (chute en cascade) et de
 * nouveaux symboles arrivent ; chaque cascade augmente le multiplicateur.
 * 3 symboles Bonus ou plus déclenchent des tours gratuits (×2 sur les gains).
 * RTP mesuré sur 100 000 tours de base (tours gratuits compris).
 */
export const CASCADE_REELS = 5;
export const CASCADE_ROWS = 3;
export const CASCADE_BET_STEPS = [10, 25, 50, 100, 250] as const;
export const CASCADE_DEFAULT_BET = 25;
export const CASCADE_FREE_SPINS = 10;
export const CASCADE_RETRIGGER_SPINS = 5;
export const CASCADE_FREE_SPIN_MULTIPLIER = 2;
export const CASCADE_MAX_CASCADES = 20;
export const CASCADE_MAX_CHAIN_MULTIPLIER = 8;

export type CascadeSymbolId = 'rose' | 'bleu' | 'vert' | 'violet' | 'or' | 'diamant' | 'etoile' | 'bonus';

export interface CascadeSymbolDef {
  id: CascadeSymbolId;
  labelFr: string;
  labelEn: string;
  emoji: string;
  color: string;
  glow: string;
  /** Poids de tirage (plus grand = plus fréquent). */
  weight: number;
  /** Paiements en multiples de la mise totale pour 3, 4 et 5 symboles alignés. */
  pay: readonly [number, number, number];
}

export const CASCADE_SYMBOLS: readonly CascadeSymbolDef[] = [
  { id: 'rose', labelFr: 'Rubis', labelEn: 'Ruby', emoji: '🔴', color: '#ff4d6d', glow: '#ff9fb2', weight: 22, pay: [0.2, 0.5, 1.55] },
  { id: 'bleu', labelFr: 'Saphir', labelEn: 'Sapphire', emoji: '🔵', color: '#3d8bff', glow: '#9cc4ff', weight: 19, pay: [0.3, 0.8, 2.35] },
  { id: 'vert', labelFr: 'Émeraude', labelEn: 'Emerald', emoji: '🟢', color: '#2fbf71', glow: '#93efbd', weight: 16, pay: [0.45, 1.25, 3.5] },
  { id: 'violet', labelFr: 'Améthyste', labelEn: 'Amethyst', emoji: '🟣', color: '#a45cff', glow: '#d4b3ff', weight: 13, pay: [0.7, 1.85, 5.15] },
  { id: 'or', labelFr: 'Or', labelEn: 'Gold', emoji: '🟡', color: '#f6c453', glow: '#ffe9a8', weight: 9, pay: [1.35, 3.3, 9.3] },
  { id: 'diamant', labelFr: 'Diamant', labelEn: 'Diamond', emoji: '💎', color: '#5ad8ff', glow: '#c4f3ff', weight: 6, pay: [2.7, 6.7, 20.6] },
  { id: 'etoile', labelFr: 'Étoile (joker)', labelEn: 'Star (wild)', emoji: '⭐', color: '#fff2b0', glow: '#fff9de', weight: 3.6, pay: [4.1, 10.3, 39.0] },
  { id: 'bonus', labelFr: 'Bonus (tours gratuits)', labelEn: 'Bonus (free spins)', emoji: '🎁', color: '#ff7ab8', glow: '#ffd1e4', weight: 3.4, pay: [0, 0, 0] },
];

export const CASCADE_SYMBOL_MAP: Readonly<Record<CascadeSymbolId, CascadeSymbolDef>> = Object.fromEntries(
  CASCADE_SYMBOLS.map((s) => [s.id, s]),
) as Record<CascadeSymbolId, CascadeSymbolDef>;

const TOTAL_WEIGHT = CASCADE_SYMBOLS.reduce((sum, s) => sum + s.weight, 0);

/** Lignes de paiement : une rangée (0 = haut, 1 = milieu, 2 = bas) par rouleau. */
export const CASCADE_PAYLINES: readonly (readonly number[])[] = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 0, 0],
  [2, 2, 1, 2, 2],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [0, 1, 1, 1, 0],
];

export const CASCADE_CHAIN_MULTIPLIERS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export type CascadeGrid = CascadeSymbolId[][];

export function drawCascadeSymbol(rng: Rng): CascadeSymbolId {
  let roll = rng() * TOTAL_WEIGHT;
  for (const sym of CASCADE_SYMBOLS) {
    roll -= sym.weight;
    if (roll < 0) return sym.id;
  }
  return 'rose';
}

export function createCascadeGrid(rng: Rng): CascadeGrid {
  const grid: CascadeGrid = [];
  for (let r = 0; r < CASCADE_REELS; r++) {
    const col: CascadeSymbolId[] = [];
    for (let row = 0; row < CASCADE_ROWS; row++) col.push(drawCascadeSymbol(rng));
    grid.push(col);
  }
  return grid;
}

export interface CascadeLineWin {
  line: number;
  symbol: CascadeSymbolId;
  count: number;
  /** Gain en RC pour cette ligne (multiplicateur de table × mise totale). */
  amount: number;
  cells: Array<[number, number]>;
}

/**
 * Évalue les 10 lignes : symboles identiques consécutifs depuis le rouleau
 * de gauche, l'Étoile (joker) remplaçant n'importe quel symbole de paiement.
 */
export function evaluateCascadeLines(grid: CascadeGrid, bet: number): CascadeLineWin[] {
  const wins: CascadeLineWin[] = [];
  for (let li = 0; li < CASCADE_PAYLINES.length; li++) {
    const rows = CASCADE_PAYLINES[li]!;
    const syms: CascadeSymbolId[] = [];
    for (let r = 0; r < CASCADE_REELS; r++) syms.push(grid[r]![rows[r]!]!);
    if (syms[0] === 'bonus') continue;
    let base: CascadeSymbolId | null = null;
    for (let r = 0; r < CASCADE_REELS; r++) {
      const s = syms[r]!;
      if (s === 'etoile') continue;
      if (s === 'bonus') break;
      base = s;
      break;
    }
    if (base === null) base = 'etoile';
    let count = 0;
    const cells: Array<[number, number]> = [];
    for (let r = 0; r < CASCADE_REELS; r++) {
      const s = syms[r]!;
      if (s === base || s === 'etoile') {
        count += 1;
        cells.push([r, rows[r]!]);
      } else {
        break;
      }
    }
    if (count < 3) continue;
    const pay = CASCADE_SYMBOL_MAP[base].pay;
    const mult = count === 3 ? pay[0] : count === 4 ? pay[1] : pay[2];
    if (mult <= 0) continue;
    wins.push({ line: li, symbol: base, count, amount: Math.round(mult * bet * 100) / 100, cells });
  }
  return wins;
}

export function countCascadeScatters(grid: CascadeGrid): number {
  let n = 0;
  for (let r = 0; r < CASCADE_REELS; r++) {
    for (let row = 0; row < CASCADE_ROWS; row++) if (grid[r]![row] === 'bonus') n += 1;
  }
  return n;
}

/** Retire les cellules gagnantes, fait tomber les symboles et remplit le haut. */
export function collapseCascadeGrid(grid: CascadeGrid, removed: ReadonlySet<string>, rng: Rng): CascadeGrid {
  const next: CascadeGrid = [];
  for (let r = 0; r < CASCADE_REELS; r++) {
    const kept: CascadeSymbolId[] = [];
    for (let row = 0; row < CASCADE_ROWS; row++) {
      if (!removed.has(`${r}:${row}`)) kept.push(grid[r]![row]!);
    }
    const col: CascadeSymbolId[] = [];
    const missing = CASCADE_ROWS - kept.length;
    for (let i = 0; i < missing; i++) col.push(drawCascadeSymbol(rng));
    for (const s of kept) col.push(s);
    next.push(col);
  }
  return next;
}

export interface CascadeStep {
  index: number;
  chainMultiplier: number;
  lineWins: CascadeLineWin[];
  stepWin: number;
  removed: Array<[number, number]>;
  gridAfter: CascadeGrid;
}

export interface CascadeSpinResult {
  bet: number;
  freeSpin: boolean;
  /** Grille au début du tour. */
  grid: CascadeGrid;
  steps: CascadeStep[];
  totalWin: number;
  /** Nombre maximal de symboles Bonus vus pendant les cascades. */
  scatters: number;
  /** Tours gratuits gagnés par ce tour (0 hors déclenchement). */
  freeSpinsAwarded: number;
  /** Nombre de cascades réussies. */
  cascades: number;
  biggestWin: number;
}

/** Déroule un tour complet avec ses cascades successives. */
export function resolveCascadeSpin(rng: Rng, bet: number, freeSpin = false): CascadeSpinResult {
  const safeBet = Math.max(1, Math.round(bet));
  let grid = createCascadeGrid(rng);
  const initialGrid = grid;
  const globalMult = freeSpin ? CASCADE_FREE_SPIN_MULTIPLIER : 1;
  const steps: CascadeStep[] = [];
  let total = 0;
  let scatters = 0;
  let biggest = 0;
  for (let i = 0; i < CASCADE_MAX_CASCADES; i++) {
    scatters = Math.max(scatters, countCascadeScatters(grid));
    const lineWins = evaluateCascadeLines(grid, safeBet);
    if (lineWins.length === 0) break;
    const chainMultiplier = Math.min(CASCADE_MAX_CHAIN_MULTIPLIER, CASCADE_CHAIN_MULTIPLIERS[i] ?? CASCADE_MAX_CHAIN_MULTIPLIER);
    const baseWin = lineWins.reduce((sum, w) => sum + w.amount, 0);
    const stepWin = Math.round(baseWin * chainMultiplier * globalMult * 100) / 100;
    const removedSet = new Set<string>();
    const removed: Array<[number, number]> = [];
    for (const w of lineWins) {
      for (const cell of w.cells) {
        const key = `${cell[0]}:${cell[1]}`;
        if (!removedSet.has(key)) {
          removedSet.add(key);
          removed.push(cell);
        }
      }
    }
    grid = collapseCascadeGrid(grid, removedSet, rng);
    steps.push({ index: i, chainMultiplier, lineWins, stepWin, removed, gridAfter: grid });
    total += stepWin;
    biggest = Math.max(biggest, stepWin);
  }
  let freeSpinsAwarded = 0;
  if (scatters >= 3) {
    if (freeSpin) freeSpinsAwarded = CASCADE_RETRIGGER_SPINS;
    else freeSpinsAwarded = CASCADE_FREE_SPINS + (scatters >= 5 ? 5 : scatters === 4 ? 2 : 0);
  }
  return {
    bet: safeBet,
    freeSpin,
    grid: initialGrid,
    steps,
    totalWin: Math.round(total),
    scatters,
    freeSpinsAwarded,
    cascades: steps.length,
    biggestWin: Math.round(biggest),
  };
}

export interface CascadeSimResult {
  baseSpins: number;
  totalSpins: number;
  staked: number;
  returned: number;
  rtp: number;
  freeSpins: number;
  bonusTriggers: number;
  bestWin: number;
  maxCascades: number;
}

/** Simulation de `spins` tours de base (tours gratuits compris) pour mesurer le RTP. */
export function simulateCascadeRtp(spins: number, rng: Rng, bet = CASCADE_DEFAULT_BET): CascadeSimResult {
  let staked = 0;
  let returned = 0;
  let totalSpins = 0;
  let freeSpins = 0;
  let bonusTriggers = 0;
  let bestWin = 0;
  let maxCascades = 0;
  for (let i = 0; i < spins; i++) {
    staked += bet;
    let pending = 0;
    let res = resolveCascadeSpin(rng, bet, false);
    totalSpins += 1;
    returned += res.totalWin;
    bestWin = Math.max(bestWin, res.totalWin);
    maxCascades = Math.max(maxCascades, res.cascades);
    if (res.freeSpinsAwarded > 0) {
      bonusTriggers += 1;
      pending += res.freeSpinsAwarded;
    }
    let guard = 0;
    while (pending > 0 && guard++ < 400) {
      pending -= 1;
      freeSpins += 1;
      totalSpins += 1;
      res = resolveCascadeSpin(rng, bet, true);
      returned += res.totalWin;
      bestWin = Math.max(bestWin, res.totalWin);
      maxCascades = Math.max(maxCascades, res.cascades);
      if (res.freeSpinsAwarded > 0) pending += res.freeSpinsAwarded;
    }
  }
  return { baseSpins: spins, totalSpins, staked, returned, rtp: returned / staked, freeSpins, bonusTriggers, bestWin, maxCascades };
}
