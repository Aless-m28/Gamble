import { create } from 'zustand';
import { browserStorage, type StorageLike } from '../economy/walletPersistence';
import { bankCredit } from '../economy/bank';
import { emitVfx } from '../vfx/vfxStore';

/**
 * Phase 34 — Jackpot personnel.
 * Une cagnotte propre au joueur : chaque mise dans une machine à sous y verse
 * une contribution (5 % de la mise, au moins 1 RC). À chaque tour, une chance
 * fixe (1 sur 300) fait tomber la cagnotte entière ; elle repart ensuite de sa
 * valeur de départ. La cagnotte est sauvegardée et affichée dans le hall et au Studio.
 */
export const PERSONAL_JACKPOT_STORAGE_KEY = 'royale-casino:v2:personal-jackpot';
export const PERSONAL_JACKPOT_SEED = 500;
export const PERSONAL_JACKPOT_CHANCE = 1 / 300;

export interface PersonalJackpotState {
  pool: number;
  contributions: number;
  spins: number;
  wins: number;
  wonTotal: number;
  bestWin: number;
}

export function defaultPersonalJackpot(): PersonalJackpotState {
  return { pool: PERSONAL_JACKPOT_SEED, contributions: 0, spins: 0, wins: 0, wonTotal: 0, bestWin: 0 };
}

export function personalJackpotContribution(bet: number): number {
  return Math.max(1, Math.floor(Math.max(0, bet) * 0.05));
}

export function sanitizePersonalJackpot(raw: unknown): PersonalJackpotState {
  const base = defaultPersonalJackpot();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  return {
    pool: Math.max(PERSONAL_JACKPOT_SEED, int(d.pool) || PERSONAL_JACKPOT_SEED),
    contributions: int(d.contributions),
    spins: int(d.spins),
    wins: int(d.wins),
    wonTotal: int(d.wonTotal),
    bestWin: int(d.bestWin),
  };
}

export function loadPersonalJackpot(storage: StorageLike | null): PersonalJackpotState {
  try {
    const raw = storage?.getItem(PERSONAL_JACKPOT_STORAGE_KEY);
    return raw ? sanitizePersonalJackpot(JSON.parse(raw)) : defaultPersonalJackpot();
  } catch {
    return defaultPersonalJackpot();
  }
}

export function savePersonalJackpot(storage: StorageLike | null, s: PersonalJackpotState): void {
  try {
    storage?.setItem(PERSONAL_JACKPOT_STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* stockage indisponible */
  }
}

/** Résultat pur d'un tour de machine sur le jackpot personnel. */
export function applyPersonalJackpotSpin(state: PersonalJackpotState, bet: number, rng: () => number): { state: PersonalJackpotState; contribution: number; hit: boolean; amount: number } {
  const contribution = personalJackpotContribution(bet);
  const pool = state.pool + contribution;
  const hit = rng() < PERSONAL_JACKPOT_CHANCE;
  if (!hit) {
    return {
      state: { ...state, pool, contributions: state.contributions + contribution, spins: state.spins + 1 },
      contribution,
      hit: false,
      amount: 0,
    };
  }
  const amount = pool;
  return {
    state: {
      pool: PERSONAL_JACKPOT_SEED,
      contributions: state.contributions + contribution,
      spins: state.spins + 1,
      wins: state.wins + 1,
      wonTotal: state.wonTotal + amount,
      bestWin: Math.max(state.bestWin, amount),
    },
    contribution,
    hit: true,
    amount,
  };
}

interface PersonalJackpotStore extends PersonalJackpotState {
  /** Appelé à chaque tour de machine : fait monter la cagnotte et tente le tirage. */
  registerSpin: (bet: number, rng?: () => number) => { hit: boolean; amount: number; contribution: number };
  resetForTests: () => void;
}

const storage = browserStorage();
const initial = loadPersonalJackpot(storage);

export const usePersonalJackpot = create<PersonalJackpotStore>((set, get) => ({
  ...initial,

  registerSpin: (bet, rng = Math.random) => {
    const res = applyPersonalJackpotSpin(get(), bet, rng);
    set(res.state);
    savePersonalJackpot(storage, res.state);
    if (res.hit) {
      bankCredit(res.amount, 'Jackpot personnel', 'bonus');
      emitVfx('jackpot', { amount: res.amount });
      import('../audio').then(({ audio }) => audio.jackpot()).catch(() => undefined);
      import('./phase20/careerStore').then(({ useCareerStore }) => {
        useCareerStore.getState().recordPersonalJackpot(res.amount);
      }).catch(() => undefined);
      import('../progression/profileStore').then(({ useProfile }) => useProfile.getState().refreshAchievements()).catch(() => undefined);
    }
    return { hit: res.hit, amount: res.amount, contribution: res.contribution };
  },

  resetForTests: () => {
    const fresh = defaultPersonalJackpot();
    savePersonalJackpot(storage, fresh);
    set(fresh);
  },
}));
