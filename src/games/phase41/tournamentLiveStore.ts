import { create } from 'zustand';
import { audio } from '../../audio';
import { bank } from '../../economy/bank';
import { useSessionStore } from '../../economy/session';
import type { StorageLike } from '../../economy/walletPersistence';
import { useProfile } from '../../progression/profileStore';
import { useCareerStore } from '../phase20/careerStore';
import type { PokerAction, PokerHand } from '../poker';
import { createRng, randomSeed, type Rng } from '../../slots/rng';
import { eventPrizeMultiplier } from './events41';
import { useEvents41Store } from './events41Store';
import {
  LIVE_ENTRANTS,
  LIVE_ENTRY_FEE,
  humanAct,
  liveHumanResult,
  liveRankLabel,
  liveSlotLabel,
  liveStandings,
  newLiveTournament,
  nextLiveSlot,
  openNextHand,
  type LiveHumanResult,
  type LiveTournament,
} from './tournamentLive';

/**
 * Phase 41 — Session du Tournoi Royal en direct.
 * Inscription (buy-in RC) → salle d'attente jusqu'au créneau réel (ou départ
 * immédiat avec les bots) → mains Hold'em jouées de bout en bout → prix top 3
 * crédités automatiquement en Royal Chips, historique et succès mis à jour.
 * La partie en cours n'est pas persistée (reprise hors-ligne immédiate) ;
 * l'inscription au prochain créneau et l'historique le sont.
 */
export const TOURNAMENT41_STORAGE_KEY = 'royale-casino:v2:tournament41';
/** Délai de grâce après le créneau : au-delà, une inscription non jouée est remboursée. */
export const LIVE_REGISTRATION_GRACE_MS = 2 * 60_000;

export interface LiveHistoryEntry {
  at: number;
  rank: number;
  rc: number;
  entrants: number;
  handsPlayed: number;
  multiplier: number;
}

/** Phase 42 — snapshot d'un tournoi en cours (siège, jetons, main) pour reprise après rechargement. */
export interface LiveTournamentPlayingSnapshot {
  version: 1;
  at: number;
  tournament: LiveTournament;
  hand: PokerHand;
  prizeMultiplier: number;
  paid: number;
  lastResult: LiveHumanResult | null;
}

export interface LiveTournamentState {
  phase: 'idle' | 'registered' | 'playing' | 'finished';
  registeredSlot: number | null;
  notice: string | null;
  history: LiveHistoryEntry[];
  tournament: LiveTournament | null;
  hand: PokerHand | null;
  prizeMultiplier: number;
  paid: number;
  lastResult: LiveHumanResult | null;

  register: (now?: number) => { ok: boolean; error?: string; slot?: number };
  cancelRegistration: (now?: number) => { ok: boolean; refunded?: number };
  startNow: (now?: number) => boolean;
  act: (action: PokerAction) => void;
  nextHand: () => void;
  forfeit: () => void;
  dismissFinished: () => void;
  /** À appeler chaque seconde : démarre automatiquement le tournoi au créneau réel. */
  tick: (now?: number) => void;
  /** Phase 42 — reprend le tournoi en cours trouvé au rechargement. */
  restorePendingResume: () => boolean;
  /** Phase 42 — abandonne (forfait) le tournoi en cours trouvé au rechargement. */
  abandonPendingResume: () => boolean;
  resetForTests: () => void;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export interface LoadedTournament41 {
  registeredSlot: number | null;
  prizeMultiplier: number;
  /** Buy-in à recréditer quand l'inscription chargée a expiré avant le retour du joueur. */
  refundDue: number;
  history: LiveHistoryEntry[];
  /** Phase 42 — tournoi en cours non terminé (reprise proposée au rechargement). */
  playing: LiveTournamentPlayingSnapshot | null;
}

function sanitizePlaying(raw: unknown): LiveTournamentPlayingSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const t = p.tournament as Partial<LiveTournament> | null | undefined;
  const h = p.hand as Partial<PokerHand> | null | undefined;
  if (!t || !Array.isArray(t.entrants) || !Array.isArray(t.tables) || t.entrants.length < 2) return null;
  if (t.status !== 'running') return null;
  if (!h || !Array.isArray(h.players) || h.players.length < 2) return null;
  if (h.phase !== 'betting' && h.phase !== 'complete') return null;
  const mult = typeof p.prizeMultiplier === 'number' && Number.isFinite(p.prizeMultiplier) ? Math.min(2, Math.max(1, p.prizeMultiplier)) : 1;
  return {
    version: 1,
    at: typeof p.at === 'number' && Number.isFinite(p.at) ? p.at : 0,
    tournament: t as LiveTournament,
    hand: h as PokerHand,
    prizeMultiplier: mult,
    paid: typeof p.paid === 'number' && Number.isFinite(p.paid) ? Math.max(0, p.paid) : 0,
    lastResult: (p.lastResult as LiveHumanResult | null) ?? null,
  };
}

