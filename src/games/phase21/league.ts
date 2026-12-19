/**
 * Phase 21 — Ligue hebdomadaire locale (données pures, testables).
 * Saisons de 7 jours (lundi 00:00 → lundi suivant), remise à zéro automatique,
 * classement local des sessions de la semaine (par session, par jeu et global),
 * paliers de récompenses en Royal Chips virtuels. Aucun achat réel.
 */

export const LEAGUE_STORAGE_KEY = 'royale-casino:v2:league';
export const LEAGUE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export const LEAGUE_MAX_SESSIONS = 300;
export const LEAGUE_MAX_WEEKS = 8;

export interface LeagueSession {
  id: string;
  at: number;
  game: string;
  label: string;
  /** Gain net de la session en RC (peut être négatif). */
  net: number;
  staked: number;
}

export interface LeagueWeekSummary {
  weekKey: string;
  net: number;
  sessions: number;
}

export interface LeagueTierDef {
  id: string;
  threshold: number;
  reward: number;
  icon: string;
  nameFr: string;
  nameEn: string;
  descFr: string;
  descEn: string;
}

/** Paliers à atteindre sur le gain net cumulé de la semaine. */
export const LEAGUE_TIERS: readonly LeagueTierDef[] = [
  {
    id: 'bronze', threshold: 100, reward: 100, icon: '🥉',
    nameFr: 'Palier Bronze', nameEn: 'Bronze tier',
    descFr: 'Atteindre 100 RC de gain net dans la semaine.', descEn: 'Reach 100 RC net profit during the week.',
  },
  {
    id: 'argent', threshold: 300, reward: 250, icon: '🥈',
    nameFr: 'Palier Argent', nameEn: 'Silver tier',
    descFr: 'Atteindre 300 RC de gain net dans la semaine.', descEn: 'Reach 300 RC net profit during the week.',
  },
  {
    id: 'or', threshold: 800, reward: 600, icon: '🥇',
    nameFr: 'Palier Or', nameEn: 'Gold tier',
    descFr: 'Atteindre 800 RC de gain net dans la semaine.', descEn: 'Reach 800 RC net profit during the week.',
  },
  {
    id: 'legende', threshold: 2000, reward: 1500, icon: '👑',
    nameFr: 'Palier Légende', nameEn: 'Legend tier',
    descFr: 'Atteindre 2 000 RC de gain net dans la semaine.', descEn: 'Reach 2,000 RC net profit during the week.',
  },
];

export interface LeaguePersisted {
  weekKey: string;
  sessions: LeagueSession[];
  claimed: string[];
  weeks: LeagueWeekSummary[];
  /** Totaux cumulés toutes semaines (carrière / succès). */
  totalSessions: number;
  totalNet: number;
  totalTiers: number;
  bestWeekNet: number;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
const safeNum = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const nonNegInt = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export function leagueWeek(now: number = Date.now()): { key: string; start: number; end: number } {
  const d = new Date(now);
  const mondayOffset = (d.getDay() + 6) % 7;
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - mondayOffset);
  const start = d.getTime();
  const key = `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`;
  return { key, start, end: start + LEAGUE_WEEK_MS };
}

export function normalizeLeagueGame(game: string): string {
  const g = String(game || '').toLowerCase();
  if (g === 'astral-cascade' || g === 'astral-bonus') return 'astral';
  if (g === 'poker-video' || g === 'video-poker') return 'video-poker';
  if (g === 'holdem') return 'poker';
  if (['roulette', 'blackjack', 'baccarat', 'craps', 'poker', 'slots', 'astral', 'tournament'].includes(g)) return g;
  return 'other';
}

export function emptyLeague(now: number = Date.now()): LeaguePersisted {
  return {
    weekKey: leagueWeek(now).key,
    sessions: [],
    claimed: [],
    weeks: [],
    totalSessions: 0,
    totalNet: 0,
    totalTiers: 0,
    bestWeekNet: 0,
  };
}

export function leagueWeekNet(sessions: readonly LeagueSession[]): number {
  return round2(sessions.reduce((sum, s) => sum + s.net, 0));
}

/**
 * Remise à zéro automatique : si la semaine a changé, archive le résumé de la
 * semaine écoulée et repart de zéro (sessions et paliers réclamés).
 */
export function rollLeagueWeek(state: LeaguePersisted, now: number = Date.now()): LeaguePersisted {
  const week = leagueWeek(now);
  if (!state.weekKey) return { ...state, weekKey: week.key };
  if (state.weekKey === week.key) return state;
  const net = leagueWeekNet(state.sessions);
  const summary: LeagueWeekSummary = { weekKey: state.weekKey, net, sessions: state.sessions.length };
  const weeks = state.sessions.length > 0 || state.claimed.length > 0
    ? [summary, ...state.weeks].slice(0, LEAGUE_MAX_WEEKS)
    : state.weeks.slice(0, LEAGUE_MAX_WEEKS);
  return {
    ...state,
    weekKey: week.key,
    sessions: [],
    claimed: [],
    weeks,
    bestWeekNet: Math.max(state.bestWeekNet, net),
  };
}

