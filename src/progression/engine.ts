/**
 * Moteur de progression (fonctions pures, testées) : XP, niveaux, succès,
 * missions, récompense quotidienne, filet de sécurité, boutique.
 * Aucun accès au stockage ni au DOM : le store et le serveur s'en servent.
 */
import './studAchievements';
import './turfAchievements';
import './cercleAchievements';
import './mobileAchievements';
import '../events/soireesAchievements';
import {
  ACHIEVEMENTS,
  DAILY_MISSIONS,
  WEEKLY_MISSIONS,
  SAFETY_NET_CREDIT,
  SAFETY_NET_THRESHOLD,
  SHOP_ITEMS,
  STARTER_ITEMS,
  TITLES,
  dailyRewardForStreak,
  defaultEquipped,
  isNextDay,
  levelFromXp,
  missionDef,
  normalizeGame,
  shopItem,
  titlesUnlockedBy,
  colorValue,
  frameValue,
  emotePack,
  tableFelt,
  weekKey,
  dayKey,
  xpForGame,
  type AchievementContext,
  type AchievementDef,
  type Equipped,
  type GameKey,
  type MissionDef,
  type MissionMetric,
  type ShopItem,
} from './catalog';
import { getCareerSnapshot } from '../games/phase20/careerSnapshot';
import { getLeagueSnapshot } from '../games/phase21/leagueSnapshot';

export interface GameStats { played: number; wins: number; losses: number; staked: number; won: number; bestWin: number }
export interface ProfileStats extends GameStats {
  lost: number; jackpots: number; streak: number; bestStreak: number; onlineWins: number; sngWins: number;
  missionsClaimed: number; purchases: number;
  /** Lot 38 — compteurs mobile persistés (succès liés au téléphone). */
  mobileHands: number; landscapeHands: number; fullscreenOpens: number; hapticWins: number; sessionResumes: number;
  games: Record<string, GameStats>;
}
export interface HistoryEntry {
  id: string; at: number; game: string; label: string; bet: number; win: number; net: number;
  detail: string; source: 'solo' | 'online';
}
export interface ProfileCounters {
  day: string; week: string;
  daily: Record<string, number>; weekly: Record<string, number>;
  dailyGames: string[]; weeklyDays: string[];
  claimedDaily: string[]; claimedWeekly: string[];
}
export interface ProfileData {
  version: 1;
  name: string;
  xp: number;
  createdAt: number;
  stats: ProfileStats;
  equipped: Equipped;
  inventory: string[];
  achievements: Record<string, number>;
  notified: string[];
  counters: ProfileCounters;
  daily: { lastDay: string | null; streak: number };
  safety: { lastDay: string | null };
  gamesSeen: string[];
  history: HistoryEntry[];
}

export interface GameInput {
  game: string;
  label?: string;
  bet: number;
  win: number;
  detail?: string;
  jackpot?: boolean;
  source?: 'solo' | 'online';
  at?: number;
  /** Solde courant (pour les succès liés à la fortune). */
  balance?: number;
  /** Vrai si le joueur a remporté un Sit & Go. */
  sngWin?: boolean;
}

export interface GameResult {
  profile: ProfileData;
  net: number;
  won: boolean;
  xpGained: number;
  levelBefore: number;
  levelAfter: number;
  unlocked: AchievementDef[];
  reward: number;
  completedMissions: MissionDef[];
}

const HISTORY_MAX = 100;

function emptyStats(): ProfileStats {
  return { played: 0, wins: 0, losses: 0, staked: 0, won: 0, lost: 0, bestWin: 0, jackpots: 0, streak: 0, bestStreak: 0, onlineWins: 0, sngWins: 0, missionsClaimed: 0, purchases: 0, mobileHands: 0, landscapeHands: 0, fullscreenOpens: 0, hapticWins: 0, sessionResumes: 0, games: {} };
}

export function defaultProfile(name = 'Joueur', now: number = Date.now()): ProfileData {
  const today = dayKey(now);
  return {
    version: 1,
    name,
    xp: 0,
    createdAt: now,
    stats: emptyStats(),
    equipped: defaultEquipped(),
    inventory: [...STARTER_ITEMS],
    achievements: {},
    notified: [],
    counters: { day: today, week: weekKey(now), daily: {}, weekly: {}, dailyGames: [], weeklyDays: [], claimedDaily: [], claimedWeekly: [] },
    daily: { lastDay: null, streak: 0 },
    safety: { lastDay: null },
    gamesSeen: [],
    history: [],
  };
}

