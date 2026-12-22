import { create } from 'zustand';
import { bank, isDemoActive } from '../../economy/bank';
import { browserStorage, type StorageLike } from '../../economy/walletPersistence';
import { levelFromXp } from '../../progression/catalog';
import { useProfile } from '../../progression/profileStore';
import { useLoyaltyStore } from '../phase19/loyaltyStore';
import { levelProgressFromWagered } from '../phase19/loyalty';
import {
  CAREER_CHAPTERS,
  CAREER_STAFF,
  careerChapterIndex,
  careerProgress,
  emptyCareerMetrics,
  playerCareerLevel,
  type CareerChapterDef,
  type CareerMetrics,
} from './career';
import { setCareerSnapshot } from './careerSnapshot';
import { getLeagueSnapshot } from '../phase21/leagueSnapshot';
import { isGrandSoir } from '../phase29/grandSoir';

export const CAREER_STORAGE_KEY = 'royale-casino:v2:career';

export interface CareerPersisted {
  metrics: CareerMetrics;
  completed: string[];
  activeIndex: number;
  baseline: CareerMetrics;
  replayId: string | null;
  replayBaseline: CareerMetrics | null;
  replayDone: boolean;
  replays: number;
}

export interface CareerState extends CareerPersisted {
  /** Enregistre une manche de table (réelle ou démo). */
  recordTableRound: (round: {
    kind: string;
    tableId: string;
    net: number;
    staked: number;
    /** Baccara : mise gagée sur la Banque et main gagnante avec un naturel. */
    bankerBetWon?: boolean;
    naturalWin?: boolean;
  }) => void;
  /** Clôture la session de roulette en cours (le meilleur gain de session reste acquis). */
  resetRouletteSession: () => void;
  recordSlots: (info: { win: number; bet: number; jackpot: boolean }) => void;
  /** Phase 24 — tour de la Roue de la Fortune (hors mode démo local). */
  recordFortuneWheel: (info: { bet: number; returned: number; multiplier: number }) => void;
  /** Phase 25 — Cabaret, Keno et Sic Bo. */
  recordCabaretShow: () => void;
  recordKeno: (info: { hits: number; net: number }) => void;
  recordSicbo: (info: { net: number }) => void;
  /** Phase 26 — Grand Tournoi, rang, Belvédère et décorations. */
  recordGrandTournoi: (info: { rank: number; game: string }) => void;
  recordRank: (rank: number, promotions: number) => void;
  recordBelvedereRound: () => void;
  /** Phase 29 — Pai Gow, Chemin de fer, Grand Soir, exhibition et Lagon. */
  recordPaiGow: (info: { net: number }) => void;
  recordChemin: (info: { net: number }) => void;
  /** Phase 30 — Roue du Grand Soir, table 3D utilisée. */
  recordRoue: (info: { net: number }) => void;
  recordTable3d: () => void;
  recordGrandSoir: () => void;
  recordExhibition: () => void;
  recordDecorations: (info: { owned: number; applied: number }) => void;
  /** Phase 34 — Grand Quiz, Blackjack Switch et jackpot personnel. */
  recordQuiz: (info: { correct: number; total: number; perfect: boolean; won: boolean; stake: number }) => void;
  recordSwitch: (info: { won: boolean; handsWon: number }) => void;
  recordPersonalJackpot: (amount: number) => void;
  /** Phase 35 — Les Enchères, Baccarat Royal et Cascades. */
  recordAuction: (info: { bids: number; won: boolean; price: number; exclusive: boolean; completed: boolean }) => void;
  recordBaccaratRoyal: (info: { won: boolean; pairWon: boolean }) => void;
  recordCascade: (info: { bet: number; win: number; freeSpins: number; bonusTriggered: boolean }) => void;
  /** Phase 41 — Tournoi Royal en direct et événements saisonniers. */
  recordLiveHand: () => void;
  recordLiveTournament: (info: { rank: number; prize: number }) => void;
  recordEventBonus: (rc: number) => void;
  recordEventExclusive: () => void;
  /** Phase 42 — Trente & Quarante et reprise de partie après rechargement. */
  recordTrenteRound: (round: { net: number; staked: number }) => void;
  recordResumedSession: () => void;
  /** Phase 24 — fréquentation du casino (salles et couloir). */
  recordVisit: (room: string) => void;
  recordAstral: () => void;
  recordTournament: (rank: number, entryFee: number) => void;
  recordHoldemWin: () => void;
  recordVideoPoker: (won: boolean) => void;
  /** Signale une visite en Salle Prestige. */
  enterPrestige: () => void;
  /** Met à jour le niveau « casino » (profil / fidélité) et évalue le chapitre en cours. */
  setLevel: (level: number) => void;
  /** Rejoue un chapitre déjà terminé (sans nouvelle récompense). */
  replayChapter: (id: string) => boolean;
  stopReplay: () => void;
  /** Force l'évaluation du chapitre en cours (après une montée de niveau par exemple). */
  refresh: () => void;
  resetCareer: () => void;
}

