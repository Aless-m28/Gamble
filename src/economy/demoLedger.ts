import { create } from 'zustand';
import { browserStorage } from './walletPersistence';
import { HISTORY_LIMIT, type LedgerEntry, type SpinHistoryEntry, type TableHistoryEntry } from './walletPersistence';

/**
 * Historique et statistiques du mode démo (Phase 16) : séparés du vrai
 * portefeuille, chaque entrée porte `demo: true`. Jamais mélangés aux
 * historiques réels ; remis à zéro avec le solde de démonstration.
 */
export const DEMO_HISTORY_STORAGE_KEY = 'royale-casino:v2:demo-history';

export interface DemoLedgerState {
  ledger: LedgerEntry[];
  history: SpinHistoryEntry[];
  tableHistory: TableHistoryEntry[];
  totalWon: number;
  totalLost: number;
  reset: () => void;
  addLedger: (entry: LedgerEntry) => void;
  addSpin: (entry: SpinHistoryEntry, staked: number, returned: number) => void;
  addTable: (entry: TableHistoryEntry) => void;
}

interface DemoLedgerSnapshot {
  ledger: LedgerEntry[];
  history: SpinHistoryEntry[];
  tableHistory: TableHistoryEntry[];
  totalWon: number;
  totalLost: number;
}

function load(): DemoLedgerSnapshot {
  const empty: DemoLedgerSnapshot = { ledger: [], history: [], tableHistory: [], totalWon: 0, totalLost: 0 };
  try {
    const raw = browserStorage()?.getItem(DEMO_HISTORY_STORAGE_KEY);
    if (!raw) return empty;
    const d = JSON.parse(raw) as Partial<DemoLedgerSnapshot>;
    return {
      ledger: Array.isArray(d.ledger) ? d.ledger.slice(0, HISTORY_LIMIT * 2) : [],
      history: Array.isArray(d.history) ? d.history.slice(0, HISTORY_LIMIT) : [],
      tableHistory: Array.isArray(d.tableHistory) ? d.tableHistory.slice(0, HISTORY_LIMIT) : [],
      totalWon: Number.isFinite(d.totalWon) ? Number(d.totalWon) : 0,
      totalLost: Number.isFinite(d.totalLost) ? Number(d.totalLost) : 0,
    };
  } catch {
    return empty;
  }
}

function persist(s: DemoLedgerSnapshot): void {
  try {
    browserStorage()?.setItem(DEMO_HISTORY_STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* stockage indisponible */
  }
}

const initial = load();

export const useDemoLedger = create<DemoLedgerState>((set, get) => ({
  ...initial,
  reset: () => {
    const empty: DemoLedgerSnapshot = { ledger: [], history: [], tableHistory: [], totalWon: 0, totalLost: 0 };
    set(empty);
    persist(empty);
  },
  addLedger: (entry) => {
    const s = get();
    const ledger = [{ ...entry, demo: true }, ...s.ledger].slice(0, HISTORY_LIMIT * 2);
    set({ ledger });
    persist({ ledger, history: s.history, tableHistory: s.tableHistory, totalWon: s.totalWon, totalLost: s.totalLost });
  },
  addSpin: (entry, staked, returned) => {
    const s = get();
    const history = [{ ...entry, demo: true }, ...s.history].slice(0, HISTORY_LIMIT);
    const totalWon = s.totalWon + Math.max(0, returned);
    const totalLost = s.totalLost + Math.max(0, staked - returned);
    set({ history, totalWon, totalLost });
    persist({ ledger: s.ledger, history, tableHistory: s.tableHistory, totalWon, totalLost });
  },
  addTable: (entry) => {
    const s = get();
    const tableHistory = [{ ...entry, demo: true }, ...s.tableHistory].slice(0, HISTORY_LIMIT);
    const totalWon = s.totalWon + Math.max(0, entry.returned);
    const totalLost = s.totalLost + Math.max(0, entry.staked - entry.returned);
    set({ tableHistory, totalWon, totalLost });
    persist({ ledger: s.ledger, history: s.history, tableHistory, totalWon, totalLost });
  },
}));
