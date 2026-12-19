import { create } from 'zustand';
import { audio } from '../../audio';
import { bank } from '../../economy/bank';
import { browserStorage, type StorageLike } from '../../economy/walletPersistence';
import { createRng, randomSeed, type Rng } from '../../slots/rng';
import { useChallengesStore } from '../challengeStore';
import { useCareerStore } from '../phase20/careerStore';
import { useProfile } from '../../progression/profileStore';
import {
  FORTUNE_BETS,
  FORTUNE_SECTORS_COUNT,
  FORTUNE_SPIN_MS,
  resolveFortune,
  spinFortuneIndex,
  type FortuneOutcome,
} from './fortuneWheel';

export const FORTUNE_STORAGE_KEY = 'royale-casino:v2:fortune-wheel';
export const FORTUNE_HISTORY_LIMIT = 20;
export const FORTUNE_DEMO_START = 10_000;

export interface FortuneHistoryEntry {
  id: string;
  at: number;
  bet: number;
  sector: number;
  multiplier: number;
  returned: number;
  net: number;
  demo: boolean;
}

interface FortunePersisted {
  bet: number;
  demo: boolean;
  demoBalance: number;
  history: FortuneHistoryEntry[];
}

export interface FortuneWheelState extends FortunePersisted {
  open: boolean;
  spinning: boolean;
  outcome: FortuneOutcome | null;
  spinToken: number;
  last: FortuneOutcome | null;
  notice: string | null;
  setOpen: (open: boolean) => void;
  setBet: (bet: number) => void;
  stepBet: (dir: 1 | -1) => void;
  toggleDemo: () => void;
  reloadDemo: () => void;
  spin: () => boolean;
  finishSpin: () => void;
  clearHistory: () => void;
  resetForTests: () => void;
}

function defaultPersisted(): FortunePersisted {
  return { bet: FORTUNE_BETS[0], demo: false, demoBalance: FORTUNE_DEMO_START, history: [] };
}

