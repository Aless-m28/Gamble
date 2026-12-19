import { create } from 'zustand';
import { audio } from '../../audio';
import { bank } from '../../economy/bank';
import { useSessionStore } from '../../economy/session';
import { useProfile } from '../../progression/profileStore';
import { useCareerStore } from '../phase20/careerStore';
import { browserStorage, type StorageLike } from '../../economy/walletPersistence';
import { getSlotConfig } from '../../data/machines';
import { createRng, randomSeed, type Rng } from '../../slots/rng';
import { resolveSpin, type SpinOutcome } from '../../slots/resolveSpin';
import {
  createBlackjackShoe,
  declineInsurance,
  handValue,
  playDealer,
  playerHit,
  playerStand,
  startBlackjackRound,
  type BlackjackRound,
  type Card,
} from '../blackjack';
import { applyAction, startHand, type PokerAction, type PokerHand } from '../poker';
import { decideBotAction } from '../pokerBots';
import { HOLDEM_SEATS_DEFS } from './holdem';
import {
  TOURNAMENT_DEFS,
  nextTournamentStart,
  pickBots,
  pokerTournamentBlinds,
  prizeForRank,
  rankStandings,
  tournamentDef,
  type TournamentDef,
  type TournamentEntrant,
  type TournamentHistoryEntry,
  type TournamentResult,
  type TournamentStanding,
} from './tournaments';

export const TOURNAMENT_HISTORY_KEY = 'royale-casino:v2:tournaments';

export interface BjRuntime {
  shoe: Card[];
  round: BlackjackRound | null;
  currentRound: number;
  lastSummary: string;
  lastReturned: number;
}

export interface PkRuntime {
  hand: PokerHand | null;
  handNumber: number;
  button: number;
  stacks: number[];
  out: boolean[];
  eliminated: number[];
}

export interface SlRuntime {
  spinIndex: number;
  lastOutcome: SpinOutcome | null;
  lastBotWins: number[];
  lastGrid: string[][] | null;
}

export interface ActiveTournament {
  def: TournamentDef;
  startedAt: number;
  phase: 'playing' | 'finished';
  entrants: TournamentEntrant[];
  round: number;
  bj?: BjRuntime;
  pk?: PkRuntime;
  sl?: SlRuntime;
  result: TournamentResult | null;
  lastSummary: string;
}

export interface TournamentState {
  registeredId: string | null;
  startAt: number | null;
  active: ActiveTournament | null;
  history: TournamentHistoryEntry[];
  notice: string | null;
  register: (defId: string, now?: number) => { ok: boolean; error?: string };
  cancelRegistration: () => void;
  begin: (now?: number) => boolean;
  bjHit: () => void;
  bjStand: () => void;
  bjNextRound: () => void;
  pokerAct: (action: PokerAction) => void;
  pokerNextHand: () => void;
  slotsSpin: () => void;
  forfeit: () => void;
  clearResult: () => void;
  clearNotice: () => void;
  resetForTests: () => void;
}

export function sanitizeHistory(raw: unknown): TournamentHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: TournamentHistoryEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const h = item as Record<string, unknown>;
    if (typeof h.id !== 'string' || typeof h.defId !== 'string') continue;
    const kind = h.kind === 'blackjack' || h.kind === 'poker' || h.kind === 'slots' ? h.kind : 'slots';
    const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
    const standings: TournamentStanding[] = Array.isArray(h.standings)
      ? (h.standings as Array<Record<string, unknown>>)
          .filter((s) => s && typeof s === 'object')
          .map((s, i) => ({
            id: typeof s.id === 'string' ? s.id : `s-${i}`,
            name: typeof s.name === 'string' ? s.name : 'IA',
            isPlayer: !!s.isPlayer,
            score: num(s.score),
            eliminated: !!s.eliminated,
            rank: num(s.rank) || i + 1,
          }))
      : [];
    out.push({
      id: h.id,
      defId: h.defId,
      kind,
      nameFr: typeof h.nameFr === 'string' ? h.nameFr : h.defId,
      nameEn: typeof h.nameEn === 'string' ? h.nameEn : h.defId,
      at: num(h.at),
      rank: num(h.rank),
      prize: num(h.prize),
      entrants: num(h.entrants),
      score: num(h.score),
      standings,
    });
    if (out.length >= 30) break;
  }
  return out;
}

