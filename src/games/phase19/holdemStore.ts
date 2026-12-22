import { create } from 'zustand';
import { audio } from '../../audio';
import { bank } from '../../economy/bank';
import { useSessionStore } from '../../economy/session';
import { useProfile } from '../../progression/profileStore';
import { useCareerStore } from '../phase20/careerStore';
import { createRng, randomSeed, type Rng } from '../../slots/rng';
import { clearHoldemResume, holdemSnapshotFromState, saveHoldemResume } from '../phase42/resumeHoldem';
import { applyAction, startHand, type PokerAction, type PokerHand } from '../poker';
import { decideBotAction } from '../pokerBots';
import { isGrandSoir } from '../phase29/grandSoir';
import {
  HOLDEM_BUY_IN,
  HOLDEM_EXHIBITION_CAP,
  HOLDEM_EXHIBITION_SEATS,
  HOLDEM_RAISE_CAP,
  HOLDEM_SEATS_DEFS,
  HOLDEM_STACK,
  equityPercent,
  holdemBlinds,
  potOddsPercent,
} from './holdem';

/**
 * Session de Texas Hold'em 6-max (Phase 19) : 5 adversaires IA, blindes qui
 * montent toutes les 5 mains, cotes du pot et équité estimées, achat de
 * session en Royal Chips et reversement des jetons restants à la sortie.
 */
export interface HoldemBanner {
  won: boolean;
  detail: string;
  net: number;
}

export interface HoldemState {
  active: boolean;
  finished: 'busted' | 'cashed' | null;
  handNumber: number;
  button: number;
  stacks: number[];
  out: boolean[];
  hand: PokerHand | null;
  banner: HoldemBanner | null;
  potOdds: number;
  equity: number;
  notice: string | null;
  cashout: number;
  /** Soir d'exhibition : 5 IA fortes, plafond de relance à 1 000 et relances plus larges. */
  exhibition: boolean;
  start: () => boolean;
  leave: () => number;
  nextHand: () => boolean;
  act: (action: PokerAction) => void;
  refreshOdds: (iterations?: number) => void;
  clearNotice: () => void;
  resetForTests: () => void;
}

let rng: Rng = createRng(randomSeed());

function seatsFrom(stacks: readonly number[], out: readonly boolean[], exhibition: boolean) {
  const defs = exhibition ? HOLDEM_EXHIBITION_SEATS : HOLDEM_SEATS_DEFS;
  return defs.map((s, i) => ({ ...s, stack: stacks[i] ?? 0, out: out[i] ?? false }));
}

function freshState() {
  return {
    active: false,
    finished: null as HoldemState['finished'],
    handNumber: 0,
    button: 0,
    stacks: [HOLDEM_STACK, HOLDEM_STACK, HOLDEM_STACK, HOLDEM_STACK, HOLDEM_STACK, HOLDEM_STACK],
    out: [false, false, false, false, false, false],
    hand: null as PokerHand | null,
    banner: null as HoldemBanner | null,
    potOdds: 0,
    equity: 0,
    notice: null as string | null,
    cashout: 0,
    exhibition: false,
  };
}

function cashoutFor(stacks: readonly number[], out: readonly boolean[]): number {
  if (out[0]) return 0;
  const chips = Math.max(0, stacks[0] ?? 0);
  return Math.floor((chips * HOLDEM_BUY_IN) / HOLDEM_STACK);
}

function startNextHand(state: HoldemState, handNumber: number, button: number): Partial<HoldemState> {
  const blinds = holdemBlinds(handNumber);
  const hand = startHand(
    seatsFrom(state.stacks, state.out, state.exhibition),
    { handNumber, button, smallBlind: blinds.smallBlind, bigBlind: blinds.bigBlind, maxBetCap: state.exhibition ? HOLDEM_EXHIBITION_CAP : HOLDEM_RAISE_CAP },
    rng,
  );
  return { hand, handNumber, button, banner: null, potOdds: 0, equity: 0, notice: null };
}

function completeHand(hand: PokerHand): Partial<HoldemState> {
  const stacks = hand.players.map((p) => p.stack);
  const out = hand.players.map((p) => p.out || p.stack <= 0);
  const human = hand.players[0];
  const humanWon = hand.outcome?.winnings[0] ?? 0;
  const net = humanWon - (human?.totalBet ?? 0);
  if (net > 0) useCareerStore.getState().recordHoldemWin();
  const banner: HoldemBanner = {
    won: humanWon > 0,
    detail: hand.log[hand.log.length - 1] ?? '',
    net,
  };
  const alive = out.filter((o) => !o).length;
  if (out[0] || alive <= 1) {
    const cashout = cashoutFor(stacks, out);
    if (cashout > 0) {
      bank().creditChips(cashout, 'Sortie Hold’em 6-max (jetons restants)', 'bonus');
      useSessionStore.getState().record(0, cashout);
    }
    useProfile.getState().recordGame({
      game: 'poker',
      label: 'Texas Hold’em 6-max',
      bet: HOLDEM_BUY_IN,
      win: cashout,
      detail: out[0] ? 'Éliminé au Hold’em 6-max' : 'Tapis remporté au Hold’em 6-max',
    });
    audio.lose();
    return { stacks, out, hand, banner, active: false, finished: out[0] ? 'busted' : 'cashed', cashout, potOdds: 0, equity: 0 };
  }
  return { stacks, out, hand, banner, potOdds: 0, equity: 0 };
}

