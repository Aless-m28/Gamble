import { create } from 'zustand';
import { audio } from '../audio';
import { browserStorage } from '../economy/walletPersistence';
import { bank } from '../economy/bank';
import { createRng, randomSeed, type Rng } from '../slots/rng';
import { useChallengesStore } from './challengeStore';
import { useCareerStore } from './phase20/careerStore';
import { useProfile } from '../progression/profileStore';
import { cardLabel, dealHighCard, resolveHighCard, type HighCardRound } from './highcard';
import { kenoHits, kenoReturn, drawKeno } from './keno';
import {
  autoPickNumbers,
  isValidLotteryPick,
  loadLotteryTickets,
  lotteryDrawId,
  makeTicket,
  resolveLottery,
  saveLotteryTickets,
  LOTTERY_PRICE,
  type LotteryTicket,
} from './lottery';
import {
  loadPrecisionBest,
  oscillate,
  randomTargetCenter,
  resolveBarStop,
  resolveTargetThrow,
  savePrecisionBest,
  type PrecisionBest,
  type PrecisionOutcome,
} from './precision';
import { addSicboBet, emptySicboBets, resolveSicbo, rollSicboDice, sicboAtRisk, type SicboBets, type SicboDice, type SicboOutcome, type SicboSpot } from './sicbo';
import {
  addWheelBet,
  emptyWheelBets,
  evaluateWheel,
  removeWheelBet,
  segmentName,
  spinWheelIndex,
  wheelAtRisk,
  type WheelBetKey,
  type WheelBets,
  type WheelOutcome,
} from './wheel';

/** Jeux Phase 4c ouverts depuis un objet 3D (écran plein sur la scène 3D). */
export type ArcadeKind = 'wheel' | 'highcard' | 'sicbo' | 'keno' | 'lottery' | 'challenge' | 'barstop' | 'target';

export const ARCADE_KINDS: readonly ArcadeKind[] = ['wheel', 'highcard', 'sicbo', 'keno', 'lottery', 'challenge', 'barstop', 'target'];

export function isArcadeKind(kind: string): kind is ArcadeKind {
  return (ARCADE_KINDS as readonly string[]).includes(kind);
}

export const ARCADE_CHIPS = [10, 20, 50, 100] as const;
export const ARCADE_DEFAULT_BETS = 20;
export const LOTTERY_TABLE_ID = 'bar-lottery';
export const LOTTERY_TABLE_NAME = 'Loto Royal · Loterie virtuelle';

export interface ArcadeBanner {
  won: boolean;
  title: string;
  detail: string;
  net: number;
}

export interface KenoResult {
  picks: number[];
  draw: number[];
  hits: number;
  bet: number;
  returned: number;
}

interface ArcadeState {
  tableId: string | null;
  kind: ArcadeKind | null;
  tableName: string;
  roomName: string;
  chip: number;
  notice: string | null;
  overlay: 'rules' | 'history' | null;
  banner: ArcadeBanner | null;
  roundToken: number;
  busy: boolean;

  // Roue de la fortune
  wheelBets: WheelBets;
  wheelNumber: number;
  wheelSpinning: boolean;
  wheelIndex: number | null;
  wheelLast: WheelOutcome | null;

  // High Card
  hcRound: HighCardRound | null;
  hcBusy: boolean;

  // Sic Bo
  sicboBets: SicboBets;
  sicboDice: SicboDice | null;
  sicboRolling: boolean;
  sicboLast: SicboOutcome | null;

  // Keno
  kenoPicks: number[];
  kenoDraw: number[] | null;
  kenoDrawing: boolean;
  kenoLast: KenoResult | null;

  // Loterie virtuelle
  tickets: LotteryTicket[];
  lotteryPick: number[];
  lotteryNow: number;

  // Précision
  precState: 'idle' | 'running' | 'result';
  precStartedAt: number;
  precSpeed: number;
  precTarget: number;
  precCursor: number;
  precOutcome: PrecisionOutcome | null;
  precBest: PrecisionBest;

