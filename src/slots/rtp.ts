import { buildGrid, drawStops, evaluateLines, hasJackpotCombo } from './engine';
import { createRng } from './rng';
import type { SlotMachineConfig } from './types';

/**
 * Phase 18 — RTP théorique d'une machine à sous : lignes actives avec la mise
 * minimale et jackpot progressif de départ (la cagnotte est alimentée par une
 * part des mises et reversée au joueur qui touche la combinaison).
 * Calcul exact par énumération des positions d'arrêt (3 bandes).
 */
export interface SlotRtp {
  /** Retour des lignes seules, en fraction de la mise totale. */
  lines: number;
  /** Retour du jackpot (graine + part de la mise) quand il tombe. */
  jackpot: number;
  /** RTP total affiché (lignes + jackpot). */
  total: number;
  /** Probabilité de toucher la combinaison de jackpot par tour. */
  jackpotChance: number;
}

export function theoreticalSlotRtp(config: SlotMachineConfig, activeLines = config.paylines.length): SlotRtp {
  const strips = config.strips;
  const len0 = (strips[0] as readonly string[]).length;
  const len1 = (strips[1] as readonly string[]).length;
  const len2 = (strips[2] as readonly string[]).length;
  const total = len0 * len1 * len2;
  let lineSum = 0;
  let jackpotHits = 0;
  // Une seule mise par ligne (betPerLine = 1) : le retour est proportionnel à la mise.
  for (let a = 0; a < len0; a++) {
    for (let b = 0; b < len1; b++) {
      for (let c = 0; c < len2; c++) {
        const grid = buildGrid(config, [a, b, c]);
        lineSum += evaluateLines(config, grid, 1, activeLines).total;
        if (hasJackpotCombo(config, grid)) jackpotHits += 1;
      }
    }
  }
  const lines = lineSum / total / activeLines;
  const jackpotChance = jackpotHits / total;
  // La cagnotte est un montant en RC (graine + contributionRate × mise totale).
  // On rapporte le jackpot espéré à la mise totale minimale (mise par ligne
  // la plus basse × lignes actives), comme le fait le moteur de jeu.
  const minBet = config.defaultBetPerLine;
  const minCost = minBet * activeLines;
  const expectedJackpot = (jackpotChance * (config.jackpot.seed + config.jackpot.contributionRate * minCost)) / minCost;
  return { lines, jackpot: expectedJackpot, total: lines + expectedJackpot, jackpotChance };
}

/** RTP mesuré par simulation (tests) sur un nombre de tours donné. */
export function simulateSlotRtp(config: SlotMachineConfig, spins: number, seed = 42): number {
  const rng = createRng(seed);
  const betPerLine = config.defaultBetPerLine;
  const activeLines = config.paylines.length;
  const cost = betPerLine * activeLines;
  let bet = 0;
  let won = 0;
  for (let i = 0; i < spins; i++) {
    const stops = drawStops(config, rng);
    const grid = buildGrid(config, stops);
    const out = evaluateLines(config, grid, betPerLine, activeLines);
    bet += cost;
    won += out.total + (hasJackpotCombo(config, grid) ? config.jackpot.seed + config.jackpot.contributionRate * cost : 0);
  }
  return won / bet;
}
