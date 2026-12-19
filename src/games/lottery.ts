import { createRng } from '../slots/rng';
import type { StorageLike } from '../economy/walletPersistence';

/**
 * Loterie virtuelle (Phase 4c) : billets achetés en Royal Chips, 5 numéros entre 1 et 49.
 * Un tirage déterministe toutes les 5 minutes (même tirage pour tous, calculé par le moteur,
 * aucun faux joueur). Les billets sont réglés au tirage suivant.
 */
export const LOTTERY_STORAGE_KEY = 'royale-casino:v2:lottery';
export const LOTTERY_INTERVAL_MS = 5 * 60_000;
export const LOTTERY_PRICE = 20;
export const LOTTERY_PICK = 5;
export const LOTTERY_MAX = 49;
export const LOTTERY_HISTORY_LIMIT = 40;

/** Gains fixes en RC par nombre de numéros trouvés (billet à 20 RC). */
export const LOTTERY_PRIZES: Readonly<Record<number, number>> = { 3: 500, 4: 25000, 5: 9000000 };

export interface LotteryTicket {
  id: string;
  /** Identifiant du tirage visé : tirage k a lieu à (k+1) × 5 minutes. */
  drawId: number;
  numbers: number[];
  auto: boolean;
  price: number;
  boughtAt: number;
  resolved: boolean;
  drawNumbers: number[] | null;
  hits: number;
  prize: number;
  resolvedAt: number | null;
}

export function lotteryDrawId(at: number): number {
  return Math.floor(at / LOTTERY_INTERVAL_MS);
}

/** Horodatage du prochain tirage strictement après `at`. */
export function lotteryNextDrawAt(at: number): number {
  return (lotteryDrawId(at) + 1) * LOTTERY_INTERVAL_MS;
}

