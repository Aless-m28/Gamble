import { create } from 'zustand';
import { audio } from '../../audio';
import { bank } from '../../economy/bank';
import { browserStorage, type StorageLike } from '../../economy/walletPersistence';
import { useProfile } from '../../progression/profileStore';
import { useBonusStore } from '../bonus/bonusStore';
import { useCareerStore } from '../phase20/careerStore';
import {
  applyDecor,
  buyDecor,
  decorItem,
  defaultDecorState,
  sanitizeDecorState,
  type DecorState,
} from './decorations';

export const DECOR_STORAGE_KEY = 'royale-casino:v2:decorations';

export interface DecorStoreState extends DecorState {
  notice: string | null;
  buy: (itemId: string) => { ok: boolean; error?: string; price?: number };
  apply: (roomId: string, itemId: string | null) => { ok: boolean; error?: string };
  setPreview: (roomId: string | null, itemId: string | null) => void;
  /** Donne une décoration (récompense de rang). */
  grant: (itemId: string) => void;
  clearNotice: () => void;
  resetForTests: () => void;
}

export function loadDecor(storage: StorageLike | null): DecorState {
  try {
    const raw = storage?.getItem(DECOR_STORAGE_KEY);
    return raw ? sanitizeDecorState(JSON.parse(raw) as unknown) : defaultDecorState();
  } catch {
    return defaultDecorState();
  }
}

function toPersisted(state: DecorState): DecorState {
  return { owned: state.owned, applied: state.applied, preview: null };
}

function persist(storage: StorageLike | null, state: DecorState): void {
  try {
    storage?.setItem(DECOR_STORAGE_KEY, JSON.stringify(toPersisted(state)));
  } catch {
    /* stockage indisponible */
  }
}

const storage = browserStorage();
const initial = loadDecor(storage);

export const useDecorStore = create<DecorStoreState>((set, get) => {
  const syncCareer = () => {
    const s = get();
    useCareerStore.getState().recordDecorations({ owned: s.owned.length, applied: Object.keys(s.applied).length });
  };

  return {
    ...initial,
    notice: null,

    buy: (itemId) => {
      const item = decorItem(itemId);
      if (!item) return { ok: false, error: 'Décoration introuvable.' };
      const bonus = useBonusStore.getState();
      const wallet = bank();
      const res = buyDecor(toPersisted(get()), itemId, { rc: wallet.balance, keys: bonus.keys });
      if (!res.ok) {
        set({ notice: res.error ?? 'Achat impossible.' });
        audio.error();
        return { ok: false, error: res.error, price: res.price };
      }
      if (item.currency === 'keys') {
        bonus.setBonus({ keys: Math.max(0, bonus.keys - item.price) });
      } else if (!wallet.spendChips(item.price, `Décoration : ${item.nameFr}`)) {
        set({ notice: 'Solde insuffisant.' });
        audio.error();
        return { ok: false, error: 'Solde insuffisant.', price: item.price };
      }
      const next: DecorState = { ...res.state, preview: null };
      set({ owned: next.owned, applied: next.applied, preview: null, notice: null });
      persist(storage, next);
      audio.chip();
      useProfile.getState().pushToast({ kind: 'reward', icon: item.emoji, text: `Décoration achetée : ${item.nameFr}` });
      syncCareer();
      return { ok: true, price: item.price };
    },

    apply: (roomId, itemId) => {
      const res = applyDecor(toPersisted(get()), roomId, itemId);
      if (!res.ok) {
        set({ notice: res.error ?? 'Application impossible.' });
        return { ok: false, error: res.error };
      }
      const next: DecorState = { ...res.state, preview: null };
      set({ owned: next.owned, applied: next.applied, preview: null, notice: null });
      persist(storage, next);
      syncCareer();
      return { ok: true };
    },

    setPreview: (roomId, itemId) => {
      set({ preview: itemId && roomId ? { roomId, itemId } : null });
    },

    grant: (itemId) => {
      if (!decorItem(itemId)) return;
      const s = get();
      if (s.owned.includes(itemId)) return;
      const next: DecorState = { owned: [...s.owned, itemId], applied: s.applied, preview: s.preview };
      set({ owned: next.owned });
      persist(storage, next);
      syncCareer();
    },

    clearNotice: () => set({ notice: null }),

    resetForTests: () => {
      const fresh = defaultDecorState();
      persist(storage, fresh);
      set({ ...fresh, notice: null });
    },
  };
});

// Synchronise l'état de carrière au chargement (migration douce).
useCareerStore.getState().recordDecorations({
  owned: useDecorStore.getState().owned.length,
  applied: Object.keys(useDecorStore.getState().applied).length,
});