const n = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const r0 = (v: unknown): number => Math.max(0, Math.round(n(v)));

function sanitizeEquipped(raw: unknown): Equipped {
  const base = defaultEquipped();
  if (!raw || typeof raw !== 'object') return base;
  const e = raw as Record<string, unknown>;
  const out = { ...base };
  if (typeof e.avatar === 'string' && e.avatar) out.avatar = e.avatar;
  // Migration douce : anciennes valeurs = identifiants d'objets (ex. « color-gold ») -> valeur courte.
  if (typeof e.color === 'string') out.color = colorValue(e.color);
  if (typeof e.frame === 'string') out.frame = frameValue(e.frame);
  if (typeof e.title === 'string') out.title = e.title;
  if (typeof e.emote === 'string') out.emote = e.emote === 'emote-default' ? '' : emotePack(e.emote) ? e.emote : e.emote;
  if (typeof e.victory === 'string') out.victory = e.victory;
  if (typeof e.table === 'string') out.table = tableFelt(e.table) !== '#123b2c' || e.table === 'classic' || e.table === 'table-classic' ? (e.table === 'table-classic' ? 'classic' : e.table.startsWith('table-') ? e.table.slice(6) : e.table) : 'classic';
  return out;
}

/** Nettoie un profil lu du stockage ; toute valeur invalide retombe sur un défaut sûr. */
export function sanitizeProfile(raw: unknown, now: number = Date.now()): ProfileData {
  const base = defaultProfile('Joueur', now);
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const statsRaw = (d.stats && typeof d.stats === 'object' ? d.stats : {}) as Record<string, unknown>;
  const stats = emptyStats();
  stats.played = r0(statsRaw.played); stats.wins = r0(statsRaw.wins); stats.losses = r0(statsRaw.losses);
  stats.staked = r0(statsRaw.staked); stats.won = r0(statsRaw.won); stats.lost = r0(statsRaw.lost);
  stats.bestWin = r0(statsRaw.bestWin); stats.jackpots = r0(statsRaw.jackpots);
  stats.streak = r0(statsRaw.streak); stats.bestStreak = r0(statsRaw.bestStreak);
  stats.onlineWins = r0(statsRaw.onlineWins); stats.sngWins = r0(statsRaw.sngWins);
  stats.missionsClaimed = r0(statsRaw.missionsClaimed); stats.purchases = r0(statsRaw.purchases);
  stats.mobileHands = r0(statsRaw.mobileHands); stats.landscapeHands = r0(statsRaw.landscapeHands);
  stats.fullscreenOpens = r0(statsRaw.fullscreenOpens); stats.hapticWins = r0(statsRaw.hapticWins);
  stats.sessionResumes = r0(statsRaw.sessionResumes);
  if (statsRaw.games && typeof statsRaw.games === 'object') {
    for (const [g, v] of Object.entries(statsRaw.games as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const s = v as Record<string, unknown>;
      stats.games[g] = { played: r0(s.played), wins: r0(s.wins), losses: r0(s.losses), staked: r0(s.staked), won: r0(s.won), bestWin: r0(s.bestWin) };
    }
  }
  const countersRaw = (d.counters && typeof d.counters === 'object' ? d.counters : {}) as Record<string, unknown>;
  const strList = (v: unknown, max = 50): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, max) : []);
  const numMap = (v: unknown): Record<string, number> => {
    const out: Record<string, number> = {};
    if (v && typeof v === 'object') for (const [k, val] of Object.entries(v as Record<string, unknown>)) out[k] = r0(val);
    return out;
  };
  const achievements: Record<string, number> = {};
  if (d.achievements && typeof d.achievements === 'object') {
    for (const [k, v] of Object.entries(d.achievements as Record<string, unknown>)) {
      if (ACHIEVEMENTS.some((a) => a.id === k)) achievements[k] = r0(v) || now;
    }
  }
  const dailyRaw = (d.daily && typeof d.daily === 'object' ? d.daily : {}) as Record<string, unknown>;
  const safetyRaw = (d.safety && typeof d.safety === 'object' ? d.safety : {}) as Record<string, unknown>;
  const history: HistoryEntry[] = [];
  if (Array.isArray(d.history)) {
    for (const item of d.history) {
      if (!item || typeof item !== 'object') continue;
      const h = item as Record<string, unknown>;
      if (typeof h.id !== 'string') continue;
      history.push({ id: h.id, at: r0(h.at), game: typeof h.game === 'string' ? h.game : 'other', label: typeof h.label === 'string' ? h.label : 'Partie', bet: r0(h.bet), win: r0(h.win), net: Math.round(n(h.net)), detail: typeof h.detail === 'string' ? h.detail : '', source: h.source === 'online' ? 'online' : 'solo' });
      if (history.length >= HISTORY_MAX) break;
    }
  }
  const inventory = Array.from(new Set([...STARTER_ITEMS, ...strList(d.inventory, 200)])).filter((id) => id === 'emote-default' || !!shopItem(id));
  return {
    version: 1,
    name: typeof d.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 16) : 'Joueur',
    xp: r0(d.xp),
    createdAt: r0(d.createdAt) || now,
    stats,
    equipped: sanitizeEquipped(d.equipped),
    inventory,
    achievements,
    notified: strList(d.notified, 60),
    counters: {
      day: typeof countersRaw.day === 'string' ? countersRaw.day : dayKey(now),
      week: typeof countersRaw.week === 'string' ? countersRaw.week : weekKey(now),
      daily: numMap(countersRaw.daily), weekly: numMap(countersRaw.weekly),
      dailyGames: strList(countersRaw.dailyGames, 30), weeklyDays: strList(countersRaw.weeklyDays, 14),
      claimedDaily: strList(countersRaw.claimedDaily, 20), claimedWeekly: strList(countersRaw.claimedWeekly, 20),
    },
    daily: { lastDay: typeof dailyRaw.lastDay === 'string' ? dailyRaw.lastDay : null, streak: r0(dailyRaw.streak) },
    safety: { lastDay: typeof safetyRaw.lastDay === 'string' ? safetyRaw.lastDay : null },
    gamesSeen: strList(d.gamesSeen, 40),
    history,
  };
}