export function loadTournamentHistory(storage: StorageLike | null): TournamentHistoryEntry[] {
  try {
    const raw = storage?.getItem(TOURNAMENT_HISTORY_KEY);
    return raw ? sanitizeHistory(JSON.parse(raw) as unknown) : [];
  } catch {
    return [];
  }
}

function saveHistory(storage: StorageLike | null, history: TournamentHistoryEntry[]): void {
  try {
    storage?.setItem(TOURNAMENT_HISTORY_KEY, JSON.stringify(history));
  } catch {
    /* stockage indisponible */
  }
}

const storage = browserStorage();
const initialHistory = loadTournamentHistory(storage);
let rng: Rng = createRng(randomSeed());

function makeEntrants(def: TournamentDef): TournamentEntrant[] {
  const bots = pickBots(rng, 5);
  const start = def.kind === 'slots' ? 0 : def.startingChips;
  return [
    { id: 'player', name: 'Vous', isPlayer: true, score: start },
    ...bots.map((b) => ({ ...b, score: start })),
  ];
}

function pokerFinalEntrants(t: ActiveTournament): TournamentStanding[] {
  const pk = t.pk;
  if (!pk) return rankStandings(t.entrants);
  const alive: number[] = [];
  const busted: number[] = [];
  for (let i = 0; i < pk.stacks.length; i++) {
    if (!pk.out[i] && (pk.stacks[i] ?? 0) > 0) alive.push(i);
  }
  alive.sort((a, b) => (pk.stacks[b] ?? 0) - (pk.stacks[a] ?? 0));
  for (let i = 0; i < pk.stacks.length; i++) if (pk.out[i] || (pk.stacks[i] ?? 0) <= 0) busted.push(i);
  // Les éliminés les plus récents sont classés devant les premiers sortis.
  const order = [...alive, ...busted.reverse()];
  return order.map((idx, pos) => {
    const ent = t.entrants[idx] as TournamentEntrant;
    return {
      ...ent,
      name: ent.isPlayer ? 'Vous' : ent.name,
      score: pk.stacks[idx] ?? 0,
      eliminated: !alive.includes(idx),
      rank: pos + 1,
    };
  });
}

function buildResult(t: ActiveTournament, now: number, standingsOverride?: TournamentStanding[]): TournamentResult {
  const standings = standingsOverride ?? rankStandings(t.entrants);
  const me = standings.find((s) => s.isPlayer) ?? (standings[standings.length - 1] as TournamentStanding);
  return {
    defId: t.def.id,
    kind: t.def.kind,
    nameFr: t.def.fr,
    nameEn: t.def.en,
    rank: me.rank,
    prize: prizeForRank(t.def, me.rank),
    entrants: standings.length,
    score: me.score,
    standings,
    at: now,
  };
}

function profileGameFor(kind: TournamentDef['kind']): string {
  if (kind === 'poker') return 'poker';
  if (kind === 'blackjack') return 'blackjack';
  return 'slots';
}

function playBotBjHand(shoe: Card[], bet: number, gen: Rng): { shoe: Card[]; returned: number } {
  let round = startBlackjackRound(shoe, bet, gen);
  if (round.phase === 'insurance') round = declineInsurance(round);
  let guard = 0;
  while (round.phase === 'player' && guard < 20) {
    const hand = round.hands[round.active];
    if (!hand) break;
    const v = handValue(hand.cards);
    if (v.total < 17) round = playerHit(round, gen);
    else round = playerStand(round);
    guard += 1;
  }
  if (round.phase === 'dealer') round = playDealer(round, gen);
  const returned = round.hands[0]?.returned ?? 0;
  return { shoe: round.shoe, returned };
}

