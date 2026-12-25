import { create } from 'zustand';
import { bank, bankBalance, isDemoActive } from '../economy/bank';
import { useWallet } from '../economy/walletStore';
import { useDemoLedger } from '../economy/demoLedger';
import { usePolish } from '../polish/polishStore';
import { L } from '../polish/polish';
import { audio } from '../audio';
import { emitVfx } from '../vfx/vfxStore';
import { browserStorage, type StorageLike } from '../economy/walletPersistence';
import { achieveRewardLabel } from './labels';
import {
  applyGame,
  bumpMissions,
  checkAchievements,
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
import type { MissionMetric } from './catalog';
import { ACHIEVEMENTS, levelFromXp, missionDef, SHOP_ITEMS, titleLabel, dayKey } from './catalog';
import { MOBILE_ACHIEVEMENT_IDS } from './mobileAchievements';
import { useLeagueStore } from '../games/phase21/leagueStore';
import { useShop39Store } from '../games/phase39/shop39Store';
import { applyEventXpMultiplier, eventXpMultiplier } from '../games/phase41/events41';
import { applyCareerXpBonus, JACKPOT_SLOT_XP_MULTIPLIER } from '../events/casinoEvents';
import { setSoireesRefreshHandler } from '../events/soireesCareer';
import { useGameStore } from '../game/store';

export const PROFILE_STORAGE_KEY = 'royale-casino:v2:profile';
/** Profil du mode démo : stats, XP, succès et historique séparés du compte réel. */
export const DEMO_PROFILE_STORAGE_KEY = 'royale-casino:v2:profile-demo';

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

export type MobileStatKey = 'mobileHands' | 'landscapeHands' | 'fullscreenOpens' | 'hapticWins';

export interface ProfileState {
  profile: ProfileData;
  /** Profil de démonstration, jamais fusionné avec le profil réel. */
  demoProfile: ProfileData;
  server: ServerProgress | null;
  toasts: Toast[];
  recordGame: (input: GameInput) => void;
  /** Lot 38 — incrémente un compteur mobile réel puis vérifie les succès (sans RC pour les succès mobile). */
  recordMobileStat: (key: MobileStatKey, amount?: number) => void;
  /** Lot 38 — première reprise depuis l'accueil : succès et XP seulement, jamais de RC. */
  recordSessionResume: () => void;
  /** Phase 41 — alimente les compteurs de missions (tournoi en direct, événements). */
  recordMissionMetrics: (bumps: Partial<Record<MissionMetric, number>>, now?: number) => void;
  /** Étape 2 — crédite de l'XP de carrière (récompense du Défi éclair), sur le profil actif. */
  grantCareerXp: (amount: number) => void;
  /** Revérifie les succès (carrière, Prestige) sans nouvelle partie. */
  refreshAchievements: () => void;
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
  /** Identité du compte en ligne (pseudo, avatar équipé) reflétée dans le profil réel local. */
  syncAccountIdentity: (data: { pseudo?: string; avatar?: string }) => void;
  /** Hydrate le profil local depuis le miroir serveur (XP, inventaire, succès, équipement) sans jamais retirer d'acquis. */
  hydrateAccountMirror: (data: { xp?: number; inventory?: string[]; achievements?: string[]; equipped?: Partial<ProfileData['equipped']> }) => void;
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

export function loadProfile(storage: StorageLike | null, now: number = Date.now(), key: string = PROFILE_STORAGE_KEY): ProfileData {
  if (!storage) return defaultProfile(key === DEMO_PROFILE_STORAGE_KEY ? 'Joueur démo' : 'Joueur', now);
  try {
    const raw = storage.getItem(key);
    if (!raw) return defaultProfile(key === DEMO_PROFILE_STORAGE_KEY ? 'Joueur démo' : 'Joueur', now);
    return sanitizeProfile(JSON.parse(raw) as unknown, now);
  } catch {
    return defaultProfile(key === DEMO_PROFILE_STORAGE_KEY ? 'Joueur démo' : 'Joueur', now);
  }
}

export function saveProfile(storage: StorageLike | null, profile: ProfileData, key: string = PROFILE_STORAGE_KEY): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(profile));
  } catch {
    // stockage plein ou bloqué : la progression reste en mémoire
  }
}

function persist(profile: ProfileData, demo = isDemoActive()): void {
  saveProfile(browserStorage(), profile, demo ? DEMO_PROFILE_STORAGE_KEY : PROFILE_STORAGE_KEY);
}

