import { create } from 'zustand';
import { browserStorage, type StorageLike } from './walletPersistence';
import { usePolish } from '../polish/polishStore';

/**
 * Phase 18 — Jeu responsable en monnaie virtuelle uniquement.
 * Budget de session fixé par le joueur, suivi de la perte/gain de session,
 * alertes quand la limite approche (80 %) ou est atteinte (100 %), rappel de
 * pause optionnel et rechargement de jetons de démonstration sans aucun achat.
 */
export const SESSION_STORAGE_KEY = 'royale-casino:v2:session';
export const DEMO_RELOAD_AMOUNT = 1000;
export const DEMO_RELOAD_COOLDOWN_MS = 0;

export interface SessionState {
  budget: number | null;
  staked: number;
  returned: number;
  startedAt: number;
  reminderMinutes: number | null;
  lastReminderAt: number | null;
}

export type BudgetStatus = 'none' | 'ok' | 'approaching' | 'reached';

export function defaultSession(now = Date.now()): SessionState {
  return { budget: null, staked: 0, returned: 0, startedAt: now, reminderMinutes: null, lastReminderAt: null };
}

export function sanitizeSession(raw: unknown, now = Date.now()): SessionState {
  const base = defaultSession(now);
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const int = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const budget = typeof d.budget === 'number' && Number.isFinite(d.budget) && d.budget > 0 ? Math.min(10_000_000, Math.floor(d.budget)) : null;
  const reminder = typeof d.reminderMinutes === 'number' && Number.isFinite(d.reminderMinutes) && d.reminderMinutes > 0 ? Math.min(240, Math.floor(d.reminderMinutes)) : null;
  return {
    budget,
    staked: int(d.staked),
    returned: int(d.returned),
    startedAt: typeof d.startedAt === 'number' && Number.isFinite(d.startedAt) && d.startedAt > 0 ? Math.floor(d.startedAt) : now,
    reminderMinutes: reminder,
    lastReminderAt: typeof d.lastReminderAt === 'number' && Number.isFinite(d.lastReminderAt) && d.lastReminderAt > 0 ? Math.floor(d.lastReminderAt) : null,
  };
}

/** Résultat net de la session (gains moins mises). Négatif = perte. */
export function sessionNet(s: Pick<SessionState, 'staked' | 'returned'>): number {
  return s.returned - s.staked;
}

/** Perte nette de la session (0 si le joueur est gagnant). */
export function sessionLoss(s: Pick<SessionState, 'staked' | 'returned'>): number {
  return Math.max(0, s.staked - s.returned);
}

/** État du budget : approche à partir de 80 % de la perte autorisée, atteint à 100 %. */
export function budgetStatus(s: Pick<SessionState, 'budget' | 'staked' | 'returned'>): BudgetStatus {
  if (s.budget === null || s.budget <= 0) return 'none';
  const loss = sessionLoss(s);
  if (loss >= s.budget) return 'reached';
  if (loss >= s.budget * 0.8) return 'approaching';
  return 'ok';
}

/** Enregistre une manche réglée (mise et retour) dans la session. */
export function recordRound(s: SessionState, staked: number, returned: number): SessionState {
  const a = Number.isFinite(staked) ? Math.max(0, Math.round(staked)) : 0;
  const b = Number.isFinite(returned) ? Math.max(0, Math.round(returned)) : 0;
  return { ...s, staked: s.staked + a, returned: s.returned + b };
}

/** Vrai si un rappel de pause est dû (option désactivée si reminderMinutes est null). */
export function reminderDue(s: SessionState, now: number): boolean {
  if (s.reminderMinutes === null || s.reminderMinutes <= 0) return false;
  const last = s.lastReminderAt ?? s.startedAt;
  return now - last >= s.reminderMinutes * 60_000;
}

/** Nouvelle session (solde les compteurs, conserve le budget et le rappel choisis). */
export function resetSessionCounters(s: SessionState, now = Date.now()): SessionState {
  return { ...s, staked: 0, returned: 0, startedAt: now, lastReminderAt: null };
}

export interface SessionStore extends SessionState {
  setBudget: (budget: number | null) => void;
  setReminderMinutes: (minutes: number | null) => void;
  record: (staked: number, returned: number) => void;
  resetCounters: () => void;
  markReminder: (now?: number) => void;
  /** Recharge gratuite de jetons virtuels, uniquement en mode démo. */
  reloadDemo: () => boolean;
}

const storage: StorageLike | null = browserStorage();

export function loadSession(storageArg: StorageLike | null, now = Date.now()): SessionState {
  try {
    const raw = storageArg?.getItem(SESSION_STORAGE_KEY);
    return raw ? sanitizeSession(JSON.parse(raw), now) : defaultSession(now);
  } catch {
    return defaultSession(now);
  }
}

export function saveSession(storageArg: StorageLike | null, s: SessionState): void {
  try {
    storageArg?.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({
        budget: s.budget,
        staked: s.staked,
        returned: s.returned,
        startedAt: s.startedAt,
        reminderMinutes: s.reminderMinutes,
        lastReminderAt: s.lastReminderAt,
      }),
    );
  } catch {
    /* stockage indisponible */
  }
}

const initial = loadSession(storage);

export const useSessionStore = create<SessionStore>((set, get) => {
  const persist = (patch: Partial<SessionState>) => {
    set(patch as Partial<SessionStore>);
    const s = get();
    saveSession(storage, {
      budget: s.budget,
      staked: s.staked,
      returned: s.returned,
      startedAt: s.startedAt,
      reminderMinutes: s.reminderMinutes,
      lastReminderAt: s.lastReminderAt,
    });
  };
  return {
    ...initial,
    setBudget: (budget) => {
      const b = budget === null || !Number.isFinite(budget) || budget <= 0 ? null : Math.min(10_000_000, Math.round(budget));
      persist({ budget: b });
    },
    setReminderMinutes: (minutes) => {
      const m = minutes === null || !Number.isFinite(minutes) || minutes <= 0 ? null : Math.min(240, Math.round(minutes));
      persist({ reminderMinutes: m, lastReminderAt: m === null ? null : Date.now() });
    },
    record: (staked, returned) => {
      const next = recordRound(get(), staked, returned);
      persist({ staked: next.staked, returned: next.returned });
    },
    resetCounters: () => {
      const next = resetSessionCounters(get());
      persist({ staked: next.staked, returned: next.returned, startedAt: next.startedAt, lastReminderAt: next.lastReminderAt });
    },
    markReminder: (now = Date.now()) => persist({ lastReminderAt: now }),
    reloadDemo: () => {
      // Uniquement en mode démo, monnaie virtuelle offerte : aucun achat, aucun paiement,
      // et le portefeuille réel n'est jamais touché.
      const polish = usePolish.getState();
      if (!polish.demo.active) return false;
      polish.demoCredit(DEMO_RELOAD_AMOUNT);
      return true;
    },
  };
});