function cloneMetrics(m: CareerMetrics): CareerMetrics {
  return { ...m, gameKeys: [...m.gameKeys], visitedRooms: [...m.visitedRooms] };
}

export function defaultCareer(): CareerPersisted {
  const metrics = emptyCareerMetrics();
  return {
    metrics,
    completed: [],
    activeIndex: 0,
    baseline: cloneMetrics(metrics),
    replayId: null,
    replayBaseline: null,
    replayDone: false,
    replays: 0,
  };
}

const int = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export function sanitizeMetrics(raw: unknown): CareerMetrics {
  const base = emptyCareerMetrics();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const keys = Array.isArray(d.gameKeys) ? d.gameKeys.filter((k): k is string => typeof k === 'string').slice(0, 40) : [];
  const rooms = Array.isArray(d.visitedRooms) ? d.visitedRooms.filter((k): k is string => typeof k === 'string').slice(0, 40) : [];
  return {
    level: Math.max(1, int(d.level) || 1),
    blackjackNetWon: int(d.blackjackNetWon),
    rouletteSessionNet: 0,
    bestRouletteSessionProfit: int(d.bestRouletteSessionProfit),
    rouletteRounds: int(d.rouletteRounds),
    rouletteWinningSessions: int(d.rouletteWinningSessions),
    tournamentTop3: int(d.tournamentTop3),
    tournamentsPlayed: int(d.tournamentsPlayed),
    astralPlays: int(d.astralPlays),
    jackpotsWon: int(d.jackpotsWon),
    holdemWins: int(d.holdemWins),
    videoPokerWins: int(d.videoPokerWins),
    prestigeRounds: int(d.prestigeRounds),
    prestigeWagered: int(d.prestigeWagered),
    prestigeVisits: int(d.prestigeVisits),
    gamesPlayed: int(d.gamesPlayed),
    distinctGames: keys.length,
    gameKeys: keys,
    baccaratRounds: int(d.baccaratRounds),
    baccaratWins: int(d.baccaratWins),
    baccaratNetWon: int(d.baccaratNetWon),
    baccaratBankerWins: int(d.baccaratBankerWins),
    baccaratNaturals: int(d.baccaratNaturals),
    crapsRolls: int(d.crapsRolls),
    crapsWins: int(d.crapsWins),
    crapsNetWon: int(d.crapsNetWon),
    leagueSessions: int(d.leagueSessions),
    leagueNet: int(d.leagueNet),
    leagueTiers: int(d.leagueTiers),
    slotsSpins: int(d.slotsSpins),
    slotsNetWon: int(d.slotsNetWon),
    wheelSpins: int(d.wheelSpins),
    wheelWins: int(d.wheelWins),
    wheelNetWon: int(d.wheelNetWon),
    wheelBestMultiplier: typeof d.wheelBestMultiplier === 'number' && Number.isFinite(d.wheelBestMultiplier) && d.wheelBestMultiplier > 0 ? d.wheelBestMultiplier : 0,
    casinoVisits: int(d.casinoVisits),
    visitedRooms: rooms,
    distinctRooms: rooms.length,
    cabaretVisits: int(d.cabaretVisits),
    cabaretShows: int(d.cabaretShows),
    kenoPlays: int(d.kenoPlays),
    kenoWins: int(d.kenoWins),
    kenoBestHits: int(d.kenoBestHits),
    sicboRolls: int(d.sicboRolls),
    sicboWins: int(d.sicboWins),
    grandTournoisPlayed: int(d.grandTournoisPlayed),
    grandTournoiTop5: int(d.grandTournoiTop5),
    grandTournoiWins: int(d.grandTournoiWins),
    rankUps: int(d.rankUps),
    playerRank: Math.max(1, int(d.playerRank) || 1),
    belvedereVisits: int(d.belvedereVisits),
    belvedereRounds: int(d.belvedereRounds),
    decorationsOwned: int(d.decorationsOwned),
    decorationsApplied: int(d.decorationsApplied),
    paiGowPlays: int(d.paiGowPlays),
    paiGowWins: int(d.paiGowWins),
    cheminPlays: int(d.cheminPlays),
    cheminWins: int(d.cheminWins),
    grandSoirNights: int(d.grandSoirNights),
    exhibitionPlays: int(d.exhibitionPlays),
    lagoonVisits: int(d.lagoonVisits),
    roueSpins: int(d.roueSpins),
    roueWins: int(d.roueWins),
    table3dPlays: int(d.table3dPlays),
    soirWins: int(d.soirWins),
    studioVisits: int(d.studioVisits),
    quizPlays: int(d.quizPlays),
    quizWins: int(d.quizWins),
    quizPerfects: int(d.quizPerfects),
    quizBestCorrect: Math.min(10, int(d.quizBestCorrect)),
    quizCorrectTotal: int(d.quizCorrectTotal),
    switchPlays: int(d.switchPlays),
    switchWins: int(d.switchWins),
    switchHandsWon: int(d.switchHandsWon),
    personalJackpotWins: int(d.personalJackpotWins),
    personalJackpotWon: int(d.personalJackpotWon),
    auctionVisits: int(d.auctionVisits),
    auctionPlays: int(d.auctionPlays),
    auctionBids: int(d.auctionBids),
    auctionLotsWon: int(d.auctionLotsWon),
    auctionExclusiveWon: int(d.auctionExclusiveWon),
    auctionSpent: int(d.auctionSpent),
    royalPlays: int(d.royalPlays),
    royalWins: int(d.royalWins),
    royalPairWins: int(d.royalPairWins),
    cascadeSpins: int(d.cascadeSpins),
    cascadeWins: int(d.cascadeWins),
    cascadeFreeSpins: int(d.cascadeFreeSpins),
    cascadeBonusTriggers: int(d.cascadeBonusTriggers),
    liveTournamentsPlayed: int(d.liveTournamentsPlayed),
    liveTournamentsWon: int(d.liveTournamentsWon),
    liveTournamentsTop3: int(d.liveTournamentsTop3),
    liveTournamentHands: int(d.liveTournamentHands),
    liveTournamentWinnings: int(d.liveTournamentWinnings),
    eventBonusesClaimed: int(d.eventBonusesClaimed),
    eventExclusivesClaimed: int(d.eventExclusivesClaimed),
    eventBonusRc: int(d.eventBonusRc),
    trentePlays: int(d.trentePlays),
    trenteWins: int(d.trenteWins),
    trenteNetWon: int(d.trenteNetWon),
    resumedSessions: int(d.resumedSessions),
  };
}

