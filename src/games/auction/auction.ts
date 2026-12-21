import type { Rng } from '../../slots/rng';
import { AUCTION_SALE_SIZE, type AuctionLotDef } from './lots';

/**
 * Phase 35 — La Vente aux enchères (logique pure, testable).
 * Trois enchérisseurs IA (prudent, agressif, bluffeur) ont chacun un budget
 * et un tempérament. Chaque lot a une mise à prix, un chronomètre et une
 * enchère minimale ; le plus offrant à la fin du temps remporte le lot.
 * Tout se règle en Royal Chips virtuels (aucun argent réel, aucun achat).
 */
export type AiTemperament = 'prudent' | 'agressif' | 'bluffeur';

export interface AiBidderDef {
  id: string;
  nameFr: string;
  nameEn: string;
  emoji: string;
  temperament: AiTemperament;
  /** Budget maximal par vente, en RC. */
  budget: number;
  /** Part de la valeur estimée que l'IA accepte de payer. */
  maxRatio: number;
  /** Saut d'enchère préféré (multiple du pas minimal). */
  stepFactor: number;
}

export const AUCTION_AI_BIDDERS: readonly AiBidderDef[] = [
  { id: 'ai-vera', nameFr: 'Comtesse Vera', nameEn: 'Countess Vera', emoji: '👒', temperament: 'prudent', budget: 6000, maxRatio: 0.8, stepFactor: 1 },
  { id: 'ai-marco', nameFr: 'Marco « Lux »', nameEn: 'Marco “Lux”', emoji: '🕶️', temperament: 'agressif', budget: 9000, maxRatio: 1.08, stepFactor: 2 },
  { id: 'ai-dorian', nameFr: 'Dorian Bluff', nameEn: 'Dorian Bluff', emoji: '🎩', temperament: 'bluffeur', budget: 7500, maxRatio: 0.95, stepFactor: 1 },
];

export const AUCTION_TIMER_SECONDS = 20;
/** Si une enchère tombe dans les 8 dernières secondes, le chrono remonte à 8 s. */
export const AUCTION_SOFT_CLOSE_SECONDS = 8;
/** Délai entre deux actions d'IA (secondes). */
export const AUCTION_AI_DELAY = 1.1;
export const AUCTION_SALE_LOTS = AUCTION_SALE_SIZE;

export type BidderId = 'player' | string;
export type BidHolder = BidderId | null;

export interface AuctionLogEntry {
  id: number;
  who: BidderId;
  name: string;
  amount: number;
  at: number;
}

export interface AiBidderState {
  def: AiBidderDef;
  /** Budget restant pour cette vente. */
  budget: number;
  passed: boolean;
  lastBid: number | null;
  maxBid: number;
}

export interface AuctionState {
  lot: AuctionLotDef;
  lotIndex: number;
  lotCount: number;
  /** Montant de la prochaine enchère (mise à prix tant que personne n'a misé). */
  nextBid: number;
  highest: BidHolder;
  highestName: string;
  bidsCount: number;
  playerBids: number;
  playerPassed: boolean;
  timeLeft: number;
  phase: 'bidding' | 'sold';
  winner: BidHolder;
  soldPrice: number;
  unsold: boolean;
  bidders: AiBidderState[];
  log: AuctionLogEntry[];
  /** Prochaine IA à parler (index dans bidders). */
  turn: number;
  aiClock: number;
}

export interface BidResult {
  ok: boolean;
  state: AuctionState;
  error?: string;
}

/** Pas minimal de l'enchère suivante (5 % du montant, arrondi au multiple de 50, minimum 50). */
export function auctionIncrement(amount: number): number {
  return Math.max(50, Math.ceil((amount * 0.05) / 50) * 50);
}

export function bidderName(state: Pick<AuctionState, 'bidders'>, who: BidHolder): string {
  if (who === null) return '—';
  if (who === 'player') return 'Vous';
  return state.bidders.find((b) => b.def.id === who)?.def.nameFr ?? who;
}

export function aiBidder(def: AiBidderDef, budget = def.budget): AiBidderState {
  return { def, budget, passed: false, lastBid: null, maxBid: budget };
}