function finishPlayerBjRound(round: BlackjackRound, gen: Rng): BlackjackRound {
  if (round.phase === 'dealer') return playDealer(round, gen);
  return round;
}

function startBjRound(t: ActiveTournament): ActiveTournament {
  const bj = t.bj;
  if (!bj) return t;
  const roundIndex = t.round + 1;
  if (roundIndex > t.def.rounds) return t;
  let shoe = bj.shoe;
  if (shoe.length < 30) shoe = createBlackjackShoe(rng);
  let round = startBlackjackRound(shoe, t.def.bet, rng);
  if (round.phase === 'insurance') round = declineInsurance(round);
  const shoeAfter = round.shoe;
  round = finishPlayerBjRound(round, rng);
  const lastSummary = '';
  return {
    ...t,
    bj: { ...bj, shoe: shoeAfter, round, currentRound: roundIndex, lastSummary, lastReturned: round.hands[0]?.returned ?? 0 },
    lastSummary,
  };
}

function scoreBjRound(t: ActiveTournament, round: BlackjackRound): ActiveTournament {
  const returned = round.hands[0]?.returned ?? 0;
  const playerDelta = returned - t.def.bet;
  const botResults: number[] = [];
  let shoe = round.shoe;
  for (let i = 1; i < 6; i++) {
    const res = playBotBjHand(shoe, t.def.bet, rng);
    shoe = res.shoe;
    botResults.push(res.returned - t.def.bet);
  }
  const entrants = t.entrants.map((e, i) => ({
    ...e,
    score: Math.max(0, e.score + (i === 0 ? playerDelta : (botResults[i - 1] ?? 0))),
  }));
  const humanHand = round.hands[0];
  const humanResult = humanHand?.result ?? 'lose';
  const label = humanResult === 'blackjack' ? 'Blackjack' : humanResult === 'win' ? 'Gain' : humanResult === 'push' ? 'Égalité' : 'Perte';
  const lastSummary = `${label} · ${humanHand?.cards.map((c) => `${c.rank}${c.suit}`).join(' ') ?? ''} · ${playerDelta >= 0 ? '+' : ''}${playerDelta} jetons`;
  const bj = t.bj as BjRuntime;
  return {
    ...t,
    entrants,
    round: t.round + 1,
    lastSummary,
    bj: { ...bj, shoe, round: { ...round, shoe }, lastSummary, lastReturned: returned },
  };
}

function finish(t: ActiveTournament, now: number, standings?: TournamentStanding[]): Partial<TournamentState> {
  const result = buildResult(t, now, standings);
  if (result.prize > 0) {
    bank().creditChips(result.prize, `Récompense tournoi — ${t.def.fr}`, 'reward');
    useSessionStore.getState().record(0, result.prize);
  }
  useCareerStore.getState().recordTournament(result.rank, t.def.entryFee);
  useProfile.getState().recordGame({
    game: profileGameFor(t.def.kind),
    label: t.def.fr,
    bet: t.def.entryFee,
    win: result.prize,
    detail: `Tournoi ${t.def.fr} — rang ${result.rank}/${result.entrants}`,
    sngWin: result.rank === 1,
  });
  if (result.rank === 1) audio.winBig();
  else if (result.prize > 0) audio.winSmall();
  else audio.lose();
  const entry: TournamentHistoryEntry = {
    id: `${t.def.id}-${now}-${Math.floor(rng() * 1e6)}`,
    defId: t.def.id,
    kind: t.def.kind,
    nameFr: t.def.fr,
    nameEn: t.def.en,
    at: now,
    rank: result.rank,
    prize: result.prize,
    entrants: result.entrants,
    score: result.score,
    standings: result.standings,
  };
  const history = [entry, ...loadTournamentHistory(storage)].slice(0, 30);
  saveHistory(storage, history);
  return {
    active: { ...t, phase: 'finished', result, entrants: result.standings, lastSummary: t.lastSummary },
    history,
    registeredId: null,
    startAt: null,
    notice: null,
  };
}