/** Profil actif selon le mode : profil démo isolé ou profil réel. */
function currentProfile(state: ProfileState): ProfileData {
  return isDemoActive() ? state.demoProfile : state.profile;
}

function profilePatch(next: ProfileData): Partial<ProfileState> {
  return isDemoActive() ? { demoProfile: next } : { profile: next };
}

/** Hooks React : profil et serveur à afficher (le serveur ne s'applique jamais en démo). */
export function useActiveProfile(): ProfileData {
  const demo = usePolish((s) => s.demo.active);
  const real = useProfile((s) => s.profile);
  const demoProfile = useProfile((s) => s.demoProfile);
  return demo ? demoProfile : real;
}

export function useActiveServer(): ServerProgress | null {
  const demo = usePolish((s) => s.demo.active);
  return useProfile((s) => (demo ? null : s.server));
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
const initialDemoProfile = loadProfile(browserStorage(), Date.now(), DEMO_PROFILE_STORAGE_KEY);

// Lot 38 — pendant une reprise de partie, aucune récompense de succès en attente
// ne doit créditer le solde : les vérifications automatiques sont suspendues.
let resumeGuard = 0;
export async function withResumeGuard<T>(fn: () => Promise<T> | T): Promise<T> {
  resumeGuard += 1;
  try {
    return await fn();
  } finally {
    resumeGuard -= 1;
  }
}
export function isResumeGuarded(): boolean {
  return resumeGuard > 0;
}

export const useProfile = create<ProfileState>((set, get) => ({
  profile: initialProfile,
  demoProfile: initialDemoProfile,
  server: null,
  toasts: [],

  recordGame: (input) => {
    if (resumeGuard > 0) return;
    // En mode démo : la progression est enregistrée dans le profil démo séparé.
    // Le profil réel et le portefeuille réel ne sont jamais touchés.
    const state = get();
    const demo = isDemoActive();
    const base = demo ? state.demoProfile : state.profile;
    const now = input.at ?? Date.now();
    // Phase 21 — chaque partie réglée alimente la Ligue hebdomadaire locale
    // avant la vérification des succès (pour débloquer les succès de ligue aussitôt).
    useLeagueStore.getState().recordSession({
      game: String(input.game),
      label: input.label,
      net: (Number(input.win) || 0) - (Number(input.bet) || 0),
      staked: Number(input.bet) || 0,
      at: now,
    });
    const res = applyGame(base, { ...input, balance: demo ? bankBalance() : bank().balance }, now);
    // Phase 41 — multiplicateur d'XP des événements saisonniers actifs (plafonné ×2).
    const xpWithEvent = applyEventXpMultiplier(res.xpGained, now);
    const eventXp = Math.max(0, xpWithEvent - res.xpGained);
    // Phase 39 — boost d'XP de carrière (boutique) : la partie rapporte le double d'XP.
    // Jamais consommé en mode démo (le boost acheté reste pour la partie réelle).
    const bonusXp = !demo && res.xpGained > 0 ? useShop39Store.getState().consumeXpBoost(res.xpGained) : 0;
    // Boisson du bar : bonus d'XP de carrière temporaire (quelques minutes), hors démo.
    const drinkXp = !demo && res.xpGained > 0 ? useGameStore.getState().applyDrinkXp(res.xpGained, now) : null;
    // Étape 2 — Heure du Jackpot : une partie de machine à sous rapporte plus d'XP de carrière (×1,5).
    // Bonus d'XP uniquement : aucun rouleau, aucune probabilité et aucun retour de jeu ne changent.
    const jackpotXpBonus =
      res.xpGained > 0 && input.game === 'slots'
        ? Math.max(0, applyCareerXpBonus(res.xpGained, 'slots', now) - res.xpGained)
        : 0;
    const extraXp = eventXp + bonusXp + (drinkXp?.bonus ?? 0) + jackpotXpBonus;
    const nextProfile = extraXp > 0 ? { ...res.profile, xp: res.profile.xp + extraXp } : res.profile;
    set(profilePatch(nextProfile));
    // Un abonné au profil (succès « Oiseau de nuit ») peut avoir mis à jour le profil
    // pendant `set` : on persiste l'état courant, pas l'instantané d'avant.
    persist(currentProfile(get()), demo);
    if (eventXp > 0) {
      get().pushToast({ kind: 'info', icon: '⚡', text: L(usePolish.getState().lang, `Événement : +${eventXp} XP bonus (XP ×${eventXpMultiplier(now)})`, `Event: +${eventXp} bonus XP (XP ×${eventXpMultiplier(now)})`) });
    }
    if (jackpotXpBonus > 0) {
      get().pushToast({ kind: 'info', icon: '🎰', text: L(usePolish.getState().lang, `Heure du Jackpot : +${jackpotXpBonus} XP de carrière bonus (XP ×${JACKPOT_SLOT_XP_MULTIPLIER})`, `Jackpot Hour: +${jackpotXpBonus} bonus career XP (XP ×${JACKPOT_SLOT_XP_MULTIPLIER})`) });
    }
    if (drinkXp && drinkXp.bonus > 0) {
      get().pushToast({ kind: 'info', icon: '🍸', text: `${drinkXp.drinkName} : +${drinkXp.bonus} XP de carrière bonus (+${drinkXp.percent} %)` });
    }
    if (res.reward > 0) {
      const label = res.unlocked.length === 1 ? achieveRewardLabel(res.unlocked[0]?.name ?? 'Succès') : 'Récompenses de succès';
      bank().creditChips(res.reward, label, 'reward');
    }
    for (const ach of res.unlocked) {
      get().pushToast({ kind: 'achievement', icon: ach.icon, text: `Succès débloqué : ${ach.name} (+${ach.xp} XP${ach.reward ? `, +${ach.reward} RC` : ''})` });
    }
    const levelAfterXp = extraXp > 0 ? Math.max(res.levelAfter, levelFromXp(nextProfile.xp)) : res.levelAfter;
    if (levelAfterXp > res.levelBefore) {
      get().pushToast({ kind: 'level', icon: '⭐', text: `Niveau ${levelAfterXp} atteint !` });
    }
    for (const m of res.completedMissions) {
      get().pushToast({ kind: 'mission', icon: m.icon, text: `Mission terminée : ${m.name} — à réclamer dans Missions` });
    }
  },

  recordMobileStat: (key, amount = 1) => {
    if (resumeGuard > 0) return;
    const state = get();
    const demo = isDemoActive();
    const base = demo ? state.demoProfile : state.profile;
    const inc = Math.max(0, Math.round(Number(amount) || 0));
    if (inc <= 0) return;
    const stats = { ...base.stats, [key]: Math.max(0, Math.round((Number(base.stats[key]) || 0) + inc)) };
    const next = { ...base, stats };
    set(profilePatch(next));
    persist(next, demo);
    get().refreshAchievements();
  },

  recordSessionResume: () => {
    // Pas de vérification globale ici : une récompense de succès en attente ne doit
    // pas être créditée au moment de la reprise. Seul le succès de reprise est débloqué (XP, 0 RC).
    const state = get();
    const demo = isDemoActive();
    const base = demo ? state.demoProfile : state.profile;
    const stats = { ...base.stats, sessionResumes: Math.max(0, Math.round((Number(base.stats.sessionResumes) || 0) + 1)) };
    let next = { ...base, stats };
    const id = MOBILE_ACHIEVEMENT_IDS.resume;
    if (!next.achievements[id]) {
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (def) {
        next = { ...next, achievements: { ...next.achievements, [id]: Date.now() }, xp: next.xp + def.xp };
        get().pushToast({ kind: 'achievement', icon: def.icon, text: `Succès débloqué : ${def.name} (+${def.xp} XP)` });
      }
    }
    set(profilePatch(next));
    persist(next, demo);
  },

  grantCareerXp: (amount) => {
    const gain = Number.isFinite(amount) ? Math.floor(amount) : 0;
    if (gain <= 0) return;
    const state = get();
    const demo = isDemoActive();
    const base = demo ? state.demoProfile : state.profile;
    const next = { ...base, xp: base.xp + gain };
    set(profilePatch(next));
    persist(next, demo);
    const levelBefore = levelFromXp(base.xp);
    const levelAfter = levelFromXp(next.xp);
    if (levelAfter > levelBefore) get().pushToast({ kind: 'level', icon: '⭐', text: `Niveau ${levelAfter} atteint !` });
  },

  recordMissionMetrics: (bumps, now = Date.now()) => {
    const state = get();
    const demo = isDemoActive();
    const base = demo ? state.demoProfile : state.profile;
    const res = bumpMissions(base, bumps, now);
    set(profilePatch(res.profile));
    persist(res.profile, demo);
    for (const m of res.completed) {
      get().pushToast({ kind: 'mission', icon: m.icon, text: `Mission terminée : ${m.name} — à réclamer dans Missions` });
    }
  },

  refreshAchievements: () => {
    if (resumeGuard > 0) return;
    const state = get();
    const demo = isDemoActive();
    const base = demo ? state.demoProfile : state.profile;
    const res = checkAchievements(base, demo ? bankBalance() : bank().balance, Date.now());
    if (res.check.unlocked.length === 0) return;
    set(profilePatch(res.profile));
    persist(res.profile, demo);
    if (res.check.reward > 0) {
      const label = res.check.unlocked.length === 1 ? achieveRewardLabel(res.check.unlocked[0]?.name ?? 'Succès') : 'Récompenses de succès';
      bank().creditChips(res.check.reward, label, 'reward');
    }
    for (const ach of res.check.unlocked) {
      get().pushToast({ kind: 'achievement', icon: ach.icon, text: `Succès débloqué : ${ach.name} (+${ach.xp} XP${ach.reward ? `, +${ach.reward} RC` : ''})` });
    }
    // Les XP de succès peuvent faire passer un niveau.
    const levelBefore = levelFromXp(base.xp);
    const levelAfter = levelFromXp(res.profile.xp);
    if (levelAfter > levelBefore) get().pushToast({ kind: 'level', icon: '⭐', text: `Niveau ${levelAfter} atteint !` });
  },

  claimDaily: () => {
    const state = get();
    const res = claimDaily(currentProfile(state));
    if (!res.ok) return { ok: false, error: res.error };
    set(profilePatch(res.profile));
    persist(res.profile);
    bank().creditChips(res.rc + res.bonusReward, `Récompense quotidienne (jour ${res.day})`, 'reward');
    get().pushToast({ kind: 'reward', icon: '🎁', text: `Récompense quotidienne : +${res.rc} RC · série de ${res.streak} jour${res.streak > 1 ? 's' : ''}` });
    for (const ach of res.unlocked) get().pushToast({ kind: 'achievement', icon: ach.icon, text: `Succès débloqué : ${ach.name}` });
    return { ok: true, rc: res.rc + res.bonusReward, xp: res.xp, day: res.day, streak: res.streak };
  },

  claimMission: (id) => {
    const state = get();
    const res = claimMission(currentProfile(state), id);
    if (!res.ok) return { ok: false, error: res.error };
    // Phase 41 — l'XP de mission profite aussi du multiplicateur d'événement actif.
    const now = Date.now();
    const eventXp = Math.max(0, applyEventXpMultiplier(res.xp, now) - res.xp);
    const nextProfile = eventXp > 0 ? { ...res.profile, xp: res.profile.xp + eventXp } : res.profile;
    set(profilePatch(nextProfile));
    persist(nextProfile);
    bank().creditChips(res.reward, 'Récompense de mission', 'reward');
    get().pushToast({ kind: 'reward', icon: '📜', text: `Mission réclamée : +${res.reward} RC` });
    return { ok: true, rc: res.reward };
  },

  claimSafety: () => {
    const state = get();
    const res = claimSafetyNet(currentProfile(state), bank().balance);
    if (!res.ok) return { ok: false, error: res.error };
    set(profilePatch(res.profile));
    persist(res.profile);
    bank().creditChips(res.rc, 'Filet de sécurité quotidien', 'safety');
    get().pushToast({ kind: 'reward', icon: '🛟', text: `Filet de sécurité : +${res.rc} RC pour continuer à jouer` });
    return { ok: true, rc: res.rc };
  },

  buyLocal: (itemId) => {
    const state = get();
    const wallet = bank();
    const res = buyItem(currentProfile(state), itemId, wallet.balance);
    if (!res.ok) return { ok: false, error: res.error, price: res.price };
    if (!wallet.spendChips(res.price, `Achat : ${res.item?.name ?? itemId}`)) return { ok: false, error: 'Solde insuffisant.' };
    const equippedRes = res.item ? equipItem(res.profile, itemId, bank().balance) : { profile: res.profile };
    const next = equippedRes.profile;
    set(profilePatch(next));
    persist(next);
    get().pushToast({ kind: 'info', icon: '🛍️', text: `${res.item?.name ?? 'Objet'} acheté et équipé (−${res.price} RC)` });
    return { ok: true, price: res.price };
  },

  equipLocal: (itemId) => {
    const state = get();
    const res = equipItem(currentProfile(state), itemId, bank().balance);
    if (!res.ok) return { ok: false, error: res.error };
    set(profilePatch(res.profile));
    persist(res.profile);
    return { ok: true };
  },

  setProfileName: (name) => {
    const clean = name.trim().slice(0, 16);
    if (!/^[\p{L}\p{N} _.-]{2,16}$/u.test(clean)) return { ok: false, error: 'Pseudo invalide : 2 à 16 lettres, chiffres, espaces, . _ -' };
    const next = { ...currentProfile(get()), name: clean };
    set(profilePatch(next));
    persist(next);
    return { ok: true };
  },

  setEquippedAvatar: (avatar) => {
    const cur = currentProfile(get());
    const next = { ...cur, equipped: { ...cur.equipped, avatar } };
    set(profilePatch(next));
    persist(next);
  },

  grantItem: (itemId) => {
    const cur = currentProfile(get());
    if (cur.inventory.includes(itemId)) return;
    const next = { ...cur, inventory: [...cur.inventory, itemId] };
    set(profilePatch(next));
    persist(next);
  },

  setEquippedTitle: (titleId) => {
    const cur = currentProfile(get());
    const next = { ...cur, equipped: { ...cur.equipped, title: titleId } };
    set(profilePatch(next));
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

  syncAccountIdentity: ({ pseudo, avatar }) => {
    const state = get();
    let next = state.profile;
    if (typeof pseudo === 'string') {
      const clean = pseudo.trim().slice(0, 16);
      if (/^[\p{L}\p{N} _.-]{2,16}$/u.test(clean) && clean !== next.name) next = { ...next, name: clean };
    }
    if (typeof avatar === 'string' && avatar && avatar !== next.equipped.avatar) {
      next = { ...next, equipped: { ...next.equipped, avatar } };
    }
    if (next === state.profile) return;
    set({ profile: next });
    saveProfile(browserStorage(), next);
  },

  hydrateAccountMirror: ({ xp, inventory, achievements, equipped }) => {
    const state = get();
    let next = state.profile;
    let changed = false;
    if (typeof xp === 'number' && Number.isFinite(xp) && xp > next.xp) {
      next = { ...next, xp: Math.min(1000000, Math.round(xp)) };
      changed = true;
    }
    if (Array.isArray(inventory) && inventory.length > 0) {
      const known = new Set(next.inventory);
      const fresh = inventory.filter((id): id is string => typeof id === 'string' && id.length > 0 && !known.has(id));
      if (fresh.length > 0) {
        next = { ...next, inventory: [...next.inventory, ...Array.from(new Set(fresh))].slice(0, 400) };
        changed = true;
      }
    }
    if (Array.isArray(achievements) && achievements.length > 0) {
      const ach = { ...next.achievements };
      let achChanged = false;
      const now = Date.now();
      for (const id of achievements) {
        if (typeof id === 'string' && id && !ach[id]) { ach[id] = now; achChanged = true; }
      }
      if (achChanged) {
        next = { ...next, achievements: ach };
        changed = true;
      }
    }
    if (equipped && typeof equipped === 'object') {
      const merged = { ...next.equipped, ...equipped };
      if (JSON.stringify(merged) !== JSON.stringify(next.equipped)) {
        next = { ...next, equipped: merged };
        changed = true;
      }
    }
    if (!changed) return;
    set({ profile: next });
    saveProfile(browserStorage(), next);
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
    if (isDemoActive()) {
      const fresh = defaultProfile('Joueur démo');
      set({ demoProfile: fresh, toasts: [] });
      persist(fresh, true);
      return;
    }
    const fresh = defaultProfile('Joueur');
    set({ profile: fresh, server: null, toasts: [] });
    persist(fresh, false);
  },
}));

/** Titre affiché du joueur (titre équipé ou titre de départ). */
export function displayTitle(profile: ProfileData): string {
  return titleLabel(profile.equipped.title);
}

// Étape 3 — Les Soirées du Cercle : les succès dédiés lisent l'instantané carrière
// (events/soireesCareer) ; le profil lui fournit son rafraîchissement des succès.
setSoireesRefreshHandler(() => useProfile.getState().refreshAchievements());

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

// ------------------------------------------------------------------ MODE DÉMO : MÊME SUIVI, PROFIL SÉPARÉ
// Les historiques démo (machines et tables) alimentent uniquement le profil démo.
const seenDemoSpins = new Set(useDemoLedger.getState().history.map((h) => h.id));
const seenDemoTables = new Set(useDemoLedger.getState().tableHistory.map((h) => h.id));

useDemoLedger.subscribe((state, prev) => {
  if (!isDemoActive()) return;
  if (state.history !== prev.history) {
    for (const entry of state.history) {
      if (seenDemoSpins.has(entry.id)) continue;
      seenDemoSpins.add(entry.id);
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
      if (seenDemoTables.has(entry.id)) continue;
      seenDemoTables.add(entry.id);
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