export interface CreateAuctionOptions {
  playerBudget: number;
  bidders?: readonly AiBidderDef[];
  budgetScale?: number;
  timer?: number;
}

/** Démarre une vente pour un lot : mise à prix affichée, personne n'a encore enchéri. */
export function createAuction(
  lot: AuctionLotDef,
  lotIndex: number,
  lotCount: number,
  opts: CreateAuctionOptions,
): AuctionState {
  const scale = opts.budgetScale ?? 1;
  const bidders = (opts.bidders ?? AUCTION_AI_BIDDERS).map((d) => aiBidder(d, Math.max(0, Math.round(d.budget * scale))));
  return {
    lot,
    lotIndex,
    lotCount,
    nextBid: lot.startBid,
    highest: null,
    highestName: '—',
    bidsCount: 0,
    playerBids: 0,
    playerPassed: false,
    timeLeft: opts.timer ?? AUCTION_TIMER_SECONDS,
    phase: 'bidding',
    winner: null,
    soldPrice: 0,
    unsold: false,
    bidders,
    log: [],
    turn: 0,
    aiClock: 0,
  };
}

/** Enchère du joueur au montant suivant ; refuse si le solde ou le lot ne le permet pas. */
export function playerBid(state: AuctionState, playerBudget: number): BidResult {
  if (state.phase !== 'bidding') return { ok: false, state, error: 'La vente est terminée.' };
  if (state.playerPassed) return { ok: false, state, error: 'Vous avez passé ce lot.' };
  if (state.highest === 'player') return { ok: false, state, error: 'Vous êtes déjà le plus offrant.' };
  const amount = state.nextBid;
  if (amount > playerBudget) return { ok: false, state, error: 'Solde insuffisant pour cette enchère.' };
  return { ok: true, state: applyBid(state, 'player', amount) };
}

function applyBid(state: AuctionState, who: BidderId, amount: number): AuctionState {
  const increment = auctionIncrement(amount);
  const log: AuctionLogEntry = {
    id: state.bidsCount + 1,
    who,
    name: bidderName(state, who),
    amount,
    at: state.bidsCount + 1,
  };
  const bidders = state.bidders.map((b) =>
    b.def.id === who ? { ...b, lastBid: amount, passed: false } : b,
  );
  const highestName = bidderName(state, who);
  const timeLeft = Math.max(state.timeLeft, AUCTION_SOFT_CLOSE_SECONDS);
  return {
    ...state,
    highest: who,
    highestName,
    nextBid: amount + increment,
    bidsCount: state.bidsCount + 1,
    playerBids: state.playerBids + (who === 'player' ? 1 : 0),
    bidders,
    log: [log, ...state.log].slice(0, 12),
    timeLeft,
  };
}

/**
 * Décision d'une IA : plafond = valeur estimée × tempérament (avec une marge
 * aléatoire pour le bluffeur), limité par son budget restant. Elle enchérit si
 * la prochaine enchère reste sous son plafond et que le lot lui plaît encore.
 */
export function aiWantsBid(state: AuctionState, bidder: AiBidderState, rng: Rng): boolean {
  if (state.phase !== 'bidding') return false;
  if (state.highest === bidder.def.id) return false;
  if (bidder.passed) return false;
  if (state.timeLeft <= 0.3) return false;
  const amount = state.nextBid;
  if (amount > bidder.budget) return false;
  let ratio = bidder.def.maxRatio;
  if (bidder.def.temperament === 'bluffeur') ratio += (rng() - 0.5) * 0.35;
  if (bidder.def.temperament === 'agressif') ratio += rng() * 0.12;
  if (bidder.def.temperament === 'prudent') ratio -= rng() * 0.1;
  const max = Math.floor(state.lot.value * ratio);
  if (amount > max) return false;
  // Le prudent ne relance pas au-delà de 90 % de son budget dans un même lot.
  if (bidder.def.temperament === 'prudent' && amount > bidder.budget * 0.9) return false;
  // Petit risque de passer même si le prix convient (les IA ne sont pas des machines).
  if (bidder.def.temperament === 'prudent' && rng() < 0.08) return false;
  return true;
}