export function sanitizeCareer(raw: unknown): CareerPersisted {
  const base = defaultCareer();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const known = new Set(CAREER_CHAPTERS.map((c) => c.id));
  const completed = Array.isArray(d.completed) ? Array.from(new Set(d.completed.filter((x): x is string => typeof x === 'string' && known.has(x)))) : [];
  const metrics = sanitizeMetrics(d.metrics);
  const firstOpen = CAREER_CHAPTERS.findIndex((c) => !completed.includes(c.id));
  const activeIndex = firstOpen === -1 ? -1 : firstOpen;
  const replayId = typeof d.replayId === 'string' && completed.includes(d.replayId) && known.has(d.replayId) ? d.replayId : null;
  const baseline = d.baseline && typeof d.baseline === 'object' ? sanitizeMetrics(d.baseline) : cloneMetrics(metrics);
  const replayBaseline = replayId && d.replayBaseline && typeof d.replayBaseline === 'object' ? sanitizeMetrics(d.replayBaseline) : null;
  return {
    metrics,
    completed,
    activeIndex,
    baseline: firstOpen === 0 ? cloneMetrics(metrics) : baseline,
    replayId,
    replayBaseline,
    replayDone: replayId ? d.replayDone === true : false,
    replays: int(d.replays),
  };
}

export function loadCareer(storage: StorageLike | null): CareerPersisted {
  try {
    const raw = storage?.getItem(CAREER_STORAGE_KEY);
    return raw ? sanitizeCareer(JSON.parse(raw)) : defaultCareer();
  } catch {
    return defaultCareer();
  }
}

function persist(storage: StorageLike | null, s: CareerPersisted): void {
  try {
    storage?.setItem(CAREER_STORAGE_KEY, JSON.stringify({
      metrics: s.metrics, completed: s.completed, activeIndex: s.activeIndex, baseline: s.baseline,
      replayId: s.replayId, replayBaseline: s.replayBaseline, replayDone: s.replayDone, replays: s.replays,
    }));
  } catch {
    /* stockage indisponible */
  }
}

function activeProfileData() {
  const p = useProfile.getState();
  return isDemoActive() ? p.demoProfile : p.profile;
}

