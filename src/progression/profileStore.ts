import { create } from 'zustand';
import { bank, isDemoActive } from '../economy/bank';
import { useWallet } from '../economy/walletStore';
import { audio } from '../audio';
import { emitVfx } from '../vfx/vfxStore';
import { browserStorage, type StorageLike } from '../economy/walletPersistence';
import { achieveRewardLabel } from './labels';
import {
  applyGame,
  buyItem,
  claimDaily,
  claimMission,
  claimSafetyNet,
  defaultProfile,
  equipItem,
  sanitizeProfile,
  type GameInput,
  type ProfileData,
} from './engine';
import { levelFromXp, missionDef, SHOP_ITEMS, titleLabel, dayKey } from './catalog';

export const PROFILE_STORAGE_KEY = 'royale-casino:v2:profile';

export interface Toast {
  id: number;
  kind: 'achievement' | 'level' | 'mission' | 'reward' | 'info';
  icon: string;
  text: string;
}

/** Partie du profil détenue par le serveur (XP et succès des parties en ligne). */
export interface ServerCountersLike {
  day?: string;
  week?: string;
  daily?: Record<string, number>;
  weekly?: Record<string, number>;
  dailyGames?: string[];
  weeklyDays?: string[];
  claimedDaily?: string[];
  claimedWeekly?: string[];
}
export interface ServerGameStatsLike { played: number; wins: number; staked: number; won: number; bestWin: number }
export interface ServerStatsLike {
  played: number; wins: number; losses: number; staked: number; won: number; bestWin: number; jackpots: number; sngWins: number;
  games: Record<string, ServerGameStatsLike>;
}
export interface ServerProgress {
  xp: number;
  achievements: string[];
  history?: Array<{ at: number; game: string; label?: string; bet: number; win: number; net: number; detail?: string }>;
  counters?: ServerCountersLike;
  stats?: ServerStatsLike;
  receivedAt: number;
}

export interface ProfileState {
  profile: ProfileData;
  server: ServerProgress | null;
  toasts: Toast[];
  recordGame: (input: GameInput) => void;
  claimDaily: () => { ok: boolean; error?: string; rc?: number; xp?: number; day?: number; streak?: number };
  claimMission: (id: string) => { ok: boolean; error?: string; rc?: number };
  claimSafety: () => { ok: boolean; error?: string; rc?: number };
  buyLocal: (itemId: string) => { ok: boolean; error?: string; price?: number };
  equipLocal: (itemId: string) => { ok: boolean; error?: string };
  setProfileName: (name: string) => { ok: boolean; error?: string };
  setEquippedAvatar: (avatar: string) => void;
  grantItem: (itemId: string) => void;
  setEquippedTitle: (titleId: string) => void;
  applyServerProgress: (data: { xp: number; achievements?: string[]; history?: ServerProgress['history']; counters?: ServerCountersLike; stats?: ServerStatsLike }) => void;
  /** Miroir local d'une action validée par le serveur (sans re-créditer le portefeuille). */
  applyRemoteDaily: (streak: number, rc: number, day: number) => void;
  applyRemoteMission: (id: string, rc: number) => void;
  applyRemoteSafety: (rc: number) => void;
  applyRemoteBuy: (itemId: string, price: number) => void;
  applyRemoteEquip: (itemId: string) => void;
  pushToast: (toast: Omit<Toast, 'id'>) => void;
  dismissToast: (id: number) => void;
  resetProfile: () => void;
}

export function loadProfile(storage: StorageLike | null, now: number = Date.now()): ProfileData {
  if (!storage) return defaultProfile('Joueur', now);
  try {
    const raw = storage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return defaultProfile('Joueur', now);
    return sanitizeProfile(JSON.parse(raw) as unknown, now);
  } catch {
    return defaultProfile('Joueur', now);
  }
}

export function saveProfile(storage: StorageLike | null, profile: ProfileData): void {
  if (!storage) return;
  try {
    storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // stockage plein ou bloqué : la progression reste en mémoire
  }
}

function persist(profile: ProfileData): void {
  saveProfile(browserStorage(), profile);
}

let toastSeq = 0;

/** XP total du joueur : XP locales (solo) + XP serveur (en ligne). */
export function totalXp(profile: ProfileData, server: ServerProgress | null): number {
  return profile.xp + (server?.xp ?? 0);
}