/**
 * Fait parler l'IA suivante (une seule action) : elle enchérit ou passe.
 * Renvoie le nouvel état (turn avance toujours d'un cran).
 */
export function aiTurn(state: AuctionState, rng: Rng): AuctionState {
  if (state.phase !== 'bidding' || state.bidders.length === 0) return state;
  const n = state.bidders.length;
  for (let k = 0; k < n; k++) {
    const idx = (state.turn + k) % n;
    const bidder = state.bidders[idx]!;
    if (bidder.passed) continue;
    if (bidder.budget < state.nextBid) {
      const bidders = state.bidders.map((b, i) => (i === idx ? { ...b, passed: true } : b));
      return { ...state, bidders, turn: (idx + 1) % n };
    }
    if (bidder.def.id === state.highest) {
      return { ...state, turn: (idx + 1) % n };
    }
    if (aiWantsBid(state, bidder, rng)) {
      // Saut d'enchère : le pas minimal, ou plusieurs pas pour l'agressif.
      let amount = state.nextBid;
      if (bidder.def.stepFactor > 1) {
        for (let s = 1; s < bidder.def.stepFactor; s++) {
          const raised = amount + auctionIncrement(amount);
          if (raised > bidder.budget || raised > state.lot.value * bidder.def.maxRatio) break;
          amount = raised;
        }
      }
      const next = applyBid(state, bidder.def.id, amount);
      return { ...next, turn: (idx + 1) % n };
    }
    // Passe ce lot-ci (peut revenir sur un autre lot).
    const bidders = state.bidders.map((b, i) => (i === idx ? { ...b, passed: true } : b));
    return { ...state, bidders, turn: (idx + 1) % n };
  }
  return { ...state, turn: 0 };
}

/** Avance le chronomètre et l'horloge des IA. */
export function tickAuction(state: AuctionState, dt: number): AuctionState {
  if (state.phase !== 'bidding') return state;
  const step = Math.max(0, Math.min(dt, 5));
  const timeLeft = Math.max(0, state.timeLeft - step);
  const aiClock = state.aiClock + step;
  let next = { ...state, timeLeft, aiClock };
  if (timeLeft <= 0) return resolveAuction({ ...next, timeLeft: 0 });
  return next;
}

/** Le joueur passe : les IA en lice peuvent encore se disputer le lot, sinon c'est fini. */
export function playerPass(state: AuctionState): AuctionState {
  if (state.phase !== 'bidding') return state;
  const next: AuctionState = { ...state, playerPassed: true };
  const active = next.bidders.some((b) => !b.passed && b.budget >= next.nextBid && b.def.id !== next.highest);
  return active ? next : resolveAuction(next);
}

/** Fin du chronomètre (ou abandon) : le plus offrant remporte le lot. */
export function resolveAuction(state: AuctionState): AuctionState {
  if (state.phase === 'sold') return state;
  const winner = state.highest;
  const soldPrice = winner === null ? 0 : pricePaid(state);
  const bidders = state.bidders.map((b) => (b.def.id === winner ? { ...b, budget: Math.max(0, b.budget - soldPrice) } : b));
  return {
    ...state,
    bidders,
    phase: 'sold',
    winner,
    soldPrice,
    unsold: winner === null,
    timeLeft: 0,
  };
}

/** Montant réellement payé par le plus offrant. */
function pricePaid(state: AuctionState): number {
  if (state.highest === null) return 0;
  const last = state.log.find((l) => l.who === state.highest);
  return last ? last.amount : state.nextBid;
}

/** true si toutes les IA actives ont passé ou n'ont plus les moyens d'enchérir. */
export function aiExhausted(state: AuctionState): boolean {
  return !state.bidders.some((b) => !b.passed && b.budget >= state.nextBid && b.def.id !== state.highest);
}

/** Tempérament lisible par l'interface. */
export function temperamentLabel(t: AiTemperament): { fr: string; en: string } {
  if (t === 'prudent') return { fr: 'Prudente', en: 'Cautious' };
  if (t === 'agressif') return { fr: 'Agressif', en: 'Aggressive' };
  return { fr: 'Bluffeur', en: 'Bluffer' };
}
