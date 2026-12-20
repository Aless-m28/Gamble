import { create } from 'zustand';
import { browserStorage } from './walletPersistence';

/**
 * Phase 31 — La Banque Royale du hall.
 * Dette sans plafond, sans condition et sans refus : emprunter crédite
 * immédiatement le solde (réel ou démo) et ajoute une ligne à l'historique.
 * La dette est informative : elle ne bloque jamais le jeu.
 */

export const QUICK_LOAN_AMOUNTS = [100, 1000, 10000, 100000] as const;
export const BANK_LOAN_STORAGE_KEY = 'royale-casino:v2:bank-loan';

export interface BankLoanState {
  realDebt: number;
  demoDebt: number;
  addDebt: (demo: boolean, amount: number) => void;
  reduceDebt: (demo: boolean, amount: number) => void;
  reset: () => void;
}

export function parseLoanAmount(raw: string): number | null {
  const clean = raw.replace(/[\s\u00a0\u202f]/g, '');
  if (!/^\d+$/.test(clean)) return null;
  const value = Number(clean);
  if (!Number.isSafeInteger(value) || value <= 0) return null;
  return value;
}

export function sanitizeDebt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

function load(): { realDebt: number; demoDebt: number } {
  try {
    const raw = browserStorage()?.getItem(BANK_LOAN_STORAGE_KEY);
    if (!raw) return { realDebt: 0, demoDebt: 0 };
    const d = JSON.parse(raw) as Record<string, unknown>;
    return { realDebt: sanitizeDebt(d.realDebt), demoDebt: sanitizeDebt(d.demoDebt) };
  } catch {
    return { realDebt: 0, demoDebt: 0 };
  }
}

function persist(s: { realDebt: number; demoDebt: number }): void {
  try {
    browserStorage()?.setItem(BANK_LOAN_STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* stockage indisponible : la dette reste en mémoire */
  }
}

const initial = load();

export const useBankLoan = create<BankLoanState>((set, get) => ({
  ...initial,
  addDebt: (demo, amount) => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const next = demo
      ? { realDebt: get().realDebt, demoDebt: get().demoDebt + Math.round(amount) }
      : { realDebt: get().realDebt + Math.round(amount), demoDebt: get().demoDebt };
    set(next);
    persist(next);
  },
  reduceDebt: (demo, amount) => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const next = demo
      ? { realDebt: get().realDebt, demoDebt: Math.max(0, get().demoDebt - Math.round(amount)) }
      : { realDebt: Math.max(0, get().realDebt - Math.round(amount)), demoDebt: get().demoDebt };
    set(next);
    persist(next);
  },
  reset: () => {
    const next = { realDebt: 0, demoDebt: 0 };
    set(next);
    persist(next);
  },
}));
