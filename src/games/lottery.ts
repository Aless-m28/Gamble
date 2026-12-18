import { randomInt, type Rng } from '../slots/rng';

/**
 * Loterie virtuelle (Phase 4c) : billets achetés en Royal Chips (5 numéros sur 49),
 * tirage réel toutes les 5 minutes (bornes d'horloge : 0, 5, 10, … min), déterministe
 * pour une borne donnée. Aucune simulation d'autres joueurs.
 */
export const LOTTERY_STORAGE_KEY = 'royale-casino:v2:lottery';
export const LOTTERY_TABLE_ID = 'bar-lottery';
export const LOTTERY_NUMBERS = 49;
export const LOTTERY_PICKS = 5;
export const LOTTERY_TICKET_PRICE = 20;
export const LOTTERY_DRAW_PERIOD_MS = 5 * 60 * 1000;

/** Gains fixes (Royal Chips, billet compris ? Non : montant total versé, billet de 20 RC déduit à l'achat). */
export const LOTTERY_PRIZES: Readonly<Record<number, number>> = { 3: 50, 4: 1000, 5: 100000 };

export function lotteryPrize(matches: number): number {
  return LOTTERY_PRIZES[matches] ?? 0;
}

export function drawIdFor(at: number): number {
  return Math.floor(at / LOTTERY_DRAW_PERIOD_MS);
}

/** Horodatage de la prochaine borne (multiple de 5 minutes) strictement après `at`. */
export function nextDrawAt(at: number): number {
  return (drawIdFor(at) + 1) * LOTTERY_DRAW_PERIOD_MS;
}