function runBots(handIn: PokerHand): PokerHand {
  let hand = handIn;
  let guard = 0;
  while (hand.phase === 'betting' && hand.toAct > 0 && guard < 1000) {
    const idx = hand.toAct;
    const action = decideBotAction(hand, idx, rng);
    const next = applyAction(hand, idx, action);
    if (next === hand) break;
    hand = next;
    guard += 1;
  }
  return hand;
}

export const useHoldemStore = create<HoldemState>((set, get) => ({
  ...freshState(),

  start: () => {
    if (get().active) return false;
    const wallet = bank();
    if (wallet.balance < HOLDEM_BUY_IN || !wallet.stakeChips(HOLDEM_BUY_IN)) {
      set({ notice: 'insufficient' });
      return false;
    }
    useSessionStore.getState().record(HOLDEM_BUY_IN, 0);
    rng = createRng(randomSeed());
    const exhibition = isGrandSoir();
    const fresh = freshState();
    if (exhibition) useCareerStore.getState().recordExhibition();
    const base = { ...fresh, active: true, exhibition, stacks: [HOLDEM_STACK, HOLDEM_STACK, HOLDEM_STACK, HOLDEM_STACK, HOLDEM_STACK, HOLDEM_STACK], out: [false, false, false, false, false, false] };
    const partial = startNextHand(base as HoldemState, 1, 0);
    const hand = runBots(partial.hand as PokerHand);
    const after = hand.phase === 'complete' ? completeHand(hand) : { hand };
    set({ ...partial, exhibition, ...after, active: after.active ?? true });
    get().refreshOdds();
    return true;
  },

  leave: () => {
    const s = get();
    if (!s.active) return 0;
    const cashout = cashoutFor(s.stacks, s.out);
    if (cashout > 0) {
      bank().creditChips(cashout, 'Sortie Hold’em 6-max (jetons restants)', 'bonus');
      useSessionStore.getState().record(0, cashout);
    }
    useProfile.getState().recordGame({
      game: 'poker',
      label: 'Texas Hold’em 6-max',
      bet: HOLDEM_BUY_IN,
      win: cashout,
      detail: 'Session quittée au Hold’em 6-max',
    });
    set({ active: false, hand: null, finished: 'cashed', cashout, banner: null, potOdds: 0, equity: 0 });
    return cashout;
  },

  nextHand: () => {
    const s = get();
    if (!s.active || s.finished) return false;
    if (s.hand && s.hand.phase !== 'complete') return false;
    const nextButton = (s.button + 1) % s.stacks.length;
    const partial = startNextHand(s, s.handNumber + 1, nextButton);
    const hand = runBots(partial.hand as PokerHand);
    if (hand.phase === 'complete') {
      const after = completeHand(hand);
      set({ ...partial, ...after, ...(after.active === false ? {} : { active: true }) });
    } else {
      set({ ...partial, hand });
    }
    get().refreshOdds();
    return true;
  },

  act: (action) => {
    const s = get();
    const hand = s.hand;
    if (!s.active || !hand || hand.phase !== 'betting' || hand.toAct !== 0) return;
    const played = applyAction(hand, 0, action);
    if (played === hand) return;
    audio.click();
    const afterBots = runBots(played);
    if (afterBots.phase === 'complete') {
      const after = completeHand(afterBots);
      set({ ...after });
    } else {
      set({ hand: afterBots, notice: null });
    }
    get().refreshOdds();
  },

  refreshOdds: (iterations = 140) => {
    const s = get();
    const hand = s.hand;
    if (!hand || !s.active || hand.phase !== 'betting' || hand.toAct !== 0) {
      set({ potOdds: 0, equity: 0 });
      return;
    }
    const odds = potOddsPercent(hand, 0);
    const eq = equityPercent(hand, 0, rng, iterations);
    set({ potOdds: odds, equity: eq });
  },

  clearNotice: () => set({ notice: null }),

  resetForTests: () => set({ ...freshState() }),
}));

// Phase 42 — snapshot de session Hold'em (main en cours ou session active entre deux mains).
useHoldemStore.subscribe((s) => {
  const snap = holdemSnapshotFromState(s);
  if (snap) saveHoldemResume(snap);
  else clearHoldemResume();
});
