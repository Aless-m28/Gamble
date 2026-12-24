import type { Rng } from '../../slots/rng';
import {
  applyAction,
  startHand,
  type PokerAction,
  type PokerHand,
  type SeatDef,
  type SeatStyle,
} from '../poker';
import { decideBotAction } from '../pokerBots';

/**
 * Phase 41 — Tournoi Royal en direct (logique pure, hors réseau).
 * Un tournoi Hold'em à 12 joueurs (vous + 11 bots IA) sur deux tables de 6.
 * - Inscription : buy-in en Royal Chips, départ à l'heure réelle (créneaux de 15 min).
 * - Blindes qui doublent par palier (toutes les 3 mains).
 * - Éliminations à 0 jeton, classement en direct, passage à la table finale
 *   dès qu'il reste 6 joueurs ou moins (puis rééquilibrage si besoin).
 * - Prix redistribués au top 3 (50 / 30 / 20 % du prize pool).
 * Réutilise le moteur de main Hold'em de la Phase 4b et l'IA des bots.
 */

export const LIVE_ENTRY_FEE = 300;
export const LIVE_ENTRANTS = 12;
export const LIVE_TABLES = 2;
export const LIVE_TABLE_SIZE = 6;
export const LIVE_START_STACK = 1500;
export const LIVE_LEVEL_HANDS = 3;
export const LIVE_MAX_LEVEL = 7;
export const LIVE_SLOT_MINUTES = 15;
export const LIVE_PRIZE_SPLIT: readonly number[] = [0.5, 0.3, 0.2];
export const LIVE_MAX_MULTIPLIER = 2;

export interface LiveBotDef {
  id: string;
  name: string;
  style: Exclude<SeatStyle, 'humain'>;
}

export const LIVE_BOTS: readonly LiveBotDef[] = [
  { id: 'vera', name: 'Comtesse Vera', style: 'prudent' },
  { id: 'marco', name: 'Marco « Lux »', style: 'agressif' },
  { id: 'dorian', name: 'Dorian Bluff', style: 'bluffeur' },
  { id: 'ada', name: 'Prof. Ada', style: 'mathematique' },
  { id: 'bruno', name: 'Bruno Tonnerre', style: 'agressif' },
  { id: 'sonia', name: 'Sonia la Légende', style: 'mathematique' },
  { id: 'aurelien', name: 'Aurélien du VIP', style: 'mathematique' },
  { id: 'lucie', name: 'Lucie Serrure', style: 'prudent' },
  { id: 'enzo', name: 'Enzo Vapeur', style: 'bluffeur' },
  { id: 'nadia', name: 'Nadia Nitro', style: 'agressif' },
  { id: 'oscar', name: 'Oscar Compteur', style: 'prudent' },
];

export interface LiveEntrant {
  id: string;
  name: string;
  style: SeatStyle;
  isHuman: boolean;
  stack: number;
  out: boolean;
  /** Rang final (1 = vainqueur) ; null tant que le joueur est en course. */
  rank: number | null;
}

export interface LiveElimination {
  id: string;
  name: string;
  rank: number;
  isHuman: boolean;
}

export type LiveTournamentStatus = 'running' | 'finished';
export type LiveTableNotice = 'table-change' | 'final-table' | null;

export interface LiveTournament {
  id: string;
  startedAt: number;
  handNumber: number;
  handsPlayed: number;
  entrants: LiveEntrant[];
  /** Identifiants des joueurs encore en course, table par table (table 0 = table du joueur). */
  tables: string[][];
  buttons: number[];
  finalTable: boolean;
  status: LiveTournamentStatus;
  winnerId: string | null;
  eliminated: LiveElimination[];
  tablesMoved: number;
  notice: LiveTableNotice;
}

export interface LiveStandingRow {
  rank: number;
  id: string;
  name: string;
  isHuman: boolean;
  stack: number;
  out: boolean;
  table: number | null;
  provisional: boolean;
}

export interface LiveHandOpen {
  t: LiveTournament;
  hand: PokerHand | null;
  notice: LiveTableNotice;
}