/** Réinitialise les compteurs quotidiens / hebdomadaires au changement de période. */
export function rollover(profile: ProfileData, now: number = Date.now()): ProfileData {
  const day = dayKey(now);
  const week = weekKey(now);
  if (profile.counters.day === day && profile.counters.week === week) return profile;
  const counters: ProfileCounters = { ...profile.counters };
  if (counters.day !== day) {
    counters.day = day;
    counters.daily = {};
    counters.dailyGames = [];
    counters.claimedDaily = [];
  }
  if (counters.week !== week) {
    counters.week = week;
    counters.weekly = {};
    counters.weeklyDays = [];
    counters.claimedWeekly = [];
  }
  return { ...profile, counters };
}

/** Contexte de succès à partir du profil et du solde courant. */
export function achievementContext(profile: ProfileData, balance: number, extraXp = 0): AchievementContext {
  const ctx: AchievementContext & {
    studRoyalFlushes?: number; studLowPairWins?: number; turfWins?: number; turfForecastWins?: number;
    cercleHandsPlayed?: number; cercleCaribbeanRoyals?: number; cercleCaribbeanQualifiedWins?: number; cercleWarBestStreak?: number;
    soireesHappyDrinks?: number; soireesJackpotHourWins?: number; soireesFlashDone?: number; soireesNightOwlPlays?: number;
  } = {
    ...profile.stats,
    gamesSeen: profile.gamesSeen,
    xp: profile.xp + extraXp,
    balance,
    dailyStreak: profile.daily.streak,
    owned: profile.inventory.length,
    careerChapters: getCareerSnapshot().chapters,
    careerReplays: getCareerSnapshot().replays,
    prestigeVisits: getCareerSnapshot().prestigeVisits,
    prestigeRounds: getCareerSnapshot().prestigeRounds,
    prestigeWagered: getCareerSnapshot().prestigeWagered,
    baccaratWins: getCareerSnapshot().baccaratWins,
    baccaratBankerWins: getCareerSnapshot().baccaratBankerWins,
    baccaratNaturals: getCareerSnapshot().baccaratNaturals,
    crapsWins: getCareerSnapshot().crapsWins,
    crapsNetWon: getCareerSnapshot().crapsNetWon,
    leagueSessions: getLeagueSnapshot().totalSessions,
    leagueNet: getLeagueSnapshot().totalNet,
    leagueBestNet: getLeagueSnapshot().bestWeekNet,
    leagueTiers: getLeagueSnapshot().tiersClaimed,
    slotsSpins: getCareerSnapshot().slotsSpins,
    slotsNetWon: getCareerSnapshot().slotsNetWon,
    wheelSpins: getCareerSnapshot().wheelSpins,
    wheelWins: getCareerSnapshot().wheelWins,
    wheelNetWon: getCareerSnapshot().wheelNetWon,
    wheelBestMultiplier: getCareerSnapshot().wheelBestMultiplier,
    casinoVisits: getCareerSnapshot().casinoVisits,
    distinctRooms: getCareerSnapshot().distinctRooms,
    cabaretShows: getCareerSnapshot().cabaretShows,
    kenoPlays: getCareerSnapshot().kenoPlays,
    kenoWins: getCareerSnapshot().kenoWins,
    kenoBestHits: getCareerSnapshot().kenoBestHits,
    sicboRolls: getCareerSnapshot().sicboRolls,
    sicboWins: getCareerSnapshot().sicboWins,
    grandTournoisPlayed: getCareerSnapshot().grandTournoisPlayed,
    grandTournoiTop5: getCareerSnapshot().grandTournoiTop5,
    grandTournoiWins: getCareerSnapshot().grandTournoiWins,
    rankUps: getCareerSnapshot().rankUps,
    playerRank: getCareerSnapshot().playerRank,
    belvedereVisits: getCareerSnapshot().belvedereVisits,
    belvedereRounds: getCareerSnapshot().belvedereRounds,
    decorationsOwned: getCareerSnapshot().decorationsOwned,
    decorationsApplied: getCareerSnapshot().decorationsApplied,
    paiGowPlays: getCareerSnapshot().paiGowPlays,
    paiGowWins: getCareerSnapshot().paiGowWins,
    cheminPlays: getCareerSnapshot().cheminPlays,
    cheminWins: getCareerSnapshot().cheminWins,
    grandSoirNights: getCareerSnapshot().grandSoirNights,
    exhibitionPlays: getCareerSnapshot().exhibitionPlays,
    roueSpins: getCareerSnapshot().roueSpins,
    roueWins: getCareerSnapshot().roueWins,
    table3dPlays: getCareerSnapshot().table3dPlays,
    soirWins: getCareerSnapshot().soirWins,
    lagoonVisits: getCareerSnapshot().lagoonVisits,
    studioVisits: getCareerSnapshot().studioVisits,
    quizPlays: getCareerSnapshot().quizPlays,
    quizWins: getCareerSnapshot().quizWins,
    quizPerfects: getCareerSnapshot().quizPerfects,
    quizBestCorrect: getCareerSnapshot().quizBestCorrect,
    quizCorrectTotal: getCareerSnapshot().quizCorrectTotal,
    switchPlays: getCareerSnapshot().switchPlays,
    switchWins: getCareerSnapshot().switchWins,
    switchHandsWon: getCareerSnapshot().switchHandsWon,
    personalJackpotWins: getCareerSnapshot().personalJackpotWins,
    personalJackpotWon: getCareerSnapshot().personalJackpotWon,
    auctionVisits: getCareerSnapshot().auctionVisits,
    auctionPlays: getCareerSnapshot().auctionPlays,
    auctionBids: getCareerSnapshot().auctionBids,
    auctionLotsWon: getCareerSnapshot().auctionLotsWon,
    auctionExclusiveWon: getCareerSnapshot().auctionExclusiveWon,
    auctionSpent: getCareerSnapshot().auctionSpent,
    royalPlays: getCareerSnapshot().royalPlays,
    royalWins: getCareerSnapshot().royalWins,
    royalPairWins: getCareerSnapshot().royalPairWins,
    cascadeSpins: getCareerSnapshot().cascadeSpins,
    cascadeWins: getCareerSnapshot().cascadeWins,
    cascadeFreeSpins: getCareerSnapshot().cascadeFreeSpins,
    cascadeBonusTriggers: getCareerSnapshot().cascadeBonusTriggers,
    liveTournamentsPlayed: getCareerSnapshot().liveTournamentsPlayed,
    liveTournamentsWon: getCareerSnapshot().liveTournamentsWon,
    liveTournamentsTop3: getCareerSnapshot().liveTournamentsTop3,
    liveTournamentHands: getCareerSnapshot().liveTournamentHands,
    liveTournamentWinnings: getCareerSnapshot().liveTournamentWinnings,
    eventBonusesClaimed: getCareerSnapshot().eventBonusesClaimed,
    eventExclusivesClaimed: getCareerSnapshot().eventExclusivesClaimed,
    studRoyalFlushes: getCareerSnapshot().studRoyalFlushes,
    studLowPairWins: getCareerSnapshot().studLowPairWins,
    turfWins: getCareerSnapshot().turfWins,
    turfForecastWins: getCareerSnapshot().turfForecastWins,
    cercleHandsPlayed: getCareerSnapshot().cercleHandsPlayed,
    cercleCaribbeanRoyals: getCareerSnapshot().cercleCaribbeanRoyals,
    cercleCaribbeanQualifiedWins: getCareerSnapshot().cercleCaribbeanQualifiedWins,
    cercleWarBestStreak: getCareerSnapshot().cercleWarBestStreak,
    soireesHappyDrinks: getCareerSnapshot().soireesHappyDrinks,
    soireesJackpotHourWins: getCareerSnapshot().soireesJackpotHourWins,
    soireesFlashDone: getCareerSnapshot().soireesFlashDone,
    soireesNightOwlPlays: getCareerSnapshot().soireesNightOwlPlays,
  };
  return ctx;
}

