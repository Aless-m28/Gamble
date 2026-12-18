import { create } from 'zustand';
import { audio } from '../audio';
import { getRoom } from '../data/rooms';
import { getTable } from '../data/tables';
import { useWallet } from '../economy/walletStore';
import { createRng, randomSeed, type Rng } from '../slots/rng';
import {
  baccaratPayouts,
  bankerDraws,
  createBaccaratShoe,
  playBaccarat,
  shouldReshuffleBaccarat,
  type BaccaratBets,
  type BaccaratPayouts,
  type BaccaratRoundResult,
} from './baccarat';
import {
  activeHand,
  canDouble,
  canSplit,
  createBlackjackShoe,
  declineInsurance,
  handValue,
  playDealer,
  playerDouble,
  playerHit,
  playerSplit,
  playerStand,
  shouldReshuffle,
  startBlackjackRound,
  takeInsurance,
  type BlackjackRound,
  type Card,
} from './blackjack';
import {
  addRouletteBet,
  drawRouletteNumber,
  evaluateRoulette,
  isValidRouletteBet,
  rouletteBetLabel,
  totalRouletteBet,
  type RouletteBet,
  type RouletteBetType,
  type RouletteRoundResult,
} from './roulette';

export type TableGameKind = 'roulette' | 'blackjack' | 'baccarat';
export type TableOverlay = 'history' | 'rules' | null;

export const ROULETTE_CHIPS = [5, 10, 25, 50, 100, 250] as const;
export const BLACKJACK_CHIPS = [10, 25, 50, 100, 250, 500] as const;
export const BACCARAT_CHIPS = [20, 40, 100, 200, 500] as const;

export type RouletteMatMode = 'straight' | 'split' | 'corner' | 'street';

export interface TableResultBanner {
  won: boolean;
  title: string;
  detail: string;
  net: number;
}

interface TableSessionState {
  tableId: string | null;
  kind: TableGameKind | null;
  tableName: string;
  roomName: string;
  chip: number;
  notice: string | null;
  overlay: TableOverlay;

  // --- Roulette
  roulettePhase: 'betting' | 'spinning' | 'result';
  rouletteBets: RouletteBet[];
  rouletteLastBets: RouletteBet[];
  rouletteMode: RouletteMatMode;
  rouletteResult: RouletteRoundResult | null;
  rouletteHistory: number[];
  rouletteSpinToken: number;
  roulettePendingStake: number;

  // --- Blackjack
  bjBet: number;
  bjLastBet: number;
  bjShoe: Card[];
  bjRound: BlackjackRound | null;
  bjBusy: boolean;

  // --- Baccarat
  baBetting: BaccaratBets;
  baLastBets: BaccaratBets;
  baShoe: Card[];
  baPhase: 'betting' | 'dealing' | 'result';
  baRound: BaccaratRoundResult | null;
  baPayouts: BaccaratPayouts | null;
  baDealToken: number;
  baPendingStake: number;

  // --- Commun
  banner: TableResultBanner | null;
  roundToken: number;

  enterTable: (tableId: string) => boolean;
  leaveTable: () => boolean;
  setChip: (chip: number) => void;
  clearNotice: () => void;
  openOverlay: (overlay: Exclude<TableOverlay, null>) => void;
  closeOverlay: () => void;

  // Roulette
  setRouletteMode: (mode: RouletteMatMode) => void;
  placeRouletteBet: (type: RouletteBetType, numbers: number[]) => void;
  undoRouletteBet: () => void;
  clearRouletteBets: () => void;
  maxRouletteChip: () => void;
  repeatRouletteBets: () => void;
  spinRoulette: (forcedResult?: number) => boolean;
  finishRoulette: () => void;

  // Blackjack
  setBjBet: (amount: number) => void;
  bjMaxBet: () => void;
  bjRepeatBet: () => void;
  dealBlackjack: (forcedShoe?: Card[]) => boolean;
  takeInsurance: (accept: boolean) => void;
  bjHit: () => void;
  bjStand: () => void;
  bjDouble: () => void;
  bjSplit: () => void;
  bjStepDealer: () => void;
  bjClearRound: () => void;

