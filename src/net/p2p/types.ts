/**
 * Phase 45 — types partagés du multi pair à pair « entre amis » (entraînement).
 * Aucun de ces types ne touche au portefeuille Royal Chips ni au profil solo :
 * les seuls jetons manipulés sont des jetons d'entraînement, remis à zéro à
 * chaque session de table.
 */
export type P2PGame = 'poker' | 'blackjack' | 'roulette';

/** Lot 25 — roulette entre amis : mises synchronisées, bille, gains. */
import type { RouletteBet, RouletteLineResult } from '../../games/roulette';

export interface RoulettePlayerTotal {
  id: string;
  name: string;
  total: number;
}

export interface RouletteHistoryEntry {
  roundNo: number;
  result: number;
  players: Array<{ id: string; name: string; bet: number; returned: number; net: number }>;
}

export interface RouletteLastResult {
  result: number;
  /** Lignes gagnantes / perdantes par siège public. */
  lines: Record<string, RouletteLineResult[]>;
  returned: Record<string, number>;
  bet: Record<string, number>;
}

export interface RouletteState {
  phase: string;
  roundNo: number;
  /** Temps de mise de la manche (15, 30 ou 60 s). */
  countdownSec: number;
  /** Le croupier annonce les mises (panneau lisible + annonce vocale). */
  announceBets: boolean;
  /** Numéro tiré par l'hôte ; visible dès le lancer de la bille. */
  result: number | null;
  /** Mises de la manche en cours, par siège public. */
  bets: Record<string, RouletteBet[]>;
  /** Total misé dans la manche par siège public. */
  totals: Record<string, number>;
  totalByPlayer: RoulettePlayerTotal[];
  lastResult: RouletteLastResult | null;
  /** Historique des tirages de la session, du plus récent au plus ancien. */
  history: RouletteHistoryEntry[];
}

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
  /** Lot 19 — joueur assis mais en pause : aucune blinde, aucune main. */
  sitOut?: boolean;
  /** Lot 21 — invité en salle d'attente : siège choisi ou « laisser faire » validé. */
  ready?: boolean;
  /** Lot 21 — changement de siège demandé, effectif au début de la main suivante. */
  pendingSeat?: number | null;
  /** Lot 22 — joueur éliminé en tournoi : siège grisé, il reste spectateur à la table. */
  eliminated?: boolean;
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
  /** Lot 19 — siège en pause, affiché « away » au-dessus du siège. */
  sitOut?: boolean;
}

export interface PokerRecentHand {
  handNo: number;
  board: Card[];
  pot: number;
  type: string;
  winners: Array<{ id: string; name: string; amount: number }>;
}

/** Lot 21 — une main de la session avec son replay complet, pour l'historique « Toutes les mains ». */
export interface PokerHandHistoryEntry {
  summary: PokerRecentHand;
  replay: PokerReplay | null;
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
  /** Lot 19 — structure choisie : turbo (30 s), normale (60 s), longue (120 s). */
  speed: string;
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
  /** Lot 19 — mains gagnées par le joueur. */
  handsWon: number;
  biggestPot: number;
  bestHand: string;
  finalChips: number;
  /** Lot 20 — tapis du joueur main par main (départ + fin de chaque main). */
  stackHistory?: number[];
}

/** Lot 19 — une étape publique de la dernière main, rejouable en 3D. */
export interface PokerReplaySeat {
  id: string;
  name: string;
  seat: number;
  stack: number;
  bet: number;
  folded: boolean;
  allIn: boolean;
  hole: Card[];
}

export type PokerReplayStreet = 'deal' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown' | 'result';

export interface PokerReplayFrame {
  street: PokerReplayStreet;
  actorId?: string;
  action?: string;
  amount?: number;
  board: Card[];
  pot: number;
  currentBet: number;
  seats: PokerReplaySeat[];
}

export interface PokerReplay {
  handNo: number;
  frames: PokerReplayFrame[];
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
  /** Lot 21 — toutes les mains de la session (100 max), avec replay cliquable. */
  handHistory?: PokerHandHistoryEntry[];
  /** Lot 22 — dernière action jouée dans la main, pour les sons d'action (check, mise, relance, tapis). */
  lastAction?: { id: string; type: string } | null;
  /** Lot 24 — siège qui a posté le straddle dans la main en cours (index de la main), ou null. */
  straddleSeat?: number | null;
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
  /** Lot 20 — table pleine : tu regardes en spectateur et seras assis dès qu'un siège se libère. */
  spectating?: boolean;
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
  /** Lot 25 — état de la roulette entre amis (mises synchronisées, bille, historique). */
  roulette?: RouletteState | null;
  poker?: PokerState | null;
  /** Lot 18 — cosmétiques de table choisis à la création (catalogue boutique). */
  cosmetics?: { cardBack: string; felt: string };
  /** Lot 18 — état du tournoi entre amis (blindes montantes, éliminations, podium). */
  tournament?: TournamentState | null;
  /** Lot 18 — résumé de session du joueur qui regarde la table. */
  sessionSummary?: SessionSummary | null;
  /** Lot 19 — nom libre choisi à la création, en plus du code. */
  tableName?: string;
  /** Lot 19 — dernière main complète, pour le replay 3D coup par coup. */
  replay?: PokerReplay | null;
  /** Lot 21 — changement de siège du spectateur courant, prévu pour la main suivante. */
  pendingSeat?: number | null;
  /** Lot 29 — décompte (ms) avant la main suivante pour un invité arrivé en cours de main. */
  nextHandInMs?: number | null;
  /** Lot 21 — émotes autorisées par l'hôte (réglage modifiable en cours de partie). */
  emotesEnabled?: boolean;
  /** Lot 22 — volume des sons d'action (0 à 100), réglable dans les réglages de table. */
  soundVolume?: number;
  /** Lot 23 — blindes de départ (niveau 0), pour rappeler la structure dans le résumé. */
  baseSmallBlind?: number;
  baseBigBlind?: number;
  /** Lot 22 — joueur éliminé en tournoi : il reste à la table en spectateur. */
  eliminated?: boolean;
  /** Lot 24 — tu regardes la table via le lien spectateur ?watch=CODE (aucun siège, aucun jeton). */
  watching?: boolean;
  /** Lot 24 — nombre de spectateurs à la table (observateurs + joueurs éliminés en tournoi). */
  spectatorCount?: number;
  /** Lot 24 — banque de temps restante du joueur qui regarde (millisecondes, 30 s au départ). */
  timeBankMs?: number;
  /** Lot 24 — partie libre avec straddle activé à la création. */
  straddle?: boolean;
  /** Toujours vrai : session d'entraînement, aucun RC réel en jeu. */
  training: true;
}