export interface AchievementCheck {
  unlocked: AchievementDef[];
  xpGained: number;
  reward: number;
}

/** Vérifie les succès ; renvoie le profil mis à jour et les nouveaux succès (avec XP et RC). */
export function checkAchievements(profile: ProfileData, balance: number, now: number = Date.now(), extraXp = 0): { profile: ProfileData; check: AchievementCheck } {
  const ctx = achievementContext(profile, balance, extraXp);
  const unlocked: AchievementDef[] = [];
  let xpGained = 0;
  let reward = 0;
  const achievements = { ...profile.achievements };
  for (const def of ACHIEVEMENTS) {
    if (achievements[def.id]) continue;
    const { value, target } = def.progress(ctx);
    if (value >= target) {
      achievements[def.id] = now;
      unlocked.push(def);
      xpGained += def.xp;
      reward += def.reward ?? 0;
    }
  }
  if (unlocked.length === 0) return { profile, check: { unlocked, xpGained: 0, reward: 0 } };
  return { profile: { ...profile, achievements, xp: profile.xp + xpGained }, check: { unlocked, xpGained, reward } };
}

/** Enregistre une partie terminée : statistiques, XP, succès, missions, historique. */
export function applyGame(profileIn: ProfileData, input: GameInput, now: number = input.at ?? Date.now()): GameResult {
  let profile = rollover(profileIn, now);
  const game: GameKey | string = normalizeGame(input.game);
  const bet = r0(input.bet);
  const win = r0(input.win);
  const net = win - bet;
  const won = net > 0;
  const lost = net < 0;
  const levelBefore = levelFromXp(profile.xp);
  const stats: ProfileStats = { ...profile.stats, games: { ...profile.stats.games } };
  const gs = stats.games[game] ?? { played: 0, wins: 0, losses: 0, staked: 0, won: 0, bestWin: 0 };
  stats.played += 1;
  stats.staked += bet;
  stats.won += win;
  stats.lost += Math.max(0, -net);
  stats.bestWin = Math.max(stats.bestWin, win);
  if (won) { stats.wins += 1; stats.streak += 1; stats.bestStreak = Math.max(stats.bestStreak, stats.streak); }
  else if (lost) { stats.losses += 1; stats.streak = 0; }
  if (input.jackpot) stats.jackpots += 1;
  if (input.source === 'online' && won) stats.onlineWins += 1;
  if (input.sngWin) stats.sngWins += 1;
  stats.games[game] = {
    played: gs.played + 1, wins: gs.wins + (won ? 1 : 0), losses: gs.losses + (lost ? 1 : 0),
    staked: gs.staked + bet, won: gs.won + win, bestWin: Math.max(gs.bestWin, win),
  };
  const gamesSeen = profile.gamesSeen.includes(game) ? profile.gamesSeen : [...profile.gamesSeen, game];
  const xpGained = xpForGame(bet, net);
  const counters: ProfileCounters = {
    ...profile.counters,
    daily: { ...profile.counters.daily },
    weekly: { ...profile.counters.weekly },
    dailyGames: [...profile.counters.dailyGames],
    weeklyDays: [...profile.counters.weeklyDays],
  };
  const bump = (map: Record<string, number>, metric: string, amount: number) => { map[metric] = Math.max(0, (map[metric] ?? 0) + amount); };
  const netWin = Math.max(0, net);
  for (const map of [counters.daily, counters.weekly]) {
    bump(map, 'games', 1);
    if (won) bump(map, 'wins', 1);
    if (netWin > 0) bump(map, 'netWin', netWin);
    bump(map, 'staked', bet);
    if (game === 'slots') bump(map, 'slotsSpins', 1);
    if (game === 'astral-cascade' || game === 'astral-bonus') bump(map, 'astralPlays', 1);
    if (game === 'roue-soir') bump(map, 'grandSoirPlays', 1);
  }
  if (!counters.dailyGames.includes(game)) counters.dailyGames.push(game);
  const today = dayKey(now);
  if (!counters.weeklyDays.includes(today)) counters.weeklyDays.push(today);
  const entry: HistoryEntry = {
    id: `${now.toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`,
    at: now, game, label: input.label ?? game, bet, win, net, detail: input.detail ?? '', source: input.source ?? 'solo',
  };
  profile = {
    ...profile,
    stats,
    gamesSeen,
    counters,
    xp: profile.xp + xpGained,
    history: [entry, ...profile.history].slice(0, HISTORY_MAX),
  };
  // Succès (avec le nouveau solde estimé)
  const balanceForAch = Math.max(0, (input.balance ?? 0) + net);
  const checked = checkAchievements(profile, balanceForAch, now);
  profile = checked.profile;
  const levelAfter = levelFromXp(profile.xp);
  const completedMissions = [...DAILY_MISSIONS, ...WEEKLY_MISSIONS].filter((m) => {
    const key = m.kind === 'daily' ? 'claimedDaily' : 'claimedWeekly';
    return !profile.counters[key].includes(m.id) && missionProgress(profile, m) >= m.target;
  });
  return { profile, net, won, xpGained: xpGained + checked.check.xpGained, levelBefore, levelAfter, unlocked: checked.check.unlocked, reward: checked.check.reward, completedMissions };
}

