/**
 * Phase bonus 8 — règles autoritaires côté serveur : bingo 75, tournoi de
 * machines à sous et roue de la fortune quotidienne. Aucun résultat n'est
 * calculé par le client en mode en ligne : le serveur tire les boules, les
 * rouleaux et le segment de la roue avec son propre générateur crypto.
 */
import { resolveSlotSpin } from './slots.js';

// ------------------------------------------------------------------- Bingo 75
export const BINGO_MIN = 1;
export const BINGO_MAX = 75;
export const BINGO_BALLS = 35;
export const BINGO_BETS = [10, 20, 50, 100];
export const BINGO_PAYOUT = { line: 4, doubleLine: 15, fullCard: 150 };
const BINGO_COLUMNS = [
  [1, 15],
  [16, 30],
  [31, 45],
  [46, 60],
  [61, 75],
];

export function bingoLetter(n) {
  if (n <= 15) return 'B';
  if (n <= 30) return 'I';
  if (n <= 45) return 'N';
  if (n <= 60) return 'G';
  return 'O';
}

/** Carton 5 × 5 valide : colonnes dans leur plage, centre offert (0). */
export function generateTicket(rng) {
  const ticket = [];
  for (let col = 0; col < 5; col += 1) {
    const [min, max] = BINGO_COLUMNS[col];
    const pool = Array.from({ length: max - min + 1 }, (_, i) => min + i);
    for (let i = 0; i < 5; i += 1) {
      const j = i + rng(pool.length - i);
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    ticket.push(pool.slice(0, 5));
  }
  ticket[2][2] = 0;
  return ticket;
}

export function isValidTicket(ticket) {
  if (!Array.isArray(ticket) || ticket.length !== 5) return false;
  const seen = new Set();
  for (let col = 0; col < 5; col += 1) {
    const column = ticket[col];
    if (!Array.isArray(column) || column.length !== 5) return false;
    const [min, max] = BINGO_COLUMNS[col];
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

/** Tire `count` boules distinctes entre 1 et 75 dans l'ordre de sortie. */
export function drawBalls(rng, count = BINGO_BALLS) {
  const pool = Array.from({ length: BINGO_MAX }, (_, i) => i + 1);
  const total = Math.max(0, Math.min(BINGO_MAX, Math.round(count)));
  const out = [];
  for (let i = 0; i < total; i += 1) {
    const j = i + rng(BINGO_MAX - i);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
    out.push(pool[i]);
  }
  return out;
}

export function completedLines(ticket, drawn) {
  const set = new Set(drawn);
  const marked = (n) => n === 0 || set.has(n);
  let lines = 0;
  for (let row = 0; row < 5; row += 1) {
    if (ticket.every((col) => marked(col[row]))) lines += 1;
  }
  for (let col = 0; col < 5; col += 1) {
    if (ticket[col].every((n) => marked(n))) lines += 1;
  }
  if ([0, 1, 2, 3, 4].every((i) => marked(ticket[i][i]))) lines += 1;
  if ([0, 1, 2, 3, 4].every((i) => marked(ticket[i][4 - i]))) lines += 1;
  return lines;
}

export function evaluateBingo(ticket, drawn) {
  const set = new Set(drawn);
  const lines = completedLines(ticket, drawn);
  const fullCard = ticket.every((col) => col.every((n) => n === 0 || set.has(n)));
  return { line: lines >= 1, doubleLine: lines >= 2, fullCard };
}

export function bingoMultiplier(result) {
  if (result.fullCard) return BINGO_PAYOUT.fullCard;
  if (result.doubleLine) return BINGO_PAYOUT.doubleLine;
  if (result.line) return BINGO_PAYOUT.line;
  return 0;
}

/** Partie de bingo autoritaire : renvoie le carton, les 35 boules et le gain. */
export function playBingo(bet, rng) {
  if (!Number.isInteger(bet) || !BINGO_BETS.includes(bet)) return { ok: false, error: 'Mise de bingo invalide (10, 20, 50 ou 100 RC).' };
  const ticket = generateTicket(rng);
  const drawn = drawBalls(rng, BINGO_BALLS);
  const result = evaluateBingo(ticket, drawn);
  const multiplier = bingoMultiplier(result);
  return { ok: true, ticket, drawn, result, multiplier, win: bet * multiplier };
}

// ------------------------------------------------------- Tournoi de machines
export const TOURNAMENT_ENTRY_FEE = 100;
export const TOURNAMENT_SPINS = 10;
export const TOURNAMENT_BET = 10;
export const TOURNAMENT_REWARDS = [500, 250, 120, 60, 30, 0];
export const TOURNAMENT_BOT_NAMES = ['Léa la Rapide', 'Marco Slots', 'Nina Jackpot', 'Gaspard Chance', 'Zoé Rouleaux'];

export function botScore(rng) {
  const roll = rng(100);
  if (roll < 55) return rng(90);
  if (roll < 85) return 90 + rng(160);
  if (roll < 97) return 250 + rng(300);
  return 550 + rng(700);
}

export function makeBotScores(rng, count = 5) {
  const names = [...TOURNAMENT_BOT_NAMES];
  for (let i = names.length - 1; i > 0; i -= 1) {
    const j = rng(i + 1);
    const tmp = names[i];
    names[i] = names[j];
    names[j] = tmp;
  }
  return Array.from({ length: count }, (_, i) => ({ name: names[i % names.length], score: botScore(rng) }));
}

export function settleTournament(playerName, playerScore, bots) {
  const rows = [
    ...bots.map((b) => ({ name: b.name, score: Math.max(0, Math.round(b.score)), isPlayer: false })),
    { name: String(playerName || 'Joueur').slice(0, 24), score: Math.max(0, Math.round(playerScore)), isPlayer: true },
  ];
  rows.sort((a, b) => b.score - a.score || (a.isPlayer ? -1 : b.isPlayer ? 1 : 0));
  const standings = rows.map((r, i) => ({ ...r, rank: i + 1 }));
  const mine = standings.find((s) => s.isPlayer);
  return { standings, rank: mine.rank, reward: TOURNAMENT_REWARDS[mine.rank - 1] ?? 0 };
}

/** Tournoi autoritaire : 10 tours joués par le serveur, bots inclus, classement et récompense. */
export function playTournament({ slotId, playerName, rng, pool = 8000 }) {
  if (slotId !== undefined && (typeof slotId !== 'string' || slotId.length > 40)) return { ok: false, error: 'Machine inconnue.' };
  let score = 0;
  const spins = [];
  for (let i = 0; i < TOURNAMENT_SPINS; i += 1) {
    const res = resolveSlotSpin(TOURNAMENT_BET, pool, rng);
    score += res.win;
    spins.push({ win: res.win, jackpot: res.jackpot, reel: res.reels });
  }
  const bots = makeBotScores(rng);
  const outcome = settleTournament(playerName, score, bots);
  return { ok: true, score, spins, outcome };
}

// --------------------------------------------------------------- Roue du jour
export const WHEEL_SEGMENTS = [
  { id: 'rc-20', label: '20 RC', kind: 'rc', amount: 20, weight: 20 },
  { id: 'rc-50', label: '50 RC', kind: 'rc', amount: 50, weight: 18 },
  { id: 'rc-30', label: '30 RC', kind: 'rc', amount: 30, weight: 18 },
  { id: 'rc-100', label: '100 RC', kind: 'rc', amount: 100, weight: 12 },
  { id: 'key-1', label: 'Clé de coffre', kind: 'key', amount: 1, weight: 8 },
  { id: 'rc-250', label: '250 RC', kind: 'rc', amount: 250, weight: 4 },
  { id: 'rc-40', label: '40 RC', kind: 'rc', amount: 40, weight: 16 },
  { id: 'rc-500', label: '500 RC', kind: 'rc', amount: 500, weight: 4 },
];

export function dayKey(at = Date.now()) {
  const d = at instanceof Date ? at : new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function pickWheelIndex(rng) {
  const total = WHEEL_SEGMENTS.reduce((sum, s) => sum + s.weight, 0);
  let roll = rng(total);
  for (let i = 0; i < WHEEL_SEGMENTS.length; i += 1) {
    roll -= WHEEL_SEGMENTS[i].weight;
    if (roll < 0) return i;
  }
  return WHEEL_SEGMENTS.length - 1;
}

/** Roue quotidienne autoritaire : un seul tour par jour et par joueur (garde passé par l'appelant). */
export function spinDailyWheel(rng) {
  const index = pickWheelIndex(rng);
  const seg = WHEEL_SEGMENTS[index];
  return { index, prize: { label: seg.label, kind: seg.kind, amount: seg.amount } };
}