export function currentCareerLevel(): number {
  const wagered = useLoyaltyStore.getState().wagered;
  const profile = activeProfileData();
  const staked = Math.max(profile.stats.staked, wagered);
  return playerCareerLevel(levelProgressFromWagered(staked).level, levelFromXp(profile.xp));
}

function syncSnapshot(s: CareerPersisted): void {
  setCareerSnapshot({
    chapters: s.completed.length,
    replays: s.replays,
    prestigeVisits: s.metrics.prestigeVisits,
    prestigeRounds: s.metrics.prestigeRounds,
    prestigeWagered: s.metrics.prestigeWagered,
    astralPlays: s.metrics.astralPlays,
    jackpotsWon: s.metrics.jackpotsWon,
    baccaratWins: s.metrics.baccaratWins,
    baccaratBankerWins: s.metrics.baccaratBankerWins,
    baccaratNaturals: s.metrics.baccaratNaturals,
    crapsWins: s.metrics.crapsWins,
    crapsNetWon: s.metrics.crapsNetWon,
    slotsSpins: s.metrics.slotsSpins,
    slotsNetWon: s.metrics.slotsNetWon,
    wheelSpins: s.metrics.wheelSpins,
    wheelWins: s.metrics.wheelWins,
    wheelNetWon: s.metrics.wheelNetWon,
    wheelBestMultiplier: s.metrics.wheelBestMultiplier,
    casinoVisits: s.metrics.casinoVisits,
    distinctRooms: s.metrics.visitedRooms.length,
    cabaretShows: s.metrics.cabaretShows,
    kenoPlays: s.metrics.kenoPlays,
    kenoWins: s.metrics.kenoWins,
    kenoBestHits: s.metrics.kenoBestHits,
    sicboRolls: s.metrics.sicboRolls,
    sicboWins: s.metrics.sicboWins,
    grandTournoisPlayed: s.metrics.grandTournoisPlayed,
    grandTournoiTop5: s.metrics.grandTournoiTop5,
    grandTournoiWins: s.metrics.grandTournoiWins,
    rankUps: s.metrics.rankUps,
    playerRank: s.metrics.playerRank,
    belvedereVisits: s.metrics.belvedereVisits,
    belvedereRounds: s.metrics.belvedereRounds,
    decorationsOwned: s.metrics.decorationsOwned,
    decorationsApplied: s.metrics.decorationsApplied,
    paiGowPlays: s.metrics.paiGowPlays,
    paiGowWins: s.metrics.paiGowWins,
    cheminPlays: s.metrics.cheminPlays,
    cheminWins: s.metrics.cheminWins,
    grandSoirNights: s.metrics.grandSoirNights,
    exhibitionPlays: s.metrics.exhibitionPlays,
    lagoonVisits: s.metrics.lagoonVisits,
    roueSpins: s.metrics.roueSpins,
    roueWins: s.metrics.roueWins,
    table3dPlays: s.metrics.table3dPlays,
    soirWins: s.metrics.soirWins,
    studioVisits: s.metrics.studioVisits,
    quizPlays: s.metrics.quizPlays,
    quizWins: s.metrics.quizWins,
    quizPerfects: s.metrics.quizPerfects,
    quizBestCorrect: s.metrics.quizBestCorrect,
    quizCorrectTotal: s.metrics.quizCorrectTotal,
    switchPlays: s.metrics.switchPlays,
    switchWins: s.metrics.switchWins,
    switchHandsWon: s.metrics.switchHandsWon,
    personalJackpotWins: s.metrics.personalJackpotWins,
    personalJackpotWon: s.metrics.personalJackpotWon,
    auctionVisits: s.metrics.auctionVisits,
    auctionPlays: s.metrics.auctionPlays,
    auctionBids: s.metrics.auctionBids,
    auctionLotsWon: s.metrics.auctionLotsWon,
    auctionExclusiveWon: s.metrics.auctionExclusiveWon,
    auctionSpent: s.metrics.auctionSpent,
    royalPlays: s.metrics.royalPlays,
    royalWins: s.metrics.royalWins,
    royalPairWins: s.metrics.royalPairWins,
    cascadeSpins: s.metrics.cascadeSpins,
    cascadeWins: s.metrics.cascadeWins,
    cascadeFreeSpins: s.metrics.cascadeFreeSpins,
    cascadeBonusTriggers: s.metrics.cascadeBonusTriggers,
    liveTournamentsPlayed: s.metrics.liveTournamentsPlayed,
    liveTournamentsWon: s.metrics.liveTournamentsWon,
    liveTournamentsTop3: s.metrics.liveTournamentsTop3,
    liveTournamentHands: s.metrics.liveTournamentHands,
    liveTournamentWinnings: s.metrics.liveTournamentWinnings,
    eventBonusesClaimed: s.metrics.eventBonusesClaimed,
    eventExclusivesClaimed: s.metrics.eventExclusivesClaimed,
    trentePlays: s.metrics.trentePlays,
    trenteWins: s.metrics.trenteWins,
    trenteNetWon: s.metrics.trenteNetWon,
    resumedSessions: s.metrics.resumedSessions,
  });
}

