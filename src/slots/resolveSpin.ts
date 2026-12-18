import { betCost, buildGrid, drawStops, evaluateLines, hasJackpotCombo, validateSpinRequest, type ReelStops, type SpinError } from './engine';
import { growJackpot, jackpotContribution, settleJackpot } from './jackpot';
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
  /** Gain total crédité au joueur (lignes + jackpot). */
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
  const { lineWins, total: lineWinTotal } = evaluateLines(config, grid, betPerLine, activeLines);

  const contribution = jackpotContribution(bet, config.jackpot);
  const poolAfterContribution = growJackpot(jackpotPool, contribution);
  const jackpotHit = hasJackpotCombo(config, grid);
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
      jackpotHit,
      jackpotContribution: contribution,
      jackpotAmount: jackpot.amount,
      totalWin: lineWinTotal + jackpot.amount,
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
    for (let reel = 0; reel < 3; reel++) {
      const key = `${reel}-1`;
      const list = cells.get(key) ?? [];
      if (!list.includes(0)) list.push(0);
      cells.set(key, list);
    }
  }
  return cells;
}
