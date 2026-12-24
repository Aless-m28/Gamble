/**
 * Lot 13 — options de table « entre amis » (entraînement, sans serveur).
 * Purement local : ces réglages sont mémorisés dans le navigateur de l'hôte
 * et ne touchent jamais au solde solo, aux succès ni aux jetons Royal Chips.
 * Lot 18 — mode tournoi et cosmétiques de table (dos de cartes, tapis) repris
 * du catalogue de la boutique.
 * Lot 19 — nom libre de table et structure de blindes (turbo / normale / longue).
 */
export const TABLE_STARTING_STACKS = [500, 1000, 2000, 5000] as const;
export type TableStartingStack = (typeof TABLE_STARTING_STACKS)[number];

export const TABLE_BLINDS = [
  { id: '10/20', smallBlind: 10, bigBlind: 20 },
  { id: '25/50', smallBlind: 25, bigBlind: 50 },
] as const;
export type TableBlinds = (typeof TABLE_BLINDS)[number]['id'];

/** Lot 25 — temps de mise de la roulette entre amis (secondes). */
export const TABLE_ROULETTE_TIMERS = [15, 30, 60] as const;
export type TableRouletteTimer = (typeof TABLE_ROULETTE_TIMERS)[number];

export const TABLE_BOT_COUNTS = [1, 2, 3, 4, 5] as const;
export type TableBotCount = (typeof TABLE_BOT_COUNTS)[number];

/** Dos de cartes du catalogue de la boutique (objets `cardback`). */
export const TABLE_CARDBACKS = ['cb-classique', 'cb-or', 'cb-as', 'cb-dragon', 'cb-neon', 'cb-monogramme'] as const;
export type TableCardBack = (typeof TABLE_CARDBACKS)[number];

/** Tapis du catalogue de la boutique (objets `felt`). */
export const TABLE_FELTS = ['felt-classique', 'felt-bordeaux', 'felt-nuit', 'felt-emeraude', 'felt-or', 'felt-violet'] as const;
export type TableFelt = (typeof TABLE_FELTS)[number];

/** Lot 19 — structures de tournoi : les blindes doublent à l'intervalle choisi. */
export const TABLE_TOURNAMENT_SPEEDS = ['turbo', 'normal', 'long'] as const;
export type TableTournamentSpeed = (typeof TABLE_TOURNAMENT_SPEEDS)[number];
export const TOURNAMENT_SPEED_MS: Record<TableTournamentSpeed, number> = {
  turbo: 30_000,
  normal: 60_000,
  long: 120_000,
};
export const TOURNAMENT_LEVEL_MS = TOURNAMENT_SPEED_MS.normal;

export function tournamentIntervalMs(speed: string | null | undefined): number {
  return TABLE_TOURNAMENT_SPEEDS.includes(speed as TableTournamentSpeed)
    ? TOURNAMENT_SPEED_MS[speed as TableTournamentSpeed]
    : TOURNAMENT_SPEED_MS.normal;
}

export function tournamentSpeedLabel(speed: string | null | undefined, lang: 'fr' | 'en' = 'fr'): string {
  const id = TABLE_TOURNAMENT_SPEEDS.includes(speed as TableTournamentSpeed) ? (speed as TableTournamentSpeed) : 'normal';
  const labels = {
    turbo: { fr: 'Turbo', en: 'Turbo' },
    normal: { fr: 'Normale', en: 'Normal' },
    long: { fr: 'Longue', en: 'Long' },
  } as const;
  return labels[id][lang];
}

export function tournamentBlinds(baseSmallBlind: number, baseBigBlind: number, level: number): { smallBlind: number; bigBlind: number } {
  const mult = 2 ** Math.max(0, Math.min(12, Math.trunc(level)));
  return {
    smallBlind: Math.max(1, Math.round(baseSmallBlind * mult)),
    bigBlind: Math.max(2, Math.round(baseBigBlind * mult)),
  };
}

export const TABLE_NAME_MAX = 28;
export function sanitizeTableName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, TABLE_NAME_MAX);
}