function addGameKey(metrics: CareerMetrics, key: string): void {
  if (!metrics.gameKeys.includes(key)) metrics.gameKeys = [...metrics.gameKeys, key];
  metrics.distinctGames = metrics.gameKeys.length;
}

interface CompletionEffect {
  kind: 'chapter' | 'replay';
  chapter: CareerChapterDef;
}

interface Resolved {
  state: CareerPersisted;
  effect: CompletionEffect | null;
}

/** Évalue le chapitre en cours (ou le chapitre rejoué) par rapport à sa ligne de départ. */
function resolveProgression(s: CareerPersisted): Resolved {
  if (s.replayId) {
    const def = CAREER_CHAPTERS.find((c) => c.id === s.replayId);
    if (!def || s.replayDone) return { state: s, effect: null };
    const progress = careerProgress(def, s.metrics, s.replayBaseline, true);
    if (!progress.done) return { state: s, effect: null };
    return {
      state: { ...s, replayDone: true, replays: s.replays + 1 },
      effect: { kind: 'replay', chapter: def },
    };
  }
  if (s.activeIndex < 0 || s.activeIndex >= CAREER_CHAPTERS.length) return { state: s, effect: null };
  const def = CAREER_CHAPTERS[s.activeIndex];
  if (!def || s.completed.includes(def.id)) return { state: s, effect: null };
  const progress = careerProgress(def, s.metrics, s.baseline, true);
  if (!progress.done) return { state: s, effect: null };
  const completed = [...s.completed, def.id];
  const nextIndex = CAREER_CHAPTERS.findIndex((c) => !completed.includes(c.id));
  return {
    state: {
      ...s,
      completed,
      activeIndex: nextIndex,
      baseline: nextIndex === -1 ? s.baseline : cloneMetrics(s.metrics),
    },
    effect: { kind: 'chapter', chapter: def },
  };
}

const storage = browserStorage();
const initial = loadCareer(storage);
// Aligne le niveau courant dès le chargement.
initial.metrics.level = Math.max(initial.metrics.level, currentCareerLevel());
syncSnapshot(initial);

