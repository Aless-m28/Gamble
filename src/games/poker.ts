import type { Rng } from '../slots/rng';
import type { Card, Rank, Suit } from './blackjack';

/**
 * Poker Texas Hold'em — logique pure (Phase 4b).
 * - Évaluateur exact de mains de 7 cartes (21 combinaisons de 5) avec kickers.
 * - Moteur de main : blindes, bouton, tours de mise, relances, all-in,
 *   pots secondaires, showdown, partage du pot (odd chips au premier siège après le bouton).
 * Le tapis du joueur humain est synchronisé avec le portefeuille par tableStore.
 */

export type { Card, Rank, Suit };

export type HandCategory = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface HandValue {
  category: HandCategory;
  /** Départage lexicographique (du plus fort au plus faible). */
  tiebreak: number[];
  /** Nom français lisible (« Full aux rois par les dames »). */
  name: string;
}

export const HAND_CATEGORY_LABEL: Record<HandCategory, string> = {
  0: 'Carte haute',
  1: 'Paire',
  2: 'Double paire',
  3: 'Brelan',
  4: 'Suite',
  5: 'Couleur',
  6: 'Full',
  7: 'Carré',
  8: 'Quinte flush',
  9: 'Quinte flush royale',
};

const RANK_ORDER: Readonly<Record<Rank, number>> = {
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

const RANKS: readonly Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS: readonly Suit[] = ['♠', '♥', '♦', '♣'];

function rankName(value: number): string {
  if (value === 14) return 'as';
  if (value === 13) return 'roi';
  if (value === 12) return 'dame';
  if (value === 11) return 'valet';
  return String(value);
}

function rankPlural(value: number): string {
  if (value === 14) return 'as';
  if (value === 13) return 'rois';
  if (value === 12) return 'dames';
  if (value === 11) return 'valets';
  return String(value);
}

export function createPokerDeck(rng: Rng): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) deck.push({ rank, suit });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    const tmp = deck[i] as Card;
    deck[i] = deck[j] as Card;
    deck[j] = tmp;
  }
  return deck;
}

/** Évalue exactement 5 cartes. */
export function evaluateFive(cards: readonly Card[]): HandValue {
  if (cards.length !== 5) throw new Error('evaluateFive attend 5 cartes');
  const values = cards.map((c) => RANK_ORDER[c.rank]).sort((a, b) => b - a);
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const flush = cards.every((c) => c.suit === cards[0]?.suit);
  const unique = [...new Set(values)];
  let straightHigh = 0;
  if (unique.length === 5) {
    if (unique[0]! - unique[4]! === 4) straightHigh = unique[0]!;
    else if (unique[0] === 14 && unique[1] === 5 && unique[4] === 2) straightHigh = 5;
  }

  if (straightHigh > 0 && flush) {
    if (straightHigh === 14) {
      return { category: 9, tiebreak: [14], name: 'Quinte flush royale' };
    }
    return { category: 8, tiebreak: [straightHigh], name: `Quinte flush (${rankName(straightHigh)} haut)` };
  }
  if (groups[0]?.[1] === 4) {
    const quad = groups[0][0];
    const kicker = groups[1]![0];
    return { category: 7, tiebreak: [quad, kicker], name: `Carré de ${rankPlural(quad)}` };
  }
  if (groups[0]?.[1] === 3 && groups[1]?.[1] === 2) {
    const trip = groups[0][0];
    const pair = groups[1][0];
    return {
      category: 6,
      tiebreak: [trip, pair],
      name: `Full aux ${rankPlural(trip)} par les ${rankPlural(pair)}`,
    };
  }
  if (flush) {
    return { category: 5, tiebreak: values, name: `Couleur (${rankName(values[0]!)} haut)` };
  }
  if (straightHigh > 0) {
    return { category: 4, tiebreak: [straightHigh], name: `Suite (${rankName(straightHigh)} haut)` };
  }
  if (groups[0]?.[1] === 3) {
    const trip = groups[0][0];
    const kickers = groups.slice(1).map((g) => g[0]);
    return { category: 3, tiebreak: [trip, ...kickers], name: `Brelan de ${rankPlural(trip)}` };
  }
  if (groups[0]?.[1] === 2 && groups[1]?.[1] === 2) {
    const hi = Math.max(groups[0][0], groups[1][0]);
    const lo = Math.min(groups[0][0], groups[1][0]);
    const kicker = groups[2]![0];
    return {
      category: 2,
      tiebreak: [hi, lo, kicker],
      name: `Double paire (${rankPlural(hi)} et ${rankPlural(lo)})`,
    };
  }
  if (groups[0]?.[1] === 2) {
    const pair = groups[0][0];
    const kickers = groups.slice(1).map((g) => g[0]);
    return { category: 1, tiebreak: [pair, ...kickers], name: `Paire de ${rankPlural(pair)}` };
  }
  return { category: 0, tiebreak: values, name: `Carte haute (${rankName(values[0]!)} haut)` };
}

