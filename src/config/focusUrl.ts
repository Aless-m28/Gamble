import { getTable } from '../data/tables';
import { SLOT_ROOM_PLACEMENTS } from '../data/machines/placements';

/**
 * Phase 47 (lot 2) — mise au point par URL pour ouvrir directement une table solo.
 * `?table=poker` (ou `blackjack`, `baccarat`, `roulette`, `craps`, ou un identifiant
 * comme `pk-2`) et `?demo=table` (alias de `?table=poker`). `&view=seat` choisit la
 * vue siège ; par défaut c'est la vue de dessus. Sans paramètre : aucun effet.
 */
export interface FocusTable {
  tableId: string;
  view: 'top' | 'seat';
}

const KIND_TABLE: Readonly<Record<string, string>> = {
  poker: 'pk-1',
  blackjack: 'bj-1',
  baccarat: 'vip-baccarat',
  roulette: 'rl-1',
  craps: 'cr-1',
};

export function parseFocusTable(search: string): FocusTable | null {
  const q = new URLSearchParams(search);
  let raw = q.get('table');
  if (!raw && q.get('demo') === 'table') raw = 'poker';
  if (!raw) return null;
  const key = raw.trim().toLowerCase();
  const tableId = KIND_TABLE[key] ?? key;
  if (!getTable(tableId)) return null;
  const view = q.get('view') === 'seat' ? 'seat' : 'top';
  return { tableId, view };
}

/**
 * Phase 47 (lot 8) — mise au point d'une machine à sous : `?slot=classic-slots`
 * (identifiant) ou `?slot=1` à `?slot=12` (position dans la salle des machines).
 */
export function parseFocusSlot(search: string): string | null {
  const raw = new URLSearchParams(search).get('slot');
  if (!raw) return null;
  const key = raw.trim().toLowerCase();
  if (/^\d+$/.test(key)) {
    const n = Number(key);
    return SLOT_ROOM_PLACEMENTS[n - 1]?.id ?? null;
  }
  return SLOT_ROOM_PLACEMENTS.some((p) => p.id === key) ? key : null;
}
