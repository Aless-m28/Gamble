import { randomInt, type Rng } from '../../slots/rng';

/**
 * Bingo 75 (Phase bonus 8) : carton 5 × 5 (colonnes B/I/N/G/O, case centrale
 * offerte), tirage de boules 1 à 75, gains sur la ligne, la double ligne et
 * le carton plein. Logique pure, testable, réutilisée par l'UI et le serveur.
 */
export const BINGO_MIN = 1;
export const BINGO_MAX = 75;
export const BINGO_BALLS_DRAWN = 35;
export const BINGO_COLUMNS = [
  { letter: 'B', min: 1, max: 15 },
  { letter: 'I', min: 16, max: 30 },
  { letter: 'N', min: 31, max: 45 },
  { letter: 'G', min: 46, max: 60 },
  { letter: 'O', min: 61, max: 75 },
] as const;

/** Carton : 5 colonnes de 5 numéros (0 = case centrale offerte). */
export type BingoTicket = number[][];

export interface BingoResult {
  /** Au moins une ligne complète. */
  line: boolean;
  /** Au moins deux lignes complètes. */
  doubleLine: boolean;
  /** Les 24 numéros du carton sont sortis. */
  fullCard: boolean;
}

export const BINGO_BETS = [10, 20, 50, 100] as const;
export const BINGO_DEFAULT_BET = 10;

/** Multiplicateur de retour (mise comprise) : ligne ×4, double ligne ×15, carton plein ×150. */
export const BINGO_PAYOUT = { line: 4, doubleLine: 15, fullCard: 150 } as const;

export function bingoLetter(n: number): string {
  if (n <= 15) return 'B';
  if (n <= 30) return 'I';
  if (n <= 45) return 'N';
  if (n <= 60) return 'G';
  return 'O';
}

/** Construit un carton aléatoire valide (chaque colonne dans sa plage, centre offert). */
export function generateTicket(rng: Rng): BingoTicket {
  const ticket: BingoTicket = [];
  for (let col = 0; col < 5; col += 1) {
    const { min, max } = BINGO_COLUMNS[col]!;
    const pool = Array.from({ length: max - min + 1 }, (_, i) => min + i);
    // Mélange partiel : 5 numéros distincts.
    for (let i = 0; i < 5; i += 1) {
      const j = i + randomInt(rng, pool.length - i);
      const tmp = pool[i]!;
      pool[i] = pool[j]!;
      pool[j] = tmp;
    }
    ticket.push(pool.slice(0, 5));
  }
  ticket[2]![2] = 0; // case centrale offerte (N)
  return ticket;
}

/** Vérifie qu'un carton est valide (5 × 5, plages respectées, centre offert, pas de doublon). */
export function isValidTicket(ticket: unknown): ticket is BingoTicket {
  if (!Array.isArray(ticket) || ticket.length !== 5) return false;
  const seen = new Set<number>();
  for (let col = 0; col < 5; col += 1) {
    const column = ticket[col];
    if (!Array.isArray(column) || column.length !== 5) return false;
    const { min, max } = BINGO_COLUMNS[col]!;
    for (let row = 0; row < 5; row += 1) {
      const n = column[row];
      if (col === 2 && row === 2) {
        if (n !== 0) return false;
        continue;
      }
      if (!Number.isInteger(n) || n < min || n > max || seen.has(n)) return false;
      seen.add(n);
    }
  }
  return true;
}

/** Tire `count` boules distinctes entre 1 et 75, dans l'ordre de sortie. */
export function drawBalls(rng: Rng, count = BINGO_BALLS_DRAWN): number[] {
  const pool = Array.from({ length: BINGO_MAX }, (_, i) => i + 1);
  const total = Math.max(0, Math.min(BINGO_MAX, Math.round(count)));
  const out: number[] = [];
  for (let i = 0; i < total; i += 1) {
    const j = i + randomInt(rng, BINGO_MAX - i);
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
    out.push(pool[i]!);
  }
  return out;
}

/** Lignes complétées (5 numéros, la case centrale compte comme marquée). */
export function completedLines(ticket: BingoTicket, drawn: readonly number[]): number {
  const set = new Set(drawn);
  const marked = (n: number) => n === 0 || set.has(n);
  let lines = 0;
  for (let row = 0; row < 5; row += 1) {
    if (ticket.every((col) => marked(col[row]!))) lines += 1;
  }
  for (let col = 0; col < 5; col += 1) {
    if (ticket[col]!.every((n) => marked(n))) lines += 1;
  }
  if ([0, 1, 2, 3, 4].every((i) => marked(ticket[i]![i]!))) lines += 1;
  if ([0, 1, 2, 3, 4].every((i) => marked(ticket[i]![4 - i]!))) lines += 1;
  return lines;
}

export function evaluateBingo(ticket: BingoTicket, drawn: readonly number[]): BingoResult {
  const set = new Set(drawn);
  const lines = completedLines(ticket, drawn);
  const fullCard = ticket.every((col) => col.every((n) => n === 0 || set.has(n)));
  return { line: lines >= 1, doubleLine: lines >= 2, fullCard };
}

/** Multiplicateur de retour : le carton plein paie le plus, puis la double ligne, puis la ligne. */
export function bingoMultiplier(result: BingoResult): number {
  if (result.fullCard) return BINGO_PAYOUT.fullCard;
  if (result.doubleLine) return BINGO_PAYOUT.doubleLine;
  if (result.line) return BINGO_PAYOUT.line;
  return 0;
}

export function bingoPayout(
  ticket: BingoTicket,
  drawn: readonly number[],
  bet: number,
): { result: BingoResult; multiplier: number; win: number } {
  const result = evaluateBingo(ticket, drawn);
  const multiplier = bingoMultiplier(result);
  return { result, multiplier, win: Math.max(0, Math.round(bet)) * multiplier };
}

/** Nombre de boules nécessaires pour atteindre un palier (ligne, double ligne, carton), ou -1. */
export function ballsToMilestone(
  ticket: BingoTicket,
  drawn: readonly number[],
): { line: number; doubleLine: number; fullCard: number } {
  const marks = { line: -1, doubleLine: -1, fullCard: -1 };
  for (let i = 1; i <= drawn.length; i += 1) {
    const res = evaluateBingo(ticket, drawn.slice(0, i));
    if (res.line && marks.line < 0) marks.line = i;
    if (res.doubleLine && marks.doubleLine < 0) marks.doubleLine = i;
    if (res.fullCard && marks.fullCard < 0) marks.fullCard = i;
  }
  return marks;
}