/** Compare deux mains : > 0 si a gagne, < 0 si b gagne, 0 si égalité exacte. */
export function compareHands(a: HandValue, b: HandValue): number {
  if (a.category !== b.category) return a.category - b.category;
  const len = Math.max(a.tiebreak.length, b.tiebreak.length);
  for (let i = 0; i < len; i++) {
    const d = (a.tiebreak[i] ?? 0) - (b.tiebreak[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** Meilleure main de 5 cartes parmi 5, 6 ou 7 cartes. */
export function evaluateBest(cards: readonly Card[]): HandValue {
  const n = cards.length;
  if (n < 5) throw new Error('evaluateBest attend au moins 5 cartes');
  let best: HandValue | null = null;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const value = evaluateFive([cards[a]!, cards[b]!, cards[c]!, cards[d]!, cards[e]!]);
            if (!best || compareHands(value, best) > 0) best = value;
          }
        }
      }
    }
  }
  return best as HandValue;
}

/** Texte lisible d'une main (« Roi de ♠, Dame de ♥ »). */
export function cardLabel(card: Card): string {
  return `${card.rank}${card.suit}`;
}

// ============================================================ MOTEUR DE MAIN

export type BotStyle = 'prudent' | 'agressif' | 'bluffeur' | 'mathematique';
export type SeatStyle = BotStyle | 'humain';

export type Street = 'preflop' | 'flop' | 'turn' | 'river';

export interface SeatDef {
  id: string;
  name: string;
  style: SeatStyle;
  stack: number;
  out?: boolean;
}

export interface PokerPlayerState {
  index: number;
  id: string;
  name: string;
  style: SeatStyle;
  stack: number;
  /** Mise engagée sur la rue en cours. */
  bet: number;
  /** Total engagé dans la main. */
  totalBet: number;
  cards: Card[];
  folded: boolean;
  allIn: boolean;
  /** Éliminé (tapis à 0, ne participe plus). */
  out: boolean;
  hasActed: boolean;
  /** Dernière action lisible pour l'écran de table. */
  lastAction: string | null;
}

export type PokerAction =
  | { type: 'fold' }
  | { type: 'check' }
  | { type: 'call' }
  | { type: 'raise'; to: number }
  | { type: 'allin' };

export interface LegalActions {
  canFold: boolean;
  canCheck: boolean;
  canCall: boolean;
  callAmount: number;
  canRaise: boolean;
  minRaiseTo: number;
  maxRaiseTo: number;
  canAllIn: boolean;
}

/** Le bouton « Tapis » a un effet s'il suit (tapis < mise à suivre) ou s'il relance ; all-in sans rien à suivre ni relance (plafond atteint) est refusé. */
export function canGoAllIn(legal: Pick<LegalActions, 'canAllIn' | 'canRaise' | 'canCheck'>): boolean {
  return legal.canAllIn && (legal.canRaise || !legal.canCheck);
}

export interface PotShare {
  amount: number;
  eligible: number[];
}

export interface HandOutcome {
  /** Montant gagné par siège (0 si rien). */
  winnings: Record<number, number>;
  /** Mains évaluées des joueurs révélés au showdown. */
  hands: Record<number, HandValue>;
  reveal: number[];
  showdown: boolean;
  pots: PotShare[];
}

export interface PokerHand {
  handNumber: number;
  button: number;
  smallBlind: number;
  bigBlind: number;
  deck: Card[];
  community: Card[];
  players: PokerPlayerState[];
  street: Street;
  currentBet: number;
  minRaise: number;
  /** Plafond de relance par main (0 ou absent = pas de plafond). */
  maxBetCap?: number;
  /** Lot 24 — siège (index de la main) qui a posté le straddle, ou null. */
  straddleSeat?: number | null;
  toAct: number;
  phase: 'betting' | 'complete';
  outcome: HandOutcome | null;
  log: string[];
}