/** Tirage déterministe (PRNG à graine dérivée de l'identifiant du tirage) : 5 numéros triés sur 49. */
export function lotteryDraw(drawId: number): number[] {
  let seed = (Math.imul(Math.floor(drawId), 2654435761) ^ 0x9e3779b9) >>> 0;
  const rng: Rng = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pool = Array.from({ length: LOTTERY_NUMBERS }, (_, i) => i + 1);
  for (let i = 0; i < LOTTERY_PICKS; i++) {
    const j = i + randomInt(rng, LOTTERY_NUMBERS - i);
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  return pool.slice(0, LOTTERY_PICKS).sort((x, y) => x - y);
}

export function lotteryDrawLabel(drawId: number): string {
  const d = new Date(drawId * LOTTERY_DRAW_PERIOD_MS);
  const h = String(d.getHours()).padStart(2, '0');
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export interface LotteryTicket {
  id: string;
  /** Identifiant du tirage concerné. */
  drawId: number;
  /** Numéros choisis (5 numéros distincts triés, 1 à 49). */
  picks: number[];
  auto: boolean;
  price: number;
  boughtAt: number;
  /** Résolu après le tirage : nombre de numéros trouvés et gain versé. */
  matches?: number;
  prize?: number;
  resolvedAt?: number;
}

export function normalizePicks(picks: readonly number[]): number[] | null {
  const clean = Array.from(new Set(picks.map((n) => Math.round(n)))).filter((n) => n >= 1 && n <= LOTTERY_NUMBERS).sort((a, b) => a - b);
  return clean.length === LOTTERY_PICKS ? clean : null;
}

export function quickPickPicks(rng: Rng = Math.random): number[] {
  return lotteryDraw(Math.floor(rng() * 1_000_000_007));
}

export function countMatches(picks: readonly number[], draw: readonly number[]): number {
  const set = new Set(draw);
  let m = 0;
  for (const p of picks) if (set.has(p)) m += 1;
  return m;
}

/** Tire 5 numéros automatiques distincts (1 à 49). */
export function lotteryAutoPicks(rng: Rng = Math.random): number[] {
  const pool = Array.from({ length: LOTTERY_NUMBERS }, (_, i) => i + 1);
  for (let i = 0; i < LOTTERY_PICKS; i++) {
    const j = i + randomInt(rng, LOTTERY_NUMBERS - i);
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  return pool.slice(0, LOTTERY_PICKS).sort((a, b) => a - b);
}

export function ticketId(now: number, seq: number): string {
  return `T${now.toString(36)}-${seq.toString(36)}`;
}

/**
 * État persistant des tickets : liste des billets (en attente et résolus récents),
 * dernier identifiant de tirage traité, compteur de séquence.
 */
export interface LotteryState {
  tickets: LotteryTicket[];
  lastResolvedDraw: number;
  seq: number;
  now: number;
}

export const LOTTERY_MAX_TICKETS = 40;

export function freshLottery(now: number = Date.now()): LotteryState {
  return { tickets: [], lastResolvedDraw: drawIdFor(now), seq: 0, now };
}

export function sanitizeLottery(raw: unknown, now: number): LotteryState {
  const base = freshLottery(now);
  if (!raw || typeof raw !== 'object') return base;
  const v = raw as Partial<LotteryState>;
  const tickets: LotteryTicket[] = [];
  if (Array.isArray(v.tickets)) {
    for (const t of v.tickets) {
      if (!t || typeof t !== 'object') continue;
      const tt = t as Partial<LotteryTicket>;
      const picks = Array.isArray(tt.picks) ? normalizePicks(tt.picks as number[]) : null;
      const drawId = typeof tt.drawId === 'number' && Number.isFinite(tt.drawId) ? Math.floor(tt.drawId) : 0;
      if (!picks || drawId <= 0) continue;
      tickets.push({
        id: typeof tt.id === 'string' ? tt.id : ticketId(now, tickets.length),
        drawId,
        picks,
        auto: tt.auto === true,
        price: typeof tt.price === 'number' && Number.isFinite(tt.price) ? Math.max(0, Math.round(tt.price)) : LOTTERY_TICKET_PRICE,
        boughtAt: typeof tt.boughtAt === 'number' && Number.isFinite(tt.boughtAt) ? tt.boughtAt : now,
        ...(typeof tt.matches === 'number' ? { matches: Math.max(0, Math.round(tt.matches)) } : {}),
        ...(typeof tt.prize === 'number' ? { prize: Math.max(0, Math.round(tt.prize)) } : {}),
        ...(typeof tt.resolvedAt === 'number' ? { resolvedAt: tt.resolvedAt } : {}),
      });
    }
  }
  return {
    tickets: tickets.slice(-LOTTERY_MAX_TICKETS),
    lastResolvedDraw: typeof v.lastResolvedDraw === 'number' && Number.isFinite(v.lastResolvedDraw) ? Math.floor(v.lastResolvedDraw) : base.lastResolvedDraw,
    seq: typeof v.seq === 'number' && Number.isFinite(v.seq) ? Math.max(0, Math.floor(v.seq)) : 0,
    now,
  };
}

export function loadLottery(now: number = Date.now()): LotteryState {
  try {
    const raw = localStorage.getItem(LOTTERY_STORAGE_KEY);
    if (!raw) return freshLottery(now);
    return sanitizeLottery(JSON.parse(raw), now);
  } catch {
    return freshLottery(now);
  }
}

export function saveLottery(state: LotteryState): void {
  try {
    localStorage.setItem(LOTTERY_STORAGE_KEY, JSON.stringify({ ...state, now: undefined }));
  } catch {
    // stockage indisponible
  }
}

export interface ResolveResult {
  state: LotteryState;
  /** Billets résolus par cet appel. */
  resolved: Array<{ ticket: LotteryTicket; draw: number[]; matches: number; prize: number }>;
  totalPrize: number;
}

/**
 * Résout tous les billets en attente dont le tirage est échu (drawId < tirage courant),
 * en respectant l'ordre chronologique (y compris si l'horloge a sauté plusieurs bornes).
 * Les billets déjà résolus ne sont jamais retraités.
 */
export function resolveLotteryTickets(state: LotteryState, now: number): ResolveResult {
  const current = drawIdFor(now);
  const resolved: ResolveResult['resolved'] = [];
  let totalPrize = 0;
  const tickets = state.tickets.map((t) => {
    if (typeof t.matches === 'number' || t.drawId >= current) return t;
    const draw = lotteryDraw(t.drawId);
    const matches = countMatches(t.picks, draw);
    const prize = lotteryPrize(matches);
    totalPrize += prize;
    const done: LotteryTicket = { ...t, matches, prize, resolvedAt: now };
    resolved.push({ ticket: done, draw, matches, prize });
    return done;
  });
  return {
    state: { ...state, tickets, lastResolvedDraw: Math.max(state.lastResolvedDraw, current), now },
    resolved,
    totalPrize,
  };
}

/** Achat d'un billet (prix fixe) pour le prochain tirage. Ne débite pas le portefeuille lui-même. */
export function buyTicket(
  state: LotteryState,
  picks: number[],
  now: number,
  auto = false,
): { ok: true; ticket: LotteryTicket; state: LotteryState } | { ok: false; reason: string } {
  const clean = normalizePicks(picks);
  if (!clean) return { ok: false, reason: 'Choisissez exactement 5 numéros distincts entre 1 et 49.' };
  const drawId = drawIdFor(now) + 1;
  const seq = state.seq + 1;
  const ticket: LotteryTicket = {
    id: ticketId(now, seq),
    drawId,
    picks: clean,
    auto,
    price: LOTTERY_TICKET_PRICE,
    boughtAt: now,
  };
  return {
    ok: true,
    ticket,
    state: { ...state, seq, tickets: [...state.tickets, ticket].slice(-LOTTERY_MAX_TICKETS), now },
  };
}

export const LOTTERY_RULES =
  'Achetez un billet pour 20 RC : cochez 5 numéros entre 1 et 49 (ou utilisez le choix automatique). ' +
  'Un tirage réel a lieu toutes les 5 minutes (à 0, 5, 10, … minutes) et porte sur 5 numéros tirés par le moteur : ' +
  'il n’y a pas d’autres joueurs simulés. 3 numéros trouvés rapportent 50 RC, 4 numéros 1 000 RC, 5 numéros 100 000 RC. ' +
  'Un billet non gagnant ne rapporte rien. Le gain est crédité automatiquement dès que la borne de tirage est passée.';
