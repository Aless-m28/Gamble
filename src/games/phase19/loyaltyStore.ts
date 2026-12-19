import { create } from 'zustand';
import { bank } from '../../economy/bank';
import { useSessionStore } from '../../economy/session';
import { browserStorage, type StorageLike } from '../../economy/walletPersistence';
import { useProfile } from '../../progression/profileStore';
import { eventRewardMultiplier } from './casinoLife';
import {
  canBuyLoyaltyItem,
  canClaimDailyPrime,
  dailyPrimeForLevel,
  localDayKey,
  loyaltyAvailable,
  type LoyaltyShopItem,
} from './loyalty';

export const LOYALTY_STORAGE_KEY = 'royale-casino:v2:loyalty';

export interface LoyaltySnapshot {
  spent: number;
  owned: string[];
  lastPrimeDay: string | null;
  secondsPlayed: number;
  /** Royal Chips joués (cumul, y compris en mode démo). */
  wagered: number;
}

export function defaultLoyalty(): LoyaltySnapshot {
  return { spent: 0, owned: [], lastPrimeDay: null, secondsPlayed: 0, wagered: 0 };
}

const int = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export function sanitizeLoyalty(raw: unknown): LoyaltySnapshot {
  const base = defaultLoyalty();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  return {
    spent: int(d.spent),
    owned: Array.isArray(d.owned) ? d.owned.filter((x): x is string => typeof x === 'string').slice(0, 100) : [],
    lastPrimeDay: typeof d.lastPrimeDay === 'string' ? d.lastPrimeDay : null,
    secondsPlayed: int(d.secondsPlayed),
    wagered: int(d.wagered),
  };
}

export function loadLoyalty(storage: StorageLike | null): LoyaltySnapshot {
  try {
    const raw = storage?.getItem(LOYALTY_STORAGE_KEY);
    return raw ? sanitizeLoyalty(JSON.parse(raw)) : defaultLoyalty();
  } catch {
    return defaultLoyalty();
  }
}

export function saveLoyalty(storage: StorageLike | null, s: LoyaltySnapshot): void {
  try {
    storage?.setItem(LOYALTY_STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* stockage indisponible */
  }
}

export interface LoyaltyState extends LoyaltySnapshot {
  addPlayTime: (seconds: number) => void;
  addWagered: (amount: number) => void;
  claimDailyPrime: (level: number, wagered: number, now?: number) => { ok: boolean; error?: string; amount?: number };
  buy: (itemId: string, wagered: number, now?: number) => { ok: boolean; error?: string; item?: LoyaltyShopItem };
  resetLoyalty: () => void;
}

const storage = browserStorage();
const initial = { ...loadLoyalty(storage), wagered: Math.max(loadLoyalty(storage).wagered, useSessionStore.getState().staked) };

export const useLoyaltyStore = create<LoyaltyState>((set, get) => {
  const persist = (patch: Partial<LoyaltySnapshot>) => {
    set(patch as Partial<LoyaltyState>);
    const s = get();
    saveLoyalty(storage, { spent: s.spent, owned: s.owned, lastPrimeDay: s.lastPrimeDay, secondsPlayed: s.secondsPlayed, wagered: s.wagered });
  };
  return {
    ...initial,
    addWagered: (amount) => {
      const add = Math.max(0, Math.floor(amount));
      if (add <= 0) return;
      persist({ wagered: get().wagered + add });
    },
    addPlayTime: (seconds) => {
      const add = Math.max(0, Math.min(120, Math.floor(seconds)));
      if (add <= 0) return;
      persist({ secondsPlayed: get().secondsPlayed + add });
    },
    claimDailyPrime: (level, wagered, now = Date.now()) => {
      if (!canClaimDailyPrime(get().lastPrimeDay, now)) return { ok: false, error: 'already-claimed' };
      const amount = Math.round(dailyPrimeForLevel(level) * eventRewardMultiplier(now));
      bank().creditChips(amount, 'Prime quotidienne de fidélité (virtuel)', 'bonus');
      persist({ lastPrimeDay: localDayKey(now) });
      void wagered;
      return { ok: true, amount };
    },
    buy: (itemId, wagered, now = Date.now()) => {
      const s = get();
      const check = canBuyLoyaltyItem(itemId, wagered, s.spent, s.owned);
      if (!check.ok || !check.item) return { ok: false, error: check.error, item: check.item };
      const item = check.item;
      persist({ spent: s.spent + item.cost, owned: [...s.owned, item.id] });
      if (item.grantItemId) useProfile.getState().grantItem(item.grantItemId);
      if (item.grantChips && item.grantChips > 0) {
        bank().creditChips(item.grantChips, `Partie gratuite — ${item.nameFr}`, 'bonus');
      }
      void loyaltyAvailable(wagered, s.spent + item.cost);
      void now;
      return { ok: true, item };
    },
    resetLoyalty: () => persist({ ...defaultLoyalty() }),
  };
});

// Chaque RC misé (tables, machines, tournois, Hold’em, poker vidéo…) alimente le
// compteur de fidélité, y compris en mode démo où le profil réel reste intact.
useSessionStore.subscribe((state, prev) => {
  const delta = state.staked - prev.staked;
  if (delta > 0) useLoyaltyStore.getState().addWagered(delta);
});