export const useCareerStore = create<CareerState>((set, get) => {
  const applyEffect = (effect: CompletionEffect): void => {
    const profile = useProfile.getState();
    const def = effect.chapter;
    if (effect.kind === 'replay') {
      profile.pushToast({ kind: 'info', icon: '🔁', text: `Chapitre rejoué : ${def.titleFr} — objectif réussi une nouvelle fois !` });
      return;
    }
    const staff = CAREER_STAFF[def.speaker];
    if (def.reward.rc > 0) bank().creditChips(def.reward.rc, `Carrière — ${def.titleFr}`, 'reward');
    if (def.reward.itemId) profile.grantItem(def.reward.itemId);
    const extra = def.reward.itemId ? ' + cosmétique' : '';
    profile.pushToast({
      kind: 'mission',
      icon: '🎬',
      text: `${staff.fr} : chapitre ${def.number} terminé — ${def.titleFr} (+${def.reward.rc} RC${extra})`,
    });
  };

  /** Enregistre un nouvel état, évalue les objectifs, persiste et déclenche les récompenses. */
  const commit = (mutate: (draft: CareerPersisted) => CareerPersisted): void => {
    const before = get();
    const draft: CareerPersisted = {
      metrics: cloneMetrics(before.metrics),
      completed: [...before.completed],
      activeIndex: before.activeIndex,
      baseline: cloneMetrics(before.baseline),
      replayId: before.replayId,
      replayBaseline: before.replayBaseline ? cloneMetrics(before.replayBaseline) : null,
      replayDone: before.replayDone,
      replays: before.replays,
    };
    // Phase 21 — la Ligue hebdomadaire alimente les objectifs de carrière correspondants.
    const league = getLeagueSnapshot();
    draft.metrics.leagueSessions = Math.max(draft.metrics.leagueSessions, league.totalSessions);
    draft.metrics.leagueNet = Math.max(draft.metrics.leagueNet, league.totalNet);
    draft.metrics.leagueTiers = Math.max(draft.metrics.leagueTiers, league.tiersClaimed);
    const mutated = mutate(draft);
    const resolved = resolveProgression(mutated);
    set(resolved.state as Partial<CareerState>);
    persist(storage, resolved.state);
    syncSnapshot(resolved.state);
    if (resolved.effect) {
      applyEffect(resolved.effect);
      useProfile.getState().refreshAchievements();
    }
  };

  return {
    ...initial,

    recordTableRound: ({ kind, tableId, net, staked, bankerBetWon, naturalWin }) => {
      commit((s) => {
        const m = s.metrics;
        const prestige = tableId.startsWith('prestige-');
        m.gamesPlayed += 1;
        addGameKey(m, kind);
        if (prestige) {
          m.prestigeRounds += 1;
          m.prestigeWagered += Math.max(0, Math.round(staked));
        }
        if (tableId.startsWith('belvedere-')) m.belvedereRounds += 1;
        if (kind === 'blackjack' && net > 0) m.blackjackNetWon += Math.round(net);
        if (kind === 'roulette' && !prestige) {
          m.rouletteRounds += 1;
          m.rouletteSessionNet = Math.max(0, m.rouletteSessionNet + Math.round(net));
          m.bestRouletteSessionProfit = Math.max(m.bestRouletteSessionProfit, m.rouletteSessionNet);
        }
        if (kind === 'poker' && net > 0) m.holdemWins += 1;
        // Phase 21 — baccara et craps.
        if (kind === 'baccarat') {
          m.baccaratRounds += 1;
          if (net > 0) {
            m.baccaratWins += 1;
            m.baccaratNetWon += Math.round(net);
            if (bankerBetWon) m.baccaratBankerWins += 1;
            if (naturalWin) m.baccaratNaturals += 1;
          }
        }
        if (kind === 'craps') {
          m.crapsRolls += 1;
          if (net > 0) {
            m.crapsWins += 1;
            m.crapsNetWon += Math.round(net);
          }
        }
        return s;
      });
    },

    resetRouletteSession: () => {
      if (get().metrics.rouletteSessionNet <= 0) return;
      commit((s) => {
        if (s.metrics.rouletteSessionNet >= 100) s.metrics.rouletteWinningSessions += 1;
        s.metrics.rouletteSessionNet = 0;
        return s;
      });
    },

    recordSlots: ({ win, bet, jackpot }) => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        addGameKey(s.metrics, 'slots');
        s.metrics.slotsSpins += 1;
        const net = Math.round(win - bet);
        if (net > 0) s.metrics.slotsNetWon += net;
        if (jackpot) s.metrics.jackpotsWon += 1;
        return s;
      });
    },

    recordFortuneWheel: ({ bet, returned, multiplier }) => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        addGameKey(s.metrics, 'fortune-wheel');
        s.metrics.wheelSpins += 1;
        const net = Math.round(returned - bet);
        if (net > 0) {
          s.metrics.wheelWins += 1;
          s.metrics.wheelNetWon += net;
        }
        s.metrics.wheelBestMultiplier = Math.max(s.metrics.wheelBestMultiplier, multiplier);
        return s;
      });
    },

    recordCabaretShow: () => {
      commit((s) => {
        s.metrics.cabaretShows += 1;
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordKeno: ({ hits, net }) => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        addGameKey(s.metrics, 'keno');
        s.metrics.kenoPlays += 1;
        s.metrics.kenoBestHits = Math.max(s.metrics.kenoBestHits, Math.max(0, Math.floor(hits)));
        if (net > 0) s.metrics.kenoWins += 1;
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordSicbo: ({ net }) => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        addGameKey(s.metrics, 'sicbo');
        s.metrics.sicboRolls += 1;
        if (net > 0) s.metrics.sicboWins += 1;
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordGrandTournoi: ({ rank, game }) => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        s.metrics.grandTournoisPlayed += 1;
        addGameKey(s.metrics, 'grand-tournoi');
        if (rank >= 1 && rank <= 5) s.metrics.grandTournoiTop5 += 1;
        if (rank === 1) s.metrics.grandTournoiWins += 1;
        void game;
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordRank: (rank, promotions) => {
      const nextRank = Math.max(1, Math.floor(rank));
      const prev = get().metrics;
      if (prev.playerRank === nextRank && prev.rankUps === promotions) return;
      commit((s) => {
        s.metrics.playerRank = nextRank;
        s.metrics.rankUps = Math.max(0, Math.floor(promotions));
        return s;
      });
    },

    recordBelvedereRound: () => {
      commit((s) => {
        s.metrics.belvedereRounds += 1;
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordPaiGow: ({ net }) => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        addGameKey(s.metrics, 'pai-gow');
        s.metrics.paiGowPlays += 1;
        if (net > 0) s.metrics.paiGowWins += 1;
        if (net > 0 && isGrandSoir()) s.metrics.soirWins += 1;
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordChemin: ({ net }) => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        addGameKey(s.metrics, 'chemin-de-fer');
        s.metrics.cheminPlays += 1;
        if (net > 0) s.metrics.cheminWins += 1;
        if (net > 0 && isGrandSoir()) s.metrics.soirWins += 1;
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordRoue: ({ net }) => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        addGameKey(s.metrics, 'roue-soir');
        s.metrics.roueSpins += 1;
        if (net > 0) {
          s.metrics.roueWins += 1;
          if (isGrandSoir()) s.metrics.soirWins += 1;
        }
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordTable3d: () => {
      commit((s) => {
        s.metrics.table3dPlays += 1;
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordGrandSoir: () => {
      commit((s) => {
        s.metrics.grandSoirNights += 1;
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordExhibition: () => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        s.metrics.exhibitionPlays += 1;
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordQuiz: ({ correct, total, perfect, won, stake }) => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        addGameKey(s.metrics, 'grand-quiz');
        s.metrics.quizPlays += 1;
        s.metrics.quizCorrectTotal += Math.max(0, Math.floor(correct));
        s.metrics.quizBestCorrect = Math.max(s.metrics.quizBestCorrect, Math.min(total, Math.max(0, Math.floor(correct))));
        if (correct >= Math.ceil(total / 2)) s.metrics.quizWins += 1;
        if (perfect) s.metrics.quizPerfects += 1;
        if (won && stake > 0) s.metrics.quizWins = Math.max(s.metrics.quizWins, 0);
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordSwitch: ({ won, handsWon }) => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        addGameKey(s.metrics, 'blackjack-switch');
        s.metrics.switchPlays += 1;
        s.metrics.switchHandsWon += Math.max(0, Math.floor(handsWon));
        if (won) s.metrics.switchWins += 1;
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordPersonalJackpot: (amount) => {
      commit((s) => {
        s.metrics.personalJackpotWins += 1;
        s.metrics.personalJackpotWon += Math.max(0, Math.round(amount));
        return s;
      });
      useProfile.getState().refreshAchievements();
    },


    recordAuction: ({ bids, won, price, exclusive, completed }) => {
      commit((s) => {
        if (completed) {
          s.metrics.gamesPlayed += 1;
          addGameKey(s.metrics, 'encheres');
          s.metrics.auctionPlays += 1;
        }
        s.metrics.auctionBids += Math.max(0, Math.floor(bids));
        if (won) {
          s.metrics.auctionLotsWon += 1;
          if (exclusive) s.metrics.auctionExclusiveWon += 1;
          s.metrics.auctionSpent += Math.max(0, Math.round(price));
        }
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordBaccaratRoyal: ({ won, pairWon }) => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        addGameKey(s.metrics, 'baccarat-royal');
        s.metrics.royalPlays += 1;
        if (won) s.metrics.royalWins += 1;
        if (pairWon) s.metrics.royalPairWins += 1;
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordCascade: ({ bet, win, freeSpins, bonusTriggered }) => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        addGameKey(s.metrics, 'cascades');
        s.metrics.cascadeSpins += 1;
        s.metrics.cascadeFreeSpins += Math.max(0, Math.floor(freeSpins));
        if (bonusTriggered) s.metrics.cascadeBonusTriggers += 1;
        if (win > 0) s.metrics.cascadeWins += 1;
        s.metrics.slotsSpins += 1;
        s.metrics.slotsNetWon += Math.round(win - bet);
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordLiveHand: () => {
      commit((s) => {
        s.metrics.liveTournamentHands += 1;
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordLiveTournament: ({ rank, prize }) => {
      commit((s) => {
        s.metrics.liveTournamentsPlayed += 1;
        if (rank === 1) s.metrics.liveTournamentsWon += 1;
        if (rank >= 1 && rank <= 3) s.metrics.liveTournamentsTop3 += 1;
        s.metrics.liveTournamentWinnings += Math.max(0, Math.round(prize));
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordEventBonus: (rc) => {
      commit((s) => {
        s.metrics.eventBonusesClaimed += 1;
        s.metrics.eventBonusRc += Math.max(0, Math.round(rc));
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordEventExclusive: () => {
      commit((s) => {
        s.metrics.eventExclusivesClaimed += 1;
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordTrenteRound: ({ net, staked }) => {
      void staked;
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        addGameKey(s.metrics, 'trente');
        s.metrics.trentePlays += 1;
        if (net > 0) s.metrics.trenteWins += 1;
        s.metrics.trenteNetWon += Math.max(0, Math.round(net));
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordResumedSession: () => {
      commit((s) => {
        s.metrics.resumedSessions += 1;
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordDecorations: ({ owned, applied }) => {
      const prev = get().metrics;
      if (prev.decorationsOwned === owned && prev.decorationsApplied === applied) return;
      commit((s) => {
        s.metrics.decorationsOwned = Math.max(0, Math.floor(owned));
        s.metrics.decorationsApplied = Math.max(0, Math.floor(applied));
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    recordVisit: (room) => {
      commit((s) => {
        s.metrics.casinoVisits += 1;
        if (room === 'cabaret') s.metrics.cabaretVisits += 1;
        if (room === 'belvedere') s.metrics.belvedereVisits += 1;
        if (room === 'lagoon') s.metrics.lagoonVisits += 1;
        if (room === 'studio') s.metrics.studioVisits += 1;
        if (room === 'encheres') s.metrics.auctionVisits += 1;
        if (room !== 'corridor' && !s.metrics.visitedRooms.includes(room)) {
          s.metrics.visitedRooms = [...s.metrics.visitedRooms, room];
          s.metrics.distinctRooms = s.metrics.visitedRooms.length;
        }
        return s;
      });
    },

    recordAstral: () => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        s.metrics.astralPlays += 1;
        addGameKey(s.metrics, 'astral');
        return s;
      });
    },

    recordTournament: (rank, entryFee) => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        s.metrics.tournamentsPlayed += 1;
        addGameKey(s.metrics, 'tournament');
        if (rank >= 1 && rank <= 3) s.metrics.tournamentTop3 += 1;
        void entryFee;
        return s;
      });
    },

    recordHoldemWin: () => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        s.metrics.holdemWins += 1;
        addGameKey(s.metrics, 'poker');
        return s;
      });
    },

    recordVideoPoker: (won) => {
      commit((s) => {
        s.metrics.gamesPlayed += 1;
        addGameKey(s.metrics, 'poker-video');
        if (won) s.metrics.videoPokerWins += 1;
        return s;
      });
    },

    enterPrestige: () => {
      const before = get().metrics.prestigeVisits;
      commit((s) => {
        s.metrics.prestigeVisits += 1;
        return s;
      });
      if (before === 0) useProfile.getState().refreshAchievements();
    },

    setLevel: (level) => {
      const next = Math.max(1, Math.floor(level));
      if (next === get().metrics.level) return;
      commit((s) => {
        s.metrics.level = next;
        return s;
      });
    },

    replayChapter: (id) => {
      const idx = careerChapterIndex(id);
      if (idx === -1) return false;
      if (!get().completed.includes(id)) return false;
      commit((s) => {
        s.replayId = id;
        s.replayBaseline = cloneMetrics(s.metrics);
        s.replayDone = false;
        return s;
      });
      return true;
    },

    stopReplay: () => {
      if (!get().replayId) return;
      commit((s) => {
        s.replayId = null;
        s.replayBaseline = null;
        s.replayDone = false;
        return s;
      });
    },

    refresh: () => {
      const level = currentCareerLevel();
      commit((s) => {
        s.metrics.level = Math.max(s.metrics.level, level);
        return s;
      });
      useProfile.getState().refreshAchievements();
    },

    resetCareer: () => {
      const fresh = defaultCareer();
      fresh.metrics.level = currentCareerLevel();
      set(fresh as Partial<CareerState>);
      persist(storage, fresh);
      syncSnapshot(fresh);
    },
  };
});

// Le niveau peut monter par les mises (fidélité) ou par l'XP du profil : on le suit en continu.
let lastSyncedLevel = currentCareerLevel();
if (lastSyncedLevel > useCareerStore.getState().metrics.level) {
  useCareerStore.setState({ metrics: { ...useCareerStore.getState().metrics, level: lastSyncedLevel } });
  syncSnapshot(useCareerStore.getState());
}
const syncLevel = () => {
  const level = currentCareerLevel();
  if (level === lastSyncedLevel) return;
  lastSyncedLevel = level;
  if (level > useCareerStore.getState().metrics.level) useCareerStore.getState().setLevel(level);
};
useProfile.subscribe(syncLevel);
useLoyaltyStore.subscribe(syncLevel);

/** Chapitres terminés (utilisé pour l'accès Prestige et les succès). */
export function careerCompletedCount(): number {
  return useCareerStore.getState().completed.length;
}
