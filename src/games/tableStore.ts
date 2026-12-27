import { create } from 'zustand';
import { audio } from '../audio';
import { emitVfx } from '../vfx/vfxStore';
import { getRoom } from '../data/rooms';
import { getTable } from '../data/tables';
import { bank, type TableRoundInput } from '../economy/bank';
import { useCareerStore } from './phase20/careerStore';
import { readTableSession, writeTableSession, type PersistedTableSession } from './sessionPersist';
import { hapticFeedback } from '../haptics';
import { noteSettledRound } from './mobileTracking';
import { createRng, randomSeed, type Rng } from '../slots/rng';
import {
  baccaratDealSteps,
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
  dealerStep,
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
  crapsAtRisk,
  cloneCrapsBets,
  emptyCrapsBets,
  resolveCrapsRoll,
  rollDice,
  rollLabel,
  type CrapsBetKind,
  type CrapsBets,
  type CrapsRollOutcome,
} from './craps';
import {
  applyAction,
  legalActions,
  nextSeat,
  startHand,
  type PokerAction,
  type PokerHand,
  type SeatDef,
} from './poker';
import { decideBotAction } from './pokerBots';
import { announcedBets, type AnnouncedKind } from './phase19/announcedBets';
import { eventTableLimits } from './phase19/casinoLife';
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

export type TableGameKind = 'roulette' | 'blackjack' | 'baccarat' | 'poker' | 'craps';
export type PokerMode = 'cash' | 'sng';

/** Adversaires de poker (styles variés imposés par la Phase 4b). */
export const POKER_BOTS: readonly SeatDef[] = [
  { id: 'vera', name: 'Comtesse Vera', style: 'prudent', stack: 1000 },
  { id: 'marco', name: 'Marco « Lux »', style: 'agressif', stack: 1000 },
  { id: 'dorian', name: 'Dorian Bluff', style: 'bluffeur', stack: 1000 },
  { id: 'ada', name: 'Prof. Ada', style: 'mathematique', stack: 1000 },
];
export const POKER_SEATS = 5;
export const POKER_CASH_SMALL_BLIND = 10;
export const POKER_CASH_BIG_BLIND = 20;
export const POKER_BOT_STACK = 1000;
export const POKER_SNG_BUY_IN = 500;
export const POKER_SNG_STACK = 1000;
export const POKER_SNG_PRIZE = 2000;
export const POKER_SNG_LEVEL_HANDS = 4;

export const CRAPS_CHIPS = [10, 20, 50, 100, 200] as const;
export type TableOverlay = 'history' | 'rules' | null;

export const ROULETTE_CHIPS = [5, 10, 25, 50, 100, 250] as const;
export const BLACKJACK_CHIPS = [10, 25, 50, 100, 250, 500] as const;
export const BACCARAT_CHIPS = [20, 40, 100, 200, 500] as const;

/**
 * Phase 18 — Limites de table affichées (minimum et maximum par tour, en RC).
 * Comme dans un vrai casino, une mise sous le minimum ou au-dessus du maximum
 * est refusée avec un message clair.
 */
export interface TableLimits {
  min: number;
  max: number;
}
export const TABLE_LIMITS: Readonly<Record<TableGameKind, TableLimits>> = {
  roulette: { min: 5, max: 1000 },
  blackjack: { min: 10, max: 500 },
  baccarat: { min: 20, max: 1000 },
  poker: { min: 10, max: 100000 },
  craps: { min: 10, max: 1000 },
};
/** Limites élevées de la Salle Prestige (Phase 20). */
export const TABLE_LIMITS_PRESTIGE: Partial<Record<TableGameKind, TableLimits>> = {
  roulette: { min: 25, max: 5000 },
  blackjack: { min: 50, max: 2500 },
  poker: { min: 25, max: 500000 },
};
/** Limites très élevées du Belvédère (Phase 26). */
export const TABLE_LIMITS_BELVEDERE: Partial<Record<TableGameKind, TableLimits>> = {
  roulette: { min: 50, max: 10000 },
  blackjack: { min: 100, max: 5000 },
  baccarat: { min: 50, max: 10000 },
};

export function tableLimitsFor(kind: TableGameKind, now?: number, tableId?: string | null): TableLimits {
  const base = (tableId?.startsWith('belvedere-') && TABLE_LIMITS_BELVEDERE[kind]) || (tableId?.startsWith('prestige-') && TABLE_LIMITS_PRESTIGE[kind]) || TABLE_LIMITS[kind];
  return now === undefined ? base : eventTableLimits(base, now);
}

/** Règle une manche sur le bon solde (démo ou réel) et alimente la carrière. */
function settleAndTrack(round: TableRoundInput, tags?: { bankerBetWon?: boolean; naturalWin?: boolean }): void {
  bank().settleTableRound(round);
  useCareerStore.getState().recordTableRound({
    kind: round.game,
    tableId: round.tableId,
    net: round.returned - round.staked,
    staked: round.staked,
    bankerBetWon: tags?.bankerBetWon,
    naturalWin: tags?.naturalWin,
  });
  // Lot 38 — gain (2 impulsions) + compteurs mobile (mains, paysage, haptique).
  noteSettledRound(round.returned - round.staked > 0);
}

export type RouletteMatMode = 'straight' | 'split' | 'corner' | 'street';

export interface TableResultBanner {
  won: boolean;
  title: string;
  detail: string;
  net: number;
  /** Masque le montant RC (Sit & Go : les jetons de tournoi ne sont pas du solde). */
  hideNet?: boolean;
}

/** Phase 21 — historique d’une main de baccara (B/P/T en colonnes). */
export interface BaccaratHandRecord {
  id: number;
  at: number;
  outcome: 'player' | 'banker' | 'tie';
  playerTotal: number;
  bankerTotal: number;
  natural: boolean;
  playerCards: number;
  bankerCards: number;
  staked: number;
  returned: number;
  net: number;
}

export interface CrapsRollRecord {
  id: number;
  dice: [number, number];
  total: number;
  events: string[];
  label: string;
  pointAfter: number | null;
  staked: number;
  returned: number;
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
  /** Phase 21 — croupier pas à pas, historique B/P/T et sabot visible. */
  baStep: number;
  baHistory: BaccaratHandRecord[];
  baShoeSerial: number;

  // --- Poker
  pokerMode: PokerMode;
  pokerHand: PokerHand | null;
  pokerStacks: number[];
  pokerOut: boolean[];
  pokerButton: number;
  pokerHandNumber: number;
  pokerBuyInPaid: boolean;
  pokerSngDone: boolean;
  pokerSngResult: 'won' | 'lost' | null;