export function loadTournament41(storage: StorageLike | null = defaultStorage(), now: number = Date.now()): LoadedTournament41 {
  try {
    const raw = storage?.getItem(TOURNAMENT41_STORAGE_KEY);
    if (!raw) return { registeredSlot: null, prizeMultiplier: 1, refundDue: 0, history: [], playing: null };
    const d = JSON.parse(raw) as Record<string, unknown>;
    const history: LiveHistoryEntry[] = Array.isArray(d.history)
      ? (d.history as unknown[])
          .filter((h): h is Record<string, unknown> => !!h && typeof h === 'object')
          .map((h) => ({
            at: typeof h.at === 'number' && Number.isFinite(h.at) ? h.at : 0,
            rank: typeof h.rank === 'number' && Number.isFinite(h.rank) ? Math.max(1, Math.round(h.rank)) : 0,
            rc: typeof h.rc === 'number' && Number.isFinite(h.rc) ? Math.max(0, Math.round(h.rc)) : 0,
            entrants: typeof h.entrants === 'number' && Number.isFinite(h.entrants) ? Math.max(2, Math.round(h.entrants)) : LIVE_ENTRANTS,
            handsPlayed: typeof h.handsPlayed === 'number' && Number.isFinite(h.handsPlayed) ? Math.max(0, Math.round(h.handsPlayed)) : 0,
            multiplier: typeof h.multiplier === 'number' && Number.isFinite(h.multiplier) ? h.multiplier : 1,
          }))
          .filter((h) => h.at > 0)
          .slice(0, 12)
      : [];
    const playing = sanitizePlaying(d.playing);
    if (playing) return { registeredSlot: null, prizeMultiplier: 1, refundDue: 0, history, playing };
    const slot = typeof d.registeredSlot === 'number' && Number.isFinite(d.registeredSlot) ? d.registeredSlot : null;
    if (slot === null) return { registeredSlot: null, prizeMultiplier: 1, refundDue: 0, history, playing: null };
    // Créneau encore jouable (dans le délai de grâce) : on conserve l'inscription.
    if (now < slot + LIVE_REGISTRATION_GRACE_MS) {
      const storedMult = typeof d.prizeMultiplier === 'number' && Number.isFinite(d.prizeMultiplier)
        ? Math.min(2, Math.max(1, d.prizeMultiplier))
        : eventPrizeMultiplier(slot);
      return { registeredSlot: slot, prizeMultiplier: storedMult, refundDue: 0, history, playing: null };
    }
    // Créneau manqué (application fermée) : le buy-in est remboursé, pas perdu.
    return { registeredSlot: null, prizeMultiplier: 1, refundDue: LIVE_ENTRY_FEE, history, playing: null };
  } catch {
    return { registeredSlot: null, prizeMultiplier: 1, refundDue: 0, history: [], playing: null };
  }
}