function syncPokerLive(t: ActiveTournament, hand: PokerHand): ActiveTournament {
  const pk = t.pk as PkRuntime;
  const entrants = t.entrants.map((e, i) => {
    const p = hand.players[i];
    return { ...e, score: p ? p.stack + p.totalBet : e.score };
  });
  return { ...t, entrants, pk: { ...pk, hand } };
}

function settlePokerHand(t: ActiveTournament, hand: PokerHand, now: number): { finished: true; patch: Partial<TournamentState> } | { finished: false; active: ActiveTournament } {
  const pk = t.pk as PkRuntime;
  const stacks = hand.players.map((p) => p.stack);
  const out = hand.players.map((p) => p.out || p.stack <= 0);
  const eliminated = [...pk.eliminated];
  for (let i = 0; i < out.length; i++) {
    if (out[i] && !pk.out[i] && !eliminated.includes(i)) eliminated.push(i);
  }
  const entrants = t.entrants.map((e, i) => ({ ...e, score: stacks[i] ?? 0, eliminated: out[i] }));
  const updated: ActiveTournament = {
    ...t,
    entrants,
    pk: { ...pk, hand, stacks, out, eliminated },
    lastSummary: hand.log[hand.log.length - 1] ?? '',
  };
  const alive = out.filter((o) => !o).length;
  if (out[0] || alive <= 1) {
    return { finished: true, patch: finish(updated, now, pokerFinalEntrants(updated)) };
  }
  return { finished: false, active: updated };
}

function runPokerBots(t: ActiveTournament): ActiveTournament {
  const pk = t.pk as PkRuntime;
  let hand = pk.hand as PokerHand;
  let guard = 0;
  while (hand.phase === 'betting' && hand.toAct > 0 && guard < 1000) {
    const idx = hand.toAct;
    const action = decideBotAction(hand, idx, rng);
    const next = applyAction(hand, idx, action);
    if (next === hand) break;
    hand = next;
    guard += 1;
  }
  return syncPokerLive(t, hand);
}

function startPokerTournamentHand(t: ActiveTournament, button: number, handNumber: number): ActiveTournament {
  const pk = t.pk as PkRuntime;
  const blinds = pokerTournamentBlinds(handNumber, t.def.rounds);
  const seats = HOLDEM_SEATS_DEFS.map((s, i) => ({
    ...s,
    name: s.style === 'humain' ? 'Vous' : (t.entrants[i]?.name ?? s.name),
    stack: pk.stacks[i] ?? 0,
    out: pk.out[i] ?? false,
  }));
  const hand = startHand(seats, { handNumber, button, smallBlind: blinds.smallBlind, bigBlind: blinds.bigBlind }, rng);
  const next: ActiveTournament = {
    ...t,
    round: handNumber,
    lastSummary: `Main #${handNumber} · blindes ${blinds.smallBlind}/${blinds.bigBlind}`,
    pk: { ...pk, hand, button, handNumber },
  };
  return runPokerBots(next);
}

function botSlotSpin(bet: number, gen: Rng): number {
  const config = getSlotConfig('classic-slots');
  if (!config) return 0;
  const res = resolveSpin({
    config,
    balance: 1_000_000_000,
    jackpotPool: config.jackpot.seed,
    betPerLine: bet,
    activeLines: 1,
    rng: gen,
  });
  return res.ok ? res.outcome.totalWin : 0;
}