  // --- Craps
  crapsPhase: 'betting' | 'rolling' | 'result';
  crapsPoint: number | null;
  crapsBets: CrapsBets;
  crapsLastBets: CrapsBets;
  crapsRoll: CrapsRollOutcome | null;
  crapsRollToken: number;
  crapsHistory: CrapsRollRecord[];

  // --- Commun
  /** Phase 37 — cadrage des tables 3D : vue de dessus par défaut, siège en option. */
  cameraView: 'top' | 'seat';
  banner: TableResultBanner | null;
  roundToken: number;

  enterTable: (tableId: string) => boolean;
  leaveTable: (options?: { preserve?: boolean }) => boolean;
  setChip: (chip: number) => void;
  toggleCameraView: () => void;
  clearNotice: () => void;
  openOverlay: (overlay: Exclude<TableOverlay, null>) => void;
  closeOverlay: () => void;

  // Roulette
  setRouletteMode: (mode: RouletteMatMode) => void;
  placeRouletteBet: (type: RouletteBetType, numbers: number[]) => void;
  placeRouletteAnnounced: (kind: AnnouncedKind, chosen?: number) => void;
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
  bjDealerStep: () => void;
  bjClearRound: () => void;

  // Baccarat
  placeBaccaratBet: (side: keyof BaccaratBets) => void;
  undoBaccaratBet: (side: keyof BaccaratBets) => void;
  clearBaccaratBets: () => void;
  baMaxBet: (side: keyof BaccaratBets) => void;
  repeatBaccaratBets: () => void;
  dealBaccarat: (forcedShoe?: Card[]) => boolean;
  /** Avance d’une étape de distribution ; règle la main après la dernière carte. */
  advanceBaccarat: () => void;
  finishBaccarat: () => void;

  // Poker
  setPokerMode: (mode: PokerMode) => void;
  startPokerHand: () => boolean;
  pokerAction: (action: PokerAction) => void;
  pokerBotAct: () => void;
  resetPokerSession: () => void;

  // Craps
  placeCrapsBet: (kind: CrapsBetKind) => void;
  clearCrapsBets: () => void;
  repeatCrapsBets: () => void;
  rollCraps: (forcedDice?: [number, number]) => boolean;
  finishCrapsRoll: () => void;
}

let rng: Rng = createRng(randomSeed());

export function tableChipsFor(kind: TableGameKind): readonly number[] {
  if (kind === 'baccarat') return BACCARAT_CHIPS;
  if (kind === 'blackjack') return BLACKJACK_CHIPS;
  if (kind === 'craps') return CRAPS_CHIPS;
  if (kind === 'poker') return [10, 20, 50, 100];
  return ROULETTE_CHIPS;
}

/** Blindes du Sit & Go selon le nombre de mains jouées (elles montent toutes les 4 mains). */
export function pokerSngBlinds(handNumber: number): { smallBlind: number; bigBlind: number } {
  const level = Math.max(0, Math.min(4, Math.floor(handNumber / POKER_SNG_LEVEL_HANDS)));
  const mult = 2 ** level;
  return { smallBlind: 10 * mult, bigBlind: 20 * mult };
}

