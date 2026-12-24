/**
 * Phase 45 — types partagés du multi pair à pair « entre amis » (entraînement).
 * Aucun de ces types ne touche au portefeuille Royal Chips ni au profil solo :
 * les seuls jetons manipulés sont des jetons d'entraînement, remis à zéro à
 * chaque session de table.
 */
export type P2PGame = 'poker' | 'blackjack';

export interface Card {
  r: string;
  s: string;
}

export interface P2PIdentity {
  id: string;
  name: string;
  avatar: string;
}

export interface ChatMessage {
  id: string;
  from: { id: string; pseudo: string; avatar: string };
  text: string;
  kind: string;
  at: number;
}

export interface SeatInfo {
  id?: string;
  index: number;
  name: string;
  avatar: string;
  level: string | null;
  isBot: boolean;
  connected: boolean;
  stack?: number;
}

export interface BjHand {
  bet: number;
  cards: Card[];
  doubled: boolean;
  done: boolean;
  outcome: string | null;
  returned: number;
}

export interface PokerSeatState {
  id: string;
  name: string;
  seat: number;
  stack: number;
  bet: number;
  folded: boolean;
  allIn: boolean;
  hole: Card[];
  isBot: boolean;
  level: string | null;
  connected: boolean;
  /** Lot 17 — cartes dévoilées publiquement (abattage ou bouton « Montrer mes cartes »). */
  shown?: boolean;
}

export interface PokerRecentHand {
  handNo: number;
  board: Card[];
  pot: number;
  type: string;
  winners: Array<{ id: string; name: string; amount: number }>;
}

export interface TournamentStanding {
  id: string;
  name: string;
  place: number;
  stack: number;
  isBot: boolean;
}

export interface TournamentState {
  enabled: boolean;
  level: number;
  intervalMs: number;
  nextLevelAt: number;
  smallBlind: number;
  bigBlind: number;
  entrants: number;
  standings: TournamentStanding[];
  podium: TournamentStanding[];
  finished: boolean;
}

export interface SessionSummary {
  seatName: string;
  handsPlayed: number;
  biggestPot: number;
  bestHand: string;
  finalChips: number;
}

export interface PokerState {
  handNo: number;
  button: number;
  phase: string;
  actor: number | null;
  community: Card[];
  pot: number;
  currentBet: number;
  minRaise: number;
  seats: PokerSeatState[];
  lastResult: {
    winners: string[];
    pot: number;
    payouts: Record<string, number>;
    type: string;
    revealed: Array<{ id: string; hole: Card[]; hand: string }>;
    board: Card[];
  } | null;
  /** Lot 17 — les 3 dernières mains de la session (reset en quittant la salle). */
  recentHands: PokerRecentHand[];
}

/**
 * État public d'une table d'entraînement. `training` vaut toujours `true` :
 * l'interface s'en sert pour n'afficher que des jetons d'entraînement (JT),
 * jamais de Royal Chips.
 */
export interface TableState {
  id: string;
  game: P2PGame;
  name: string;
  isPrivate: boolean;
  code: string | null;
  hostId: string | null;
  /** Identifiant public de ton propre siège (jamais ton jeton privé). */
  you: string | null;
  waitForHost: boolean;
  mode: string | null;
  minBet: number;
  maxBet: number;
  bigBlind: number | null;
  smallBlind: number | null;
  buyIn: number | null;
  maxSeats: number;
  seats: Array<SeatInfo | null>;
  phase: string;
  deadline: number | null;
  now: number;
  roundId: number;
  history: Array<number | string>;
  prizePool: number | null;
  blackjack?: { actor: string | null; dealer: Card[]; hands: Record<string, BjHand>; phase: string };
  poker?: PokerState | null;
  /** Lot 18 — cosmétiques de table choisis à la création (catalogue boutique). */
  cosmetics?: { cardBack: string; felt: string };
  /** Lot 18 — état du tournoi entre amis (blindes montantes, éliminations, podium). */
  tournament?: TournamentState | null;
  /** Lot 18 — résumé de session du joueur qui regarde la table. */
  sessionSummary?: SessionSummary | null;
  /** Toujours vrai : session d'entraînement, aucun RC réel en jeu. */
  training: true;
}