// ------------------------------------------------------------------ MISSIONS
export function missionProgress(profile: ProfileData, def: MissionDef): number {
  const c = profile.counters;
  if (def.metric === 'distinctGames') return def.kind === 'daily' ? c.dailyGames.length : new Set(c.dailyGames).size;
  if (def.metric === 'playedDays') return c.weeklyDays.length;
  const map = def.kind === 'daily' ? c.daily : c.weekly;
  return map[def.metric] ?? 0;
}

export function missionClaimed(profile: ProfileData, def: MissionDef): boolean {
  return (def.kind === 'daily' ? profile.counters.claimedDaily : profile.counters.claimedWeekly).includes(def.id);
}

/**
 * Phase 41 — alimente les compteurs de missions quotidiennes / hebdomadaires
 * (tournoi en direct, événements) sans passer par une partie classique.
 * Renvoie les missions nouvellement terminées (à réclamer dans Missions).
 */
export function bumpMissions(
  profileIn: ProfileData,
  bumps: Partial<Record<MissionMetric, number>>,
  now: number = Date.now(),
): { profile: ProfileData; completed: MissionDef[] } {
  const profile = rollover(profileIn, now);
  const counters: ProfileCounters = {
    ...profile.counters,
    daily: { ...profile.counters.daily },
    weekly: { ...profile.counters.weekly },
  };
  for (const [metric, amount] of Object.entries(bumps)) {
    const inc = Math.max(0, Math.round(Number(amount) || 0));
    if (inc <= 0) continue;
    counters.daily[metric] = Math.max(0, (counters.daily[metric] ?? 0) + inc);
    counters.weekly[metric] = Math.max(0, (counters.weekly[metric] ?? 0) + inc);
  }
  const next: ProfileData = { ...profile, counters };
  const completed = [...DAILY_MISSIONS, ...WEEKLY_MISSIONS].filter((m) => {
    const key = m.kind === 'daily' ? 'claimedDaily' : 'claimedWeekly';
    return !next.counters[key].includes(m.id) && missionProgress(next, m) >= m.target;
  });
  return { profile: next, completed };
}