function persist(slot: number | null, history: LiveHistoryEntry[], prizeMultiplier = 1, playing: LiveTournamentPlayingSnapshot | null = null): void {
  try {
    defaultStorage()?.setItem(TOURNAMENT41_STORAGE_KEY, JSON.stringify({ version: 1, registeredSlot: slot, prizeMultiplier, history, playing }));
  } catch {
    /* stockage indisponible */
  }
}

/** Relit le snapshot de tournoi en cours (sans effet de bord). */
export function peekLiveTournamentResume(storage: StorageLike | null = defaultStorage()): LiveTournamentPlayingSnapshot | null {
  return loadTournament41(storage).playing;
}

/** Enregistre les mains jouées (carrière + missions + objectifs d'événement). */
function recordHands(oldHands: number, newHands: number, now: number): void {
  const delta = Math.max(0, newHands - oldHands);
  if (delta <= 0) return;
  for (let i = 0; i < delta; i += 1) useCareerStore.getState().recordLiveHand();
  useProfile.getState().recordMissionMetrics({ liveTournamentHands: delta }, now);
  useEvents41Store.getState().recordActivity('hand', delta, now);
}

const initial = loadTournament41();
let pendingResume: LiveTournamentPlayingSnapshot | null = initial.playing;
if (initial.refundDue > 0) {
  bank().creditChips(initial.refundDue, 'Remboursement inscription tournoi expirée', 'bonus');
  persist(null, initial.history, 1);
}

/** Écrit le snapshot du tournoi en cours (ou l'efface si le tournoi n'est plus en cours). */
function persistPlaying(s: Pick<LiveTournamentState, 'phase' | 'tournament' | 'hand' | 'prizeMultiplier' | 'paid' | 'lastResult' | 'history'>, now: number): void {
  if (s.phase === 'playing' && s.tournament && s.hand && s.tournament.status === 'running') {
    const snap: LiveTournamentPlayingSnapshot = {
      version: 1,
      at: now,
      tournament: s.tournament,
      hand: s.hand,
      prizeMultiplier: s.prizeMultiplier,
      paid: s.paid,
      lastResult: s.lastResult,
    };
    persist(null, s.history, 1, snap);
  } else if (s.phase !== 'registered') {
    persist(null, s.history, 1);
  }
}