export function tableGameKind(tableId: string | null): TableGameKind | null {
  if (!tableId) return null;
  const def = getTable(tableId);
  if (!def) return null;
  return def.kind === 'roulette' || def.kind === 'blackjack' || def.kind === 'baccarat' || def.kind === 'poker' || def.kind === 'craps'
    ? def.kind
    : null;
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

/** Compare deux jeux de mises Craps (mêmes montants et mêmes points Come). */
function sameCrapsBets(a: CrapsBets, b: CrapsBets): boolean {
  return (
    a.pass === b.pass &&
    a.dontPass === b.dontPass &&
    a.come === b.come &&
    a.dontCome === b.dontCome &&
    a.oddsPass === b.oddsPass &&
    a.oddsDont === b.oddsDont &&
    a.place6 === b.place6 &&
    a.place8 === b.place8 &&
    a.comePoints.length === b.comePoints.length &&
    a.comePoints.every((p, i) => p.point === b.comePoints[i]?.point && p.amount === b.comePoints[i]?.amount) &&
    a.dontComePoints.length === b.dontComePoints.length &&
    a.dontComePoints.every((p, i) => p.point === b.dontComePoints[i]?.point && p.amount === b.dontComePoints[i]?.amount)
  );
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
  bjLastBet: 0,
  bjShoe: [] as Card[],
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
  baStep: 0,
  baHistory: [],
  baShoeSerial: 0,

  pokerMode: 'cash',
  pokerHand: null,
  pokerStacks: [POKER_BOT_STACK, POKER_BOT_STACK, POKER_BOT_STACK, POKER_BOT_STACK, POKER_BOT_STACK],
  pokerOut: [false, false, false, false, false],
  pokerButton: 0,
  pokerHandNumber: 0,
  pokerBuyInPaid: false,
  pokerSngDone: false,
  pokerSngResult: null,

  crapsPhase: 'betting',
  crapsPoint: null,
  crapsBets: emptyCrapsBets(),
  crapsLastBets: emptyCrapsBets(),
  crapsRoll: null,
  crapsRollToken: 0,
  crapsHistory: [],

  cameraView: 'top',
  banner: null,
  roundToken: 0,

  enterTable: (tableId) => {
    const def = getTable(tableId);
    const kind = tableGameKind(tableId);
    if (!def || !kind) return false;
    useCareerStore.getState().resetRouletteSession();
    rng = createRng(randomSeed());
    const chips = tableChipsFor(kind);
    const wallet = bank();
    let chip = chips[Math.min(1, chips.length - 1)] ?? 10;
    if (kind === 'roulette') chip = 10;
    if (chip > wallet.balance) chip = largestChipAtMost(chips, wallet.balance) ?? chips[0] ?? 1;
    const bet = kind === 'blackjack' ? Math.min(50, Math.max(10, wallet.balance)) : 50;
    // Lot 36 : reprise de la session locale pour le blackjack et la roulette.
    // Aucun débit ni crédit ici : on restaure seulement l'état sauvegardé.
    const saved = kind === 'blackjack' || kind === 'roulette' ? readTableSession() : null;
    const hydrate = saved && saved.tableId === tableId && saved.kind === kind ? saved : null;
    const savedBj = hydrate?.kind === 'blackjack' ? hydrate : null;
    const savedRound =
      savedBj && savedBj.bjRound && savedBj.bjRound.phase !== 'settled' ? savedBj.bjRound : null;
    const savedBjLast = savedBj ? Math.max(0, Math.round(Number(savedBj.bjLastBet) || 0)) : 0;
    const savedBjBet = savedRound
      ? savedRound.initialBet
      : savedBjLast > 0
        ? savedBjLast
        : savedBj && Number(savedBj.bjBet) > 0
          ? Math.round(Number(savedBj.bjBet))
          : bet;
    const savedRu = hydrate?.kind === 'roulette' ? hydrate : null;
    const savedRuPhase = savedRu?.roulettePhase === 'spinning' ? 'spinning' : 'betting';
    const savedRuBets = savedRu
      ? savedRu.roulettePhase === 'result'
        ? savedRu.rouletteLastBets ?? []
        : savedRu.rouletteBets ?? []
      : [];
    const savedRuLast = savedRu?.rouletteLastBets ?? [];
    const savedRuResult = savedRuPhase === 'spinning' ? savedRu?.rouletteResult ?? null : null;
    const savedRuPending = savedRuPhase === 'spinning' ? Math.max(0, Number(savedRu?.roulettePendingStake) || 0) : 0;
    const savedRuToken = savedRuPhase === 'spinning' ? Math.max(1, Math.round(Number(savedRu?.rouletteSpinToken) || 1)) : 0;
    const savedRuMode = (savedRu?.rouletteMode as RouletteMatMode | undefined) ?? 'straight';
    set({
      tableId,
      kind,
      tableName: def.name,
      roomName: getRoom(def.room).name,
      chip,
      notice: null,
      overlay: null,
      roulettePhase: savedRuPhase,
      rouletteBets: savedRuBets,
      rouletteLastBets: savedRuLast,
      rouletteResult: savedRuResult,
      rouletteHistory: [],
      rouletteMode: savedRuMode,
      roulettePendingStake: savedRuPending,
      rouletteSpinToken: savedRuToken,
      bjBet: savedBjBet,
      bjLastBet: savedBjLast,
      bjRound: savedRound,
      bjShoe: savedRound ? savedBj?.bjShoe ?? savedRound.shoe ?? [] : [],
      bjBusy: false,
      baBetting: baccaratEmptyBets(),
      baLastBets: baccaratEmptyBets(),
      baShoe: [],
      baPhase: 'betting',
      baRound: null,
      baPayouts: null,
      baPendingStake: 0,
      baStep: 0,
      baHistory: [],
      baShoeSerial: 0,
      pokerMode: 'cash',
      pokerHand: null,
      pokerStacks: [Math.max(0, wallet.balance), POKER_BOT_STACK, POKER_BOT_STACK, POKER_BOT_STACK, POKER_BOT_STACK],
      pokerOut: [false, false, false, false, false],
      pokerButton: 0,
      pokerHandNumber: 0,
      pokerBuyInPaid: false,
      pokerSngDone: false,
      pokerSngResult: null,
      crapsPhase: 'betting',
      crapsPoint: null,
      crapsBets: emptyCrapsBets(),
      crapsLastBets: emptyCrapsBets(),
      crapsRoll: null,
      crapsHistory: [],
      banner: null,
      roundToken: get().roundToken + 1,
    });
    return true;
  },

  toggleCameraView: () => set((s) => ({ cameraView: s.cameraView === 'top' ? 'seat' : 'top' })),

  leaveTable: (options) => {
    const s = get();
    // Lot 38 : quitter en cours de main conserve la session sauvegardée pour
    // « Reprendre ta partie » ; aucun règlement, aucun abandon, aucun crédit.
    // Lot 51 — seules les tables réellement sauvegardées (blackjack, roulette)
    // peuvent être reprises : ailleurs, on règle/rembourse au lieu de perdre la mise.
    const preserve = options?.preserve === true && (s.kind === 'blackjack' || s.kind === 'roulette');
    if (!preserve) {
      if (s.kind === 'roulette') useCareerStore.getState().resetRouletteSession();
      // Phase 18 — on peut quitter une table à tout moment. Les mises déjà
      // engagées sont réglées proprement (tour en cours mené à son terme, ou
      // abandonné pour le poker / les mises encore en jeu au craps).
      if (s.kind === 'roulette' && s.roulettePhase === 'spinning') get().finishRoulette();
      if (s.kind === 'baccarat' && s.baPhase === 'dealing') get().finishBaccarat();
      if (s.kind === 'craps') {
        if (s.crapsPhase === 'rolling') get().finishCrapsRoll();
        const cr = get();
        const remaining = crapsAtRisk(cr.crapsBets);
        if (remaining > 0) bank().refundChips(remaining);
      }
      if (s.kind === 'blackjack' && s.bjRound && s.bjRound.phase !== 'settled') {
        // Main en cours abandonnée : la mise engagée est perdue, comme un joueur qui se lève.
        const r = s.bjRound;
        settleAndTrack({
          game: 'blackjack',
          tableId: s.tableId ?? '',
          tableName: s.tableName,
          detail: 'Main abandonnée en quittant la table',
          staked: r.totalStaked,
          returned: 0,
        });
      }
      if (s.kind === 'poker' && s.pokerBuyInPaid) {
        settleAndTrack({
          game: 'poker',
          tableId: s.tableId ?? '',
          tableName: s.tableName,
          detail: 'Sit & Go abandonné en cours de partie',
          staked: POKER_SNG_BUY_IN,
          returned: 0,
        });
      } else if (s.kind === 'poker' && s.pokerMode === 'cash' && s.pokerHand && s.pokerHand.phase === 'betting') {
        const human = s.pokerHand.players[0];
        if (human && human.totalBet > 0) {
          settleAndTrack({
            game: 'poker',
            tableId: s.tableId ?? '',
            tableName: s.tableName,
            detail: `Main #${s.pokerHand.handNumber} abandonnée en quittant la table`,
            staked: human.totalBet,
            returned: 0,
          });
        }
      }
    }
    set({
      tableId: null,
      kind: null,
      tableName: '',
      roomName: '',
      overlay: null,
      notice: null,
      banner: null,
      pokerHand: null,
      pokerBuyInPaid: false,
      pokerSngDone: false,
      pokerSngResult: null,
      crapsBets: emptyCrapsBets(),
      crapsLastBets: emptyCrapsBets(),
      crapsPoint: null,
      crapsRoll: null,
    });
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
    const wallet = bank();
    const limits = tableLimitsFor('roulette', Date.now(), s.tableId);
    const current = totalRouletteBet(s.rouletteBets);
    if (current + s.chip > limits.max) {
      set({ notice: `Mise maximale de la table atteinte (${limits.max} RC par tour).` });
      audio.error();
      return;
    }
    if (current + s.chip > wallet.balance) {
      set({ notice: 'Solde insuffisant pour ajouter ce jeton.' });
      audio.error();
      return;
    }
    const bets = addRouletteBet(s.rouletteBets, type, numbers, s.chip);
    set({ rouletteBets: bets, notice: null, banner: null, roulettePhase: 'betting' });
    audio.chip();
    hapticFeedback('bet');
  },

  placeRouletteAnnounced: (kind, chosen = 0) => {
    const s = get();
    if (s.kind !== 'roulette' || s.roulettePhase === 'spinning') return;
    const wallet = bank();
    const limits = tableLimitsFor('roulette', Date.now(), s.tableId);
    const parts = announcedBets(kind, s.chip, chosen);
    const addTotal = parts.reduce((sum, b) => sum + b.amount, 0);
    const current = totalRouletteBet(s.rouletteBets);
    if (current + addTotal > limits.max) {
      set({ notice: `Mise maximale de la table atteinte (${limits.max} RC par tour).` });
      audio.error();
      return;
    }
    if (current + addTotal > wallet.balance) {
      set({ notice: 'Solde insuffisant pour ajouter cette annonce.' });
      audio.error();
      return;
    }
    let bets = s.rouletteBets;
    for (const part of parts) bets = addRouletteBet(bets, part.type, part.numbers, part.amount);
    set({ rouletteBets: bets, notice: null, banner: null, roulettePhase: 'betting' });
    audio.chip();
    hapticFeedback('bet');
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
    const wallet = bank();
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
    if (s.rouletteLastBets.length === 0) {
      set({ notice: 'Aucune mise précédente à répéter.' });
      return;
    }
    const wallet = bank();
    const total = totalRouletteBet(s.rouletteLastBets);
    const limits = tableLimitsFor('roulette', Date.now(), s.tableId);
    if (total < limits.min || total > limits.max) {
      set({ notice: `Mise hors limites de la table (${limits.min} à ${limits.max} RC).` });
      audio.error();
      return;
    }
    if (total > wallet.balance) {
      set({ notice: 'Solde insuffisant pour répéter la mise précédente.' });
      audio.error();
      return;
    }
    // Remplace simplement la mise en préparation : aucun débit avant « Lancer la bille ».
    set({
      rouletteBets: s.rouletteLastBets.map((b) => ({ ...b, numbers: [...b.numbers] })),
      banner: null,
      notice: null,
      roulettePhase: 'betting',
    });
    audio.chip();
    hapticFeedback('bet');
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
    const limits = tableLimitsFor('roulette', Date.now(), s.tableId);
    if (totalBet < limits.min || totalBet > limits.max) {
      set({ notice: `Mise hors limites de la table (${limits.min} à ${limits.max} RC).` });
      audio.error();
      return false;
    }
    const wallet = bank();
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
    const detail = `${evaluation.result} ${rouletteColorText(evaluation.result)}`;
    settleAndTrack({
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
        if (evaluation.totalReturned >= s.roulettePendingStake * 5) {
          audio.winBig();
          emitVfx('bigwin', { amount: evaluation.totalReturned - s.roulettePendingStake });
        } else {
          audio.winSmall();
          emitVfx('win', { amount: evaluation.totalReturned - s.roulettePendingStake });
        }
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
    const wallet = bank();
    if (!Number.isFinite(amount) || amount <= 0) return;
    const limits = tableLimitsFor('blackjack', Date.now(), s.tableId);
    // Lot 51 — la mise ne dépasse jamais le maximum de la table ni le solde.
    const rounded = Math.min(Math.round(amount), limits.max, Math.max(10, wallet.balance));
    set({ bjBet: Math.max(10, rounded), notice: null });
    audio.click();
    hapticFeedback('bet');
  },

  bjMaxBet: () => {
    const s = get();
    if (s.kind !== 'blackjack') return;
    if (s.bjRound && s.bjRound.phase !== 'settled') return;
    const wallet = bank();
    const limits = tableLimitsFor('blackjack', Date.now(), s.tableId);
    // Lot 51 — « Mise max » respecte le maximum de la table (événements compris).
    const best = largestChipAtMost(BLACKJACK_CHIPS, Math.min(wallet.balance, limits.max));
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
    if (s.bjLastBet <= 0) {
      set({ notice: 'Aucune mise précédente à répéter.' });
      return;
    }
    const limits = tableLimitsFor('blackjack', Date.now(), s.tableId);
    if (s.bjLastBet < limits.min || s.bjLastBet > limits.max) {
      set({ notice: `Mise hors limites de la table (${limits.min} à ${limits.max} RC).` });
      audio.error();
      return;
    }
    const wallet = bank();
    if (s.bjLastBet > wallet.balance) {
      set({ notice: 'Solde insuffisant pour répéter la mise précédente.' });
      audio.error();
      return;
    }
    // Mise exacte de la dernière main, sans débit : « Distribuer » engage une seule fois.
    set({ bjBet: s.bjLastBet, notice: null });
    audio.click();
  },

  dealBlackjack: (forcedShoe) => {
    const s = get();
    if (s.kind !== 'blackjack') return false;
    if (s.bjRound && s.bjRound.phase !== 'settled') return false;
    const wallet = bank();
    // Lot 51 — minimum et maximum de la table (Prestige, Belvédère, événements).
    const limits = tableLimitsFor('blackjack', Date.now(), s.tableId);
    if (s.bjBet < limits.min || s.bjBet > limits.max) {
      set({ notice: `Mise hors limites de la table (${limits.min} à ${limits.max} RC).` });
      audio.error();
      return false;
    }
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
    hapticFeedback('deal');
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
    const wallet = bank();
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
    const wallet = bank();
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
    const wallet = bank();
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

  bjDealerStep: () => {
    const s = get();
    const round = s.bjRound;
    if (s.kind !== 'blackjack' || !round || round.phase !== 'dealer') return;
    const next = dealerStep(round, rng);
    set({ bjRound: next, bjShoe: next.shoe, roundToken: s.roundToken + 1 });
    audio.cardFlip();
    if (next.phase === 'settled') settleBlackjack(next);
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
    const wallet = bank();
    const limits = tableLimitsFor('baccarat', Date.now(), s.tableId);
    const current = baccaratTotalBets(s.baBetting);
    if (current + s.chip > limits.max) {
      set({ notice: `Mise maximale de la table atteinte (${limits.max} RC par tour).` });
      audio.error();
      return;
    }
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
    hapticFeedback('bet');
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
    const wallet = bank();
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
    const total = baccaratTotalBets(s.baLastBets);
    if (total === 0) {
      set({ notice: 'Aucune mise précédente à répéter.' });
      return;
    }
    const limits = tableLimitsFor('baccarat', Date.now(), s.tableId);
    if (total < limits.min || total > limits.max) {
      set({ notice: `Mise hors limites de la table (${limits.min} à ${limits.max} RC).` });
      audio.error();
      return;
    }
    const wallet = bank();
    if (total > wallet.balance) {
      set({ notice: 'Solde insuffisant pour répéter la mise précédente.' });
      audio.error();
      return;
    }
    // Remplace la mise en préparation : aucun débit avant « Distribuer ».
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
    const limits = tableLimitsFor('baccarat', Date.now(), s.tableId);
    if (totalBet < limits.min || totalBet > limits.max) {
      set({ notice: `Mise hors limites de la table (${limits.min} à ${limits.max} RC).` });
      audio.error();
      return false;
    }
    const wallet = bank();
    if (totalBet > wallet.balance || !wallet.stakeChips(totalBet)) {
      set({ notice: 'Solde insuffisant pour cette mise.' });
      audio.error();
      return false;
    }
    let shoe = s.baShoe;
    let reshuffled = false;
    if (forcedShoe) shoe = [...forcedShoe];
    else if (shouldReshuffleBaccarat(shoe)) {
      shoe = createBaccaratShoe(rng);
      reshuffled = true;
    }
    const deal = playBaccarat(shoe);
    const payouts = baccaratPayouts(s.baBetting, deal.round.outcome);
    set({
      baShoe: deal.shoe,
      baRound: deal.round,
      baPayouts: payouts,
      baPhase: 'dealing',
      baPendingStake: totalBet,
      baDealToken: s.baDealToken + 1,
      baStep: 0,
      baShoeSerial: s.baShoeSerial + (reshuffled ? 1 : 0),
      notice: reshuffled && s.baShoeSerial > 0 ? 'Nouveau sabot de 6 jeux mélangé.' : null,
      banner: null,
      roundToken: s.roundToken + 1,
    });
    audio.cardDeal();
    audio.cardDeal();
    audio.cardDeal();
    audio.cardDeal();
    hapticFeedback('deal');
    return true;
  },

  advanceBaccarat: () => {
    const s = get();
    if (s.kind !== 'baccarat' || s.baPhase !== 'dealing' || !s.baRound) return;
    const total = baccaratDealSteps(s.baRound).length;
    if (s.baStep >= total) {
      get().finishBaccarat();
      return;
    }
    set({ baStep: s.baStep + 1 });
    audio.cardFlip();
  },

  finishBaccarat: () => {
    const s = get();
    if (s.kind !== 'baccarat' || s.baPhase !== 'dealing' || !s.baRound || !s.baPayouts) return;
    const round = s.baRound;
    const payouts = s.baPayouts;
    const net = payouts.totalReturned - s.baPendingStake;
    settleAndTrack(
      {
        game: 'baccarat',
        tableId: s.tableId ?? '',
        tableName: s.tableName,
        detail: baccaratDetail(round),
        staked: s.baPendingStake,
        returned: payouts.totalReturned,
      },
      {
        bankerBetWon: s.baBetting.banker > 0 && round.outcome === 'banker',
        naturalWin: round.natural && net > 0,
      },
    );
    if (net > 0) audio.winSmall();
    else if (net === 0) audio.chip();
    else audio.lose();
    const record: BaccaratHandRecord = {
      id: s.roundToken + 1,
      at: Date.now(),
      outcome: round.outcome,
      playerTotal: round.playerTotal,
      bankerTotal: round.bankerTotal,
      natural: round.natural,
      playerCards: round.player.length,
      bankerCards: round.banker.length,
      staked: s.baPendingStake,
      returned: payouts.totalReturned,
      net,
    };
    set({
      baPhase: 'result',
      baStep: baccaratDealSteps(round).length,
      baHistory: [record, ...s.baHistory].slice(0, 30),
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

  // ============================================================ POKER
  setPokerMode: (mode) => {
    const s = get();
    if (s.kind !== 'poker' || s.pokerHand) return;
    set({ pokerMode: mode, notice: null });
    audio.click();
  },

  startPokerHand: () => {
    const s = get();
    if (s.kind !== 'poker') return false;
    const hand = s.pokerHand;
    if (hand && hand.phase === 'betting') return false;
    const wallet = bank();
    let stacks = s.pokerStacks.slice();
    let out = s.pokerOut.slice();
    let handNumber = s.pokerHandNumber;
    let button = s.pokerButton;
    let buyInPaid = s.pokerBuyInPaid;
    let sngDone = s.pokerSngDone;
    let sngResult = s.pokerSngResult;

    if (!hand) {
      handNumber = 0;
      button = POKER_SEATS - 1; // le premier bouton actif devient le siège 0
      if (s.pokerMode === 'sng') {
        if (wallet.balance < POKER_SNG_BUY_IN || !wallet.stakeChips(POKER_SNG_BUY_IN)) {
          set({ notice: `Solde insuffisant : le Sit & Go coûte ${POKER_SNG_BUY_IN} RC.` });
          audio.error();
          return false;
        }
        buyInPaid = true;
        sngDone = false;
        sngResult = null;
        stacks = [POKER_SNG_STACK, POKER_SNG_STACK, POKER_SNG_STACK, POKER_SNG_STACK, POKER_SNG_STACK];
        out = [false, false, false, false, false];
      } else {
        if (wallet.balance <= 0) {
          set({ notice: 'Solde insuffisant : ajoutez des Royal Chips pour jouer au cash game.' });
          audio.error();
          return false;
        }
        stacks = [wallet.balance, POKER_BOT_STACK, POKER_BOT_STACK, POKER_BOT_STACK, POKER_BOT_STACK];
        out = [false, false, false, false, false];
      }
    } else {
      if (s.pokerMode === 'sng') {
        if (sngDone) {
          set({ notice: 'Sit & Go terminé : lancez « Nouvelle partie » pour rejouer.' });
          return false;
        }
        stacks = hand.players.map((p) => p.stack);
        out = hand.players.map((p) => p.out || p.stack <= 0);
      } else {
        if (wallet.balance <= 0) {
          set({ notice: 'Solde insuffisant : ajoutez des Royal Chips pour continuer.' });
          audio.error();
          return false;
        }
        stacks = hand.players.map((p) => p.stack);
        stacks[0] = wallet.balance;
        for (let i = 1; i < stacks.length; i++) if ((stacks[i] ?? 0) <= 0) stacks[i] = POKER_BOT_STACK;
        out = stacks.map(() => false);
      }
    }

    const activeIdx = stacks.map((_, i) => i).filter((i) => !out[i] && (stacks[i] ?? 0) > 0);
    if (activeIdx.length < 2) {
      set({ notice: 'Il faut au moins deux joueurs avec des jetons pour jouer.' });
      return false;
    }
    // Bouton suivant parmi les joueurs actifs.
    const seatRefs = stacks.map((stack, index) => ({ index, out: !!out[index] || stack <= 0 }));
    let nextButton = nextSeat(seatRefs, button, (p) => !p.out);
    if (nextButton === -1) nextButton = activeIdx[0] as number;
    button = nextButton;

    const blinds =
      s.pokerMode === 'sng'
        ? pokerSngBlinds(handNumber)
        : { smallBlind: POKER_CASH_SMALL_BLIND, bigBlind: POKER_CASH_BIG_BLIND };
    const maxSeat = POKER_SEATS - 1;
    const defs: SeatDef[] = [
      { id: 'humain', name: 'Vous', style: 'humain', stack: stacks[0] ?? 0, out: !!out[0] },
      ...POKER_BOTS.map((b, i) => ({
        id: b.id,
        name: b.name,
        style: b.style,
        stack: stacks[Math.min(maxSeat, i + 1)] ?? POKER_BOT_STACK,
        out: !!out[Math.min(maxSeat, i + 1)],
      })),
    ];
    let next: PokerHand;
    try {
      next = startHand(
        defs,
        { handNumber: handNumber + 1, button, smallBlind: blinds.smallBlind, bigBlind: blinds.bigBlind },
        rng,
      );
    } catch {
      set({ notice: 'Impossible de démarrer la main.' });
      return false;
    }
    // Cash game : débite du portefeuille les blindes postées par le joueur.
    if (s.pokerMode === 'cash') {
      const posted = next.players[0]?.totalBet ?? 0;
      if (posted > 0 && !wallet.stakeChips(posted)) {
        set({ notice: 'Solde insuffisant pour poster la blinde.' });
        audio.error();
        return false;
      }
    }
    set({
      pokerHand: next,
      pokerStacks: next.players.map((p) => p.stack),
      pokerOut: next.players.map((p) => p.out),
      pokerButton: next.button,
      pokerHandNumber: handNumber + 1,
      pokerBuyInPaid: buyInPaid,
      pokerSngDone: sngDone,
      pokerSngResult: sngResult,
      notice: null,
      banner: null,
      roundToken: s.roundToken + 1,
    });
    audio.cardDeal();
    audio.cardDeal();
    if (next.players.some((p) => p.totalBet > 0)) audio.chip();
    if (next.phase === 'complete') finalizePokerHand(next);
    return true;
  },

  pokerAction: (action) => {
    const s = get();
    const hand = s.pokerHand;
    if (s.kind !== 'poker' || !hand || hand.phase !== 'betting' || hand.toAct !== 0) return;
    const next = applyAction(hand, 0, action);
    if (next === hand) return;
    // Mise ajoutée par cette action (le tapis peut déjà inclure les gains si la main se termine).
    const committed = (next.players[0]?.totalBet ?? 0) - (hand.players[0]?.totalBet ?? 0);
    if (s.pokerMode === 'cash' && committed > 0) {
      if (!bank().stakeChips(committed)) {
        set({ notice: 'Solde insuffisant pour cette action.' });
        audio.error();
        return;
      }
    }
    if (action.type === 'fold' || action.type === 'check') audio.click();
    else audio.chip();
    const dealt = next.community.length - hand.community.length;
    for (let i = 0; i < dealt; i++) {
      audio.cardDeal();
      if (i === dealt - 1) audio.cardFlip();
    }
    finalizePokerHand(next);
  },

  pokerBotAct: () => {
    const s = get();
    const hand = s.pokerHand;
    if (s.kind !== 'poker' || !hand || hand.phase !== 'betting' || hand.toAct <= 0) return;
    const idx = hand.toAct;
    const action = decideBotAction(hand, idx, rng);
    let next = applyAction(hand, idx, action);
    if (next === hand) {
      // Filet de sécurité : action toujours légale.
      const legal = legalActions(hand, idx);
      next = applyAction(hand, idx, legal.canCheck ? { type: 'check' } : { type: 'fold' });
    }
    if (next === hand) return;
    const actor = next.players[idx];
    if (action.type === 'fold') audio.click();
    else if (action.type === 'check' && actor?.lastAction === 'Parole') audio.click();
    else audio.chip();
    const dealt = next.community.length - hand.community.length;
    for (let i = 0; i < dealt; i++) {
      audio.cardDeal();
      if (i === dealt - 1) audio.cardFlip();
    }
    finalizePokerHand(next);
  },

  resetPokerSession: () => {
    const s = get();
    if (s.kind !== 'poker') return;
    if (s.pokerHand && s.pokerHand.phase === 'betting') return;
    if (s.pokerBuyInPaid) {
      settleAndTrack({
        game: 'poker',
        tableId: s.tableId ?? '',
        tableName: s.tableName,
        detail: 'Sit & Go abandonné',
        staked: POKER_SNG_BUY_IN,
        returned: 0,
      });
    }
    const balance = bank().balance;
    set({
      pokerHand: null,
      pokerStacks: [balance, POKER_BOT_STACK, POKER_BOT_STACK, POKER_BOT_STACK, POKER_BOT_STACK],
      pokerOut: [false, false, false, false, false],
      pokerButton: 0,
      pokerHandNumber: 0,
      pokerBuyInPaid: false,
      pokerSngDone: false,
      pokerSngResult: null,
      banner: null,
      notice: null,
      roundToken: s.roundToken + 1,
    });
  },

  // ============================================================ CRAPS
  placeCrapsBet: (kind) => {
    const s = get();
    if (s.kind !== 'craps' || s.crapsPhase === 'rolling') return;
    if (kind === 'oddsPass' && (s.crapsPoint === null || s.crapsBets.pass <= 0)) {
      set({ notice: 'Odds Pass : uniquement quand un point est établi et qu’une mise Pass Line est en jeu.' });
      audio.error();
      return;
    }
    if (kind === 'oddsDont' && (s.crapsPoint === null || s.crapsBets.dontPass <= 0)) {
      set({ notice: 'Odds Don’t : uniquement quand un point est établi et qu’une mise Don’t Pass est en jeu.' });
      audio.error();
      return;
    }
    const amount = s.chip;
    const wallet = bank();
    const limits = tableLimitsFor('craps', Date.now(), s.tableId);
    if (crapsAtRisk(s.crapsBets) + amount > limits.max) {
      set({ notice: `Mise maximale de la table atteinte (${limits.max} RC par tour).` });
      audio.error();
      return;
    }
    if (amount > wallet.balance || !wallet.stakeChips(amount)) {
      set({ notice: 'Solde insuffisant pour ajouter ce jeton.' });
      audio.error();
      return;
    }
    const bets = cloneCrapsBets(s.crapsBets);
    switch (kind) {
      case 'pass':
        bets.pass += amount;
        break;
      case 'dontPass':
        bets.dontPass += amount;
        break;
      case 'come':
        bets.come += amount;
        break;
      case 'dontCome':
        bets.dontCome += amount;
        break;
      case 'oddsPass':
        bets.oddsPass += amount;
        break;
      case 'oddsDont':
        bets.oddsDont += amount;
        break;
      case 'place6':
        bets.place6 += amount;
        break;
      case 'place8':
        bets.place8 += amount;
        break;
    }
    set({ crapsBets: bets, notice: null, banner: null });
    audio.chip();
    hapticFeedback('bet');
  },

  clearCrapsBets: () => {
    const s = get();
    if (s.kind !== 'craps' || s.crapsPhase === 'rolling') return;
    const refund = crapsAtRisk(s.crapsBets);
    if (refund > 0) bank().refundChips(refund);
    set({ crapsBets: emptyCrapsBets(), notice: null });
    audio.click();
  },

  repeatCrapsBets: () => {
    const s = get();
    if (s.kind !== 'craps' || s.crapsPhase === 'rolling') return;
    const total = crapsAtRisk(s.crapsLastBets);
    if (total <= 0) {
      set({ notice: 'Aucune mise précédente à répéter.' });
      return;
    }
    const limits = tableLimitsFor('craps', Date.now(), s.tableId);
    if (total < limits.min || total > limits.max) {
      set({ notice: `Mise hors limites de la table (${limits.min} à ${limits.max} RC).` });
      audio.error();
      return;
    }
    // Déjà exactement en place : ne touche à rien (aucun second débit).
    if (sameCrapsBets(s.crapsBets, s.crapsLastBets)) {
      set({ notice: null, banner: null });
      return;
    }
    const wallet = bank();
    const current = crapsAtRisk(s.crapsBets);
    if (total > wallet.balance + current) {
      set({ notice: 'Solde insuffisant pour répéter la mise précédente.' });
      audio.error();
      return;
    }
    // Remplace les mises encore en jeu : on rend les mises remplacées puis on
    // engage exactement la mise précédente, une seule fois.
    if (current > 0) wallet.refundChips(current);
    if (!wallet.stakeChips(total)) {
      if (current > 0) wallet.stakeChips(current);
      set({ notice: 'Solde insuffisant pour répéter la mise précédente.' });
      audio.error();
      return;
    }
    set({ crapsBets: cloneCrapsBets(s.crapsLastBets), notice: null, banner: null });
    audio.chip();
  },

  rollCraps: (forcedDice) => {
    const s = get();
    if (s.kind !== 'craps' || s.crapsPhase === 'rolling') return false;
    if (crapsAtRisk(s.crapsBets) <= 0) {
      set({ notice: 'Placez au moins une mise (Pass, Don’t Pass, Come, Odds ou Place) avant de lancer les dés.' });
      audio.error();
      return false;
    }
    const dice: [number, number] = forcedDice ?? rollDice(rng);
    const phase = s.crapsPoint === null ? 'comeout' : 'point';
    const outcome = resolveCrapsRoll(phase, s.crapsPoint, s.crapsBets, dice);
    set({
      crapsRoll: outcome,
      crapsLastBets: cloneCrapsBets(s.crapsBets),
      crapsPhase: 'rolling',
      crapsRollToken: s.crapsRollToken + 1,
      notice: null,
      banner: null,
      roundToken: s.roundToken + 1,
    });
    audio.diceRoll(1.6);
    return true;
  },

  finishCrapsRoll: () => {
    const s = get();
    if (s.kind !== 'craps' || s.crapsPhase !== 'rolling' || !s.crapsRoll) return;
    const o = s.crapsRoll;
    const net = o.totalReturned - o.totalStaked;
    const resolved = o.lines.length > 0;
    if (resolved) {
      settleAndTrack({
        game: 'craps',
        tableId: s.tableId ?? '',
        tableName: s.tableName,
        detail: crapsDetail(o),
        staked: o.totalStaked,
        returned: o.totalReturned,
      });
    }
    if (resolved) {
      if (net > 0) audio.winSmall();
      else if (net < 0) audio.lose();
      else audio.chip();
    }
    const record: CrapsRollRecord = {
      id: s.roundToken + 1,
      dice: o.dice,
      total: o.total,
      events: o.events,
      label: rollLabel(o),
      pointAfter: o.pointAfter,
      staked: o.totalStaked,
      returned: o.totalReturned,
      net,
    };
    set({
      crapsPhase: 'result',
      crapsPoint: o.pointAfter,
      crapsBets: o.betsAfter,
      crapsHistory: [record, ...s.crapsHistory].slice(0, 16),
      banner: resolved
        ? {
            won: net > 0,
            title: net > 0 ? (o.pointMade || o.total === 7 || o.total === 11 ? 'Gain !' : 'Gain') : net === 0 ? 'Mise rendue' : 'Perdu',
            detail: crapsDetail(o),
            net,
          }
        : null,
      roundToken: s.roundToken + 1,
    });
  },
}));

function pokerDetail(hand: PokerHand, humanIndex: number): string {
  const human = hand.players[humanIndex];
  const outcome = hand.outcome;
  const parts: string[] = [];
  if (outcome?.showdown) {
    const humanHand = outcome.hands[humanIndex];
    if (humanHand && human && !human.folded) parts.push(`Vous : ${humanHand.name}`);
  }
  if (outcome) {
    const winners = Object.entries(outcome.winnings)
      .filter(([, amount]) => amount > 0)
      .map(([idx, amount]) => {
        const p = hand.players[Number(idx)];
        const hv = outcome.hands[Number(idx)];
        return `${p?.name ?? 'Joueur'}${hv ? ` (${hv.name})` : ''} +${amount}`;
      });
    if (winners.length > 0) parts.push(winners.join(' · '));
  }
  if (human?.folded) parts.unshift('Vous : couché');
  if (parts.length === 0) parts.push(`Main #${hand.handNumber} terminée`);
  return `Main #${hand.handNumber} · ${parts.join(' · ')}`;
}

function finalizePokerHand(hand: PokerHand): void {
  const s = useTableStore.getState();
  if (s.kind !== 'poker') return;
  const human = hand.players[0];
  const winnings = hand.outcome?.winnings[0] ?? 0;
  const base = {
    pokerHand: hand,
    pokerStacks: hand.players.map((p) => p.stack),
    pokerOut: hand.players.map((p) => p.out || p.stack <= 0),
    notice: null,
  };
  if (hand.phase !== 'complete') {
    useTableStore.setState(base);
    return;
  }
  if (s.pokerMode === 'cash') {
    const staked = human?.totalBet ?? 0;
    settleAndTrack({
      game: 'poker',
      tableId: s.tableId ?? '',
      tableName: s.tableName,
      detail: pokerDetail(hand, 0),
      staked,
      returned: winnings,
    });
    const net = winnings - staked;
    if (net > 0) audio.winSmall();
    else if (net < 0) audio.lose();
    else audio.chip();
    const wonTitle = hand.outcome?.showdown ? 'Main remportée' : 'Pot remporté';
    useTableStore.setState({
      ...base,
      pokerStacks: hand.players.map((p, i) => (i === 0 ? bank().balance : p.stack)),
      pokerOut: hand.players.map((p) => p.out),
      banner: {
        won: net > 0,
        title: net > 0 ? wonTitle : net === 0 ? 'Égalité' : human?.folded ? 'Couché' : 'Perdu',
        detail: pokerDetail(hand, 0),
        net,
      },
      roundToken: s.roundToken + 1,
    });
    return;
  }
  // ----- Sit & Go : jetons de tournoi, récompense au vainqueur.
  const alive = hand.players.filter((p) => p.stack > 0 && !p.out);
  const humanOut = !human || human.stack <= 0 || human.out;
  const paid = s.pokerBuyInPaid;
  if (humanOut) {
    if (paid) {
      settleAndTrack({
        game: 'poker',
        tableId: s.tableId ?? '',
        tableName: s.tableName,
        detail: `Sit & Go · éliminé à la main #${hand.handNumber}`,
        staked: POKER_SNG_BUY_IN,
        returned: 0,
      });
    }
    audio.lose();
    useTableStore.setState({
      ...base,
      pokerBuyInPaid: false,
      pokerSngDone: true,
      pokerSngResult: 'lost',
      banner: {
        won: false,
        title: 'Éliminé',
        detail: paid ? `Sit & Go terminé à la main #${hand.handNumber} · inscription perdue` : `Sit & Go terminé à la main #${hand.handNumber}`,
        net: paid ? -POKER_SNG_BUY_IN : 0,
      },
      roundToken: s.roundToken + 1,
    });
    return;
  }
  if (alive.length <= 1) {
    if (paid) {
      settleAndTrack({
        game: 'poker',
        tableId: s.tableId ?? '',
        tableName: s.tableName,
        detail: `Sit & Go remporté en ${hand.handNumber} main${hand.handNumber > 1 ? 's' : ''}`,
        staked: POKER_SNG_BUY_IN,
        returned: POKER_SNG_PRIZE,
      });
    }
    audio.winBig();
    useTableStore.setState({
      ...base,
      pokerBuyInPaid: false,
      pokerSngDone: true,
      pokerSngResult: 'won',
      banner: {
        won: true,
        title: 'Victoire !',
        detail: `Sit & Go remporté · récompense ${POKER_SNG_PRIZE} RC`,
        net: paid ? POKER_SNG_PRIZE - POKER_SNG_BUY_IN : 0,
      },
      roundToken: s.roundToken + 1,
    });
    return;
  }
  const netChips = winnings - (human?.totalBet ?? 0);
  if (netChips > 0) {
    audio.winSmall();
    emitVfx('win', { amount: netChips });
  }
  else if (human?.folded || (human?.totalBet ?? 0) > winnings) audio.lose();
  else audio.chip();
  useTableStore.setState({
    ...base,
    banner: {
      won: netChips > 0,
      title: netChips > 0 ? 'Main remportée' : human?.folded ? 'Couché' : netChips === 0 ? 'Mise rendue' : 'Main perdue',
      detail: pokerDetail(hand, 0),
      net: netChips,
      hideNet: true,
    },
    roundToken: s.roundToken + 1,
  });
}

function crapsDetail(o: CrapsRollOutcome): string {
  const dice = `${o.dice[0]} + ${o.dice[1]} = ${o.total}`;
  const lines = o.lines.map((l) => {
    if (l.result === 'win') return `${l.label} +${l.returned - l.bet}`;
    if (l.result === 'push') return `${l.label} annulé`;
    return `${l.label} −${l.bet}`;
  });
  const events = o.events.join(' · ');
  return lines.length > 0 ? `${dice} · ${events} · ${lines.join(', ')}` : `${dice} · ${events}`;
}

/** Règle le croupier de blackjack
 avec le portefeuille et affiche le bandeau de résultat. */
function settleBlackjack(round: BlackjackRound): void {
  const s = useTableStore.getState();
  if (s.kind !== 'blackjack' || s.tableId === null) return;
  const net = round.totalReturned - round.totalStaked;
  const detail = bjDetail(round);
  settleAndTrack({
    game: 'blackjack',
    tableId: s.tableId,
    tableName: s.tableName,
    detail,
    staked: round.totalStaked,
    returned: round.totalReturned,
  });
  if (net > 0) {
    if (round.hands.some((h) => h.result === 'blackjack')) {
      audio.winBig();
      emitVfx('bigwin', { amount: net });
    } else {
      audio.winSmall();
      if (net > 0) emitVfx('win', { amount: net });
    }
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

// Lot 36 — sauvegarde locale automatique de la table en cours (blackjack, roulette).
function currentTableSnapshot(state: ReturnType<typeof useTableStore.getState>): PersistedTableSession | null {
  if (state.tableId && state.kind === 'blackjack') {
    return {
      v: 1,
      kind: 'blackjack',
      tableId: state.tableId,
      bjBet: state.bjBet,
      bjLastBet: state.bjLastBet,
      bjRound: state.bjRound && state.bjRound.phase !== 'settled' ? state.bjRound : null,
      bjShoe: state.bjShoe,
    };
  }
  if (state.tableId && state.kind === 'roulette') {
    return {
      v: 1,
      kind: 'roulette',
      tableId: state.tableId,
      roulettePhase: state.roulettePhase,
      rouletteBets: state.rouletteBets,
      rouletteLastBets: state.rouletteLastBets,
      rouletteResult: state.rouletteResult,
      roulettePendingStake: state.roulettePendingStake,
      rouletteSpinToken: state.rouletteSpinToken,
      rouletteMode: state.rouletteMode,
    };
  }
  return null;
}
useTableStore.subscribe((state, prev) => {
  const snap = currentTableSnapshot(state);
  // Lot 36 : un leaveTable() sans table ouverte (téléportation au démarrage) ne doit
  // pas effacer la session sauvegardée qu'on s'apprête à restaurer.
  if (snap === null && state.tableId === prev.tableId && state.kind === prev.kind) return;
  writeTableSession(snap);
});