/** Tirage déterministe du tirage `drawId` : 5 numéros distincts triés entre 1 et 49. */
export function lotteryDrawNumbers(drawId: number): number[] {
  const seed = (Math.imul(drawId + 1, 2654435761) ^ 0x9e3779b9) >>> 0;
  const rng = createRng(seed);
  const pool = Array.from({ length: LOTTERY_MAX }, (_, i) => i + 1);
  for (let i = 0; i < LOTTERY_PICK; i++) {
    const j = i + Math.floor(rng() * (LOTTERY_MAX - i));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  return pool.slice(0, LOTTERY_PICK).sort((a, b) => a - b);
}

export function lotteryHits(numbers: readonly number[], draw: readonly number[]): number {
  const set = new Set(draw);
  let hits = 0;
  for (const n of numbers) if (set.has(n)) hits += 1;
  return hits;
}

export function lotteryPrize(hits: number): number {
  return LOTTERY_PRIZES[hits] ?? 0;
}

/** Sélection automatique de 5 numéros distincts triés. */
export function autoPickNumbers(seed: number): number[] {
  const rng = createRng(seed >>> 0);
  const pool = Array.from({ length: LOTTERY_MAX }, (_, i) => i + 1);
  for (let i = 0; i < LOTTERY_PICK; i++) {
    const j = i + Math.floor(rng() * (LOTTERY_MAX - i));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  return pool.slice(0, LOTTERY_PICK).sort((a, b) => a - b);
}

export function isValidLotteryPick(numbers: readonly number[]): boolean {
  if (numbers.length !== LOTTERY_PICK) return false;
  const seen = new Set<number>();
  for (const n of numbers) {
    if (!Number.isInteger(n) || n < 1 || n > LOTTERY_MAX || seen.has(n)) return false;
    seen.add(n);
  }
  return true;
}

export function makeTicket(drawId: number, numbers: readonly number[], auto: boolean, at: number, seed: number): LotteryTicket {
  return {
    id: `t${at.toString(36)}-${Math.floor(seed % 1e6).toString(36)}-${drawId}`,
    drawId: Math.max(0, Math.round(drawId)),
    numbers: [...numbers].sort((a, b) => a - b),
    auto,
    price: LOTTERY_PRICE,
    boughtAt: at,
    resolved: false,
    drawNumbers: null,
    hits: 0,
    prize: 0,
    resolvedAt: null,
  };
}

export interface LotteryResolution {
  tickets: LotteryTicket[];
  resolved: LotteryTicket[];
}

/** Règle tous les billets dont le tirage a eu lieu (tirage k à (k+1) × 5 min). */
export function resolveLottery(tickets: readonly LotteryTicket[], at: number): LotteryResolution {
  const resolved: LotteryTicket[] = [];
  const next = tickets.map((t) => {
    if (t.resolved) return t;
    if (at < (t.drawId + 1) * LOTTERY_INTERVAL_MS) return t;
    const drawNumbers = lotteryDrawNumbers(t.drawId);
    const hits = lotteryHits(t.numbers, drawNumbers);
    const prize = lotteryPrize(hits);
    const done: LotteryTicket = { ...t, resolved: true, drawNumbers, hits, prize, resolvedAt: (t.drawId + 1) * LOTTERY_INTERVAL_MS };
    resolved.push(done);
    return done;
  });
  return { tickets: next, resolved };
}

function sanitizeNumbers(raw: unknown): number[] | null {
  if (!Array.isArray(raw)) return null;
  const nums = raw.map((v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : NaN));
  if (!isValidLotteryPick(nums)) return null;
  return [...nums].sort((a, b) => a - b);
}

export function sanitizeLotteryTickets(raw: unknown): LotteryTicket[] {
  if (!Array.isArray(raw)) return [];
  const out: LotteryTicket[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Record<string, unknown>;
    const numbers = sanitizeNumbers(t.numbers);
    if (!numbers || typeof t.id !== 'string') continue;
    const drawId = typeof t.drawId === 'number' && Number.isFinite(t.drawId) ? Math.max(0, Math.round(t.drawId)) : 0;
    const drawNumbers = sanitizeNumbers(t.drawNumbers);
    out.push({
      id: t.id,
      drawId,
      numbers,
      auto: t.auto === true,
      price: Math.max(0, Math.round(typeof t.price === 'number' && Number.isFinite(t.price) ? t.price : LOTTERY_PRICE)),
      boughtAt: typeof t.boughtAt === 'number' && Number.isFinite(t.boughtAt) ? t.boughtAt : 0,
      resolved: t.resolved === true,
      drawNumbers,
      hits: Math.max(0, Math.round(typeof t.hits === 'number' && Number.isFinite(t.hits) ? t.hits : 0)),
      prize: Math.max(0, Math.round(typeof t.prize === 'number' && Number.isFinite(t.prize) ? t.prize : 0)),
      resolvedAt: typeof t.resolvedAt === 'number' && Number.isFinite(t.resolvedAt) ? t.resolvedAt : null,
    });
  }
  // Conserve les billets en attente et les derniers billets réglés.
  const pending = out.filter((t) => !t.resolved);
  const done = out.filter((t) => t.resolved).sort((a, b) => (b.resolvedAt ?? 0) - (a.resolvedAt ?? 0)).slice(0, LOTTERY_HISTORY_LIMIT);
  return [...pending, ...done];
}

export function loadLotteryTickets(storage: StorageLike | null): LotteryTicket[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(LOTTERY_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeLotteryTickets(JSON.parse(raw) as unknown);
  } catch {
    return [];
  }
}

export function saveLotteryTickets(storage: StorageLike | null, tickets: readonly LotteryTicket[]): void {
  if (!storage) return;
  try {
    storage.setItem(LOTTERY_STORAGE_KEY, JSON.stringify(tickets));
  } catch {
    // Stockage indisponible : la loterie continue en mémoire.
  }
}

export const LOTTERY_RULES =
  'Chaque billet coûte 20 RC et porte 5 numéros entre 1 et 49 (choisis à la main ou automatiques). ' +
  'Un tirage a lieu toutes les 5 minutes : les 5 numéros sortants sont calculés par le moteur à partir de l’heure du tirage, identiques pour tout le monde. ' +
  'Gains : 3 numéros trouvés → 500 RC, 4 numéros → 25 000 RC, 5 numéros → 9 000 000 RC (RTP 50,4 %). Moins de 3 numéros : billet perdu. ' +
  'Les billets en attente et l’historique sont conservés dans ce navigateur.';