export const useLiveTournamentStore = create<LiveTournamentState>((set, get) => {
  let rng: Rng = createRng(randomSeed());

  const finalize = (t: LiveTournament, now: number): void => {
    const s = get();
    if (s.phase === 'finished') return;
    const result = liveHumanResult(t, s.prizeMultiplier);
    const rc = result.rc;
    if (rc > 0) {
      bank().creditChips(rc, `Tournoi Royal en direct — ${liveRankLabel(result.rank)}`, 'reward');
      useSessionStore.getState().record(0, rc);
    }
    const history: LiveHistoryEntry[] = [
      { at: now, rank: result.rank, rc, entrants: LIVE_ENTRANTS, handsPlayed: t.handsPlayed, multiplier: s.prizeMultiplier },
      ...s.history,
    ].slice(0, 12);
    set({
      phase: 'finished',
      tournament: t,
      history,
      paid: rc,
      lastResult: result,
      notice: null,
      registeredSlot: null,
    });
    persist(null, history, 1);
    useCareerStore.getState().recordLiveTournament({ rank: result.rank, prize: rc });
    useProfile.getState().recordMissionMetrics({ liveTournamentsPlayed: 1 }, now);
    useEvents41Store.getState().recordActivity('tournament', 1, now);
    useProfile.getState().pushToast({
      kind: rc > 0 ? 'reward' : 'info',
      icon: result.won ? '👑' : result.top3 ? '🏅' : '🏆',
      text: rc > 0
        ? `Tournoi Royal en direct : ${liveRankLabel(result.rank)} — ${rc} RC crédités !`
        : `Tournoi Royal en direct : ${liveRankLabel(result.rank)} sur ${LIVE_ENTRANTS}.`,
    });
    audio[rc > 0 ? 'winBig' : 'lose']();
  };

  return {
    phase: initial.registeredSlot !== null ? 'registered' : 'idle',
    registeredSlot: initial.registeredSlot,
    notice: initial.refundDue > 0 ? 'expired-refunded' : null,
    history: initial.history,
    tournament: null,
    hand: null,
    prizeMultiplier: initial.prizeMultiplier,
    paid: 0,
    lastResult: null,

    register: (now = Date.now()) => {
      const s = get();
      if (s.phase === 'playing') return { ok: false, error: 'busy' };
      if (s.phase === 'registered' && s.registeredSlot !== null) {
        return { ok: false, error: 'registered', slot: s.registeredSlot };
      }
      const wallet = bank();
      if (wallet.balance < LIVE_ENTRY_FEE || !wallet.spendChips(LIVE_ENTRY_FEE, 'Inscription Tournoi Royal en direct', 'purchase')) {
        set({ notice: 'insufficient' });
        return { ok: false, error: 'insufficient' };
      }
      useSessionStore.getState().record(LIVE_ENTRY_FEE, 0);
      const slot = nextLiveSlot(now);
      // Le multiplicateur d'événement est figé sur le créneau visé (pas sur l'heure d'inscription).
      const multiplier = eventPrizeMultiplier(slot);
      set({ phase: 'registered', registeredSlot: slot, prizeMultiplier: multiplier, notice: null, tournament: null, hand: null, paid: 0, lastResult: null });
      persist(slot, s.history, multiplier);
      audio.click();
      return { ok: true, slot };
    },

    cancelRegistration: () => {
      const s = get();
      if (s.phase !== 'registered') return { ok: false };
      bank().creditChips(LIVE_ENTRY_FEE, 'Remboursement inscription Tournoi Royal en direct', 'bonus');
      set({ phase: 'idle', registeredSlot: null, notice: null, prizeMultiplier: 1 });
      persist(null, s.history, 1);
      return { ok: true, refunded: LIVE_ENTRY_FEE };
    },

    startNow: (now = Date.now()) => {
      const s = get();
      if (s.phase !== 'registered') return false;
      const t0 = newLiveTournament(createRng(randomSeed()), now);
      rng = createRng(randomSeed());
      // Multiplicateur verrouillé à l'inscription ; repli sur l'événement actif si absent.
      const multiplier = s.prizeMultiplier > 0 ? s.prizeMultiplier : eventPrizeMultiplier(now);
      const opened = openNextHand(t0, rng);
      const t = opened.t;
      const hand = opened.hand;
      if (t.handsPlayed > 0) recordHands(0, t.handsPlayed, now);
      if (t.status === 'finished') {
        set({ phase: 'playing', registeredSlot: null, tournament: t, hand, prizeMultiplier: multiplier, paid: 0, lastResult: null, notice: opened.notice });
        finalize(t, now);
        return true;
      }
      set({
        phase: 'playing',
        registeredSlot: null,
        tournament: t,
        hand,
        prizeMultiplier: multiplier,
        paid: 0,
        lastResult: null,
        notice: opened.notice,
      });
      persistPlaying(get(), now);
      audio.click();
      return true;
    },

    act: (action) => {
      const s = get();
      if (s.phase !== 'playing' || !s.tournament || !s.hand) return;
      if (s.tournament.status !== 'running') return;
      if (s.hand.phase !== 'betting' || s.hand.toAct !== 0) return;
      const now = Date.now();
      const res = humanAct(s.tournament, s.hand, action, rng);
      if (res.t === s.tournament && res.hand === s.hand) return;
      audio.click();
      recordHands(s.tournament.handsPlayed, res.t.handsPlayed, now);
      if (res.t.status === 'finished') {
        set({ tournament: res.t, hand: res.hand, notice: res.notice });
        finalize(res.t, now);
        return;
      }
      const winnings = res.hand.phase === 'complete' ? res.hand.outcome?.winnings[0] ?? 0 : 0;
      if (res.hand.phase === 'complete' && winnings > 0) audio.winSmall();
      set({ tournament: res.t, hand: res.hand, notice: res.notice });
      persistPlaying(get(), now);
    },

    nextHand: () => {
      const s = get();
      if (s.phase !== 'playing' || !s.tournament || !s.hand) return;
      if (s.hand.phase !== 'complete') return;
      if (s.tournament.status !== 'running') return;
      const now = Date.now();
      const opened = openNextHand(s.tournament, rng);
      recordHands(s.tournament.handsPlayed, opened.t.handsPlayed, now);
      if (opened.t.status === 'finished') {
        set({ tournament: opened.t, hand: opened.hand, notice: opened.notice });
        finalize(opened.t, now);
        return;
      }
      set({ tournament: opened.t, hand: opened.hand, notice: opened.notice });
      persistPlaying(get(), now);
    },

    forfeit: () => {
      const s = get();
      if (s.phase !== 'playing') return;
      set({ phase: 'idle', tournament: null, hand: null, paid: 0, lastResult: null, registeredSlot: null, prizeMultiplier: 1, notice: 'forfait' });
      persist(null, s.history, 1);
    },

    dismissFinished: () => {
      const s = get();
      if (s.phase !== 'finished' && s.phase !== 'idle') return;
      set({ phase: 'idle', tournament: null, hand: null, paid: 0, lastResult: null, notice: null, registeredSlot: null, prizeMultiplier: 1 });
      persist(null, s.history, 1);
    },

    tick: (now = Date.now()) => {
      const s = get();
      if (s.phase !== 'registered' || s.registeredSlot === null) return;
      if (now > s.registeredSlot + LIVE_REGISTRATION_GRACE_MS) {
        // Créneau manqué (onglet en veille, retour tardif) : rembourser le buy-in au lieu de démarrer en retard.
        bank().creditChips(LIVE_ENTRY_FEE, 'Remboursement inscription tournoi expirée', 'bonus');
        set({
          phase: 'idle',
          registeredSlot: null,
          tournament: null,
          hand: null,
          paid: 0,
          lastResult: null,
          prizeMultiplier: 1,
          notice: 'expired-refunded',
        });
        persist(null, s.history, 1);
        useProfile.getState().pushToast({
          kind: 'info',
          icon: '🏆',
          text: `Tournoi de ${liveSlotLabel(s.registeredSlot)} manqué : buy-in de ${LIVE_ENTRY_FEE} RC remboursé.`,
        });
        return;
      }
      if (now >= s.registeredSlot) get().startNow(now);
    },

    restorePendingResume: () => {
      const snap = pendingResume ?? peekLiveTournamentResume();
      if (!snap) return false;
      pendingResume = null;
      set({
        phase: 'playing',
        registeredSlot: null,
        notice: null,
        tournament: snap.tournament,
        hand: snap.hand,
        prizeMultiplier: snap.prizeMultiplier,
        paid: snap.paid,
        lastResult: snap.lastResult,
      });
      persistPlaying(get(), Date.now());
      return true;
    },

    abandonPendingResume: () => {
      const snap = pendingResume ?? peekLiveTournamentResume();
      if (!snap) return false;
      pendingResume = null;
      const s = get();
      set({
        phase: 'idle',
        registeredSlot: null,
        tournament: null,
        hand: null,
        prizeMultiplier: 1,
        paid: 0,
        lastResult: null,
        notice: 'forfait',
      });
      persist(null, s.history, 1);
      return true;
    },

    resetForTests: () => {
      pendingResume = null;
      set({
        phase: 'idle',
        registeredSlot: null,
        notice: null,
        history: [],
        tournament: null,
        hand: null,
        prizeMultiplier: 1,
        paid: 0,
        lastResult: null,
      });
    },
  };
});

/** Nombre de joueurs encore en course (hors joueur éliminé). */
export function liveAliveCount(t: LiveTournament | null): number {
  if (!t) return 0;
  return liveStandings(t).filter((r) => !r.out).length;
}