export function sortLeagueSessions(sessions: readonly LeagueSession[]): LeagueSession[] {
  return [...sessions].sort((a, b) => b.net - a.net || b.at - a.at);
}

export interface LeagueGameSummary {
  game: string;
  net: number;
  staked: number;
  sessions: number;
  wins: number;
  bestNet: number;
}

export interface LeagueAggregate {
  sessions: LeagueSession[];
  byGame: LeagueGameSummary[];
  totalNet: number;
  totalStaked: number;
  count: number;
  wins: number;
  bestNet: number;
}

/** Classement local : sessions triées par gain net, agrégat par jeu, total global. */
export function aggregateLeague(sessionsIn: readonly LeagueSession[]): LeagueAggregate {
  const sessions = sortLeagueSessions(sessionsIn);
  const map = new Map<string, LeagueGameSummary>();
  let totalNet = 0;
  let totalStaked = 0;
  let wins = 0;
  let bestNet = 0;
  for (const s of sessionsIn) {
    totalNet += s.net;
    totalStaked += Math.max(0, s.staked);
    if (s.net > 0) wins += 1;
    if (s.net > bestNet) bestNet = s.net;
    const cur = map.get(s.game) ?? { game: s.game, net: 0, staked: 0, sessions: 0, wins: 0, bestNet: 0 };
    cur.net += s.net;
    cur.staked += Math.max(0, s.staked);
    cur.sessions += 1;
    if (s.net > 0) cur.wins += 1;
    if (s.net > cur.bestNet) cur.bestNet = s.net;
    map.set(s.game, cur);
  }
  const byGame = [...map.values()]
    .map((g) => ({ ...g, net: round2(g.net), staked: round2(g.staked), bestNet: round2(g.bestNet) }))
    .sort((a, b) => b.net - a.net || b.sessions - a.sessions);
  return {
    sessions,
    byGame,
    totalNet: round2(totalNet),
    totalStaked: round2(totalStaked),
    count: sessionsIn.length,
    wins,
    bestNet: round2(bestNet),
  };
}

export interface LeagueTierStatus extends LeagueTierDef {
  unlocked: boolean;
  claimed: boolean;
  progress: number;
}

export function leagueTierStatuses(sessions: readonly LeagueSession[], claimed: readonly string[]): LeagueTierStatus[] {
  const net = leagueWeekNet(sessions);
  return LEAGUE_TIERS.map((t) => ({
    ...t,
    unlocked: net >= t.threshold,
    claimed: claimed.includes(t.id),
    progress: Math.max(0, Math.min(1, net / t.threshold)),
  }));
}

export function sanitizeLeague(raw: unknown, now: number = Date.now()): LeaguePersisted {
  const base = emptyLeague(now);
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const sessions: LeagueSession[] = Array.isArray(d.sessions)
    ? d.sessions
        .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
        .map((x, i) => ({
          id: typeof x.id === 'string' && x.id ? x.id : `ls-${i}-${Math.floor(safeNum(x.at))}`,
          at: safeNum(x.at),
          game: normalizeLeagueGame(String(x.game ?? 'other')),
          label: typeof x.label === 'string' ? x.label.slice(0, 80) : '',
          net: round2(safeNum(x.net)),
          staked: Math.max(0, round2(safeNum(x.staked))),
        }))
        .filter((s) => s.at > 0 && Number.isFinite(s.net))
        .slice(0, LEAGUE_MAX_SESSIONS)
    : [];
  const tierIds = new Set(LEAGUE_TIERS.map((t) => t.id));
  const claimed = Array.isArray(d.claimed)
    ? Array.from(new Set(d.claimed.filter((x): x is string => typeof x === 'string' && tierIds.has(x))))
    : [];
  const weeks: LeagueWeekSummary[] = Array.isArray(d.weeks)
    ? d.weeks
        .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && typeof x.weekKey === 'string')
        .map((x) => ({ weekKey: String(x.weekKey), net: round2(safeNum(x.net)), sessions: nonNegInt(x.sessions) }))
        .slice(0, LEAGUE_MAX_WEEKS)
    : [];
  const weekKey = typeof d.weekKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.weekKey) ? d.weekKey : base.weekKey;
  const state: LeaguePersisted = {
    weekKey,
    sessions,
    claimed,
    weeks,
    totalSessions: Math.max(nonNegInt(d.totalSessions), sessions.length),
    totalNet: round2(safeNum(d.totalNet)),
    totalTiers: nonNegInt(d.totalTiers),
    bestWeekNet: Math.max(0, round2(safeNum(d.bestWeekNet))),
  };
  return rollLeagueWeek(state, now);
}