export interface LiveHandAct {
  t: LiveTournament;
  hand: PokerHand;
  settled: boolean;
  notice: LiveTableNotice;
}

export interface LiveHumanResult {
  rank: number;
  rc: number;
  top3: boolean;
  won: boolean;
}

// ------------------------------------------------------------------ BLINDES
export function liveLevel(handNumber: number): number {
  const n = Math.max(1, Math.floor(handNumber));
  return Math.min(LIVE_MAX_LEVEL, Math.floor((n - 1) / LIVE_LEVEL_HANDS));
}

/** Blindes du palier courant : 20/40, 40/80, 80/160… (double toutes les 3 mains). */
export function liveBlinds(handNumber: number): {
  level: number;
  smallBlind: number;
  bigBlind: number;
  nextLevelIn: number;
} {
  const n = Math.max(1, Math.floor(handNumber));
  const level = liveLevel(n);
  const mult = 2 ** level;
  const nextLevelIn = LIVE_LEVEL_HANDS - (((n - 1) % LIVE_LEVEL_HANDS) + 1) + 1;
  return { smallBlind: 20 * mult, bigBlind: 40 * mult, level: level + 1, nextLevelIn };
}

// ------------------------------------------------------------------ CRÉATION
function shuffle<T>(items: T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    const tmp = out[i] as T;
    out[i] = out[j] as T;
    out[j] = tmp;
  }
  return out;
}

export function createLiveEntrants(rng?: Rng): LiveEntrant[] {
  const bots = rng ? shuffle([...LIVE_BOTS], rng) : [...LIVE_BOTS];
  const human: LiveEntrant = {
    id: 'human', name: 'Vous', style: 'humain', isHuman: true,
    stack: LIVE_START_STACK, out: false, rank: null,
  };
  const botEntrants: LiveEntrant[] = bots.slice(0, LIVE_ENTRANTS - 1).map((b) => ({
    id: b.id, name: b.name, style: b.style, isHuman: false,
    stack: LIVE_START_STACK, out: false, rank: null,
  }));
  return [human, ...botEntrants];
}

/** Nouveau tournoi : 12 joueurs répartis sur 2 tables de 6 (vous + 5 bots, puis 6 bots). */
export function newLiveTournament(rng?: Rng, now: number = Date.now()): LiveTournament {
  const entrants = createLiveEntrants(rng);
  const ids = entrants.map((e) => e.id);
  const tables = [ids.slice(0, LIVE_TABLE_SIZE), ids.slice(LIVE_TABLE_SIZE, LIVE_ENTRANTS)];
  return {
    id: `live-${now.toString(36)}`,
    startedAt: now,
    handNumber: 0,
    handsPlayed: 0,
    entrants,
    tables,
    buttons: tables.map(() => 0),
    finalTable: false,
    status: 'running',
    winnerId: null,
    eliminated: [],
    tablesMoved: 0,
    notice: null,
  };
}

function cloneTournament(t: LiveTournament): LiveTournament {
  return {
    ...t,
    entrants: t.entrants.map((e) => ({ ...e })),
    tables: t.tables.map((tb) => [...tb]),
    buttons: [...t.buttons],
    eliminated: t.eliminated.map((e) => ({ ...e })),
  };
}

export function liveEntrant(t: LiveTournament, id: string): LiveEntrant | undefined {
  return t.entrants.find((e) => e.id === id);
}

function isOut(t: LiveTournament, id: string): boolean {
  return liveEntrant(t, id)?.out ?? true;
}

function humanAlive(t: LiveTournament): boolean {
  const h = liveEntrant(t, 'human');
  return !!h && !h.out;
}

// ------------------------------------------------------------------ MAINS
function seatsForTable(t: LiveTournament, tableIdx: number): SeatDef[] {
  const ids = t.tables[tableIdx] ?? [];
  const seats: SeatDef[] = [];
  for (const id of ids) {
    const e = liveEntrant(t, id);
    if (!e || e.out) continue;
    seats.push({ id: e.id, name: e.name, style: e.style, stack: e.stack, out: false });
  }
  return seats;
}