export interface TableOptions {
  startingStack: TableStartingStack;
  blinds: TableBlinds;
  bots: TableBotCount;
  tournament: boolean;
  tournamentSpeed: TableTournamentSpeed;
  tableName: string;
  cardBack: TableCardBack;
  felt: TableFelt;
  /** Lot 22 — volume des sons d'action de la table entre amis (0 à 100). */
  soundVolume: number;
  /** Lot 24 — straddle en partie libre : mise doublée à gauche du BB. */
  straddle: boolean;
  /** Lot 25 — roulette : compte à rebours de mise (15, 30 ou 60 s). */
  rouletteTimer: TableRouletteTimer;
  /** Lot 25 — roulette : le croupier annonce les mises (lisibilité). */
  announceBets: boolean;
}

export const DEFAULT_TABLE_OPTIONS: TableOptions = {
  startingStack: 1000,
  blinds: '10/20',
  bots: 2,
  tournament: false,
  tournamentSpeed: 'normal',
  tableName: '',
  cardBack: 'cb-classique',
  felt: 'felt-classique',
  soundVolume: 70,
  straddle: false,
  rouletteTimer: 30,
  announceBets: false,
};

export function sanitizeSoundVolume(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_TABLE_OPTIONS.soundVolume;
  return Math.max(0, Math.min(100, Math.round(n)));
}

const TABLE_OPTIONS_KEY = 'royale_p2p_table_options_v1';

export function sanitizeTableOptions(raw: unknown): TableOptions {
  const obj = raw && typeof raw === 'object' ? (raw as Partial<TableOptions>) : {};
  const stack = TABLE_STARTING_STACKS.includes(obj.startingStack as TableStartingStack)
    ? (obj.startingStack as TableStartingStack)
    : DEFAULT_TABLE_OPTIONS.startingStack;
  const blinds = TABLE_BLINDS.some((b) => b.id === obj.blinds) ? (obj.blinds as TableBlinds) : DEFAULT_TABLE_OPTIONS.blinds;
  const botsNum = Number(obj.bots);
  const bots = TABLE_BOT_COUNTS.includes(botsNum as TableBotCount)
    ? (botsNum as TableBotCount)
    : DEFAULT_TABLE_OPTIONS.bots;
  const cardBack = TABLE_CARDBACKS.includes(obj.cardBack as TableCardBack)
    ? (obj.cardBack as TableCardBack)
    : DEFAULT_TABLE_OPTIONS.cardBack;
  const felt = TABLE_FELTS.includes(obj.felt as TableFelt)
    ? (obj.felt as TableFelt)
    : DEFAULT_TABLE_OPTIONS.felt;
  const tournamentSpeed = TABLE_TOURNAMENT_SPEEDS.includes(obj.tournamentSpeed as TableTournamentSpeed)
    ? (obj.tournamentSpeed as TableTournamentSpeed)
    : DEFAULT_TABLE_OPTIONS.tournamentSpeed;
  return {
    startingStack: stack,
    blinds,
    bots,
    tournament: !!obj.tournament,
    tournamentSpeed,
    tableName: sanitizeTableName(obj.tableName),
    cardBack,
    felt,
    soundVolume: sanitizeSoundVolume(obj.soundVolume),
    straddle: obj.straddle === true,
    rouletteTimer: TABLE_ROULETTE_TIMERS.includes(Number(obj.rouletteTimer) as TableRouletteTimer)
      ? (Number(obj.rouletteTimer) as TableRouletteTimer)
      : DEFAULT_TABLE_OPTIONS.rouletteTimer,
    announceBets: obj.announceBets === true,
  };
}

export function loadTableOptions(): TableOptions {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_TABLE_OPTIONS };
  try {
    const raw = localStorage.getItem(TABLE_OPTIONS_KEY);
    if (!raw) return { ...DEFAULT_TABLE_OPTIONS };
    return sanitizeTableOptions(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_TABLE_OPTIONS };
  }
}

export function saveTableOptions(options: Partial<TableOptions>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(TABLE_OPTIONS_KEY, JSON.stringify(sanitizeTableOptions(options)));
  } catch {
    // stockage indisponible : les options restent en mémoire pour la session
  }
}

export function blindsFor(blinds: TableBlinds): { smallBlind: number; bigBlind: number } {
  const found = TABLE_BLINDS.find((b) => b.id === blinds) ?? TABLE_BLINDS[0];
  return { smallBlind: found.smallBlind, bigBlind: found.bigBlind };
}