export function claimMission(profileIn: ProfileData, id: string, now: number = Date.now()): { ok: boolean; error?: string; profile: ProfileData; reward: number; xp: number } {
  const def = missionDef(id);
  if (!def) return { ok: false, error: 'Mission inconnue.', profile: profileIn, reward: 0, xp: 0 };
  const profile = rollover(profileIn, now);
  if (missionClaimed(profile, def)) return { ok: false, error: 'Mission déjà réclamée.', profile, reward: 0, xp: 0 };
  if (missionProgress(profile, def) < def.target) return { ok: false, error: 'Mission pas encore terminée.', profile, reward: 0, xp: 0 };
  const counters: ProfileCounters = { ...profile.counters };
  if (def.kind === 'daily') counters.claimedDaily = [...counters.claimedDaily, def.id];
  else counters.claimedWeekly = [...counters.claimedWeekly, def.id];
  let next: ProfileData = { ...profile, counters, xp: profile.xp + def.xp, stats: { ...profile.stats, missionsClaimed: profile.stats.missionsClaimed + 1 } };
  const checked = checkAchievements(next, 0, now);
  next = checked.profile;
  return { ok: true, profile: next, reward: def.reward + checked.check.reward, xp: def.xp + checked.check.xpGained };
}

// ------------------------------------------------------------------ RÉCOMPENSE QUOTIDIENNE / FILET
export function dailyState(profile: ProfileData, now: number = Date.now()): { today: string; claimedToday: boolean; nextDay: number; rc: number; xp: number; streakIfClaimed: number } {
  const today = dayKey(now);
  const claimedToday = profile.daily.lastDay === today;
  const continuing = profile.daily.lastDay !== null && isNextDay(profile.daily.lastDay, today);
  const streakIfClaimed = claimedToday ? profile.daily.streak : continuing ? profile.daily.streak + 1 : 1;
  const reward = dailyRewardForStreak(streakIfClaimed);
  return { today, claimedToday, nextDay: reward.day, rc: reward.rc, xp: reward.xp, streakIfClaimed };
}