function startTableHand(t: LiveTournament, tableIdx: number, rng: Rng): PokerHand {
  const seats = seatsForTable(t, tableIdx);
  const blinds = liveBlinds(t.handNumber);
  const button = (t.buttons[tableIdx] ?? 0) % Math.max(1, seats.length);
  return startHand(seats, {
    handNumber: t.handNumber,
    button,
    smallBlind: blinds.smallBlind,
    bigBlind: blinds.bigBlind,
  }, rng);
}

/** Fait jouer tous les bots d'une main (table de bots ou suite après une action humaine). */
function autoPlay(hand: PokerHand, rng: Rng): PokerHand {
  let h = hand;
  for (let guard = 0; guard < 800 && h.phase === 'betting'; guard += 1) {
    const idx = h.toAct;
    if (idx < 0) break;
    const action = decideBotAction(h, idx, rng);
    const next = applyAction(h, idx, action);
    if (next === h) break;
    h = next;
  }
  return h;
}

/** Fait jouer les bots jusqu'à ce que la parole revienne au joueur (siège 0) ou que la main se termine. */
function runBotsUntilHuman(hand: PokerHand, rng: Rng): PokerHand {
  let h = hand;
  for (let guard = 0; guard < 800 && h.phase === 'betting' && h.toAct > 0; guard += 1) {
    const idx = h.toAct;
    const action = decideBotAction(h, idx, rng);
    const next = applyAction(h, idx, action);
    if (next === h) break;
    h = next;
  }
  return h;
}

function finishTournament(t: LiveTournament): void {
  const alive = t.entrants.filter((e) => !e.out);
  if (alive.length === 1) {
    const winner = alive[0] as LiveEntrant;
    winner.rank = 1;
    t.winnerId = winner.id;
    t.tables = [[winner.id]];
  } else if (alive.length > 1) {
    alive.sort((a, b) => b.stack - a.stack || a.name.localeCompare(b.name));
    alive.forEach((e, i) => {
      e.rank = i + 1;
    });
    const winner = alive[0] as LiveEntrant;
    t.winnerId = winner.id;
    alive.slice(1).forEach((e) => {
      e.out = true;
    });
    t.tables = [[winner.id]];
  }
  t.finalTable = true;
  t.status = 'finished';
}

/** Applique le résultat d'une main : tapis, éliminations (rang), vainqueur éventuel. */
function applyHandOutcome(t: LiveTournament, hand: PokerHand): { newlyOut: LiveEntrant[]; finished: boolean } {
  const busted: SeatDef['id'][] = [];
  for (const p of hand.players) {
    const e = liveEntrant(t, p.id);
    if (!e) continue;
    const wasOut = e.out;
    e.stack = Math.max(0, Math.floor(p.stack));
    if (e.stack <= 0) {
      e.out = true;
      if (!wasOut) busted.push(e.id);
    }
  }
  const alive = t.entrants.filter((e) => !e.out).length;
  const newlyOut: LiveEntrant[] = [];
  if (busted.length > 0) {
    const before = alive + busted.length;
    // Départage déterministe : les joueurs ayant le plus investi dans la main sont classés devant.
    const sorted = [...busted].sort((a, b) => {
      const pa = hand.players.find((p) => p.id === a);
      const pb = hand.players.find((p) => p.id === b);
      return (pb?.totalBet ?? 0) - (pa?.totalBet ?? 0) || (pb?.index ?? 0) - (pa?.index ?? 0);
    });
    let rank = before;
    for (const id of sorted) {
      const e = liveEntrant(t, id);
      if (!e) continue;
      e.rank = rank;
      rank -= 1;
      newlyOut.push(e);
      t.eliminated.push({ id: e.id, name: e.name, rank: e.rank, isHuman: e.isHuman });
    }
  }
  const remaining = t.entrants.filter((e) => !e.out);
  if (remaining.length <= 1) {
    if (remaining.length === 1) {
      const winner = remaining[0] as LiveEntrant;
      winner.rank = 1;
      t.winnerId = winner.id;
      t.tables = [[winner.id]];
      t.finalTable = true;
    }
    t.status = 'finished';
    return { newlyOut, finished: true };
  }
  return { newlyOut, finished: false };
}