  // Baccarat
  placeBaccaratBet: (side: keyof BaccaratBets) => void;
  undoBaccaratBet: (side: keyof BaccaratBets) => void;
  clearBaccaratBets: () => void;
  baMaxBet: (side: keyof BaccaratBets) => void;
  repeatBaccaratBets: () => void;
  dealBaccarat: (forcedShoe?: Card[]) => boolean;
  finishBaccarat: () => void;
}

let rng: Rng = createRng(randomSeed());

export function tableChipsFor(kind: TableGameKind): readonly number[] {
  if (kind === 'baccarat') return BACCARAT_CHIPS;
  if (kind === 'blackjack') return BLACKJACK_CHIPS;
  return ROULETTE_CHIPS;
}

export function tableGameKind(tableId: string | null): TableGameKind | null {
  if (!tableId) return null;
  const def = getTable(tableId);
  if (!def) return null;
  return def.kind === 'roulette' || def.kind === 'blackjack' || def.kind === 'baccarat' ? def.kind : null;
}

function largestChipAtMost(chips: readonly number[], max: number): number | null {
  let best: number | null = null;
  for (const c of chips) if (c <= max) best = c;
  return best;
}

function baccaratEmptyBets(): BaccaratBets {
  return { player: 0, banker: 0, tie: 0 };
}

function baccaratTotalBets(bets: BaccaratBets): number {
  return bets.player + bets.banker + bets.tie;
}

function cardText(card: Card): string {
  return `${card.rank}${card.suit}`;
}

function bjDetail(round: BlackjackRound): string {
  const dealer = handValue(round.dealer);
  const parts: string[] = [];
  for (const hand of round.hands) {
    const v = handValue(hand.cards);
    const label = hand.result === 'blackjack' ? 'Blackjack' : `${v.total}`;
    const suffix = hand.result === 'win' ? 'gagne' : hand.result === 'push' ? 'égalité' : hand.result === 'lose' ? 'perd' : '';
    parts.push(`${label} ${suffix}`.trim());
  }
  return `Joueur : ${parts.join(' / ')} · Croupier : ${dealer.total} (${round.dealer.map(cardText).join(' ')})`;
}

function baccaratDetail(round: BaccaratRoundResult): string {
  const outcome = round.outcome === 'player' ? 'Joueur gagne' : round.outcome === 'banker' ? 'Banque gagne' : 'Égalité';
  return `Joueur ${round.playerTotal} · Banque ${round.bankerTotal} · ${outcome}`;
}

function rouletteColorText(n: number): string {
  if (n === 0) return 'vert';
  const red = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36].includes(n);
  return red ? 'rouge' : 'noir';
}