export function claimDaily(profileIn: ProfileData, now: number = Date.now()): { ok: boolean; error?: string; profile: ProfileData; rc: number; xp: number; day: number; streak: number; unlocked: AchievementDef[]; bonusReward: number } {
  const profile = rollover(profileIn, now);
  const st = dailyState(profile, now);
  if (st.claimedToday) return { ok: false, error: 'Récompense quotidienne déjà réclamée aujourd’hui.', profile, rc: 0, xp: 0, day: st.nextDay, streak: profile.daily.streak, unlocked: [], bonusReward: 0 };
  const streak = st.streakIfClaimed;
  const reward = dailyRewardForStreak(streak);
  let next: ProfileData = { ...profile, daily: { lastDay: st.today, streak }, xp: profile.xp + reward.xp };
  const checked = checkAchievements(next, 0, now);
  next = checked.profile;
  return { ok: true, profile: next, rc: reward.rc, xp: reward.xp, day: reward.day, streak, unlocked: checked.check.unlocked, bonusReward: checked.check.reward };
}

export function safetyNetState(profile: ProfileData, balance: number, now: number = Date.now()): { available: boolean; claimedToday: boolean } {
  const today = dayKey(now);
  const claimedToday = profile.safety.lastDay === today;
  return { available: !claimedToday && balance < SAFETY_NET_THRESHOLD, claimedToday };
}

