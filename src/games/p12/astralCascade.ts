/**
 * Phase 14 — Moteur pur de « Cascade Astrale 243 » (testé).
 * Réutilise les rouleaux, les 243 façons et la chute de Cascade 243
 * (src/games/p12/games.ts) avec la configuration dédiée
 * src/data/machines/astralCascade.ts : multiplicateur croissant à chaque
 * cascade (×1, ×2, … ×8) et jackpot cosmique à partir de 4 cascades.
 */
import { ASTRAL_CASCADE_CONFIG, type AstralCascadeConfig } from '../../data/machines/astralCascade';
import {
  CASCADE_SYMBOLS,
  cascadeDrop,
  cascadeSpin,
  cascadeWays,
  type CascadeGrid,
  type Rng,
} from './games';

export interface AstralCascadeHit { symbol: string; cols: number; ways: number; pay: number }
export interface AstralCascadeStep {
  /** Numéro de la cascade (1 = première chute). */
  cascade: number;
  multiplier: number;
  win: number;
  hits: AstralCascadeHit[];
  /** Grille au moment de la chute (avant retrait des symboles gagnants). */
  grid: CascadeGrid;
}
export interface AstralCascadeResult {
  bet: number;
  steps: AstralCascadeStep[];
  cascades: number;
  maxMultiplier: number;
  totalWin: number;
  net: number;
  finalGrid: CascadeGrid;
  jackpot: boolean;
}

/** Multiplicateur croissant d'une cascade (1 → ×1, 2 → ×2, … plafonné à ×8). */
export function astralCascadeMultiplier(cascade: number, config: AstralCascadeConfig = ASTRAL_CASCADE_CONFIG): number {
  const idx = Math.max(0, Math.min(config.multipliers.length - 1, Math.floor(cascade) - 1));
  return config.multipliers[idx] ?? 1;
}

/** Symboles gagnants de la grille (sans multiplicateur) : utile pour l'affichage. */
export function astralCascadeCheck(grid: CascadeGrid, cascade = 1, config: AstralCascadeConfig = ASTRAL_CASCADE_CONFIG): { win: number; hits: AstralCascadeHit[] } {
  const mult = astralCascadeMultiplier(cascade, config);
  return cascadeWays(grid, mult);
}

/**
 * Un tour complet de Cascade Astrale 243 : les combinaisons gagnantes sont
 * retirées, les symboles tombent, les nouveaux peuvent former d'autres
 * combinaisons et le multiplicateur augmente à chaque cascade (max ×8).
 */
export function playAstralCascade(bet: number, rng: Rng, config: AstralCascadeConfig = ASTRAL_CASCADE_CONFIG): AstralCascadeResult {
  const b = Math.max(1, Math.round(bet));
  let grid = cascadeSpin(rng);
  const steps: AstralCascadeStep[] = [];
  let total = 0;
  for (let cascade = 1; cascade <= config.maxCascades; cascade += 1) {
    const multiplier = astralCascadeMultiplier(cascade, config);
    const res = cascadeWays(grid, multiplier);
    if (res.win <= 0 || res.hits.length === 0) break;
    steps.push({ cascade, multiplier, win: res.win, hits: res.hits, grid: grid.map((col) => [...col]) });
    total += res.win;
    grid = cascadeDrop(grid, res.hits.map((h) => h.symbol), rng);
  }
  const cascades = steps.length;
  const totalWin = Math.round(total * b);
  return {
    bet: b,
    steps,
    cascades,
    maxMultiplier: cascades > 0 ? steps[cascades - 1]!.multiplier : 0,
    totalWin,
    net: totalWin - b,
    finalGrid: grid,
    jackpot: cascades >= config.jackpotCascades,
  };
}

/** Description courte du tour pour le journal et l'historique du portefeuille. */
export function describeAstralCascade(result: AstralCascadeResult): string {
  if (result.cascades === 0) return 'Cascade Astrale 243 · aucune combinaison';
  const mult = result.steps.map((s) => `×${s.multiplier}`).join(' → ');
  return `Cascade Astrale 243 · ${result.cascades} cascade(s) (${mult})${result.jackpot ? ' · jackpot cosmique' : ''} · ${result.totalWin} RC`;
}

/** Vérifie que la configuration couvre bien les symboles du moteur. */
export function astralCascadeConfigSymbolIds(config: AstralCascadeConfig = ASTRAL_CASCADE_CONFIG): string[] {
  return config.symbols.map((s) => s.id);
}
export function astralCascadeEngineSymbolIds(): string[] {
  return CASCADE_SYMBOLS.map((s) => s.id);
}