export function totalLevel(profile: ProfileData, server: ServerProgress | null): number {
  return levelFromXp(totalXp(profile, server));
}

const initialProfile = loadProfile(browserStorage());

export const useProfile = create<ProfileState>((set, get) => ({
  profile: initialProfile,
  server: null,
  toasts: [],

  recordGame: (input) => {
    // En mode démo : aucune progression réelle, aucun succès, aucune récompense.
    if (isDemoActive()) return;
    const state = get();
    const wallet = bank();
    const res = applyGame(state.profile, { ...input, balance: wallet.balance }, input.at ?? Date.now());
    set({ profile: res.profile });
    persist(res.profile);
    if (res.reward > 0) {
      const label = res.unlocked.length === 1 ? achieveRewardLabel(res.unlocked[0]?.name ?? 'Succès') : 'Récompenses de succès';
      bank().creditChips(res.reward, label, 'reward');
    }
    for (const ach of res.unlocked) {
      get().pushToast({ kind: 'achievement', icon: ach.icon, text: `Succès débloqué : ${ach.name} (+${ach.xp} XP${ach.reward ? `, +${ach.reward} RC` : ''})` });
    }
    if (res.levelAfter > res.levelBefore) {
      get().pushToast({ kind: 'level', icon: '⭐', text: `Niveau ${res.levelAfter} atteint !` });
    }
    for (const m of res.completedMissions) {
      get().pushToast({ kind: 'mission', icon: m.icon, text: `Mission terminée : ${m.name} — à réclamer dans Missions` });
    }
  },

  claimDaily: () => {
    const state = get();
    const res = claimDaily(state.profile);
    if (!res.ok) return { ok: false, error: res.error };
    set({ profile: res.profile });
    persist(res.profile);
    bank().creditChips(res.rc + res.bonusReward, `Récompense quotidienne (jour ${res.day})`, 'reward');
    get().pushToast({ kind: 'reward', icon: '🎁', text: `Récompense quotidienne : +${res.rc} RC · série de ${res.streak} jour${res.streak > 1 ? 's' : ''}` });
    for (const ach of res.unlocked) get().pushToast({ kind: 'achievement', icon: ach.icon, text: `Succès débloqué : ${ach.name}` });
    return { ok: true, rc: res.rc + res.bonusReward, xp: res.xp, day: res.day, streak: res.streak };
  },

  claimMission: (id) => {
    const state = get();
    const res = claimMission(state.profile, id);
    if (!res.ok) return { ok: false, error: res.error };
    set({ profile: res.profile });
    persist(res.profile);
    bank().creditChips(res.reward, 'Récompense de mission', 'reward');
    get().pushToast({ kind: 'reward', icon: '📜', text: `Mission réclamée : +${res.reward} RC` });
    return { ok: true, rc: res.reward };
  },

  claimSafety: () => {
    const state = get();
    const res = claimSafetyNet(state.profile, bank().balance);
    if (!res.ok) return { ok: false, error: res.error };
    set({ profile: res.profile });
    persist(res.profile);
    bank().creditChips(res.rc, 'Filet de sécurité quotidien', 'safety');
    get().pushToast({ kind: 'reward', icon: '🛟', text: `Filet de sécurité : +${res.rc} RC pour continuer à jouer` });
    return { ok: true, rc: res.rc };
  },

  buyLocal: (itemId) => {
    const state = get();
    const wallet = bank();
    const res = buyItem(state.profile, itemId, wallet.balance);
    if (!res.ok) return { ok: false, error: res.error, price: res.price };
    if (!wallet.spendChips(res.price, `Achat : ${res.item?.name ?? itemId}`)) return { ok: false, error: 'Solde insuffisant.' };
    const equippedRes = res.item ? equipItem(res.profile, itemId, bank().balance) : { profile: res.profile };
    const next = equippedRes.profile;
    set({ profile: next });
    persist(next);
    get().pushToast({ kind: 'info', icon: '🛍️', text: `${res.item?.name ?? 'Objet'} acheté et équipé (−${res.price} RC)` });
    return { ok: true, price: res.price };
  },

  equipLocal: (itemId) => {
    const state = get();
    const res = equipItem(state.profile, itemId, bank().balance);
    if (!res.ok) return { ok: false, error: res.error };
    set({ profile: res.profile });
    persist(res.profile);
    return { ok: true };
  },

  setProfileName: (name) => {
    const clean = name.trim().slice(0, 16);
    if (!/^[\p{L}\p{N} _.-]{2,16}$/u.test(clean)) return { ok: false, error: 'Pseudo invalide : 2 à 16 lettres, chiffres, espaces, . _ -' };
    const next = { ...get().profile, name: clean };
    set({ profile: next });
    persist(next);
    return { ok: true };
  },

  setEquippedAvatar: (avatar) => {
    const state = get();
    const next = { ...state.profile, equipped: { ...state.profile.equipped, avatar } };
    set({ profile: next });
    persist(next);
  },

  grantItem: (itemId) => {
    const state = get();
    if (state.profile.inventory.includes(itemId)) return;
    const next = { ...state.profile, inventory: [...state.profile.inventory, itemId] };
    set({ profile: next });
    persist(next);
  },

  setEquippedTitle: (titleId) => {
    const state = get();
    const next = { ...state.profile, equipped: { ...state.profile.equipped, title: titleId } };
    set({ profile: next });
    persist(next);
  },

  applyServerProgress: (data) => {
    const state = get();
    const now = Date.now();
    const achievements = { ...state.profile.achievements };
    let changed = false;
    for (const id of data.achievements ?? []) {
      if (!achievements[id]) { achievements[id] = now; changed = true; }
    }
    let history = state.profile.history;
    if (data.history && data.history.length > 0) {
      const ids = new Set(history.map((h) => h.id));
      const fresh = data.history
        .filter((h) => !ids.has(`srv-${h.at}-${h.game}-${h.bet}-${h.win}`))
        .map((h) => ({ id: `srv-${h.at}-${h.game}-${h.bet}-${h.win}`, at: h.at, game: h.game, label: h.label ?? h.game, bet: h.bet, win: h.win, net: h.net, detail: h.detail ?? '', source: 'online' as const }));
      if (fresh.length > 0) {
        history = [...fresh, ...history].sort((a, b) => b.at - a.at).slice(0, 100);
        changed = true;
      }
    }
    let profile = changed ? { ...state.profile, achievements, history } : state.profile;
    // Compteurs de missions gagnés en ligne : fusionnés (maximum par métrique) pour l'affichage et la réclamation.
    const sc = data.counters;
    if (sc) {
      const base = profile.counters;
      const daily = { ...base.daily };
      for (const [k, v] of Object.entries(sc.daily ?? {})) daily[k] = Math.max(daily[k] ?? 0, Number(v) || 0);
      const weekly = { ...base.weekly };
      for (const [k, v] of Object.entries(sc.weekly ?? {})) weekly[k] = Math.max(weekly[k] ?? 0, Number(v) || 0);
      const union = (a: string[], b?: string[]) => Array.from(new Set([...a, ...(b ?? [])]));
      const counters = {
        day: sc.day ?? base.day,
        week: sc.week ?? base.week,
        daily,
        weekly,
        dailyGames: union(base.dailyGames, sc.dailyGames),
        weeklyDays: union(base.weeklyDays, sc.weeklyDays),
        claimedDaily: union(base.claimedDaily, sc.claimedDaily),
        claimedWeekly: union(base.claimedWeekly, sc.claimedWeekly),
      };
      profile = { ...profile, counters };
      changed = true;
    }
    set({ profile, server: { xp: data.xp, achievements: data.achievements ?? [], history: data.history, counters: sc, stats: data.stats, receivedAt: now } });
    if (changed) persist(profile);
    // Niveau global (local + serveur) : toast au passage de palier
    const before = state.server ? totalLevel(state.profile, state.server) : levelFromXp(state.profile.xp);
    const after = totalLevel(profile, { xp: data.xp, achievements: data.achievements ?? [], receivedAt: now });
    if (after > before && before > 1) get().pushToast({ kind: 'level', icon: '⭐', text: `Niveau ${after} atteint !` });
  },

  applyRemoteDaily: (streak, rc, day) => {
    const state = get();
    const now = Date.now();
    const next = { ...state.profile, daily: { lastDay: dayKey(now), streak } };
    set({ profile: next });
    persist(next);
    get().pushToast({ kind: 'reward', icon: '🎁', text: `Récompense quotidienne : +${rc} RC · série de ${streak} jour${streak > 1 ? 's' : ''} (jour ${day})` });
  },

  applyRemoteMission: (id, rc) => {
    const state = get();
    const def = missionDef(id);
    const counters = { ...state.profile.counters };
    if (def?.kind === 'weekly') {
      if (!counters.claimedWeekly.includes(id)) counters.claimedWeekly = [...counters.claimedWeekly, id];
    } else if (!counters.claimedDaily.includes(id)) {
      counters.claimedDaily = [...counters.claimedDaily, id];
    }
    const next = {
      ...state.profile,
      counters,
      stats: { ...state.profile.stats, missionsClaimed: state.profile.stats.missionsClaimed + 1 },
    };
    set({ profile: next });
    persist(next);
    get().pushToast({ kind: 'reward', icon: '📜', text: `Mission réclamée : +${rc} RC` });
  },

  applyRemoteSafety: (rc) => {
    const state = get();
    const next = { ...state.profile, safety: { lastDay: dayKey() } };
    set({ profile: next });
    persist(next);
    get().pushToast({ kind: 'reward', icon: '🛟', text: `Filet de sécurité : +${rc} RC pour continuer à jouer` });
  },

  applyRemoteBuy: (itemId, price) => {
    const state = get();
    let profile = state.profile;
    if (!profile.inventory.includes(itemId)) profile = { ...profile, inventory: [...profile.inventory, itemId] };
    const eq = equipItem(profile, itemId, bank().balance);
    if (eq.ok) profile = eq.profile;
    set({ profile });
    persist(profile);
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    get().pushToast({ kind: 'info', icon: '🛍️', text: `${item?.name ?? 'Objet'} acheté et équipé (−${price} RC)` });
  },

  applyRemoteEquip: (itemId) => {
    const state = get();
    const eq = equipItem(state.profile, itemId, bank().balance);
    if (!eq.ok) return;
    set({ profile: eq.profile });
    persist(eq.profile);
  },

  pushToast: (toast) => {
    // Réaction sonore dédiée (succès, niveau, mission, récompense).
    audio.notify(toast.kind === 'achievement' || toast.kind === 'level' || toast.kind === 'mission' || toast.kind === 'reward' ? toast.kind : 'info');
    if (toast.kind === 'achievement') emitVfx('achievement');
    else if (toast.kind === 'level') emitVfx('level');
    const id = ++toastSeq;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  resetProfile: () => {
    const fresh = defaultProfile('Joueur');
    set({ profile: fresh, server: null, toasts: [] });
    persist(fresh);
  },
}));

/** Titre affiché du joueur (titre équipé ou titre de départ). */
export function displayTitle(profile: ProfileData): string {
  return titleLabel(profile.equipped.title);
}

// ------------------------------------------------------------------ ENREGISTREMENT AUTOMATIQUE DES PARTIES SOLO
// Le portefeuille enregistre les parties (machines, tables). Dès qu'une nouvelle entrée apparaît,
// la progression est mise à jour (XP, succès, missions, historique).
const seenSpins = new Set(useWallet.getState().history.map((h) => h.id));
const seenTables = new Set(useWallet.getState().tableHistory.map((h) => h.id));

useWallet.subscribe((state, prev) => {
  if (state.history !== prev.history) {
    for (const entry of state.history) {
      if (seenSpins.has(entry.id)) continue;
      seenSpins.add(entry.id);
      useProfile.getState().recordGame({
        game: 'slots',
        label: entry.machineName,
        bet: entry.bet,
        win: entry.totalWin,
        detail: entry.jackpotWin > 0 ? `Jackpot ${Math.round(entry.jackpotWin)} RC` : `${entry.activeLines} ligne(s)`,
        jackpot: entry.jackpotWin > 0,
        at: entry.at,
        source: 'solo',
      });
    }
  }
  if (state.tableHistory !== prev.tableHistory) {
    for (const entry of state.tableHistory) {
      if (seenTables.has(entry.id)) continue;
      seenTables.add(entry.id);
      useProfile.getState().recordGame({
        game: entry.game,
        label: entry.tableName,
        bet: entry.staked,
        win: entry.returned,
        detail: entry.detail,
        at: entry.at,
        source: 'solo',
      });
    }
  }
});
