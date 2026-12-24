/**
 * Lot 13 — options de table « entre amis » (entraînement, sans serveur).
 * Purement local : ces réglages sont mémorisés dans le navigateur de l'hôte
 * et ne touchent jamais au solde solo, aux succès ni aux jetons Royal Chips.
 */
export const TABLE_STARTING_STACKS = [500, 1000, 2000, 5000] as const;
export type TableStartingStack = (typeof TABLE_STARTING_STACKS)[number];

export const TABLE_BLINDS = [
  { id: '10/20', smallBlind: 10, bigBlind: 20 },
  { id: '25/50', smallBlind: 25, bigBlind: 50 },
] as const;
export type TableBlinds = (typeof TABLE_BLINDS)[number]['id'];

export const TABLE_BOT_COUNTS = [1, 2, 3, 4, 5] as const;
export type TableBotCount = (typeof TABLE_BOT_COUNTS)[number];

export interface TableOptions {
  startingStack: TableStartingStack;
  blinds: TableBlinds;
  bots: TableBotCount;
}

export const DEFAULT_TABLE_OPTIONS: TableOptions = {
  startingStack: 1000,
  blinds: '10/20',
  bots: 2,
};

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
  return { startingStack: stack, blinds, bots };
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

export function saveTableOptions(options: TableOptions): void {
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