export function claimSafetyNet(profileIn: ProfileData, balance: number, now: number = Date.now()): { ok: boolean; error?: string; profile: ProfileData; rc: number } {
  const st = safetyNetState(profileIn, balance, now);
  if (st.claimedToday) return { ok: false, error: 'Filet de sécurité déjà utilisé aujourd’hui.', profile: profileIn, rc: 0 };
  if (!st.available) return { ok: false, error: 'Le filet de sécurité est réservé aux soldes inférieurs à 100 RC.', profile: profileIn, rc: 0 };
  const profile: ProfileData = { ...profileIn, safety: { lastDay: dayKey(now) } };
  return { ok: true, profile, rc: SAFETY_NET_CREDIT };
}

// ------------------------------------------------------------------ BOUTIQUE
export function ownsItem(profile: ProfileData, itemId: string): boolean {
  if (itemId === 'emote-default') return true;
  return profile.inventory.includes(itemId);
}

/** Titres gagnés par niveau ou succès : utilisables sans achat. */
export function titleUnlocked(profile: ProfileData, titleId: string, effectiveLevel?: number): boolean {
  const level = effectiveLevel ?? levelFromXp(profile.xp);
  return titlesUnlockedBy(level, profile.achievements).includes(titleId);
}

export function buyItem(profile: ProfileData, itemId: string, balance: number): { ok: boolean; error?: string; profile: ProfileData; price: number; item?: ShopItem } {
  const item = shopItem(itemId);
  if (!item) return { ok: false, error: 'Objet introuvable.', profile, price: 0 };
  if (item.category === 'title' && TITLES.find((t) => t.id === item.value)?.unlock) return { ok: false, error: 'Ce titre se débloque par niveau ou succès.', profile, price: 0 };
  if (item.seasonOnly) return { ok: false, error: 'Objet exclusif à la Saison 2 (récompense de palier).', profile, price: 0 };
  if (item.eventOnly) return { ok: false, error: 'Titre exclusif d’un événement saisonnier : réclamez son objectif pendant l’événement.', profile, price: 0 };
  if (ownsItem(profile, itemId)) return { ok: false, error: 'Objet déjà possédé.', profile, price: 0 };
  if (balance < item.price) return { ok: false, error: 'Solde insuffisant.', profile, price: item.price };
  const next: ProfileData = { ...profile, inventory: [...profile.inventory, itemId], stats: { ...profile.stats, purchases: profile.stats.purchases + 1 } };
  return { ok: true, profile: next, price: item.price, item };
}

const CATEGORY_SLOT: Record<string, keyof Equipped> = {
  avatar: 'avatar', color: 'color', frame: 'frame', title: 'title', emote: 'emote', victory: 'victory', table: 'table',
};

export function equipItem(profile: ProfileData, itemId: string, balance = 0, now: number = Date.now()): { ok: boolean; error?: string; profile: ProfileData; item?: ShopItem } {
  if (itemId === 'emote-default') {
    return { ok: true, profile: { ...profile, equipped: { ...profile.equipped, emote: '' } } };
  }
  const item = shopItem(itemId);
  if (!item) return { ok: false, error: 'Objet introuvable.', profile };
  const slot = CATEGORY_SLOT[item.category];
  if (!slot) return { ok: false, error: 'Objet non équipable.', profile };
  const allowed = ownsItem(profile, itemId) || (item.category === 'title' && titleUnlocked(profile, item.id));
  if (!allowed) return { ok: false, error: 'Achetez cet objet avant de l’équiper.', profile };
  const equipped: Equipped = { ...profile.equipped, [slot]: item.value };
  let next: ProfileData = { ...profile, equipped };
  if (item.category === 'title' && item.value) {
    const checked = checkAchievements(next, balance, now);
    next = checked.profile;
  }
  return { ok: true, profile: next, item };
}

/** Retire un objet possédé (non équipable sinon) — utile pour tests et migration. */
export function equippedItemId(equipped: Equipped, category: string): string {
  const slot = CATEGORY_SLOT[category];
  if (!slot) return '';
  const value = equipped[slot];
  const match = SHOP_ITEMS.find((i) => i.category === category && i.value === value && (category !== 'title' || i.id === value));
  return match?.id ?? (category === 'emote' && !value ? 'emote-default' : '');
}