export const useTournamentStore = create<TournamentState>((set, get) => ({
  registeredId: null,
  startAt: null,
  active: null,
  history: initialHistory,
  notice: null,

  register: (defId, now = Date.now()) => {
    const def = tournamentDef(defId);
    if (!def) return { ok: false, error: 'unknown-tournament' };
    if (get().active && get().active?.phase === 'playing') return { ok: false, error: 'already-playing' };
    if (get().registeredId === defId) return { ok: true };
    const wallet = bank();
    if (wallet.balance < def.entryFee || !wallet.stakeChips(def.entryFee)) {
      set({ notice: 'insufficient' });
      return { ok: false, error: 'insufficient' };
    }
    useSessionStore.getState().record(def.entryFee, 0);
    set({ registeredId: defId, startAt: nextTournamentStart(now), active: null, notice: null });
    audio.chip();
    return { ok: true };
  },

  cancelRegistration: () => {
    const s = get();
    if (!s.registeredId || (s.active && s.active.phase === 'playing')) return;
    const def = tournamentDef(s.registeredId);
    if (def) {
      bank().refundChips(def.entryFee);
      useSessionStore.getState().record(0, def.entryFee);
    }
    set({ registeredId: null, startAt: null, notice: null });
  },

  begin: (now = Date.now()) => {
    const s = get();
    if (!s.registeredId || (s.active && s.active.phase === 'playing')) return false;
    const def = tournamentDef(s.registeredId);
    if (!def) return false;
    rng = createRng(randomSeed());
    const entrants = makeEntrants(def);
    let active: ActiveTournament = {
      def,
      startedAt: now,
      phase: 'playing',
      entrants,
      round: 0,
      result: null,
      lastSummary: '',
    };
    if (def.kind === 'blackjack') {
      active = { ...active, bj: { shoe: createBlackjackShoe(rng), round: null, currentRound: 0, lastSummary: '', lastReturned: 0 } };
      active = startBjRound(active);
    } else if (def.kind === 'poker') {
      active = {
        ...active,
        pk: {
          hand: null,
          handNumber: 0,
          button: 0,
          stacks: Array.from({ length: 6 }, () => def.startingChips),
          out: Array.from({ length: 6 }, () => false),
          eliminated: [],
        },
      };
      active = startPokerTournamentHand(active, 0, 1);
    } else {
      active = { ...active, sl: { spinIndex: 0, lastOutcome: null, lastBotWins: [], lastGrid: null } };
    }
    set({ active, registeredId: null, startAt: null, notice: null });
    return true;
  },

  bjHit: () => {
    const s = get();
    const t = s.active;
    const bj = t?.bj;
    if (!t || t.phase !== 'playing' || !bj || !bj.round || bj.round.phase !== 'player') return;
    const next = playerHit(bj.round, rng);
    if (next.phase === 'dealer' || next.phase === 'settled') {
      const done = finishPlayerBjRound(next, rng);
      const scored = scoreBjRound({ ...t, bj: { ...bj, round: done } }, done);
      const finished = scored.round >= t.def.rounds;
      if (finished) set(finish({ ...scored, bj: { ...(scored.bj as BjRuntime), round: done } }, Date.now()));
      else set({ active: scored });
    } else {
      set({ active: { ...t, bj: { ...bj, round: next } } });
    }
    audio.cardDeal();
  },

  bjStand: () => {
    const s = get();
    const t = s.active;
    const bj = t?.bj;
    if (!t || t.phase !== 'playing' || !bj || !bj.round || bj.round.phase !== 'player') return;
    const stood = playerStand(bj.round);
    const done = finishPlayerBjRound(stood, rng);
    const scored = scoreBjRound({ ...t, bj: { ...bj, round: done } }, done);
    if (scored.round >= t.def.rounds) set(finish({ ...scored, bj: { ...(scored.bj as BjRuntime), round: done } }, Date.now()));
    else set({ active: scored });
    audio.click();
  },

  bjNextRound: () => {
    const s = get();
    const t = s.active;
    if (!t || t.phase !== 'playing' || t.def.kind !== 'blackjack' || !t.bj) return;
    if (t.bj.round && t.bj.round.phase !== 'settled') return;
    if (t.round >= t.def.rounds) {
      set(finish(t, Date.now()));
      return;
    }
    set({ active: startBjRound(t) });
    audio.cardDeal();
  },

  pokerAct: (action) => {
    const s = get();
    const t = s.active;
    const pk = t?.pk;
    if (!t || t.phase !== 'playing' || t.def.kind !== 'poker' || !pk || !pk.hand) return;
    const hand = pk.hand;
    if (hand.phase !== 'betting' || hand.toAct !== 0) return;
    const played = applyAction(hand, 0, action);
    if (played === hand) return;
    let next: ActiveTournament = syncPokerLive(t, played);
    if (played.phase === 'complete') {
      const settled = settlePokerHand(next, played, Date.now());
      if (settled.finished) set(settled.patch);
      else set({ active: settled.active });
      return;
    }
    next = runPokerBots(next);
    const handAfter = (next.pk as PkRuntime).hand as PokerHand;
    if (handAfter.phase === 'complete') {
      const settled = settlePokerHand(next, handAfter, Date.now());
      if (settled.finished) set(settled.patch);
      else set({ active: settled.active });
      return;
    }
    set({ active: next });
    audio.click();
  },

  pokerNextHand: () => {
    const s = get();
    const t = s.active;
    const pk = t?.pk;
    if (!t || t.phase !== 'playing' || t.def.kind !== 'poker' || !pk || !pk.hand) return;
    if (pk.hand.phase !== 'complete') return;
    const nextButton = (pk.button + 1) % 6;
    const next = startPokerTournamentHand(t, nextButton, pk.handNumber + 1);
    const hand = (next.pk as PkRuntime).hand as PokerHand | null;
    if (hand && hand.phase === 'complete') {
      const settled = settlePokerHand(next, hand, Date.now());
      if (settled.finished) set(settled.patch);
      else set({ active: settled.active });
    } else {
      set({ active: next });
    }
    audio.cardDeal();
  },

  slotsSpin: () => {
    const s = get();
    const t = s.active;
    const sl = t?.sl;
    if (!t || t.phase !== 'playing' || t.def.kind !== 'slots' || !sl) return;
    if (sl.spinIndex >= t.def.rounds) return;
    const config = getSlotConfig('classic-slots');
    if (!config) return;
    const res = resolveSpin({
      config,
      balance: 1_000_000_000,
      jackpotPool: config.jackpot.seed,
      betPerLine: t.def.bet,
      activeLines: 1,
      rng,
    });
    if (!res.ok) return;
    const outcome = res.outcome;
    const botWins: number[] = [];
    for (let i = 1; i < 6; i++) botWins.push(botSlotSpin(t.def.bet, rng));
    const entrants = t.entrants.map((e, i) => ({
      ...e,
      score: e.score + (i === 0 ? outcome.totalWin : (botWins[i - 1] ?? 0)),
    }));
    const next: ActiveTournament = {
      ...t,
      entrants,
      round: sl.spinIndex + 1,
      lastSummary: `Tour ${sl.spinIndex + 1}/${t.def.rounds} · gain ${outcome.totalWin} RC · IA max ${Math.max(...botWins)} RC`,
      sl: {
        spinIndex: sl.spinIndex + 1,
        lastOutcome: outcome,
        lastBotWins: botWins,
        lastGrid: outcome.grid.map((col) => [...col]),
      },
    };
    if (next.sl && next.sl.spinIndex >= t.def.rounds) {
      set(finish(next, Date.now()));
    } else {
      set({ active: next });
    }
  },

  forfeit: () => {
    const s = get();
    const t = s.active;
    if (!t || t.phase !== 'playing') return;
    const base = t.def.kind === 'poker' ? pokerFinalEntrants(t) : rankStandings(t.entrants);
    const others = base.filter((r) => !r.isPlayer);
    const me = base.find((r) => r.isPlayer) ?? { id: 'player', name: 'Vous', isPlayer: true, score: 0 };
    const fixed: TournamentStanding[] = [
      ...others.map((r, i) => ({ ...r, rank: i + 1 })),
      { ...me, score: 0, eliminated: true, rank: base.length },
    ];
    set(finish(t, Date.now(), fixed));
  },

  clearResult: () => {
    const s = get();
    if (s.active && s.active.phase === 'finished') set({ active: null });
  },

  clearNotice: () => set({ notice: null }),

  resetForTests: () => {
    saveHistory(storage, []);
    rng = createRng(randomSeed());
    set({ registeredId: null, startAt: null, active: null, history: [], notice: null });
  },
}));

export { TOURNAMENT_DEFS };