export interface HandConfig {
  handNumber: number;
  button: number;
  smallBlind: number;
  bigBlind: number;
  /** Plafond de relance (mise totale du siège sur la main). */
  maxBetCap?: number;
  /** Lot 24 — straddle en partie libre : le joueur à gauche du BB mise 2 × BB. */
  straddle?: boolean;
  deck?: Card[];
}

function clonePlayer(p: PokerPlayerState): PokerPlayerState {
  return { ...p, cards: p.cards.map((c) => ({ ...c })) };
}

export function cloneHand(hand: PokerHand): PokerHand {
  return {
    ...hand,
    deck: hand.deck.map((c) => ({ ...c })),
    community: hand.community.map((c) => ({ ...c })),
    players: hand.players.map(clonePlayer),
    outcome: hand.outcome
      ? {
          winnings: { ...hand.outcome.winnings },
          hands: { ...hand.outcome.hands },
          reveal: [...hand.outcome.reveal],
          showdown: hand.outcome.showdown,
          pots: hand.outcome.pots.map((p) => ({ amount: p.amount, eligible: [...p.eligible] })),
        }
      : null,
    log: [...hand.log],
  };
}

export function totalPot(hand: PokerHand): number {
  return hand.players.reduce((sum, p) => sum + p.totalBet, 0);
}

export function nextSeat<T>(players: readonly T[], from: number, pred: (p: T) => boolean): number {
  const n = players.length;
  for (let step = 1; step <= n; step++) {
    const idx = (from + step) % n;
    if (pred(players[idx]!)) return idx;
  }
  return -1;
}

function liveCount(hand: PokerHand): number {
  return hand.players.filter((p) => !p.folded && !p.out).length;
}

/** Construit les pots (principal + secondaires) à partir des mises totales de la main. */
export function buildPots(players: readonly PokerPlayerState[]): PotShare[] {
  const levels = [...new Set(players.filter((p) => p.totalBet > 0).map((p) => p.totalBet))].sort((a, b) => a - b);
  const pots: PotShare[] = [];
  let prev = 0;
  for (const level of levels) {
    let amount = 0;
    const eligible: number[] = [];
    for (const p of players) {
      if (p.totalBet >= level) {
        amount += level - prev;
        if (!p.folded && !p.out) eligible.push(p.index);
      }
    }
    if (amount > 0) {
      if (eligible.length === 0 && pots.length > 0) {
        const last = pots[pots.length - 1] as PotShare;
        last.amount += amount;
      } else {
        pots.push({ amount, eligible });
      }
    }
    prev = level;
  }
  return pots;
}

function postBlind(p: PokerPlayerState, amount: number, label: string): void {
  const posted = Math.min(p.stack, amount);
  p.stack -= posted;
  p.bet += posted;
  p.totalBet += posted;
  if (p.stack === 0) p.allIn = true;
  p.lastAction = `${label} ${posted}`;
}