export const useTableStore = create<TableSessionState>((set, get) => ({
  tableId: null,
  kind: null,
  tableName: '',
  roomName: '',
  chip: 10,
  notice: null,
  overlay: null,

  roulettePhase: 'betting',
  rouletteBets: [],
  rouletteLastBets: [],
  rouletteMode: 'straight',
  rouletteResult: null,
  rouletteHistory: [],
  rouletteSpinToken: 0,
  roulettePendingStake: 0,

  bjBet: 50,
  bjLastBet: 50,
  bjShoe: [],
  bjRound: null,
  bjBusy: false,

  baBetting: baccaratEmptyBets(),
  baLastBets: baccaratEmptyBets(),
  baShoe: [],
  baPhase: 'betting',
  baRound: null,
  baPayouts: null,
  baDealToken: 0,
  baPendingStake: 0,

  banner: null,
  roundToken: 0,

  enterTable: (tableId) => {
    const def = getTable(tableId);
    const kind = tableGameKind(tableId);
    if (!def || !kind) return false;
    rng = createRng(randomSeed());
    const chips = tableChipsFor(kind);
    const wallet = useWallet.getState();
    let chip = chips[Math.min(1, chips.length - 1)] ?? 10;
    if (kind === 'roulette') chip = 10;
    if (chip > wallet.balance) chip = largestChipAtMost(chips, wallet.balance) ?? chips[0] ?? 1;
    const bet = kind === 'blackjack' ? Math.min(50, Math.max(10, wallet.balance)) : 50;
    set({
      tableId,
      kind,
      tableName: def.name,
      roomName: getRoom(def.room).name,
      chip,
      notice: null,
      overlay: null,
      roulettePhase: 'betting',
      rouletteBets: [],
      rouletteLastBets: [],
      rouletteResult: null,
      rouletteHistory: [],
      rouletteMode: 'straight',
      roulettePendingStake: 0,
      bjBet: bet,
      bjLastBet: bet,
      bjRound: null,
      bjBusy: false,
      baBetting: baccaratEmptyBets(),
      baLastBets: baccaratEmptyBets(),
      baPhase: 'betting',
      baRound: null,
      baPayouts: null,
      baPendingStake: 0,
      banner: null,
      roundToken: get().roundToken + 1,
    });
    return true;
  },

  leaveTable: () => {
    const s = get();
    if (s.roulettePhase === 'spinning' || s.baPhase === 'dealing' || (s.bjRound && (s.bjRound.phase === 'dealer' || s.bjBusy))) {
      return false;
    }
    set({ tableId: null, kind: null, tableName: '', roomName: '', overlay: null, notice: null, banner: null });
    return true;
  },

  setChip: (chip) => {
    const kind = get().kind;
    if (!kind) return;
    if (!tableChipsFor(kind).includes(chip)) return;
    set({ chip, notice: null });
    audio.click();
  },

  clearNotice: () => set({ notice: null }),
  openOverlay: (overlay) => set({ overlay }),
  closeOverlay: () => set({ overlay: null }),

  // ============================================================ ROULETTE
  setRouletteMode: (mode) => {
    set({ rouletteMode: mode, notice: null });
    audio.click();
  },

  placeRouletteBet: (type, numbers) => {
    const s = get();
    if (s.kind !== 'roulette' || s.roulettePhase === 'spinning') return;
    if (!isValidRouletteBet(type, numbers)) return;
    const wallet = useWallet.getState();
    const current = totalRouletteBet(s.rouletteBets);
    if (current + s.chip > wallet.balance) {
      set({ notice: 'Solde insuffisant pour ajouter ce jeton.' });
      audio.error();
      return;
    }
    const bets = addRouletteBet(s.rouletteBets, type, numbers, s.chip);
    set({ rouletteBets: bets, notice: null, banner: null, roulettePhase: 'betting' });
    audio.chip();
  },

  undoRouletteBet: () => {
    const s = get();
    if (s.kind !== 'roulette' || s.roulettePhase === 'spinning' || s.rouletteBets.length === 0) return;
    const bets = [...s.rouletteBets];
    const last = bets[bets.length - 1];
    if (!last) return;
    const nextAmount = Math.max(0, last.amount - s.chip);
    if (nextAmount === 0) bets.pop();
    else bets[bets.length - 1] = { ...last, amount: nextAmount };
    set({ rouletteBets: bets, banner: null, roulettePhase: 'betting' });
    audio.click();
  },

  clearRouletteBets: () => {
    const s = get();
    if (s.kind !== 'roulette' || s.roulettePhase === 'spinning') return;
    set({ rouletteBets: [], notice: null, banner: null });
    audio.click();
  },

  maxRouletteChip: () => {
    const s = get();
    if (s.kind !== 'roulette') return;
    const wallet = useWallet.getState();
    if (s.roulettePhase === 'spinning') return;
    const remaining = wallet.balance - totalRouletteBet(s.rouletteBets);
    const best = largestChipAtMost(ROULETTE_CHIPS, remaining);
    if (best === null) {
      set({ notice: 'Solde insuffisant : aucune mise possible.' });
      audio.error();
      return;
    }
    set({ chip: best, notice: null });
    audio.click();
  },

  repeatRouletteBets: () => {
    const s = get();
    if (s.kind !== 'roulette' || s.roulettePhase === 'spinning') return;
    if (s.rouletteLastBets.length === 0) return;
    const wallet = useWallet.getState();
    const total = totalRouletteBet(s.rouletteLastBets);
    if (total > wallet.balance) {
      set({ notice: 'Solde insuffisant pour répéter la mise précédente.' });
      audio.error();
      return;
    }
    if (totalRouletteBet(s.rouletteBets) > 0) {
      set({ notice: 'Effacez le tapis avant de répéter la mise précédente.' });
      audio.error();
      return;
    }
    set({ rouletteBets: s.rouletteLastBets.map((b) => ({ ...b, numbers: [...b.numbers] })), banner: null, roulettePhase: 'betting' });
    audio.chip();
  },

  spinRoulette: (forcedResult) => {
    const s = get();
    if (s.kind !== 'roulette' || s.roulettePhase === 'spinning') return false;
    const totalBet = totalRouletteBet(s.rouletteBets);
    if (totalBet <= 0) {
      set({ notice: 'Placez au moins un jeton sur le tapis avant de lancer la bille.' });
      audio.error();
      return false;
    }
    const wallet = useWallet.getState();
    if (!wallet.stakeChips(totalBet)) {
      set({ notice: 'Solde insuffisant pour cette mise.' });
      audio.error();
      return false;
    }
    const resultNumber = forcedResult !== undefined ? Math.max(0, Math.min(36, Math.round(forcedResult))) : drawRouletteNumber(rng);
    const evaluation = evaluateRoulette(s.rouletteBets, resultNumber);
    set({
      roulettePhase: 'spinning',
      rouletteResult: evaluation,
      roulettePendingStake: totalBet,
      rouletteSpinToken: get().rouletteSpinToken + 1,
      banner: null,
      notice: null,
    });
    audio.rouletteSpin(5.2);
    return true;
  },

  finishRoulette: () => {
    const s = get();
    if (s.kind !== 'roulette' || s.roulettePhase !== 'spinning' || !s.rouletteResult) return;
    const evaluation = s.rouletteResult;
    const wallet = useWallet.getState();
    const detail = `${evaluation.result} ${rouletteColorText(evaluation.result)}`;
    wallet.settleTableRound({
      game: 'roulette',
      tableId: s.tableId ?? '',
      tableName: s.tableName,
      detail,
      staked: s.roulettePendingStake,
      returned: evaluation.totalReturned,
    });
    audio.rouletteDrop();
    setTimeout(() => {
      if (evaluation.totalReturned > 0) {
        if (evaluation.totalReturned >= s.roulettePendingStake * 5) audio.winBig();
        else audio.winSmall();
      } else {
        audio.lose();
      }
    }, 350);
    set({
      roulettePhase: 'result',
      rouletteLastBets: s.rouletteBets.map((b) => ({ ...b, numbers: [...b.numbers] })),
      rouletteBets: [],
      rouletteHistory: [evaluation.result, ...s.rouletteHistory].slice(0, 18),
      banner: {
        won: evaluation.totalReturned > 0,
        title: evaluation.totalReturned > 0 ? (evaluation.totalReturned > s.roulettePendingStake ? 'Gain' : 'Mise remboursée') : 'Perdu',
        detail,
        net: evaluation.totalReturned - s.roulettePendingStake,
      },
      roundToken: s.roundToken + 1,
    });
  },

  // ============================================================ BLACKJACK
  setBjBet: (amount) => {
    const s = get();
    if (s.kind !== 'blackjack') return;
    if (s.bjRound && s.bjRound.phase !== 'settled') return;
    const wallet = useWallet.getState();
    if (!Number.isFinite(amount) || amount <= 0) return;
    const rounded = Math.min(Math.round(amount), Math.max(10, wallet.balance));
    set({ bjBet: Math.max(10, rounded), notice: null });
    audio.click();
  },

  bjMaxBet: () => {
    const s = get();
    if (s.kind !== 'blackjack') return;
    if (s.bjRound && s.bjRound.phase !== 'settled') return;
    const wallet = useWallet.getState();
    const best = largestChipAtMost(BLACKJACK_CHIPS, wallet.balance);
    if (best === null) {
      set({ notice: 'Solde insuffisant pour miser.' });
      audio.error();
      return;
    }
    set({ bjBet: best, notice: null });
    audio.click();
  },

  bjRepeatBet: () => {
    const s = get();
    if (s.kind !== 'blackjack') return;
    if (s.bjRound && s.bjRound.phase !== 'settled') return;
    const wallet = useWallet.getState();
    const target = Math.min(s.bjLastBet, wallet.balance);
    if (target < 10) {
      set({ notice: 'Solde insuffisant pour répéter la mise.' });
      audio.error();
      return;
    }
    set({ bjBet: target, notice: null });
    audio.click();
  },

  dealBlackjack: (forcedShoe) => {
    const s = get();
    if (s.kind !== 'blackjack') return false;
    if (s.bjRound && s.bjRound.phase !== 'settled') return false;
    const wallet = useWallet.getState();
    if (s.bjBet > wallet.balance) {
      set({ notice: 'Solde insuffisant pour cette mise.' });
      audio.error();
      return false;
    }
    let shoe = s.bjShoe;
    if (forcedShoe) shoe = [...forcedShoe];
    else if (shouldReshuffle(shoe)) shoe = createBlackjackShoe(rng);
    if (!wallet.stakeChips(s.bjBet)) {
      set({ notice: 'Solde insuffisant pour cette mise.' });
      audio.error();
      return false;
    }
    const round = startBlackjackRound(shoe, s.bjBet, rng);
    set({
      bjShoe: round.shoe,
      bjRound: round,
      bjBusy: false,
      bjLastBet: s.bjBet,
      banner: null,
      notice: null,
      roundToken: s.roundToken + 1,
    });
    audio.cardDeal();
    audio.cardDeal();
    return true;
  },

  takeInsurance: (accept) => {
    const s = get();
    const round = s.bjRound;
    if (s.kind !== 'blackjack' || !round || round.phase !== 'insurance') return;
    if (!accept) {
      const next = declineInsurance(round);
      set({ bjRound: next, notice: null, roundToken: s.roundToken + 1 });
      audio.click();
      return;
    }
    const extra = round.initialBet / 2;
    const wallet = useWallet.getState();
    if (!wallet.stakeChips(extra)) {
      set({ notice: 'Solde insuffisant pour l’assurance.' });
      audio.error();
      return;
    }
    const next = takeInsurance(round);
    set({ bjRound: next, notice: null, roundToken: s.roundToken + 1 });
    audio.chip();
    if (next.phase === 'settled') settleBlackjack(next);
  },

  bjHit: () => {
    const s = get();
    const round = s.bjRound;
    if (s.kind !== 'blackjack' || !round || round.phase !== 'player') return;
    const next = playerHit(round, rng);
    set({ bjRound: next, bjShoe: next.shoe, roundToken: s.roundToken + 1 });
    audio.cardDeal();
  },

  bjStand: () => {
    const s = get();
    const round = s.bjRound;
    if (s.kind !== 'blackjack' || !round || round.phase !== 'player') return;
    const next = playerStand(round);
    set({ bjRound: next, roundToken: s.roundToken + 1 });
    audio.click();
  },

  bjDouble: () => {
    const s = get();
    const round = s.bjRound;
    if (s.kind !== 'blackjack' || !round || round.phase !== 'player') return;
    const hand = activeHand(round);
    if (!hand || !canDouble(round)) return;
    const wallet = useWallet.getState();
    if (!wallet.stakeChips(hand.bet)) {
      set({ notice: 'Solde insuffisant pour doubler.' });
      audio.error();
      return;
    }
    const next = playerDouble(round, rng);
    set({ bjRound: next, bjShoe: next.shoe, roundToken: s.roundToken + 1 });
    audio.cardDeal();
  },

  bjSplit: () => {
    const s = get();
    const round = s.bjRound;
    if (s.kind !== 'blackjack' || !round || round.phase !== 'player') return;
    const hand = activeHand(round);
    if (!hand || !canSplit(round)) return;
    const wallet = useWallet.getState();
    if (!wallet.stakeChips(hand.bet)) {
      set({ notice: 'Solde insuffisant pour séparer.' });
      audio.error();
      return;
    }
    const next = playerSplit(round, rng);
    set({ bjRound: next, bjShoe: next.shoe, roundToken: s.roundToken + 1 });
    audio.cardDeal();
  },

  bjStepDealer: () => {
    const s = get();
    const round = s.bjRound;
    if (s.kind !== 'blackjack' || !round || round.phase !== 'dealer' || s.bjBusy) return;
    set({ bjBusy: true });
    const next = playDealer(round, rng);
    set({ bjRound: next, bjShoe: next.shoe, bjBusy: false, roundToken: s.roundToken + 1 });
    audio.cardFlip();
    settleBlackjack(next);
  },

  bjClearRound: () => {
    const s = get();
    if (s.kind !== 'blackjack') return;
    if (s.bjRound && s.bjRound.phase !== 'settled') return;
    set({ bjRound: null, banner: null, notice: null, roundToken: s.roundToken + 1 });
  },

  // ============================================================ BACCARAT
  placeBaccaratBet: (side) => {
    const s = get();
    if (s.kind !== 'baccarat' || s.baPhase === 'dealing') return;
    const wallet = useWallet.getState();
    const current = baccaratTotalBets(s.baBetting);
    if (current + s.chip > wallet.balance) {
      set({ notice: 'Solde insuffisant pour ajouter ce jeton.' });
      audio.error();
      return;
    }
    set({
      baBetting: { ...s.baBetting, [side]: s.baBetting[side] + s.chip },
      baPhase: 'betting',
      notice: null,
      banner: null,
    });
    audio.chip();
  },

  undoBaccaratBet: (side) => {
    const s = get();
    if (s.kind !== 'baccarat' || s.baPhase === 'dealing') return;
    if (s.baBetting[side] <= 0) return;
    set({
      baBetting: { ...s.baBetting, [side]: Math.max(0, s.baBetting[side] - s.chip) },
      banner: null,
      baPhase: 'betting',
    });
    audio.click();
  },

  clearBaccaratBets: () => {
    const s = get();
    if (s.kind !== 'baccarat' || s.baPhase === 'dealing') return;
    set({ baBetting: baccaratEmptyBets(), notice: null, banner: null, baPhase: 'betting' });
    audio.click();
  },

  baMaxBet: (side) => {
    const s = get();
    if (s.kind !== 'baccarat' || s.baPhase === 'dealing') return;
    const wallet = useWallet.getState();
    const remaining = wallet.balance - baccaratTotalBets(s.baBetting);
    const best = largestChipAtMost(BACCARAT_CHIPS, remaining);
    if (best === null) {
      set({ notice: 'Solde insuffisant : aucune mise possible.' });
      audio.error();
      return;
    }
    set({ chip: best, notice: null });
    audio.click();
    void side;
  },

  repeatBaccaratBets: () => {
    const s = get();
    if (s.kind !== 'baccarat' || s.baPhase === 'dealing') return;
    if (baccaratTotalBets(s.baLastBets) === 0) return;
    const wallet = useWallet.getState();
    if (baccaratTotalBets(s.baLastBets) > wallet.balance) {
      set({ notice: 'Solde insuffisant pour répéter la mise précédente.' });
      audio.error();
      return;
    }
    if (baccaratTotalBets(s.baBetting) > 0) {
      set({ notice: 'Effacez les mises avant de répéter la mise précédente.' });
      audio.error();
      return;
    }
    set({ baBetting: { ...s.baLastBets }, banner: null, baPhase: 'betting', notice: null });
    audio.chip();
  },

  dealBaccarat: (forcedShoe) => {
    const s = get();
    if (s.kind !== 'baccarat' || s.baPhase === 'dealing') return false;
    const totalBet = baccaratTotalBets(s.baBetting);
    if (totalBet <= 0) {
      set({ notice: 'Placez au moins un jeton sur Joueur, Banque ou Égalité.' });
      audio.error();
      return false;
    }
    const wallet = useWallet.getState();
    if (totalBet > wallet.balance || !wallet.stakeChips(totalBet)) {
      set({ notice: 'Solde insuffisant pour cette mise.' });
      audio.error();
      return false;
    }
    let shoe = s.baShoe;
    if (forcedShoe) shoe = [...forcedShoe];
    else if (shouldReshuffleBaccarat(shoe)) shoe = createBaccaratShoe(rng);
    const deal = playBaccarat(shoe);
    const payouts = baccaratPayouts(s.baBetting, deal.round.outcome);
    set({
      baShoe: deal.shoe,
      baRound: deal.round,
      baPayouts: payouts,
      baPhase: 'dealing',
      baPendingStake: totalBet,
      baDealToken: s.baDealToken + 1,
      notice: null,
      banner: null,
      roundToken: s.roundToken + 1,
    });
    audio.cardDeal();
    audio.cardDeal();
    audio.cardDeal();
    audio.cardDeal();
    return true;
  },

  finishBaccarat: () => {
    const s = get();
    if (s.kind !== 'baccarat' || s.baPhase !== 'dealing' || !s.baRound || !s.baPayouts) return;
    const round = s.baRound;
    const payouts = s.baPayouts;
    const wallet = useWallet.getState();
    wallet.settleTableRound({
      game: 'baccarat',
      tableId: s.tableId ?? '',
      tableName: s.tableName,
      detail: baccaratDetail(round),
      staked: s.baPendingStake,
      returned: payouts.totalReturned,
    });
    const net = payouts.totalReturned - s.baPendingStake;
    if (net > 0) audio.winSmall();
    else if (net === 0) audio.chip();
    else audio.lose();
    set({
      baPhase: 'result',
      baLastBets: { ...s.baBetting },
      baBetting: baccaratEmptyBets(),
      banner: {
        won: net > 0,
        title: net > 0 ? 'Gain' : net === 0 ? 'Mise rendue' : 'Perdu',
        detail: baccaratDetail(round),
        net,
      },
      roundToken: s.roundToken + 1,
    });
  },
}));