  open: (kind: ArcadeKind, tableId: string, tableName: string, roomName: string) => void;
  close: () => void;
  setChip: (chip: number) => void;
  clearNotice: () => void;
  openOverlay: (overlay: 'rules' | 'history') => void;
  closeOverlay: () => void;

  // Roue
  placeWheelBet: (key: WheelBetKey, number?: number) => void;
  undoWheelBet: (key: WheelBetKey) => void;
  clearWheelBets: () => void;
  spinWheel: () => boolean;
  finishWheel: () => void;

  // High Card
  drawHighCard: () => boolean;
  finishHighCard: () => void;

  // Sic Bo
  placeSicboBet: (spot: SicboSpot) => void;
  clearSicboBets: () => void;
  rollSicbo: () => boolean;
  finishSicbo: () => void;

  // Keno
  toggleKenoPick: (n: number) => void;
  clearKenoPicks: () => void;
  playKeno: () => boolean;
  finishKeno: () => void;

  // Loterie
  toggleLotteryPick: (n: number) => void;
  clearLotteryPick: () => void;
  buyLotteryTicket: (auto: boolean, now?: number) => boolean;
  tickLottery: (now?: number) => void;

  // Précision
  startPrecision: (now?: number) => boolean;
  stopPrecision: (now?: number) => void;
}

let rng: Rng = createRng(randomSeed());
let ticketCounter = 0;

function colorWord(outcome: WheelOutcome): string {
  if (outcome.segment.color === 'green') return 'vert';
  return outcome.segment.color === 'red' ? 'rouge' : 'noir';
}

function wheelDetail(o: WheelOutcome): string {
  const seg = `${segmentName(o.segment)} ${colorWord(o)}${o.segment.multiplier ? ' ×2' : ''}`;
  const lines = o.lines.map((l) => (l.result === 'win' ? `${l.label} +${l.returned - l.bet}` : `${l.label} −${l.bet}`));
  return lines.length > 0 ? `${seg} · ${lines.join(', ')}` : `${seg} · aucune mise`;
}

function hcDetail(r: HighCardRound): string {
  const issue = r.result === 'win' ? 'Victoire' : r.result === 'push' ? 'Égalité, mise rendue' : 'Perdue';
  return `Vous ${cardLabel(r.player)} · Croupier ${cardLabel(r.dealer)} · ${issue}`;
}

function sicboDetail(o: SicboOutcome): string {
  const dice = `${o.dice[0]} + ${o.dice[1]} + ${o.dice[2]} = ${o.total}`;
  const lines = o.lines.map((l) => (l.result === 'win' ? `${l.label} +${l.returned - l.bet}` : `${l.label} −${l.bet}`));
  return lines.length > 0 ? `${dice} · ${lines.join(', ')}` : `${dice}`;
}

function kenoDetail(picks: number[], draw: number[], hits: number): string {
  return `Cochés ${picks.join(' ')} · Tirés ${draw.join(' ')} · ${hits} trouvé${hits > 1 ? 's' : ''}`;
}

const PRECISION_NAMES: Record<string, string> = { barstop: 'Arrêt parfait', target: 'Lancer sur cible' };