/** Démarre une main : blindes, bouton, distribution des 2 cartes fermées. */
export function startHand(seats: readonly SeatDef[], config: HandConfig, rng: Rng): PokerHand {
  const players: PokerPlayerState[] = seats.map((s, index) => ({
    index,
    id: s.id,
    name: s.name,
    style: s.style,
    stack: Math.max(0, Math.round(s.stack)),
    bet: 0,
    totalBet: 0,
    cards: [],
    folded: false,
    allIn: false,
    out: (s.out ?? false) || s.stack <= 0,
    hasActed: false,
    lastAction: null,
  }));
  const active = players.filter((p) => !p.out);
  if (active.length < 2) throw new Error('Il faut au moins deux joueurs avec des jetons');

  const deck = config.deck ? config.deck.map((c) => ({ ...c })) : createPokerDeck(rng);
  // Distribution : une carte à chacun puis une seconde, en commençant après le bouton.
  let cursor = config.button;
  for (let round = 0; round < 2; round++) {
    for (let k = 0; k < active.length; k++) {
      cursor = nextSeat(players, cursor, (p) => !p.out);
      const card = deck.pop();
      if (card) players[cursor]!.cards.push(card);
    }
  }

  const button = players[config.button]?.out
    ? nextSeat(players, config.button, (p) => !p.out)
    : config.button;
  // Heads-up : le bouton est la petite blinde et parle en premier préflop.
  const sbIndex = active.length === 2 ? button : nextSeat(players, button, (p) => !p.out);
  const bbIndex = nextSeat(players, sbIndex, (p) => !p.out);
  postBlind(players[sbIndex]!, config.smallBlind, 'Petite blinde');
  postBlind(players[bbIndex]!, config.bigBlind, 'Grosse blinde');
  // Lot 24 — straddle : à partir de 3 joueurs en partie libre, le siège à gauche du BB
  // poste 2 × BB avant la parole. Le straddleur parle en dernier préflop.
  const straddleIdx = config.straddle === true && active.length >= 3 ? nextSeat(players, bbIndex, (p) => !p.out) : -1;
  if (straddleIdx >= 0) postBlind(players[straddleIdx]!, config.bigBlind * 2, 'Straddle');

  const hand: PokerHand = {
    handNumber: config.handNumber,
    button,
    smallBlind: config.smallBlind,
    bigBlind: config.bigBlind,
    deck,
    community: [],
    players,
    street: 'preflop',
    currentBet: Math.max(...players.map((p) => p.bet)),
    minRaise: config.bigBlind,
    ...(config.maxBetCap ? { maxBetCap: config.maxBetCap } : {}),
    straddleSeat: straddleIdx >= 0 ? straddleIdx : null,
    toAct: -1,
    phase: 'betting',
    outcome: null,
    log: [`Main #${config.handNumber} — blindes ${config.smallBlind}/${config.bigBlind}`],
  };
  if (straddleIdx >= 0) hand.log.push(`Straddle : ${players[straddleIdx]?.name ?? 'Joueur'} — ${config.bigBlind * 2}`);
  const lastBlindIdx = straddleIdx >= 0 ? straddleIdx : bbIndex;
  hand.toAct = nextSeat(players, lastBlindIdx, (p) => !p.folded && !p.out && !p.allIn);
  if (hand.toAct === -1) {
    progress(hand, lastBlindIdx);
  } else {
    // Si un seul joueur peut encore agir et que sa mise est déjà à hauteur, on avance.
    const canAct = hand.players.filter((p) => !p.folded && !p.out && !p.allIn);
    const matched = canAct.every((p) => p.hasActed && p.bet === hand.currentBet);
    if (matched) progress(hand, hand.toAct);
  }
  return hand;
}

export function legalActions(hand: PokerHand, index: number): LegalActions {
  const none: LegalActions = {
    canFold: false,
    canCheck: false,
    canCall: false,
    callAmount: 0,
    canRaise: false,
    minRaiseTo: 0,
    maxRaiseTo: 0,
    canAllIn: false,
  };
  if (hand.phase !== 'betting' || hand.toAct !== index) return none;
  const p = hand.players[index];
  if (!p || p.folded || p.allIn || p.out) return none;
  const callAmount = Math.max(0, Math.min(p.stack, hand.currentBet - p.bet));
  const canCheck = p.bet >= hand.currentBet;
  const rawMaxRaiseTo = p.bet + p.stack;
  const cap = hand.maxBetCap && hand.maxBetCap > 0 ? hand.maxBetCap : rawMaxRaiseTo;
  const maxRaiseTo = Math.min(rawMaxRaiseTo, Math.max(hand.currentBet, cap));
  const canRaise = maxRaiseTo > hand.currentBet;
  const minRaiseTo = Math.min(maxRaiseTo, hand.currentBet + hand.minRaise);
  return {
    canFold: true,
    canCheck,
    canCall: !canCheck && callAmount > 0,
    callAmount,
    canRaise,
    minRaiseTo,
    maxRaiseTo,
    canAllIn: p.stack > 0,
  };
}

function addLog(hand: PokerHand, text: string): void {
  hand.log.push(text);
  if (hand.log.length > 80) hand.log.splice(0, hand.log.length - 80);
}

function resetHasActed(hand: PokerHand, except: number): void {
  for (const p of hand.players) {
    if (p.index !== except && !p.folded && !p.out && !p.allIn) p.hasActed = false;
  }
}

