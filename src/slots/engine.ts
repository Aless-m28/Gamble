import { randomInt, type Rng } from './rng';
import {
  type LineWin,
  type PaytableEntry,
  type SlotGrid,
  type SlotMachineConfig,
  type SlotSymbolId,
} from './types';

/** Erreurs possibles d'une demande de tour (utilisables telles quelles côté serveur). */
export type SpinError = 'invalid-config' | 'invalid-bet' | 'invalid-lines' | 'insufficient-funds' | 'invalid-jackpot';

export type ReelStops = number[];

/**
 * Vérifie qu'une configuration de machine est cohérente.
 * Renvoie `null` si tout est bon, sinon la première erreur trouvée.
 */
export function validateConfig(config: SlotMachineConfig): string | null {
  if (!config || typeof config !== 'object') return 'configuration absente';
  if ((config.reels !== 3 && config.reels !== 5) || config.rows !== 3) return 'la machine doit avoir 3 ou 5 rouleaux et 3 rangées';
  if (config.symbols.length < 3) return 'au moins 3 symboles sont requis';
  const symbolIds = new Set(config.symbols.map((s) => s.id));
  if (symbolIds.size !== config.symbols.length) return 'identifiants de symboles en double';
  if (config.strips.length !== config.reels) return `il faut exactement ${config.reels} bandes de rouleaux`;
  const length = config.strips[0]?.length ?? 0;
  if (length < 3) return 'une bande de rouleau doit contenir au moins 3 symboles';
  for (const strip of config.strips) {
    if (strip.length !== length) return 'les bandes de rouleaux doivent avoir la même longueur';
    for (const symbol of strip) {
      if (!symbolIds.has(symbol)) return `symbole inconnu dans une bande : ${symbol}`;
    }
  }
  for (const symbol of config.symbols) {
    if (!config.strips.some((strip) => strip.includes(symbol.id))) {
      return `le symbole ${symbol.id} n'apparaît sur aucune bande`;
    }
  }
  if (config.paylines.length < 1) return 'au moins une ligne de paiement est requise';
  const lineIds = new Set(config.paylines.map((l) => l.id));
  if (lineIds.size !== config.paylines.length) return 'identifiants de lignes en double';
  for (const line of config.paylines) {
    if (line.rows.length !== config.reels) return `ligne ${line.id} invalide`;
    for (const row of line.rows) {
      if (!Number.isInteger(row) || row < 0 || row > 2) return `ligne ${line.id} hors grille`;
    }
  }
  if (config.paytable.length === 0) return 'table de paiement vide';
  for (const entry of config.paytable) {
    if (!symbolIds.has(entry.symbol)) return `paiement pour un symbole inconnu : ${entry.symbol}`;
    if (!Number.isInteger(entry.count) || entry.count < 2 || entry.count > config.reels) return 'paiement sur un nombre de symboles invalide';
    if (!Number.isFinite(entry.multiplier) || entry.multiplier <= 0) return 'multiplicateur de paiement invalide';
  }
  if (!config.betSteps.includes(config.defaultBetPerLine)) return 'mise par défaut absente des mises proposées';
  if (config.betSteps.some((step) => !Number.isInteger(step) || step <= 0)) return 'mises proposées invalides';
  const jp = config.jackpot;
  if (!symbolIds.has(jp.symbol)) return 'symbole de jackpot inconnu';
  if (!Number.isInteger(jp.row) || jp.row < 0 || jp.row > 2) return 'rangée de jackpot invalide';
  if (config.feature?.kind === 'double-bonus' && !symbolIds.has(config.feature.symbol)) return 'symbole bonus inconnu';
  if (config.feature?.kind === 'expanding' && !symbolIds.has(config.feature.symbol)) return 'symbole expansible inconnu';
  if (config.feature?.kind === 'shared-jackpot' && !(config.feature.chance > 0 && config.feature.chance <= 1)) return 'chance de jackpot invalide';
  if (!(jp.contributionRate > 0 && jp.contributionRate < 1)) return 'taux de jackpot invalide';
  if (!Number.isFinite(jp.seed) || jp.seed < 0) return 'cagnotte initiale invalide';
  return null;
}

/** Vérifie la mise et le nombre de lignes, puis le solde. Ne modifie rien. */
export function validateSpinRequest(
  config: SlotMachineConfig,
  balance: number,
  betPerLine: number,
  activeLines: number,
): SpinError | null {
  const configError = validateConfig(config);
  if (configError) return 'invalid-config';
  if (!config.betSteps.includes(betPerLine)) return 'invalid-bet';
  if (!Number.isInteger(activeLines) || activeLines < 1 || activeLines > config.paylines.length) return 'invalid-lines';
  if (!Number.isFinite(balance) || balance < 0) return 'insufficient-funds';
  if (betPerLine * activeLines > balance) return 'insufficient-funds';
  return null;
}