export const useArcadeStore = create<ArcadeState>((set, get) => ({
  tableId: null,
  kind: null,
  tableName: '',
  roomName: '',
  chip: ARCADE_DEFAULT_BETS,
  notice: null,
  overlay: null,
  banner: null,
  roundToken: 0,
  busy: false,

  wheelBets: emptyWheelBets(),
  wheelNumber: 1,
  wheelSpinning: false,
  wheelIndex: null,
  wheelLast: null,

  hcRound: null,
  hcBusy: false,

  sicboBets: emptySicboBets(),
  sicboDice: null,
  sicboRolling: false,
  sicboLast: null,

  kenoPicks: [],
  kenoDraw: null,
  kenoDrawing: false,
  kenoLast: null,

  tickets: loadLotteryTickets(browserStorage()),
  lotteryPick: [],
  lotteryNow: Date.now(),

  precState: 'idle',
  precStartedAt: 0,
  precSpeed: 1,
  precTarget: 0.5,
  precCursor: 0,
  precOutcome: null,
  precBest: loadPrecisionBest(browserStorage()),

  open: (kind, tableId, tableName, roomName) => {
    rng = createRng(randomSeed());
    const wallet = bank();
    const chip = Math.min(ARCADE_DEFAULT_BETS, Math.max(1, wallet.balance));
    const baseChip = (ARCADE_CHIPS as readonly number[]).filter((c) => c <= wallet.balance).pop() ?? ARCADE_CHIPS[0];
    set({
      tableId,
      kind,
      tableName,
      roomName,
      chip: wallet.balance >= chip ? chip : baseChip,
      notice: null,
      overlay: null,
      banner: null,
      busy: false,
      wheelBets: emptyWheelBets(),
      wheelNumber: 1,
      wheelSpinning: false,
      wheelIndex: null,
      wheelLast: null,
      hcRound: null,
      hcBusy: false,
      sicboBets: emptySicboBets(),
      sicboDice: null,
      sicboRolling: false,
      sicboLast: null,
      kenoPicks: [],
      kenoDraw: null,
      kenoDrawing: false,
      kenoLast: null,
      tickets: loadLotteryTickets(browserStorage()),
      lotteryPick: [],
      lotteryNow: Date.now(),
      precState: 'idle',
      precStartedAt: 0,
      precSpeed: 1,
      precTarget: 0.5,
      precCursor: 0,
      precOutcome: null,
      precBest: loadPrecisionBest(browserStorage()),
      roundToken: get().roundToken + 1,
    });
    if (kind === 'lottery') get().tickLottery();
  },

  close: () => {
    set({
      tableId: null,
      kind: null,
      tableName: '',
      roomName: '',
      notice: null,
      overlay: null,
      banner: null,
      busy: false,
      wheelSpinning: false,
      hcBusy: false,
      sicboRolling: false,
      kenoDrawing: false,
      precState: 'idle',
      precOutcome: null,
      wheelBets: emptyWheelBets(),
      wheelLast: null,
      wheelIndex: null,
      hcRound: null,
      sicboBets: emptySicboBets(),
      sicboDice: null,
      sicboLast: null,
      kenoPicks: [],
      kenoDraw: null,
      kenoLast: null,
      lotteryPick: [],
      roundToken: get().roundToken + 1,
    });
  },

  setChip: (chip) => {
    if (!(ARCADE_CHIPS as readonly number[]).includes(chip)) return;
    const busy = get().wheelSpinning || get().hcBusy || get().sicboRolling || get().kenoDrawing || get().precState === 'running';
    if (busy) return;
    set({ chip, notice: null });
    audio.click();
  },

  clearNotice: () => set({ notice: null }),
  openOverlay: (overlay) => set({ overlay }),
  closeOverlay: () => set({ overlay: null }),

  // ============================================================ ROUE DE LA FORTUNE
  placeWheelBet: (key, number) => {
    const s = get();
    if (s.kind !== 'wheel' || s.wheelSpinning) return;
    const bets = number !== undefined && key === 'number' ? { ...s.wheelBets, number } : s.wheelBets;
    const wallet = bank();
    if (wheelAtRisk(bets) + s.chip > wallet.balance) {
      set({ notice: 'Solde insuffisant pour ajouter ce jeton.', wheelBets: bets, wheelNumber: number ?? s.wheelNumber });
      audio.error();
      return;
    }
    set({ wheelBets: addWheelBet(bets, key, s.chip), wheelNumber: number ?? s.wheelNumber, notice: null, banner: null });
    audio.chip();
  },

  undoWheelBet: (key) => {
    const s = get();
    if (s.kind !== 'wheel' || s.wheelSpinning) return;
    const before = wheelAtRisk(s.wheelBets);
    const bets = removeWheelBet(s.wheelBets, key, s.chip);
    if (wheelAtRisk(bets) === before) return;
    set({ wheelBets: bets, banner: null });
    audio.click();
  },

  clearWheelBets: () => {
    const s = get();
    if (s.kind !== 'wheel' || s.wheelSpinning) return;
    set({ wheelBets: emptyWheelBets(), notice: null, banner: null });
    audio.click();
  },

  spinWheel: () => {
    const s = get();
    if (s.kind !== 'wheel' || s.wheelSpinning) return false;
    const staked = wheelAtRisk(s.wheelBets);
    if (staked <= 0) {
      set({ notice: 'Placez au moins un jeton sur la roue avant de la lancer.', banner: null });
      audio.error();
      return false;
    }
    if (!bank().stakeChips(staked)) {
      set({ notice: 'Solde insuffisant pour cette mise.' });
      audio.error();
      return false;
    }
    const index = spinWheelIndex(rng);
    const outcome = evaluateWheel(s.wheelBets, index);
    set({ wheelSpinning: true, busy: true, wheelIndex: null, wheelLast: outcome, banner: null, notice: null, roundToken: s.roundToken + 1 });
    audio.rouletteSpin(3.2);
    return true;
  },

  finishWheel: () => {
    const s = get();
    if (s.kind !== 'wheel' || !s.wheelSpinning || !s.wheelLast) return;
    const o = s.wheelLast;
    const detail = wheelDetail(o);
    bank().settleTableRound({
      game: 'wheel',
      tableId: s.tableId ?? '',
      tableName: s.tableName,
      detail,
      staked: o.staked,
      returned: o.returned,
    });
    const net = o.net;
    if (net > 0) audio.winSmall();
    else audio.lose();
    set({
      wheelSpinning: false,
      busy: false,
      wheelIndex: o.index,
      wheelBets: emptyWheelBets(),
      banner: {
        won: net > 0,
        title: net > 0 ? 'Gain sur la roue !' : 'Perdu',
        detail: `${segmentName(o.segment)} ${colorWord(o)}${o.segment.multiplier ? ' ×2' : ''} · ${detail}`,
        net,
      },
      roundToken: s.roundToken + 1,
    });
    useChallengesStore.getState().record('wheel-spin', 1);
  },

  // ============================================================ HIGH CARD
  drawHighCard: () => {
    const s = get();
    if (s.kind !== 'highcard' || s.hcBusy) return false;
    const wallet = bank();
    if (wallet.balance < s.chip || !wallet.stakeChips(s.chip)) {
      set({ notice: 'Solde insuffisant pour cette mise.' });
      audio.error();
      return false;
    }
    const { player, dealer } = dealHighCard(rng);
    const round = resolveHighCard(s.chip, player, dealer);
    set({ hcRound: round, hcBusy: true, busy: true, banner: null, notice: null, roundToken: s.roundToken + 1 });
    audio.cardDeal();
    audio.cardDeal();
    return true;
  },

  finishHighCard: () => {
    const s = get();
    if (s.kind !== 'highcard' || !s.hcBusy || !s.hcRound) return;
    const r = s.hcRound;
    const detail = hcDetail(r);
    bank().settleTableRound({
      game: 'highcard',
      tableId: s.tableId ?? '',
      tableName: s.tableName,
      detail,
      staked: r.staked,
      returned: r.returned,
    });
    if (r.result === 'win') audio.winSmall();
    else if (r.result === 'push') audio.chip();
    else audio.lose();
    set({
      hcBusy: false,
      busy: false,
      banner: {
        won: r.result === 'win',
        title: r.result === 'win' ? 'Duel gagné !' : r.result === 'push' ? 'Égalité' : 'Duel perdu',
        detail,
        net: r.net,
      },
      roundToken: s.roundToken + 1,
    });
    if (r.result === 'win') useChallengesStore.getState().record('highcard-win', 1);
  },

  // ============================================================ SIC BO
  placeSicboBet: (spot) => {
    const s = get();
    if (s.kind !== 'sicbo' || s.sicboRolling) return;
    const wallet = bank();
    if (sicboAtRisk(s.sicboBets) + s.chip > wallet.balance) {
      set({ notice: 'Solde insuffisant pour ajouter ce jeton.' });
      audio.error();
      return;
    }
    set({ sicboBets: addSicboBet(s.sicboBets, spot, s.chip), notice: null, banner: null });
    audio.chip();
  },

  clearSicboBets: () => {
    const s = get();
    if (s.kind !== 'sicbo' || s.sicboRolling) return;
    set({ sicboBets: emptySicboBets(), notice: null, banner: null });
    audio.click();
  },

  rollSicbo: () => {
    const s = get();
    if (s.kind !== 'sicbo' || s.sicboRolling) return false;
    const staked = sicboAtRisk(s.sicboBets);
    if (staked <= 0) {
      set({ notice: 'Placez au moins une mise avant de lancer les trois dés.', banner: null });
      audio.error();
      return false;
    }
    if (!bank().stakeChips(staked)) {
      set({ notice: 'Solde insuffisant pour cette mise.' });
      audio.error();
      return false;
    }
    const dice = rollSicboDice(rng);
    const outcome = resolveSicbo(s.sicboBets, dice);
    set({ sicboRolling: true, busy: true, sicboDice: dice, sicboLast: outcome, banner: null, notice: null, roundToken: s.roundToken + 1 });
    audio.diceRoll(1.5);
    return true;
  },

  finishSicbo: () => {
    const s = get();
    if (s.kind !== 'sicbo' || !s.sicboRolling || !s.sicboLast) return;
    const o = s.sicboLast;
    const detail = sicboDetail(o);
    bank().settleTableRound({
      game: 'sicbo',
      tableId: s.tableId ?? '',
      tableName: s.tableName,
      detail,
      staked: o.staked,
      returned: o.returned,
    });
    if (o.net > 0) audio.winSmall();
    else audio.lose();
    set({
      sicboRolling: false,
      busy: false,
      sicboBets: emptySicboBets(),
      banner: {
        won: o.net > 0,
        title: o.net > 0 ? 'Gain au Sic Bo !' : 'Perdu',
        detail,
        net: o.net,
      },
      roundToken: s.roundToken + 1,
    });
    if (o.net > 0) useChallengesStore.getState().record('sicbo-win', 1);
    useCareerStore.getState().recordSicbo({ net: o.net });
    useProfile.getState().recordGame({ game: 'sicbo', label: 'Sic Bo', bet: o.staked, win: o.returned, detail });
  },

  // ============================================================ KENO
  toggleKenoPick: (n) => {
    const s = get();
    if (s.kind !== 'keno' || s.kenoDrawing) return;
    if (!Number.isInteger(n) || n < 1 || n > 80) return;
    if (s.kenoPicks.includes(n)) {
      set({ kenoPicks: s.kenoPicks.filter((v) => v !== n), notice: null, banner: null });
    } else if (s.kenoPicks.length >= 10) {
      set({ notice: 'Maximum 10 numéros par ticket Keno.' });
      audio.error();
      return;
    } else {
      set({ kenoPicks: [...s.kenoPicks, n].sort((a, b) => a - b), notice: null, banner: null });
    }
    audio.click();
  },

  clearKenoPicks: () => {
    const s = get();
    if (s.kind !== 'keno' || s.kenoDrawing) return;
    set({ kenoPicks: [], notice: null, banner: null });
    audio.click();
  },

  playKeno: () => {
    const s = get();
    if (s.kind !== 'keno' || s.kenoDrawing) return false;
    if (s.kenoPicks.length < 1) {
      set({ notice: 'Cochez au moins 1 numéro (1 à 10) avant de lancer le tirage.', banner: null });
      audio.error();
      return false;
    }
    const wallet = bank();
    if (wallet.balance < s.chip || !wallet.stakeChips(s.chip)) {
      set({ notice: 'Solde insuffisant pour ce ticket.' });
      audio.error();
      return false;
    }
    const draw = drawKeno(rng);
    set({ kenoDraw: draw, kenoDrawing: true, busy: true, banner: null, notice: null, kenoLast: null, roundToken: s.roundToken + 1 });
    audio.rouletteSpin(2.4);
    return true;
  },

  finishKeno: () => {
    const s = get();
    if (s.kind !== 'keno' || !s.kenoDrawing || !s.kenoDraw) return;
    const picks = [...s.kenoPicks];
    const draw = s.kenoDraw;
    const hits = kenoHits(picks, draw);
    const returned = kenoReturn(picks, draw, s.chip);
    const detail = kenoDetail(picks, draw, hits);
    bank().settleTableRound({
      game: 'keno',
      tableId: s.tableId ?? '',
      tableName: s.tableName,
      detail,
      staked: s.chip,
      returned,
    });
    if (returned > 0) audio.winSmall();
    else audio.lose();
    set({
      kenoDrawing: false,
      busy: false,
      kenoPicks: [],
      kenoLast: { picks, draw, hits, bet: s.chip, returned },
      banner: {
        won: returned > 0,
        title: returned > s.chip ? 'Gain au Keno !' : returned > 0 ? 'Mise remboursée' : 'Perdu',
        detail: `${hits} numéro${hits > 1 ? 's' : ''} trouvé${hits > 1 ? 's' : ''} sur ${picks.length}`,
        net: returned - s.chip,
      },
      roundToken: s.roundToken + 1,
    });
    useChallengesStore.getState().record('keno-hits', hits);
    useCareerStore.getState().recordKeno({ hits, net: returned - s.chip });
    useProfile.getState().recordGame({ game: 'keno', label: 'Keno', bet: s.chip, win: returned, detail });
  },

  // ============================================================ LOTERIE VIRTUELLE
  toggleLotteryPick: (n) => {
    const s = get();
    if (!Number.isInteger(n) || n < 1 || n > 49) return;
    if (s.lotteryPick.includes(n)) {
      set({ lotteryPick: s.lotteryPick.filter((v) => v !== n), notice: null });
    } else if (s.lotteryPick.length >= 5) {
      set({ notice: 'Un billet comporte 5 numéros : retirez-en un pour en choisir un autre.' });
      audio.error();
      return;
    } else {
      set({ lotteryPick: [...s.lotteryPick, n].sort((a, b) => a - b), notice: null });
    }
    audio.click();
  },

  clearLotteryPick: () => {
    set({ lotteryPick: [], notice: null });
    audio.click();
  },

  buyLotteryTicket: (auto, now = Date.now()) => {
    const s = get();
    const numbers = auto ? autoPickNumbers(randomSeed()) : s.lotteryPick;
    if (!isValidLotteryPick(numbers)) {
      set({ notice: 'Choisissez 5 numéros entre 1 et 49, ou activez le choix automatique.' });
      audio.error();
      return false;
    }
    const wallet = bank();
    if (wallet.balance < LOTTERY_PRICE || !wallet.stakeChips(LOTTERY_PRICE)) {
      set({ notice: `Solde insuffisant : un billet coûte ${LOTTERY_PRICE} RC.` });
      audio.error();
      return false;
    }
    ticketCounter += 1;
    const ticket = makeTicket(lotteryDrawId(now), numbers, auto, now, randomSeed() + ticketCounter);
    const tickets = [...s.tickets, ticket];
    saveLotteryTickets(browserStorage(), tickets);
    set({ tickets, lotteryPick: [], notice: null, banner: null, lotteryNow: now, roundToken: s.roundToken + 1 });
    audio.chip();
    useChallengesStore.getState().record('lottery-ticket', 1);
    return true;
  },

  tickLottery: (now = Date.now()) => {
    const s = get();
    const { tickets, resolved } = resolveLottery(s.tickets, now);
    if (resolved.length === 0) {
      if (s.kind === 'lottery') set({ lotteryNow: now });
      return;
    }
    let gained = 0;
    for (const t of resolved) {
      bank().settleTableRound({
        game: 'lottery',
        tableId: LOTTERY_TABLE_ID,
        tableName: LOTTERY_TABLE_NAME,
        detail: `Ticket ${t.numbers.join(' ')} · tirage ${t.drawId} (${(t.drawNumbers ?? []).join(' ')}) · ${t.hits} n° · ${t.prize > 0 ? `gain ${t.prize} RC` : 'perdu'}`,
        staked: t.price,
        returned: t.prize,
      });
      gained += t.prize;
    }
    saveLotteryTickets(browserStorage(), tickets);
    if (gained > 0) audio.winSmall();
    else audio.lose();
    const best = [...resolved].sort((a, b) => b.prize - a.prize)[0]!;
    set({
      tickets,
      lotteryNow: now,
      banner: {
        won: best.prize > 0,
        title: best.prize > 0 ? 'Ticket gagnant !' : 'Tirage effectué',
        detail: `${resolved.length} billet${resolved.length > 1 ? 's' : ''} réglé${resolved.length > 1 ? 's' : ''} · meilleur billet : ${best.hits} n°`,
        net: best.prize - best.price,
      },
      roundToken: s.roundToken + 1,
    });
  },

  // ============================================================ MINI-JEUX DE PRÉCISION
  startPrecision: (now = Date.now()) => {
    const s = get();
    if (s.kind !== 'barstop' && s.kind !== 'target') return false;
    if (s.precState === 'running') return false;
    const wallet = bank();
    if (wallet.balance < s.chip || !wallet.stakeChips(s.chip)) {
      set({ notice: 'Solde insuffisant pour cette partie.' });
      audio.error();
      return false;
    }
    const speed = s.kind === 'barstop' ? 0.75 + rng() * 0.35 : 0.8 + rng() * 0.4;
    const target = s.kind === 'target' ? randomTargetCenter(rng) : 0.5;
    set({
      precState: 'running',
      precStartedAt: now,
      precSpeed: speed,
      precTarget: target,
      precCursor: s.kind === 'barstop' ? 0.5 : 0,
      precOutcome: null,
      busy: true,
      banner: null,
      notice: null,
      roundToken: s.roundToken + 1,
    });
    audio.click();
    return true;
  },

  stopPrecision: (now = Date.now()) => {
    const s = get();
    if (s.kind !== 'barstop' && s.kind !== 'target') return;
    if (s.precState !== 'running') return;
    const cursor = oscillate(now - s.precStartedAt, s.precSpeed);
    const outcome = s.kind === 'barstop' ? resolveBarStop(cursor, s.chip) : resolveTargetThrow(cursor, s.precTarget, s.chip);
    const gameName = PRECISION_NAMES[s.kind] ?? 'Précision';
    const detail = `${gameName} · ${outcome.zone} (écart ${(outcome.distance * 100).toFixed(1)} %)`;
    bank().settleTableRound({
      game: 'precision',
      tableId: s.tableId ?? '',
      tableName: s.tableName,
      detail,
      staked: outcome.staked,
      returned: outcome.returned,
    });
    if (outcome.multiplier > 0) audio.winSmall();
    else audio.lose();
    const prev = s.precBest;
    const nextBest: PrecisionBest = {
      barstop: s.kind === 'barstop' ? (prev.barstop === null ? outcome.distance : Math.min(prev.barstop, outcome.distance)) : prev.barstop,
      target: s.kind === 'target' ? (prev.target === null ? outcome.distance : Math.min(prev.target, outcome.distance)) : prev.target,
      wins: prev.wins + (outcome.multiplier > 0 ? 1 : 0),
    };
    savePrecisionBest(browserStorage(), nextBest);
    set({
      precState: 'result',
      precCursor: cursor,
      precOutcome: outcome,
      precBest: nextBest,
      busy: false,
      banner: {
        won: outcome.multiplier > 0,
        title: outcome.multiplier > 0 ? `${outcome.zone} !` : 'Raté',
        detail,
        net: outcome.net,
      },
      roundToken: s.roundToken + 1,
    });
    if (outcome.multiplier > 0) useChallengesStore.getState().record('precision-win', 1);
  },
}));