/**
 * Rééquilibrage / passage de table :
 * - 6 joueurs ou moins → une seule table finale (les joueurs de l'autre table vous rejoignent).
 * - écart de plus d'un joueur entre les deux tables → répartition équilibrée (max 6 par table).
 * Le joueur humain reste toujours sur la table 0.
 */
function rebalance(t: LiveTournament): LiveTableNotice {
  const aliveIds: string[] = [];
  for (const tb of t.tables) {
    for (const id of tb) {
      if (!isOut(t, id) && !aliveIds.includes(id)) aliveIds.push(id);
    }
  }
  for (const e of t.entrants) {
    if (!e.out && !aliveIds.includes(e.id)) aliveIds.push(e.id);
  }
  if (humanAlive(t)) {
    const idx = aliveIds.indexOf('human');
    if (idx > 0) {
      aliveIds.splice(idx, 1);
      aliveIds.unshift('human');
    }
  }
  const prevPos = new Map<string, number>();
  t.tables.forEach((tb, i) => {
    for (const id of tb) prevPos.set(id, i);
  });
  const prevTableCount = t.tables.length;
  const n = aliveIds.length;
  let nextTables: string[][];
  if (n <= LIVE_TABLE_SIZE) {
    nextTables = [aliveIds];
  } else {
    const sizes = t.tables
      .map((tb) => tb.filter((id) => !isOut(t, id)).length)
      .filter((s) => s > 0);
    const max = sizes.length ? Math.max(...sizes) : 0;
    const min = sizes.length ? Math.min(...sizes) : max;
    const balanced = sizes.length <= 2 && max <= LIVE_TABLE_SIZE && max - min <= 1;
    if (balanced) {
      nextTables = t.tables
        .map((tb) => tb.filter((id) => !isOut(t, id)))
        .filter((tb) => tb.length > 0);
      for (const e of t.entrants) {
        if (!e.out && !nextTables.some((tb) => tb.includes(e.id))) nextTables[0]?.push(e.id);
      }
      if (nextTables.length === 2 && !(nextTables[0] as string[]).includes('human') && (nextTables[1] as string[]).includes('human')) {
        nextTables = [nextTables[1] as string[], nextTables[0] as string[]];
      }
    } else {
      const sizeA = Math.min(LIVE_TABLE_SIZE, Math.ceil(n / 2));
      nextTables = [aliveIds.slice(0, sizeA), aliveIds.slice(sizeA)];
    }
  }
  const newPos = new Map<string, number>();
  nextTables.forEach((tb, i) => {
    for (const id of tb) newPos.set(id, i);
  });
  let moved = 0;
  for (const id of aliveIds) {
    if (prevPos.get(id) !== newPos.get(id)) moved += 1;
  }
  const mergedToFinal = nextTables.length === 1 && prevTableCount > 1;
  t.tables = nextTables;
  t.finalTable = nextTables.length === 1;
  t.tablesMoved += moved;
  t.buttons = nextTables.map((_, i) => t.buttons[i] ?? 0);
  if (mergedToFinal) return 'final-table';
  if (moved > 0) return 'table-change';
  return null;
}

/** Simule la fin du tournoi sans le joueur (éliminé) : les bots terminent la partie. */
export function simulateRemaining(tIn: LiveTournament, rng: Rng): LiveTournament {
  const t = cloneTournament(tIn);
  let guard = 0;
  while (t.status === 'running' && guard < 600) {
    guard += 1;
    t.notice = null;
    t.handNumber += 1;
    let playedAny = false;
    for (let ti = 0; ti < t.tables.length; ti += 1) {
      const aliveIds = (t.tables[ti] ?? []).filter((id) => !isOut(t, id));
      t.tables[ti] = aliveIds;
      if (aliveIds.length < 2) continue;
      const hand = autoPlay(startTableHand(t, ti, rng), rng);
      if (hand.phase !== 'complete') continue;
      t.buttons[ti] = (t.buttons[ti] ?? 0) + 1;
      playedAny = true;
      const res = applyHandOutcome(t, hand);
      if (res.finished) break;
    }
    if (t.status !== 'running') break;
    if (!playedAny) break;
    rebalance(t);
  }
  if (t.status === 'running') finishTournament(t);
  return t;
}