/** Coût total d'un tour : mise par ligne × nombre de lignes actives. */
export function betCost(betPerLine: number, activeLines: number): number {
  return betPerLine * activeLines;
}

/** Choisit une position d'arrêt au hasard sur chaque bande. */
export function drawStops(config: SlotMachineConfig, rng: Rng): ReelStops {
  const strips = config.strips;
  return strips.map((strip) => randomInt(rng, strip.length));
}

/**
 * Symboles visibles d'un rouleau arrêté sur `stop`.
 * La bande est circulaire : [haut, milieu, bas] = [stop+1, stop, stop-1].
 * Cette convention correspond au sens de défilement du modèle 3D.
 */
export function visibleRows(strip: readonly SlotSymbolId[], stop: number): [SlotSymbolId, SlotSymbolId, SlotSymbolId] {
  const n = strip.length;
  const wrap = (i: number) => ((i % n) + n) % n;
  const top = strip[wrap(stop + 1)] as SlotSymbolId;
  const middle = strip[wrap(stop)] as SlotSymbolId;
  const bottom = strip[wrap(stop - 1)] as SlotSymbolId;
  return [top, middle, bottom];
}

/** Construit la grille 3×3 (`grid[reel][row]`) à partir des positions d'arrêt. */
export function buildGrid(config: SlotMachineConfig, stops: ReelStops): SlotGrid {
  return stops.map((stop, reel) => visibleRows(config.strips[reel] as readonly SlotSymbolId[], stop)) as SlotGrid;
}

function findEntry(
  paytable: readonly PaytableEntry[],
  symbol: SlotSymbolId,
  count: number,
): PaytableEntry | undefined {
  return paytable.find((entry) => entry.symbol === symbol && entry.count === count);
}

/**
 * Calcule les gains des lignes actives (les `activeLines` premières lignes).
 * Un gain de ligne commence toujours par le rouleau de gauche.
 */
export function evaluateLines(
  config: SlotMachineConfig,
  grid: SlotGrid,
  betPerLine: number,
  activeLines: number,
): { lineWins: LineWin[]; total: number } {
  const lineWins: LineWin[] = [];
  const active = config.paylines.slice(0, activeLines);
  for (const line of active) {
    const symbols = line.rows.map((row, reel) => grid[reel]?.[row]);
    const s0 = symbols[0];
    if (s0 === undefined || symbols.some((s) => s === undefined)) continue;
    let matched = 1;
    while (matched < symbols.length && symbols[matched] === s0) matched += 1;
    if (matched < 2) continue;
    let entry: PaytableEntry | undefined;
    let count: 2 | 3 | 4 | 5 = 2;
    if (config.reels === 3) {
      // Comportement historique des machines 3×3 : paiement exact sur 2 ou 3.
      count = matched >= 3 ? 3 : 2;
      entry = findEntry(config.paytable, s0, count);
    } else {
      // 5 rouleaux : on paie le plus grand nombre de symboles prévu par la table.
      const candidates = config.paytable
        .filter((e) => e.symbol === s0 && e.count >= 2 && e.count <= matched)
        .sort((a, b) => b.count - a.count);
      entry = candidates[0];
      if (entry) count = entry.count;
    }
    if (!entry) continue;
    const cells: LineWin['cells'] = [];
    for (let i = 0; i < count; i++) cells.push({ reel: i, row: line.rows[i] as number });
    lineWins.push({
      lineId: line.id,
      lineName: line.name,
      symbol: s0,
      count: entry.count as LineWin['count'],
      multiplier: entry.multiplier,
      amount: entry.multiplier * betPerLine,
      cells,
    });
  }
  const total = lineWins.reduce((sum, win) => sum + win.amount, 0);
  return { lineWins, total };
}

/** Vrai si la combinaison de jackpot est alignée sur la rangée prévue. */
export function hasJackpotCombo(config: SlotMachineConfig, grid: SlotGrid): boolean {
  const { symbol, row } = config.jackpot;
  for (let reel = 0; reel < config.reels; reel++) {
    if (grid[reel]?.[row] !== symbol) return false;
  }
  return true;
}

/** Table de gains maximale par symbole (multiplicateur pour 3 identiques). */
export function topMultiplier(config: SlotMachineConfig, symbol: SlotSymbolId): number {
  return (
    config.paytable
      .filter((entry) => entry.symbol === symbol && entry.count === 3)
      .reduce((max, entry) => Math.max(max, entry.multiplier), 0)
  );
}
