import { create } from 'zustand';
import { audio } from '../../audio';
import { bank } from '../../economy/bank';
import { browserStorage, type StorageLike } from '../../economy/walletPersistence';
import { useProfile } from '../../progression/profileStore';
import { useBonusStore } from '../bonus/bonusStore';
import { useCareerStore } from '../phase20/careerStore';
import { useDecorStore } from './decorStore';
import {
  applyRankXp,
  defaultRankState,
  rankDef,
  rankProgress,
  sanitizeRankState,
  xpForWager,
  type RankLevelUp,
  type RankState,
} from './rank';
import { setWagerHandler } from './rankBus';

export const RANK_STORAGE_KEY = 'royale-casino:v2:rank';

export interface RankStoreState extends RankState {
  notice: string | null;
  recordWager: (stake: number) => { gained: number; leveled: RankLevelUp[] };
  addXp: (amount: number) => { gained: number; leveled: RankLevelUp[] };
  addTournamentXp: (rank: number) => { gained: number; leveled: RankLevelUp[] };
  clearNotice: () => void;
  resetForTests: () => void;
}

export function loadRank(storage: StorageLike | null): RankState {
  try {
    const raw = storage?.getItem(RANK_STORAGE_KEY);
    return raw ? sanitizeRankState(JSON.parse(raw) as unknown) : defaultRankState();
  } catch {
    return defaultRankState();
  }
}

function persist(storage: StorageLike | null, state: RankState): void {
  try {
    storage?.setItem(RANK_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* stockage indisponible */
  }
}

const storage = browserStorage();
const initial = loadRank(storage);

export const useRankStore = create<RankStoreState>((set, get) => {
  const apply = (amount: number): { gained: number; leveled: RankLevelUp[] } => {
    const before = get();
    const res = applyRankXp({ xp: before.xp, rank: before.rank, promotions: before.promotions }, amount);
    if (res.state === before) return { gained: 0, leveled: [] };
    const nextState: RankState = res.state;
    set({ xp: nextState.xp, rank: nextState.rank, promotions: nextState.promotions });
    persist(storage, nextState);
    for (const lv of res.leveled) {
      const def = rankDef(lv.rank);
      if (lv.reward.rc > 0) {
        bank().creditChips(lv.reward.rc, `Rang ${lv.rank} — ${def.nameFr}`, 'reward');
      }
      if (lv.reward.keys && lv.reward.keys > 0) {
        const bonus = useBonusStore.getState();
        bonus.setBonus({ keys: bonus.keys + lv.reward.keys });
      }
      if (lv.reward.decoration) useDecorStore.getState().grant(lv.reward.decoration);
      useProfile.getState().pushToast({
        kind: 'level',
        icon: def.emblem,
        text: `Rang ${lv.rank} atteint : ${def.nameFr} (+${lv.reward.rc} RC${lv.reward.keys ? `, +${lv.reward.keys} clé de coffre` : ''}${lv.reward.decoration ? ', +décoration' : ''})`,
      });
    }
    if (res.leveled.length > 0) {
      audio.winSmall();
      useCareerStore.getState().recordRank(nextState.rank, nextState.promotions);
      useProfile.getState().refreshAchievements();
    } else {
      // Le rang courant alimente aussi la métrique de carrière (sans promotion).
      useCareerStore.getState().recordRank(nextState.rank, nextState.promotions);
    }
    return { gained: Math.max(0, Math.floor(amount)), leveled: res.leveled };
  };

  return {
    ...initial,
    notice: null,
    recordWager: (stake) => {
      const gained = xpForWager(stake);
      if (gained <= 0) return { gained: 0, leveled: [] };
      return apply(gained);
    },
    addXp: (amount) => apply(amount),
    addTournamentXp: (rank) => {
      const gained = 20 + Math.max(0, 16 - Math.max(1, Math.min(16, Math.floor(rank) || 16))) * 4;
      return apply(gained);
    },
    clearNotice: () => set({ notice: null }),
    resetForTests: () => {
      const fresh = defaultRankState();
      persist(storage, fresh);
      set({ ...fresh, notice: null });
    },
  };
});

// Chaque mise (table, machine, arcade, Keno, Sic Bo, roue…) passe par la banque
// et alimente le rang du joueur.
setWagerHandler((stake) => {
  useRankStore.getState().recordWager(stake);
});

/** Progression du rang courant (utilisée par le HUD, le profil et les tests). */
export function currentRankProgress(): ReturnType<typeof rankProgress> {
  return rankProgress(useRankStore.getState().xp);
}
