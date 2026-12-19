import { create } from 'zustand';
import { bank } from '../../economy/bank';
import { browserStorage, type StorageLike } from '../../economy/walletPersistence';
import {
  LEAGUE_MAX_SESSIONS,
  LEAGUE_STORAGE_KEY,
  LEAGUE_TIERS,
  aggregateLeague,
  emptyLeague,
  leagueWeek,
  leagueWeekNet,
  normalizeLeagueGame,
  rollLeagueWeek,
  sanitizeLeague,
  type LeaguePersisted,
  type LeagueSession,
  type LeagueTierDef,
  type LeagueWeekSummary,
} from './league';
import { setLeagueSnapshot } from './leagueSnapshot';

export interface LeagueState extends LeaguePersisted {
  /** Enregistre une session de jeu terminée (gain net, mise, jeu). */
  recordSession: (input: { game: string; label?: string; net: number; staked: number; at?: number }) => void;
  /** Réclame la récompense d'un palier atteint (une seule fois par semaine). */
  claimTier: (tierId: string, now?: number) => { ok: boolean; tier?: LeagueTierDef; reward?: number; error?: string };
  /** Applique la remise à zéro hebdomadaire si nécessaire et rafraîchit les succès. */
  refresh: (now?: number) => void;
  resetLeague: (now?: number) => void;
}

function persist(storage: StorageLike | null, s: LeaguePersisted): void {
  try {
    storage?.setItem(LEAGUE_STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* stockage indisponible */
  }
}

function syncSnapshot(s: LeaguePersisted, now: number = Date.now()): void {
  const agg = aggregateLeague(s.sessions);
  const curWeekKey = leagueWeek(now).key;
  const currentNet = s.weekKey === curWeekKey ? agg.totalNet : 0;
  setLeagueSnapshot({
    weekSessions: s.weekKey === curWeekKey ? agg.count : 0,
    weekNet: currentNet,
    weekBestNet: s.weekKey === curWeekKey ? agg.bestNet : 0,
    totalSessions: s.totalSessions,
    totalNet: s.totalNet,
    tiersClaimed: s.totalTiers,
    bestWeekNet: Math.max(s.bestWeekNet, currentNet),
  });
}

function extract(s: LeagueState): LeaguePersisted {
  return {
    weekKey: s.weekKey,
    sessions: s.sessions,
    claimed: s.claimed,
    weeks: s.weeks,
    totalSessions: s.totalSessions,
    totalNet: s.totalNet,
    totalTiers: s.totalTiers,
    bestWeekNet: s.bestWeekNet,
  };
}

const storage = browserStorage();
const initial = sanitizeLeague(loadRaw(storage));
syncSnapshot(initial);

function loadRaw(storageIn: StorageLike | null): unknown {
  try {
    const raw = storageIn?.getItem(LEAGUE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export const useLeagueStore = create<LeagueState>((set, get) => {
  /** Applique la semaine courante ; renvoie l'état à jour et persiste si besoin. */
  const ensureWeek = (now: number): LeaguePersisted => {
    const before = extract(get());
    const cur = rollLeagueWeek(before, now);
    if (cur !== before) {
      set(cur as Partial<LeagueState>);
      persist(storage, cur);
    }
    return cur;
  };

  return {
    ...initial,

    recordSession: ({ game, label, net, staked, at }) => {
      const now = at ?? Date.now();
      const base = ensureWeek(now);
      const roundedNet = Math.round(net * 100) / 100;
      const roundedStake = Math.max(0, Math.round(staked * 100) / 100);
      if (roundedStake <= 0 && roundedNet === 0) {
        syncSnapshot(base, now);
        return;
      }
      const session: LeagueSession = {
        id: `ls-${now.toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`,
        at: now,
        game: normalizeLeagueGame(game),
        label: label ?? game,
        net: roundedNet,
        staked: roundedStake,
      };
      const next: LeaguePersisted = {
        ...base,
        sessions: [session, ...base.sessions].slice(0, LEAGUE_MAX_SESSIONS),
        totalSessions: base.totalSessions + 1,
        totalNet: Math.round((base.totalNet + roundedNet) * 100) / 100,
      };
      set(next as Partial<LeagueState>);
      persist(storage, next);
      syncSnapshot(next, now);
    },

    claimTier: (tierId, now = Date.now()) => {
      const base = ensureWeek(now);
      const tier = LEAGUE_TIERS.find((t) => t.id === tierId);
      if (!tier) return { ok: false, error: 'Palier inconnu.' };
      if (base.claimed.includes(tierId)) return { ok: false, error: 'Palier déjà réclamé cette semaine.' };
      const net = leagueWeekNet(base.sessions);
      if (net < tier.threshold) {
        return { ok: false, error: `Palier pas encore atteint (${tier.threshold} RC de gain net requis).` };
      }
      const reward = tier.reward;
      bank().creditChips(reward, `Ligue hebdomadaire — ${tier.nameFr}`, 'reward');
      const next: LeaguePersisted = {
        ...base,
        claimed: [...base.claimed, tierId],
        totalTiers: base.totalTiers + 1,
      };
      set(next as Partial<LeagueState>);
      persist(storage, next);
      syncSnapshot(next, now);
      return { ok: true, tier, reward };
    },

    refresh: (now = Date.now()) => {
      const next = ensureWeek(now);
      syncSnapshot(next, now);
    },

    resetLeague: (now = Date.now()) => {
      const fresh = emptyLeague(now);
      set(fresh as Partial<LeagueState>);
      persist(storage, fresh);
      syncSnapshot(fresh, now);
    },
  };
});

/** Résumé de la semaine en cours pour l'interface. */
export function leagueWeekSummary(sessions: readonly LeagueSession[]): { net: number; count: number } {
  return { net: leagueWeekNet(sessions), count: sessions.length };
}

export type { LeagueWeekSummary };