/** Applique une action (validée) et fait avancer la main. */
export function applyAction(hand: PokerHand, index: number, action: PokerAction): PokerHand {
  if (hand.phase !== 'betting' || hand.toAct !== index) return hand;
  const next = cloneHand(hand);
  const p = next.players[index];
  if (!p || p.folded || p.allIn || p.out) return hand;
  const legal = legalActions(next, index);

  if (action.type === 'fold') {
    p.folded = true;
    p.hasActed = true;
    p.lastAction = 'Se couche';
    addLog(next, `${p.name} se couche`);
  } else if (action.type === 'check') {
    if (!legal.canCheck) return hand;
    p.hasActed = true;
    p.lastAction = 'Parole';
    addLog(next, `${p.name} : parole`);
  } else if (action.type === 'call') {
    if (!legal.canCall && !legal.canCheck) return hand;
    const amount = legal.canCall ? legal.callAmount : 0;
    p.stack -= amount;
    p.bet += amount;
    p.totalBet += amount;
    if (p.stack === 0) p.allIn = true;
    p.hasActed = true;
    p.lastAction = p.allIn ? `Tapis ${p.bet}` : amount > 0 ? `Suit ${p.bet}` : 'Parole';
    addLog(next, p.allIn ? `${p.name} fait tapis pour ${p.bet}` : `${p.name} suit ${p.bet}`);
  } else {
    // raise / allin
    const wantAllIn = action.type === 'allin';
    if (wantAllIn && !legal.canRaise) {
      // Tapis pour suivre : le joueur n'a pas assez pour relancer (ou pour couvrir la mise).
      // Règle du Hold'em : il peut engager tout son tapis, la mise à suivre est plafonnée à son stack.
      if (p.bet >= next.currentBet) {
        // Rien à suivre : un tapis sans relance n'a pas de sens, on refuse.
        return hand;
      }
      const amount = p.stack;
      if (amount <= 0) return hand;
      p.stack = 0;
      p.bet += amount;
      p.totalBet += amount;
      p.allIn = true;
      p.hasActed = true;
      p.lastAction = `Tapis ${p.bet}`;
      addLog(next, `${p.name} fait tapis pour ${p.bet}`);
      progress(next, index);
      return next;
    }
    let to = wantAllIn ? legal.maxRaiseTo : Math.round(action.to);
    if (!Number.isFinite(to)) return hand;
    if (to >= legal.maxRaiseTo) to = legal.maxRaiseTo;
    if (to <= next.currentBet) {
      // Relance invalide : on refuse.
      return hand;
    }
    if (!wantAllIn && to < legal.minRaiseTo && to < legal.maxRaiseTo) return hand;
    if (!legal.canRaise) return hand;
    const added = to - p.bet;
    if (added <= 0 || added > p.stack) return hand;
    const wasAllIn = added === p.stack;
    const raiseSize = to - next.currentBet;
    p.stack -= added;
    p.bet = to;
    p.totalBet += added;
    if (wasAllIn || p.stack === 0) p.allIn = true;
    next.currentBet = to;
    if (raiseSize >= next.minRaise) next.minRaise = raiseSize;
    p.hasActed = true;
    p.lastAction = p.allIn ? `Tapis ${to}` : `Relance à ${to}`;
    addLog(next, p.allIn ? `${p.name} : tapis à ${to}` : `${p.name} relance à ${to}`);
    resetHasActed(next, index);
  }

  progress(next, index);
  return next;
}

function dealStreet(hand: PokerHand): void {
  const order: Street[] = ['preflop', 'flop', 'turn', 'river'];
  const pos = order.indexOf(hand.street);
  const nextStreet = order[Math.min(order.length - 1, pos + 1)] as Street;
  hand.street = nextStreet;
  const count = nextStreet === 'flop' ? 3 : 1;
  for (let i = 0; i < count; i++) {
    const card = hand.deck.pop();
    if (card) hand.community.push(card);
  }
  for (const p of hand.players) {
    p.bet = 0;
    p.hasActed = false;
  }
  hand.currentBet = 0;
  hand.minRaise = hand.bigBlind;
  hand.toAct = nextSeat(hand.players, hand.button, (p) => !p.folded && !p.out && !p.allIn);
  addLog(
    hand,
    nextStreet === 'flop'
      ? `Flop : ${hand.community.map(cardLabel).join(' ')}`
      : nextStreet === 'turn'
        ? `Turn : ${cardLabel(hand.community[3] as Card)}`
        : `River : ${cardLabel(hand.community[4] as Card)}`,
  );
}

function finishNoShowdown(hand: PokerHand): void {
  const winner = hand.players.find((p) => !p.folded && !p.out);
  const pot = totalPot(hand);
  const winnings: Record<number, number> = {};
  if (winner) {
    winnings[winner.index] = pot;
    winner.stack += pot;
    winner.lastAction = `Empoche ${pot}`;
    addLog(hand, `${winner.name} empoche le pot de ${pot} jetons`);
  }
  hand.outcome = { winnings, hands: {}, reveal: [], showdown: false, pots: [{ amount: pot, eligible: winner ? [winner.index] : [] }] };
  hand.phase = 'complete';
  hand.toAct = -1;
}