/**
 * Ouvre la main suivante : les tables de bots jouent immédiatement, puis la table
 * du joueur est distribuée et les bots jouent jusqu'à ce que la parole lui revienne.
 */
export function openNextHand(tIn: LiveTournament, rng: Rng): LiveHandOpen {
  const t = cloneTournament(tIn);
  if (t.status !== 'running') return { t, hand: null, notice: null };
  if (!humanAlive(t)) {
    const done = simulateRemaining(t, rng);
    return { t: done, hand: null, notice: done.notice };
  }
  let humanTable = t.tables.findIndex((tb) => tb.includes('human'));
  if (humanTable < 0) {
    const done = simulateRemaining(t, rng);
    return { t: done, hand: null, notice: done.notice };
  }
  t.tables[humanTable] = ['human', ...(t.tables[humanTable] ?? []).filter((id) => id !== 'human' && !isOut(t, id))];
  t.notice = null;
  t.handNumber += 1;

  // Tables sans le joueur : la main est jouée en entier par les bots.
  for (let ti = 0; ti < t.tables.length; ti += 1) {
    if (ti === humanTable) continue;
    const aliveIds = (t.tables[ti] ?? []).filter((id) => !isOut(t, id));
    t.tables[ti] = aliveIds;
    if (aliveIds.length < 2) continue;
    const hand = autoPlay(startTableHand(t, ti, rng), rng);
    t.buttons[ti] = (t.buttons[ti] ?? 0) + 1;
    if (hand.phase === 'complete') {
      const res = applyHandOutcome(t, hand);
      if (res.finished) return { t, hand: null, notice: t.notice };
    }
  }

  humanTable = t.tables.findIndex((tb) => tb.includes('human'));
  const aliveIds = (t.tables[humanTable] ?? []).filter((id) => !isOut(t, id));
  t.tables[humanTable] = ['human', ...aliveIds.filter((id) => id !== 'human')];
  if (aliveIds.length < 2) {
    const done = simulateRemaining(t, rng);
    return { t: done, hand: null, notice: done.notice };
  }
  const played = runBotsUntilHuman(startTableHand(t, humanTable, rng), rng);
  t.buttons[humanTable] = (t.buttons[humanTable] ?? 0) + 1;
  if (played.phase === 'complete') {
    t.handsPlayed += 1;
    const res = applyHandOutcome(t, played);
    let notice: LiveTableNotice = null;
    if (!res.finished) notice = rebalance(t);
    let done = t;
    if (!res.finished && !humanAlive(done)) {
      done = simulateRemaining(done, rng);
      notice = done.notice ?? notice;
    }
    return { t: done, hand: played, notice: done.notice ?? notice };
  }
  return { t, hand: played, notice: null };
}

/** Applique l'action du joueur (siège 0 de la table du joueur) puis fait jouer les bots. */
export function humanAct(tIn: LiveTournament, handIn: PokerHand, action: PokerAction, rng: Rng): LiveHandAct {
  const t = cloneTournament(tIn);
  if (handIn.phase !== 'betting' || handIn.toAct !== 0) return { t, hand: handIn, settled: false, notice: null };
  const played = applyAction(handIn, 0, action);
  if (played === handIn) return { t, hand: handIn, settled: false, notice: null };
  const hand = runBotsUntilHuman(played, rng);
  if (hand.phase !== 'complete') return { t, hand, settled: false, notice: null };
  t.handsPlayed += 1;
  const res = applyHandOutcome(t, hand);
  let notice: LiveTableNotice = null;
  if (!res.finished) notice = rebalance(t);
  let done = t;
  if (!res.finished && !humanAlive(done)) {
    done = simulateRemaining(done, rng);
    notice = done.notice ?? notice;
  }
  return { t: done, hand, settled: true, notice: done.notice ?? notice };
}