/** Règle le croupier de blackjack avec le portefeuille et affiche le bandeau de résultat. */
function settleBlackjack(round: BlackjackRound): void {
  const s = useTableStore.getState();
  if (s.kind !== 'blackjack' || s.tableId === null) return;
  const wallet = useWallet.getState();
  const net = round.totalReturned - round.totalStaked;
  const detail = bjDetail(round);
  wallet.settleTableRound({
    game: 'blackjack',
    tableId: s.tableId,
    tableName: s.tableName,
    detail,
    staked: round.totalStaked,
    returned: round.totalReturned,
  });
  if (net > 0) {
    if (round.hands.some((h) => h.result === 'blackjack')) audio.winBig();
    else audio.winSmall();
  } else if (net === 0) audio.chip();
  else audio.lose();
  const anyBlackjack = round.hands.some((h) => h.result === 'blackjack');
  useTableStore.setState({
    banner: {
      won: net > 0,
      title: net > 0 ? (anyBlackjack ? 'Blackjack !' : 'Gain') : net === 0 ? 'Égalité' : 'Perdu',
      detail,
      net,
    },
    notice: null,
    roundToken: s.roundToken + 1,
  });
}

/** Texte de règle du jeu de table actif (null pour les tables hors Phase 4a). */
export function activeTableKind(): TableGameKind | null {
  return useTableStore.getState().kind;
}

export { bankerDraws, rouletteBetLabel };
