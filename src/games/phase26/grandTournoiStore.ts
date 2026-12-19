import { create } from 'zustand';
import { audio } from '../../audio';
import { bank } from '../../economy/bank';
import { useSessionStore } from '../../economy/session';
import { browserStorage, type StorageLike } from '../../economy/walletPersistence';
import { useProfile } from '../../progression/profileStore';
import { useChallengesStore } from '../challengeStore';
import { useCareerStore } from '../phase20/careerStore';
import { createRng, randomSeed, type Rng } from '../../slots/rng';
import {
  canEnterGrandTournoi,
  clampGrandBet,
  defaultGrandPersisted,
  grandDayKey,
  playGrandRound,
  sanitizeGrandPersisted,
  startGrandTournoi,
  type GrandActive,
  type GrandChoice,
  type GrandPersisted,
  type GrandResult,
} from './grandTournoi';
import { useRankStore } from './rankStore';

export const GRAND_STORAGE_KEY = 'royale-casino:v2:grand-tournoi';

export interface GrandStoreState extends GrandPersisted {
  active: GrandActive | null;
  lastResult: GrandResult | null;
  notice: string | null;
  enter: (now?: number) => { ok: boolean; error?: string };
  setBet: (bet: number) => void;
  setChoice: (choice: GrandChoice) => void;
  playRound: (now?: number) => void;
  clearResult: () => void;
  clearNotice: () => void;
  resetForTests: () => void;
}

export function loadGrand(storage: StorageLike | null): GrandPersisted {
  try {
    const raw = storage?.getItem(GRAND_STORAGE_KEY);
    return raw ? sanitizeGrandPersisted(JSON.parse(raw) as unknown) : defaultGrandPersisted();
  } catch {
    return defaultGrandPersisted();
  }
}

function toPersisted(state: GrandPersisted): GrandPersisted {
  return {
    lastDay: state.lastDay,
    bestRank: state.bestRank,
    played: state.played,
    history: state.history.map((h) => ({ ...h, standings: h.standings.map((s) => ({ ...s })) })),
  };
}

function persist(storage: StorageLike | null, state: GrandPersisted): void {
  try {
    storage?.setItem(GRAND_STORAGE_KEY, JSON.stringify(toPersisted(state)));
  } catch {
    /* stockage indisponible */
  }
}

const storage = browserStorage();
const initial = loadGrand(storage);
let rng: Rng = createRng(randomSeed());

export const useGrandTournoiStore = create<GrandStoreState>((set, get) => {
  const finish = (result: GrandResult, active: GrandActive): void => {
    const s = get();
    if (result.prize > 0) {
      bank().creditChips(result.prize, `Grand Tournoi — rang ${result.rank}`, 'reward');
      useSessionStore.getState().record(0, result.prize);
    }
    const profile = useProfile.getState();
    profile.recordGame({
      game: 'grand-tournoi',
      label: 'Grand Tournoi',
      bet: 0,
      win: result.prize,
      detail: `Grand Tournoi ${result.game} — rang ${result.rank}/16`,
      sngWin: result.rank === 1,
    });
    useCareerStore.getState().recordGrandTournoi({ rank: result.rank, game: result.game });
    useChallengesStore.getState().record('grand-tournoi-play', 1);
    if (result.rank <= 5) useChallengesStore.getState().record('grand-tournoi-top5', 1);
    useRankStore.getState().addTournamentXp(result.rank);
    const bestRank = s.bestRank === null ? result.rank : Math.min(s.bestRank, result.rank);
    const persisted: GrandPersisted = {
      lastDay: result.day || grandDayKey(Date.now()),
      bestRank,
      played: s.played + 1,
      history: [result, ...s.history].slice(0, 10),
    };
    set({ ...persisted, active: { ...active, phase: 'finished' }, lastResult: result, notice: null });
    persist(storage, persisted);
    if (result.rank === 1) audio.winBig();
    else if (result.prize > 0) audio.winSmall();
    else audio.lose();
  };

  return {
    ...initial,
    active: null,
    lastResult: null,
    notice: null,

    enter: (now = Date.now()) => {
      const s = get();
      if (s.active && s.active.phase === 'bet') {
        set({ notice: 'Un Grand Tournoi est déjà en cours.' });
        return { ok: false, error: 'Tournoi déjà en cours.' };
      }
      if (s.lastDay === grandDayKey(now)) {
        set({ notice: 'Vous avez déjà joué le Grand Tournoi aujourd’hui. Revenez après minuit.' });
        return { ok: false, error: 'already-played-today' };
      }
      rng = createRng(randomSeed());
      const active = startGrandTournoi(now, rng);
      // L'inscription (gratuite) est enregistrée immédiatement : une par jour calendaire.
      const persisted: GrandPersisted = {
        lastDay: active.day,
        bestRank: s.bestRank,
        played: s.played,
        history: s.history,
      };
      set({ ...persisted, active, lastResult: null, notice: null });
      persist(storage, persisted);
      audio.chip();
      return { ok: true };
    },

    setBet: (bet) => {
      const s = get();
      const active = s.active;
      if (!active || active.phase !== 'bet') return;
      const me = active.entrants.find((e) => e.isPlayer);
      if (!me) return;
      set({ active: { ...active, bet: clampGrandBet(active, me.stack, bet) } });
    },

    setChoice: (choice) => {
      const s = get();
      const active = s.active;
      if (!active || active.phase !== 'bet') return;
      if (active.game === 'roulette' && choice !== 'rouge' && choice !== 'noir') return;
      if (active.game === 'sicbo' && choice !== 'petit' && choice !== 'grand') return;
      if (active.game === 'blackjack') return;
      set({ active: { ...active, choice } });
    },

    playRound: (now = Date.now()) => {
      const s = get();
      const active = s.active;
      if (!active || active.phase !== 'bet') return;
      const out = playGrandRound(active, now, rng);
      if (out.result) finish(out.result, out.active);
      else {
        set({ active: out.active });
        audio.reelStop(0);
      }
    },

    clearResult: () => {
      const s = get();
      if (s.active && s.active.phase === 'finished') set({ active: null });
    },

    clearNotice: () => set({ notice: null }),

    resetForTests: () => {
      const fresh = defaultGrandPersisted();
      rng = createRng(randomSeed());
      persist(storage, fresh);
      set({ ...fresh, active: null, lastResult: null, notice: null });
    },
  };
});

export function canPlayGrandTournoiToday(now: number = Date.now()): boolean {
  return canEnterGrandTournoi(toPersisted(useGrandTournoiStore.getState()), now);
}