const isBet = (v: unknown): v is number => typeof v === 'number' && (FORTUNE_BETS as readonly number[]).includes(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

export function sanitizeFortunePersisted(raw: unknown): FortunePersisted {
  const base = defaultPersisted();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const history: FortuneHistoryEntry[] = [];
  if (Array.isArray(d.history)) {
    for (const item of d.history) {
      if (!item || typeof item !== 'object') continue;
      const h = item as Record<string, unknown>;
      if (typeof h.id !== 'string' || !isNum(h.at) || !isNum(h.bet)) continue;
      const sector = isNum(h.sector) ? Math.min(FORTUNE_SECTORS_COUNT - 1, Math.floor(h.sector)) : 0;
      const multiplier = isNum(h.multiplier) ? h.multiplier : 0;
      const returned = isNum(h.returned) ? Math.floor(h.returned) : 0;
      history.push({
        id: h.id,
        at: Math.floor(h.at),
        bet: Math.floor(h.bet),
        sector,
        multiplier,
        returned,
        net: returned - Math.floor(h.bet),
        demo: h.demo === true,
      });
      if (history.length >= FORTUNE_HISTORY_LIMIT) break;
    }
  }
  return {
    bet: isBet(d.bet) ? d.bet : base.bet,
    demo: d.demo === true,
    demoBalance: isNum(d.demoBalance) ? Math.floor(d.demoBalance) : base.demoBalance,
    history,
  };
}

const storage: StorageLike | null = browserStorage();
function load(): FortunePersisted {
  try {
    const raw = storage?.getItem(FORTUNE_STORAGE_KEY);
    return raw ? sanitizeFortunePersisted(JSON.parse(raw)) : defaultPersisted();
  } catch {
    return defaultPersisted();
  }
}

function persist(s: FortunePersisted): void {
  try {
    storage?.setItem(
      FORTUNE_STORAGE_KEY,
      JSON.stringify({ bet: s.bet, demo: s.demo, demoBalance: s.demoBalance, history: s.history }),
    );
  } catch {
    /* stockage indisponible */
  }
}

let rng: Rng = createRng(randomSeed());
let injectedRng: Rng | null = null;

export function setFortuneWheelRngForTests(next: Rng | null): void {
  injectedRng = next;
}

let historySeq = 0;

export const useFortuneWheelStore = create<FortuneWheelState>((set, get) => ({
  ...load(),
  open: false,
  spinning: false,
  outcome: null,
  spinToken: 0,
  last: null,
  notice: null,

  setOpen: (open) => {
    if (open) {
      audio.unlock();
      set({ open: true, notice: null });
    } else {
      // En quittant pendant la rotation, le tour est réglé immédiatement (résultat honnête).
      if (get().spinning) get().finishSpin();
      set({ open: false, spinning: false });
    }
  },

  setBet: (bet) => {
    if (get().spinning || !isBet(bet)) return;
    const s = { ...get(), bet };
    set({ bet, notice: null });
    persist(s);
  },

  stepBet: (dir) => {
    const s = get();
    if (s.spinning) return;
    const idx = (FORTUNE_BETS as readonly number[]).indexOf(s.bet);
    const next = FORTUNE_BETS[Math.max(0, Math.min(FORTUNE_BETS.length - 1, idx + dir))]!;
    if (next === s.bet) return;
    set({ bet: next, notice: null });
    persist({ ...s, bet: next });
    audio.chip();
  },

  toggleDemo: () => {
    if (get().spinning) return;
    const demo = !get().demo;
    set({ demo, notice: null });
    persist({ ...get(), demo });
  },

  reloadDemo: () => {
    if (get().spinning || !get().demo) return;
    set({ demoBalance: FORTUNE_DEMO_START, notice: null });
    persist({ ...get(), demoBalance: FORTUNE_DEMO_START });
    audio.winSmall();
  },

  spin: () => {
    const s = get();
    if (s.spinning) return false;
    const bet = s.bet;
    if (s.demo) {
      if (s.demoBalance < bet) {
        set({ notice: 'Solde démo insuffisant : rechargez le crédit de démonstration.' });
        audio.error();
        return false;
      }
      set({ demoBalance: s.demoBalance - bet });
      persist({ ...s, demoBalance: s.demoBalance - bet });
    } else if (!bank().stakeChips(bet)) {
      set({ notice: 'Solde insuffisant pour cette mise.' });
      audio.error();
      return false;
    }
    const gen = injectedRng ?? rng;
    if (!injectedRng) rng = gen;
    const index = spinFortuneIndex(gen);
    const outcome = resolveFortune(bet, index);
    set({
      spinning: true,
      outcome,
      last: null,
      notice: null,
      spinToken: s.spinToken + 1,
    });
    audio.rouletteSpin(FORTUNE_SPIN_MS / 1000);
    return true;
  },

  finishSpin: () => {
    const s = get();
    if (!s.spinning || !s.outcome) return;
    const o = s.outcome;
    historySeq += 1;
    const entry: FortuneHistoryEntry = {
      id: `fw-${Date.now().toString(36)}-${historySeq}`,
      at: Date.now(),
      bet: o.bet,
      sector: o.index,
      multiplier: o.multiplier,
      returned: o.returned,
      net: o.net,
      demo: s.demo,
    };
    const history = [entry, ...s.history].slice(0, FORTUNE_HISTORY_LIMIT);
    if (s.demo) {
      const demoBalance = s.demoBalance + o.returned;
      set({ spinning: false, outcome: null, last: o, history, demoBalance });
      persist({ ...s, demoBalance, history });
    } else {
      bank().settleTableRound({
        game: 'wheel',
        tableId: 'hall-fortune-wheel',
        tableName: 'Roue de la Fortune',
        detail: `Secteur ${o.index + 1} · ×${o.multiplier}`,
        staked: o.bet,
        returned: o.returned,
      });
      set({ spinning: false, outcome: null, last: o, history });
      persist({ ...s, history });
      useChallengesStore.getState().record('fortune-wheel-spin', 1);
      useCareerStore.getState().recordFortuneWheel({ bet: o.bet, returned: o.returned, multiplier: o.multiplier });
      useProfile.getState().recordGame({
        game: 'fortune-wheel',
        label: 'Roue de la Fortune',
        bet: o.bet,
        win: o.returned,
        detail: `Secteur ${o.index + 1} · ×${o.multiplier}`,
      });
    }
    if (o.net > 0) {
      if (o.multiplier >= 5) audio.jackpot();
      else if (o.multiplier >= 2) audio.winBig();
      else audio.winSmall();
    } else if (o.net === 0) {
      audio.click();
    } else {
      audio.lose();
    }
  },

  clearHistory: () => {
    const s = get();
    if (s.spinning) return;
    set({ history: [] });
    persist({ ...s, history: [] });
  },

  resetForTests: () => {
    injectedRng = null;
    rng = createRng(randomSeed());
    const fresh = defaultPersisted();
    set({ ...fresh, open: false, spinning: false, outcome: null, spinToken: 0, last: null, notice: null });
    persist(fresh);
  },
}));
