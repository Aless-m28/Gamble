import { create } from 'zustand';
import { browserStorage, type StorageLike } from '../../economy/walletPersistence';
import { createRng, randomSeed, type Rng } from '../../slots/rng';
import {
  AI_BET_INTERVAL_MS,
  HALL_JACKPOT_SEED,
  eventJackpotMultiplier,
  hallJackpotContribution,
  settleHallJackpot,
  simulateAiBet,
} from './casinoLife';

export const HALL_JACKPOT_STORAGE_KEY = 'royale-casino:v2:hall-jackpot';

export interface CasinoLifeSnapshot {
  hallPool: number;
  aiWagers: number;
  lastAiAt: number;
  hallHits: number;
}

export function defaultCasinoLife(now = Date.now()): CasinoLifeSnapshot {
  return { hallPool: HALL_JACKPOT_SEED, aiWagers: 0, lastAiAt: now, hallHits: 0 };
}

export function sanitizeCasinoLife(raw: unknown, now = Date.now()): CasinoLifeSnapshot {
  const base = defaultCasinoLife(now);
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback);
  return {
    hallPool: Math.max(1_000, num(d.hallPool, base.hallPool)),
    aiWagers: num(d.aiWagers, 0),
    lastAiAt: num(d.lastAiAt, now) || now,
    hallHits: num(d.hallHits, 0),
  };
}

export function loadCasinoLife(storage: StorageLike | null, now = Date.now()): CasinoLifeSnapshot {
  try {
    const raw = storage?.getItem(HALL_JACKPOT_STORAGE_KEY);
    return raw ? sanitizeCasinoLife(JSON.parse(raw), now) : defaultCasinoLife(now);
  } catch {
    return defaultCasinoLife(now);
  }
}

export function saveCasinoLife(storage: StorageLike | null, s: CasinoLifeSnapshot): void {
  try {
    storage?.setItem(HALL_JACKPOT_STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* stockage indisponible */
  }
}

export interface CasinoLifeState extends CasinoLifeSnapshot {
  /** Simule les mises IA écoulées depuis le dernier tick et fait monter le jackpot. */
  syncAi: (now?: number) => number;
  /** Enregistre une mise du joueur (1 % vers le jackpot progressif du hall). */
  playerBet: (bet: number, now?: number) => number;
  /** Verse le jackpot progressif du hall au joueur qui décroche le jackpot. */
  hitHallJackpot: (now?: number) => number;
  resetForTests: (now?: number) => void;
}

const storage = browserStorage();
const initial = loadCasinoLife(storage);
let rng: Rng = createRng(randomSeed());
let injectedRng: Rng | null = null;

export function setCasinoLifeRngForTests(next: Rng | null): void {
  injectedRng = next;
}

export const useCasinoLifeStore = create<CasinoLifeState>((set, get) => {
  const persist = (patch: Partial<CasinoLifeSnapshot>) => {
    set(patch as Partial<CasinoLifeState>);
    const s = get();
    saveCasinoLife(storage, { hallPool: s.hallPool, aiWagers: s.aiWagers, lastAiAt: s.lastAiAt, hallHits: s.hallHits });
  };
  return {
    ...initial,
    syncAi: (now = Date.now()) => {
      const s = get();
      const step = AI_BET_INTERVAL_MS;
      const elapsed = Math.max(0, now - s.lastAiAt);
      const steps = Math.min(120, Math.floor(elapsed / step));
      if (steps <= 0) return s.hallPool;
      const gen = injectedRng ?? rng;
      if (!injectedRng) rng = gen;
      let pool = s.hallPool;
      let wagers = s.aiWagers;
      const mult = eventJackpotMultiplier(now);
      for (let i = 0; i < steps; i++) {
        const sim = simulateAiBet(gen);
        wagers += sim.bet;
        pool += Math.max(1, Math.round(sim.contribution * mult));
      }
      persist({ hallPool: pool, aiWagers: wagers, lastAiAt: s.lastAiAt + steps * step });
      return pool;
    },
    playerBet: (bet, now = Date.now()) => {
      const s = get();
      const add = hallJackpotContribution(bet, now);
      if (add <= 0) return s.hallPool;
      const pool = s.hallPool + add;
      persist({ hallPool: pool });
      return pool;
    },
    hitHallJackpot: (now = Date.now()) => {
      get().syncAi(now);
      const s = get();
      const out = settleHallJackpot(s.hallPool, 0, true);
      persist({ hallPool: out.pool, hallHits: s.hallHits + 1 });
      return out.awarded;
    },
    resetForTests: (now = Date.now()) => {
      injectedRng = null;
      rng = createRng(randomSeed());
      persist({ ...defaultCasinoLife(now) });
    },
  };
});