// ------------------------------------------------------------------ CLASSEMENT / PRIX
/** Classement en direct : joueurs en course triés par tapis, éliminés triés par rang final. */
export function liveStandings(t: LiveTournament): LiveStandingRow[] {
  const tableOf = (id: string): number | null => {
    const i = t.tables.findIndex((tb) => tb.includes(id));
    return i >= 0 ? i : null;
  };
  if (t.status === 'finished') {
    return [...t.entrants]
      .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || b.stack - a.stack || a.name.localeCompare(b.name))
      .map((e) => ({
        rank: e.rank ?? 0,
        id: e.id,
        name: e.name,
        isHuman: e.isHuman,
        stack: e.stack,
        out: e.out,
        table: tableOf(e.id),
        provisional: false,
      }));
  }
  const alive = t.entrants.filter((e) => !e.out).sort((a, b) => b.stack - a.stack || a.name.localeCompare(b.name));
  const rows: LiveStandingRow[] = alive.map((e, i) => ({
    rank: i + 1,
    id: e.id,
    name: e.name,
    isHuman: e.isHuman,
    stack: e.stack,
    out: false,
    table: tableOf(e.id),
    provisional: true,
  }));
  const out = t.entrants.filter((e) => e.out).sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
  for (const e of out) {
    rows.push({
      rank: e.rank ?? alive.length + 1,
      id: e.id,
      name: e.name,
      isHuman: e.isHuman,
      stack: 0,
      out: true,
      table: null,
      provisional: false,
    });
  }
  return rows;
}

export function clampLiveMultiplier(multiplier: number): number {
  if (!Number.isFinite(multiplier)) return 1;
  return Math.min(LIVE_MAX_MULTIPLIER, Math.max(1, multiplier));
}

/** Prize pool du tournoi (12 buy-ins) avec multiplicateur d'événement plafonné. */
export function livePrizePool(multiplier = 1): number {
  return Math.round(LIVE_ENTRY_FEE * LIVE_ENTRANTS * clampLiveMultiplier(multiplier));
}

/** Dotation par rang : 50 %, 30 %, 20 % du prize pool (arrondie aux 10 RC). */
export function livePrizes(multiplier = 1): Array<{ rank: number; rc: number }> {
  const pool = LIVE_ENTRY_FEE * LIVE_ENTRANTS * clampLiveMultiplier(multiplier);
  return LIVE_PRIZE_SPLIT.map((share, i) => ({ rank: i + 1, rc: Math.round((pool * share) / 10) * 10 }));
}

/** Rang final et gain du joueur (0 RC hors du top 3). */
export function liveHumanResult(t: LiveTournament, multiplier = 1): LiveHumanResult {
  const human = liveEntrant(t, 'human');
  const rank = t.status === 'finished' ? human?.rank ?? 0 : 0;
  const top3 = rank >= 1 && rank <= 3;
  const prizes = livePrizes(multiplier);
  const rc = top3 ? prizes[rank - 1]?.rc ?? 0 : 0;
  return { rank, rc, top3, won: rank === 1 };
}

export function liveRankLabel(rank: number): string {
  if (rank === 1) return '1er';
  return `${rank}e`;
}

// ------------------------------------------------------------------ CRÉNEAUX / COMPTE À REBOURS
/** Prochain créneau de départ réel (tranches de 15 minutes, strictement après `now`). */
export function nextLiveSlot(now: number): number {
  const step = LIVE_SLOT_MINUTES * 60_000;
  return Math.floor(now / step) * step + step;
}

function pad2(n: number): string {
  return `${Math.max(0, Math.floor(n))}`.padStart(2, '0');
}

/** Heure locale du créneau (« 14:15 »). */
export function liveSlotLabel(start: number): string {
  const d = new Date(start);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** Compte à rebours lisible (mm:ss, ou hh:mm:ss au-delà d'une heure). */
export function formatLiveCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${pad2(m)}m ${pad2(s)}s`;
  return `${pad2(m)}:${pad2(s)}`;
}

/** Lot 24 — compte à rebours court et lisible (« dans 5 min », « in 5 min »). */
export function formatLiveCountdownLabel(ms: number, lang: 'fr' | 'en' = 'fr'): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h} h ${pad2(m)} min`;
  if (m > 0) return lang === 'en' ? `${m} min` : `${m} min`;
  return `${s} s`;
}