function showdown(hand: PokerHand): void {
  const live = hand.players.filter((p) => !p.folded && !p.out);
  const hands: Record<number, HandValue> = {};
  for (const p of live) hands[p.index] = evaluateBest([...p.cards, ...hand.community]);
  const pots = buildPots(hand.players);
  const winnings: Record<number, number> = {};
  for (const pot of pots) {
    const eligible = pot.eligible.filter((i) => hands[i] !== undefined);
    if (eligible.length === 0) continue;
    let best = hands[eligible[0]!] as HandValue;
    for (const i of eligible) {
      const v = hands[i] as HandValue;
      if (compareHands(v, best) > 0) best = v;
    }
    const winners = eligible.filter((i) => compareHands(hands[i] as HandValue, best) === 0);
    const share = Math.floor(pot.amount / winners.length);
    let remainder = pot.amount - share * winners.length;
    // Odd chips : au premier vainqueur dans l'ordre après le bouton.
    const ordered: number[] = [];
    let cursor = hand.button;
    for (let k = 0; k < hand.players.length && ordered.length < winners.length; k++) {
      cursor = (cursor + 1) % hand.players.length;
      if (winners.includes(cursor)) ordered.push(cursor);
    }
    for (const w of ordered) {
      const extra = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder -= 1;
      winnings[w] = (winnings[w] ?? 0) + share + extra;
    }
  }
  for (const [idx, amount] of Object.entries(winnings)) {
    const p = hand.players[Number(idx)];
    if (p) {
      p.stack += amount;
      if (amount > 0) p.lastAction = `Gagne ${amount}`;
    }
  }
  hand.outcome = {
    winnings,
    hands,
    reveal: live.map((p) => p.index),
    showdown: true,
    pots,
  };
  hand.phase = 'complete';
  hand.toAct = -1;
}

/** Fait avancer la main après une action : tour suivant, rue suivante ou showdown. */
function progress(hand: PokerHand, lastActor: number): void {
  if (hand.phase !== 'betting') return;
  if (liveCount(hand) <= 1) {
    finishNoShowdown(hand);
    return;
  }
  const canAct = hand.players.filter((p) => !p.folded && !p.out && !p.allIn);
  const matched = canAct.every((p) => p.hasActed && p.bet === hand.currentBet);
  if (!matched) {
    const next = nextSeat(hand.players, lastActor, (p) => !p.folded && !p.out && !p.allIn && (!p.hasActed || p.bet < hand.currentBet));
    if (next !== -1) {
      hand.toAct = next;
      return;
    }
  }
  // Tour de mise terminé.
  if (hand.street === 'river') {
    showdown(hand);
    return;
  }
  if (canAct.length < 2) {
    // Tous les joueurs encore actifs sont à tapis (ou un seul peut agir et il est à hauteur) :
    // on distribue le reste du tableau puis showdown.
    while ((hand.street as Street) !== 'river') dealStreet(hand);
    showdown(hand);
    return;
  }
  dealStreet(hand);
  if (hand.toAct === -1) {
    showdown(hand);
  }
}

/** Indique si le joueur peut encore remporter le pot (non couché, non éliminé). */
export function playerInHand(hand: PokerHand, index: number): boolean {
  const p = hand.players[index];
  return !!p && !p.folded && !p.out;
}

/** Résumé court d'une action pour l'historique / le journal. */
export function actionLabel(hand: PokerHand, index: number): string {
  const p = hand.players[index];
  return p?.lastAction ?? '';
}

export const POKER_RULES =
  'Texas Hold’em contre quatre adversaires gérés par l’ordinateur (styles prudent, agressif, bluffeur et mathématique). ' +
  'Chaque joueur reçoit deux cartes fermées, puis le flop (3 cartes), le turn et la rivière sont dévoilés au centre. ' +
  'À chaque tour : se coucher, parler (check), suivre (call), relancer (raise) ou faire tapis (all-in). ' +
  'La meilleure combinaison de 5 cartes parmi les 7 cartes départage les mains, des kickers départagent les égalités et le pot est partagé en cas d’égalité parfaite. ' +
  'Cash game : blindes 10/20, vous jouez avec votre solde de Royal Chips et les adversaires se recavent. ' +
  'Sit & Go : 500 RC d’inscription, 1 000 jetons chacun, blindes qui montent toutes les 4 mains, éliminations et 2 000 RC pour le vainqueur. ' +
  'Les tables privées et le multijoueur arrivent à la Phase 5.';
