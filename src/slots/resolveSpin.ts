import { betCost, buildGrid, drawStops, evaluateLines, hasJackpotCombo, validateSpinRequest, type ReelStops, type SpinError } from './engine';
import { growJackpot, jackpotContribution, settleJackpot } from './jackpot';
import { jackpotSpeed } from '../games/phase29/grandSoir';
import type { Rng } from './rng';
import type { LineWin, SlotGrid, SlotMachineConfig } from './types';

export interface SpinRequest {
  config: SlotMachineConfig;
  /** Solde du joueur avant le tour. Non modifié par cette fonction. */
  balance: number;
  /** Cagnotte du jackpot avant le tour. Non modifiée par cette fonction. */
  jackpotPool: number;
  betPerLine: number;
  activeLines: number;
  /** Source aléatoire : graine du serveur ou du client. */
  rng: Rng;
}

export interface SpinOutcome {
  machineId: string;
  stops: ReelStops;
  grid: SlotGrid;
  bet: number;
  betPerLine: number;
  activeLines: number;
  lineWins: LineWin[];
  lineWinTotal: number;
  jackpotHit: boolean;
  jackpotContribution: number;
  /** Cagnotte versée au joueur si le jackpot tombe, sinon 0. */
  jackpotAmount: number;
  /** Gain de la règle bonus (double bonus, symboles expansibles), hors lignes et jackpot. */
  featureWin: number;
  /** La règle bonus s'est déclenchée sur ce tour. */
  featureTriggered: boolean;
  /** Rouleaux dont le symbole expansible a rempli la colonne. */
  expandedReels?: number[];
  /** Gain total crédité au joueur (lignes + bonus + jackpot). */
  totalWin: number;
  jackpotPoolBefore: number;
  /** Cagnotte après le tour (part versée incluse, ou valeur de départ si jackpot). */
  jackpotPoolAfter: number;
}

export type SpinResolution = { ok: true; outcome: SpinOutcome } | { ok: false; error: SpinError };

/**
 * Déroule un tour complet sans effet de bord : validation, tirage des rouleaux,
 * calcul des lignes, part de jackpot et gain total.
 *
 * C'est le point d'entrée unique que le serveur autoritaire réutilisera : il suffit
 * de lui fournir la graine du tour et l'état (solde, cagnotte) stocké côté serveur.
 */
export function resolveSpin(request: SpinRequest): SpinResolution {
  const { config, balance, jackpotPool, betPerLine, activeLines, rng } = request;
  const error = validateSpinRequest(config, balance, betPerLine, activeLines);
  if (error) return { ok: false, error };
  if (!Number.isFinite(jackpotPool) || jackpotPool < 0) return { ok: false, error: 'invalid-jackpot' };

  const bet = betCost(betPerLine, activeLines);
  const stops = drawStops(config, rng);
  const grid = buildGrid(config, stops);

  // Phase 23 — symboles expansibles : si le symbole apparaît sur la rangée
  // centrale d'un rouleau, il remplit toute la colonne avant le calcul des lignes.
  const feature = config.feature;
  let expandedReels: number[] | undefined;
  let featureWin = 0;
  let featureTriggered = false;
  if (feature?.kind === 'expanding') {
    const expanded: number[] = [];
    for (let reel = 0; reel < grid.length; reel++) {
      if (grid[reel]?.[1] === feature.symbol) {
        grid[reel] = [feature.symbol, feature.symbol, feature.symbol];
        expanded.push(reel);
      }
    }
    if (expanded.length > 0) {
      expandedReels = expanded;
      featureTriggered = true;
    }
  }

  const evaluated = evaluateLines(config, grid, betPerLine, activeLines);
  const lineWins = evaluated.lineWins;
  let lineWinTotal = evaluated.total;

  // Phase 23 — double bonus : 2 symboles bonus ou plus doublent les gains de
  // lignes ; 3 symboles ou plus ajoutent un bonus fixe de la mise totale.
  if (feature?.kind === 'double-bonus') {
    let bonusCount = 0;
    for (const reel of grid) for (const s of reel) if (s === feature.symbol) bonusCount += 1;
    if (bonusCount >= 2) {
      featureTriggered = true;
      featureWin += lineWinTotal * (feature.bonusMultiplier - 1);
      if (bonusCount >= 3) featureWin += feature.tripleMultiplier * bet;
      lineWinTotal *= feature.bonusMultiplier;
    }
  }

  const contribution = jackpotContribution(bet, config.jackpot) * jackpotSpeed();
  const poolAfterContribution = growJackpot(jackpotPool, contribution);
  // Jackpot commun : déclenchement aléatoire honnête (probabilité fixe par tour).
  const jackpotHit = feature?.kind === 'shared-jackpot' ? rng() < feature.chance : hasJackpotCombo(config, grid);
  const jackpot = settleJackpot(poolAfterContribution, jackpotHit, config.jackpot);

  return {
    ok: true,
    outcome: {
      machineId: config.id,
      stops,
      grid,
      bet,
      betPerLine,
      activeLines,
      lineWins,
      lineWinTotal,
      featureWin,
      featureTriggered,
      expandedReels,
      jackpotHit,
      jackpotContribution: contribution,
      jackpotAmount: jackpot.amount,
      totalWin: lineWinTotal + featureWin + jackpot.amount,
      jackpotPoolBefore: jackpotPool,
      jackpotPoolAfter: jackpot.poolAfter,
    },
  };
}

/** Cellules gagnantes d'un résultat (pour l'affichage), indexées `reel-row`. */
export function winningCells(outcome: SpinOutcome): Map<string, number[]> {
  const cells = new Map<string, number[]>();
  for (const win of outcome.lineWins) {
    for (const cell of win.cells) {
      const key = `${cell.reel}-${cell.row}`;
      const list = cells.get(key) ?? [];
      if (!list.includes(win.lineId)) list.push(win.lineId);
      cells.set(key, list);
    }
  }
  if (outcome.jackpotHit) {
    for (let reel = 0; reel < outcome.grid.length; reel++) {
      const key = `${reel}-1`;
      const list = cells.get(key) ?? [];
      if (!list.includes(0)) list.push(0);
      cells.set(key, list);
    }
  }
  return cells;
}
