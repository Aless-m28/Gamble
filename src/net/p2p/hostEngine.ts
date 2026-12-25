/**
 * Phase 45 — moteur de table autoritaire côté hôte (poker Hold'em et blackjack).
 * 100 % local au navigateur de l'hôte : aucun serveur, aucun appel réseau.
 * Les seuls jetons sont des jetons d'entraînement (JT), sans lien avec le
 * portefeuille Royal Chips, le profil, les succès, la carrière ou la boutique.
 *
 * Identité : chaque siège possède un identifiant public (`id`, diffusé dans
 * l'état de table, utilisé par l'UI et les messages) et un jeton privé
 * (`token`, l'identifiant d'onglet envoyé dans `hello`, jamais diffusé).
 * Seul le porteur du jeton privé peut reprendre un siège déconnecté ; un siège
 * encore connecté ne peut jamais être pris par un autre lien.
 */
import {
  applyAction,
  legalActions,
  startHand,
  type HandValue,
  type PokerAction,
  type PokerHand,
  type SeatStyle,
} from '../../games/poker';
import { decideBotAction } from '../../games/pokerBots';
import {
  createBlackjackShoe,
  handValue as bjValue,
  isBlackjack as isBjNatural,
  type Card as BjCard,
} from '../../games/blackjack';
import {
  addRouletteBet,
  drawRouletteNumber,
  evaluateRoulette,
  isValidRouletteBet,
  rouletteBetNumbers as rouletteNumbersFor,
  totalRouletteBet,
  type RouletteBet,
  type RouletteBetType,
  type RouletteLineResult,
} from '../../games/roulette';
import { createRng, randomInt, randomSeed, type Rng } from '../../slots/rng';
import type {
  BjHand,
  RouletteHistoryEntry,
  RouletteLastResult,
  RoulettePlayerTotal,
  RouletteState,
  Card,
  P2PIdentity,
  P2PGame,
  PokerHandHistoryEntry,
  PokerRecentHand,
  PokerReplay,
  PokerReplayFrame,
  PokerReplaySeat,
  PokerReplayStreet,
  PokerSeatState,
  PokerState,
  SeatInfo,
  TableState,
  TournamentStanding,
  TournamentState,
} from './types';
import { sanitizeAvatar, sanitizeChatText, sanitizePlayerName } from './protocol';
import {
  TABLE_CARDBACKS,
  TABLE_FELTS,
  sanitizeTableName,
  tournamentBlinds,
  tournamentIntervalMs,
} from './tableOptions';

export const TRAINING_START_STACK = 1000;
export const TRAINING_MIN_BET = 10;
export const TRAINING_MAX_BET = 500;
export const TRAINING_SMALL_BLIND = 10;
export const TRAINING_BIG_BLIND = 20;
export const P2P_MAX_SEATS = 6;
export const POKER_TURN_MS = 20000;
export const BJ_TURN_MS = 20000;
export const BJ_BETTING_MS = 15000;
// Lot 14 : 12 s pour laisser le temps de lire le résultat et de cliquer Rejouer
// (ou Copier le lien) avant la relance automatique.
export const POKER_HANDOVER_MS = 12000;
export const BJ_RESULT_MS = 12000;
/** Lot 25 — roulette entre amis : durée du lancer de bille et d'affichage du résultat. */
export const ROULETTE_SPIN_MS = 6000;
export const ROULETTE_RESULT_MS = 9000;
/** Lot 25 — mises de la roulette : temps de mise par défaut (secondes) et jeton minimal. */
export const ROULETTE_DEFAULT_TIMER = 30;
export const ROULETTE_MIN_CHIP = 5;
export const DISCONNECT_GRACE_MS = 60000;
/** Lot 24 — banque de temps : 30 s par joueur humain, utilisables à son tour. */
export const TIME_BANK_MS = 30000;
const BOT_DELAY_MS = 800;
/** Lot 21 — nombre maximum de mains conservées dans l'historique complet. */
const ALL_HANDS_LIMIT = 100;

type BotProfile = { name: string; avatar: string; style: SeatStyle; level: string };

const BOT_POOL: BotProfile[] = [
  { name: 'Comtesse Vera', avatar: 'fox', style: 'prudent', level: 'intermediaire' },
  { name: 'Marco « Lux »', avatar: 'wolf', style: 'agressif', level: 'avance' },
  { name: 'Dorian Bluff', avatar: 'owl', style: 'bluffeur', level: 'intermediaire' },
  { name: 'Prof. Ada', avatar: 'panda', style: 'mathematique', level: 'expert' },
  { name: 'Lucky Sam', avatar: 'tiger', style: 'prudent', level: 'debutant' },
  { name: 'Nina Cash', avatar: 'falcon', style: 'agressif', level: 'avance' },
];

interface EngineSeat extends SeatInfo {
  /** Identifiant public du siège (diffusé). */
  id: string;
  /** Jeton privé de l'onglet propriétaire (jamais diffusé). */
  token: string;
  name: string;
  avatar: string;
  index: number;
  isBot: boolean;
  connected: boolean;
  stack: number;
  style: SeatStyle;
  level: string | null;
  /** Lot 19 — en pause : aucune blinde, aucune main tant qu'il n'est pas revenu. */
  sitOut?: boolean;
}

export interface HostEngineOptions {
  roomCode: string;
  game: P2PGame;
  host: P2PIdentity;
  fillBots?: boolean;
  name?: string;
  rng?: Rng;
  clock?: () => number;
  graceMs?: number;
  /** Lot 13 — options de table (jetons de départ / blindes), validées par l'appelant. */
  startingStack?: number;
  smallBlind?: number;
  bigBlind?: number;
  /** Lot 18 — tournoi (blindes montantes, éliminations) et cosmétiques de table. */
  tournament?: boolean;
  /** Lot 19 — structure de tournoi (turbo / normal / long) et nom libre de table. */
  tournamentSpeed?: string;
  tableName?: string;
  cardBack?: string;
  felt?: string;
  /** Lot 22 — volume des sons d'action (0 à 100). */
  soundVolume?: number;
  /** Lot 24 — straddle en partie libre (mise doublée à gauche du BB). */
  straddle?: boolean;
  /** Lot 25 — roulette : temps de mise (15, 30 ou 60 s) et annonce des mises par le croupier. */
  rouletteTimer?: number;
  announceBets?: boolean;
}

export interface IntentResult {
  ok: boolean;
  error?: string;
}

function toUiCard(card: { rank: string; suit: string }): Card {
  return { r: card.rank, s: card.suit };
}

function toUiCards(cards: readonly { rank: string; suit: string }[]): Card[] {
  return cards.map(toUiCard);
}

/** Convertit les cartes d'affichage ({ r, s }) vers le format du moteur blackjack ({ rank, suit }). */
function uiToBj(cards: readonly Card[]): BjCard[] {
  return cards.map((c) => ({ rank: c.r as BjCard['rank'], suit: c.s as BjCard['suit'] }));
}

function clampInt(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

/**
 * Moteur autoritaire d'une table d'entraînement. L'hôte l'instancie, applique
 * les intentions reçues des invités et diffuse à chacun un état filtré (les
 * cartes fermées des adversaires ne quittent jamais l'hôte avant l'abattage).
 */
export class HostEngine {
  readonly roomCode: string;
  readonly game: P2PGame;
  readonly maxSeats: number;
  readonly name: string;
  readonly minBet = TRAINING_MIN_BET;
  readonly maxBet = TRAINING_MAX_BET;

  private readonly hostToken: string;
  private readonly rng: Rng;
  private readonly clock: () => number;
  private readonly graceMs: number;
  private startingStack: number;
  private smallBlind: number;
  private bigBlind: number;
  private tournament: boolean;
  private tournamentSpeed: string;
  private tableName: string;
  private cardBack: string;
  private felt: string;
  private tournamentStartedAt = 0;
  private tournamentLevel = 0;
  private tournamentEntrants = 0;
  private tournamentEliminated: Array<{ id: string; name: string; place: number }> = [];
  private sessionStats = new Map<string, { handsPlayed: number; handsWon: number; biggestPot: number; bestHand: string; bestScore: number[] | null; stackHistory?: number[] }>();
  /** Lot 19 — sièges en pause (identifiants publics) et enregistrement de la dernière main. */
  private sitOutIds = new Set<string>();
  private replayFrames: PokerReplayFrame[] = [];
  private replayHandNo = 0;
  private lastPokerReplay: PokerReplay | null = null;
  private seats: Array<EngineSeat | null> = [];
  private phase: 'lobby' | 'betting' | 'hand' | 'handover' | 'player' | 'dealer' | 'spinning' | 'result' | 'finished' = 'lobby';
  private deadline: number | null = null;
  private nowMs: number;
  private roundId = 0;
  private version = 0;

  // Poker
  private pokerHand: PokerHand | null = null;
  private handNo = 0;
  private lastButtonSeat = -1;
  private lastPokerResult: NonNullable<PokerState['lastResult']> | null = null;
  /** Lot 17 — cartes montrées volontairement pendant la main terminée, et 3 dernières mains. */
  private shownThisHand = new Set<string>();
  private recentPokerHands: PokerRecentHand[] = [];
  /** Lot 21 — toutes les mains de la session (avec replay) pour « All hands ». */
  private allPokerHands: PokerHandHistoryEntry[] = [];
  private actAt = 0;

  // Blackjack
  private bjShoe: BjCard[] = [];
  private bjHands: Record<string, BjHand> = {};
  private bjDealer: BjCard[] = [];
  private bjActor: string | null = null;

  private readonly disconnectedAt = new Map<string, number>();
  /** Lot 20 — spectateurs (jetons privés) inscrits quand la table est pleine, et identités connues. */
  private spectators: string[] = [];
  private readonly humanIdentities = new Map<string, { name: string; avatar: string }>();
  /** Lot 21 — invités en salle d'attente ayant choisi un siège ou laissé faire l'hôte. */
  private readonly lobbyReadyTokens = new Set<string>();
  /** Lot 21 — changements de siège demandés entre deux mains (jeton privé → siège cible). */
  private readonly pendingSeatChanges = new Map<string, number>();
  /** Lot 21 — réglages de table en attente d'application à la main suivante. */
  private pendingSettings: {
    tableName?: string;
    tournamentSpeed?: string;
    emotesEnabled?: boolean;
    soundVolume?: number;
    rouletteTimer?: number;
    announceBets?: boolean;
  } | null = null;
  private emotesEnabled = true;
  /** Lot 22 — volume des sons d'action (0 à 100) et dernière action de la main. */
  private soundVolume = 70;
  private lastPokerAction: { id: string; type: string } | null = null;
  /** Lot 24 — straddle (partie libre uniquement), banque de temps et vrais spectateurs. */
  private straddle = false;
  private readonly timeBanks = new Map<string, number>();
  private readonly watchers = new Map<string, { id: string; name: string; avatar: string }>();
  private watcherSeq = 0;
  /** Lot 25 — roulette : mises de la manche, numéro tiré, dernier résultat et historique. */
  private rouletteCountdownSec: number = ROULETTE_DEFAULT_TIMER;
  private announceBets = false;
  private rouletteRoundNo = 0;
  private readonly rouletteBets = new Map<string, RouletteBet[]>();
  private rouletteResult: number | null = null;
  private rouletteLastResult: RouletteLastResult | null = null;
  private rouletteHistory: RouletteHistoryEntry[] = [];

  constructor(opts: HostEngineOptions) {
    this.roomCode = opts.roomCode;
    this.game = opts.game;
    this.hostToken = opts.host.id;
    this.maxSeats = P2P_MAX_SEATS;
    this.name =
      opts.name ??
      (opts.game === 'poker'
        ? 'Poker entre amis · entraînement'
        : opts.game === 'roulette'
          ? 'Roulette entre amis · entraînement'
          : 'Blackjack entre amis · entraînement');
    this.rng = opts.rng ?? createRng(randomSeed());
    this.clock = opts.clock ?? Date.now;
    this.graceMs = opts.graceMs ?? DISCONNECT_GRACE_MS;
    this.startingStack = this.validStack(opts.startingStack) ?? TRAINING_START_STACK;
    const sb = this.validBlind(opts.smallBlind);
    const bb = this.validBlind(opts.bigBlind);
    this.smallBlind = sb ?? TRAINING_SMALL_BLIND;
    this.bigBlind = bb && bb >= this.smallBlind ? bb : TRAINING_BIG_BLIND;
    this.tournament = opts.tournament === true;
    this.tournamentSpeed = tournamentIntervalMs(opts.tournamentSpeed) === 30_000 ? 'turbo' : tournamentIntervalMs(opts.tournamentSpeed) === 120_000 ? 'long' : 'normal';
    this.tableName = sanitizeTableName(opts.tableName);
    this.cardBack = TABLE_CARDBACKS.includes(opts.cardBack as (typeof TABLE_CARDBACKS)[number]) ? (opts.cardBack as string) : TABLE_CARDBACKS[0];
    this.felt = TABLE_FELTS.includes(opts.felt as (typeof TABLE_FELTS)[number]) ? (opts.felt as string) : TABLE_FELTS[0];
    if (opts.soundVolume !== undefined) this.soundVolume = Math.max(0, Math.min(100, Math.round(Number(opts.soundVolume) || 0)));
    this.straddle = opts.straddle === true;
    this.rouletteCountdownSec = this.validRouletteTimer(opts.rouletteTimer) ?? ROULETTE_DEFAULT_TIMER;
    this.announceBets = opts.announceBets === true;
    this.nowMs = this.clock();
    for (let i = 0; i < this.maxSeats; i++) this.seats.push(null);
    this.seats[0] = this.makeHumanSeat(opts.host, 0);
    this.humanIdentities.set(opts.host.id, { name: this.seats[0]!.name, avatar: this.seats[0]!.avatar });
    this.touch();
  }

  private validStack(value: unknown): number | null {
    const n = Number(value);
    return Number.isFinite(n) && n >= 100 && n <= 100000 ? Math.trunc(n) : null;
  }

  private validBlind(value: unknown): number | null {
    const n = Number(value);
    return Number.isFinite(n) && n >= 1 && n <= 10000 ? Math.trunc(n) : null;
  }

  /** Lot 25 — temps de mise de la roulette : 15, 30 ou 60 s uniquement. */
  private validRouletteTimer(value: unknown): number | null {
    if (value === undefined || value === null) return null;
    const n = Math.trunc(Number(value));
    return n === 15 || n === 30 || n === 60 ? n : null;
  }

  private newPublicId(index: number): string {
    return `s${index + 1}-${Math.random().toString(36).slice(2, 8)}`;
  }

  private makeHumanSeat(identity: P2PIdentity, index: number): EngineSeat {
    return {
      id: this.newPublicId(index),
      token: identity.id,
      index,
      name: sanitizePlayerName(identity.name),
      avatar: sanitizeAvatar(identity.avatar),
      level: null,
      isBot: false,
      connected: true,
      stack: this.startingStack,
      style: 'humain',
    };
  }

  private touch(): void {
    this.version++;
  }

  /** Numéro de version incrémenté à chaque changement d'état (pour la diffusion). */
  get stateVersion(): number {
    return this.version;
  }

  get tablePhase(): string {
    return this.phase;
  }

  /** Identifiant public du siège de l'hôte (jamais son jeton privé). */
  get hostId(): string {
    return this.seats.find((s) => s?.token === this.hostToken)?.id ?? '';
  }

  private get now(): number {
    return this.nowMs;
  }

  private seatByToken(token: string): EngineSeat | null {
    return this.seats.find((s): s is EngineSeat => !!s && !s.isBot && s.token === token) ?? null;
  }

  private seatByPublicId(id: string): EngineSeat | null {
    return this.seats.find((s): s is EngineSeat => !!s && s.id === id) ?? null;
  }

  private humanSeats(): EngineSeat[] {
    return this.seats.filter((s): s is EngineSeat => !!s && !s.isBot);
  }

  /** Identité publique (id de siège) d'un joueur, pour le chat. */
  player(token: string): P2PIdentity | null {
    const s = this.seatByToken(token);
    if (s) return { id: s.id, name: s.name, avatar: s.avatar };
    // Lot 24 — les spectateurs peuvent écrire dans le chat de la table.
    const w = this.watchers.get(token);
    return w ? { id: w.id, name: w.name, avatar: w.avatar } : null;
  }

  /** Lot 24 — lien spectateur : observe la table sans siège ni jetons, même si des places sont libres. */
  private watchHuman(raw: P2PIdentity): { ok: boolean; error?: string; spectator?: boolean } {
    const token = raw.id;
    const clean: P2PIdentity = { id: token, name: sanitizePlayerName(raw.name), avatar: sanitizeAvatar(raw.avatar) };
    if (this.seatByToken(token)) {
      // Déjà assis : on ne le transforme pas en spectateur.
      return { ok: true, spectator: false };
    }
    const existing = this.watchers.get(token);
    if (existing) {
      this.watchers.set(token, { id: existing.id, name: clean.name, avatar: clean.avatar });
    } else {
      this.watcherSeq += 1;
      this.watchers.set(token, { id: `w${this.watcherSeq}-${Math.random().toString(36).slice(2, 7)}`, name: clean.name, avatar: clean.avatar });
    }
    this.touch();
    return { ok: true, spectator: true };
  }

  /** Lot 24 — nombre de joueurs humains éliminés d'un tournoi qui restent en spectateurs. */
  private eliminatedSpectatorCount(): number {
    if (!this.tournament || this.phase === 'lobby') return 0;
    let n = 0;
    for (const s of this.seats) if (s && !s.isBot && s.stack <= 0) n += 1;
    return n;
  }

  /**
   * Ajoute un humain en lobby, ou reconnecte son siège s'il est déconnecté et
   * que le jeton privé correspond. Un siège encore connecté est refusé.
   */
  joinOrReconnect(raw: P2PIdentity, watch = false): { ok: boolean; error?: string; seat?: number; reconnected?: boolean; spectator?: boolean } {
    // Lot 24 — lien spectateur explicite (?watch=CODE) : jamais assis, même avec des places libres.
    if (watch) return this.watchHuman(raw);
    const token = raw.id;
    const existing = this.seatByToken(token);
    if (existing) {
      if (existing.connected) return { ok: false, error: 'Ce siège est déjà connecté.' };
      existing.connected = true;
      existing.name = sanitizePlayerName(raw.name, existing.name);
      existing.avatar = sanitizeAvatar(raw.avatar);
      this.humanIdentities.set(token, { name: existing.name, avatar: existing.avatar });
      this.spectators = this.spectators.filter((t) => t !== token);
      this.disconnectedAt.delete(token);
      if (this.phase !== 'lobby') {
        // Reconnexion en cours de partie : on redonne un délai normal si c'était son tour.
        if (this.game === 'poker' && this.phase === 'hand' && this.pokerHand) {
          const actor = this.pokerHand.toAct;
          if (actor >= 0 && this.pokerHand.players[actor]?.id === existing.id) this.schedulePokerTurn(this.now);
        }
        if (this.game === 'blackjack' && this.phase === 'player' && this.bjActor === existing.id) {
          this.deadline = this.now + BJ_TURN_MS;
        }
      }
      this.touch();
      return { ok: true, seat: existing.index, reconnected: true };
    }
    if (this.phase === 'finished') return { ok: false, error: 'Cette session est terminée.' };
    const clean: P2PIdentity = { id: token, name: sanitizePlayerName(raw.name), avatar: sanitizeAvatar(raw.avatar) };
    this.humanIdentities.set(token, { name: clean.name, avatar: clean.avatar });
    this.lobbyReadyTokens.delete(token);
    const free = this.seats.findIndex((s) => s === null);
    // Lot 20 : table pleine (6 joueurs) → spectateur inscrit, assis dès qu'un siège se libère.
    if (free < 0) {
      if (!this.spectators.includes(token)) this.spectators.push(token);
      return { ok: true, spectator: true };
    }
    const seat = this.makeHumanSeat(clean, free);
    this.seats[free] = seat;
    this.disconnectedAt.delete(token);
    this.touch();
    return { ok: true, seat: free, reconnected: false };
  }

  /** Marque un joueur déconnecté ; son tour est joué automatiquement après un court délai. */
  disconnectHuman(token: string, now = this.now): void {
    const seat = this.seatByToken(token);
    if (!seat || seat.isBot) {
      // Lot 20 : un spectateur qui part n'est pas assis plus tard.
      const idx = this.spectators.indexOf(token);
      if (idx >= 0) {
        this.spectators.splice(idx, 1);
        this.touch();
      }
      // Lot 24 — un spectateur inscrit par le lien ?watch=CODE part aussi.
      if (this.watchers.delete(token)) this.touch();
      return;
    }
    seat.connected = false;
    this.disconnectedAt.set(seat.token, now);
    if (this.game === 'poker' && this.phase === 'hand' && this.pokerHand) {
      const actor = this.pokerHand.toAct;
      if (actor >= 0 && this.pokerHand.players[actor]?.id === seat.id) {
        this.actAt = now + 1200;
        this.deadline = null;
      }
    } else if (this.game === 'blackjack' && this.phase === 'player' && this.bjActor === seat.id) {
      this.deadline = now + 1200;
    }
    this.touch();
  }

  private expireDisconnected(now: number): boolean {
    let changed = false;
    for (const seat of [...this.seats]) {
      if (!seat || seat.isBot || seat.connected) continue;
      const since = this.disconnectedAt.get(seat.token) ?? now;
      if (now - since <= this.graceMs) continue;
      // En cours de main de poker ou de manche de blackjack, on attend la fin pour libérer le siège.
      if (this.game === 'poker' && this.phase === 'hand') continue;
      if (this.game === 'blackjack' && (this.phase === 'player' || this.phase === 'dealer')) continue;
      // Lot 22 — un éliminé de tournoi reste à la table en spectateur : son siège grisé ne se libère pas.
      if (this.tournament && (seat.stack ?? 0) <= 0) continue;
      this.removeSeat(seat.index);
      changed = true;
    }
    return changed;
  }

  private removeSeat(index: number): void {
    const seat = this.seats[index];
    if (!seat) return;
    if (this.game === 'blackjack') {
      delete this.bjHands[seat.id];
      if (this.bjActor === seat.id) this.bjActor = null;
    }
    this.disconnectedAt.delete(seat.token);
    this.seats[index] = null;
    this.seatSpectators();
    this.touch();
  }

  /** Lot 20 — installe les spectateurs en attente sur les sièges libres, dans l'ordre d'arrivée. */
  private seatSpectators(): boolean {
    let changed = false;
    for (const token of [...this.spectators]) {
      const free = this.seats.findIndex((s) => s === null);
      if (free < 0) break;
      if (this.seatByToken(token)) {
        this.spectators = this.spectators.filter((t) => t !== token);
        continue;
      }
      const identity = this.humanIdentities.get(token);
      if (!identity) continue;
      const seat = this.makeHumanSeat({ id: token, name: identity.name, avatar: identity.avatar }, free);
      this.seats[free] = seat;
      this.spectators = this.spectators.filter((t) => t !== token);
      this.disconnectedAt.delete(token);
      this.timeBanks.set(token, TIME_BANK_MS);
      if (this.tournament && this.phase !== 'lobby') this.tournamentEntrants += 1;
      changed = true;
    }
    return changed;
  }

  /** Déplace un siège dans le registre en gardant le même objet joueur (aucune perte d'identité). */
  private moveSeat(seat: EngineSeat, target: number): boolean {
    const oldIndex = this.seats.indexOf(seat);
    if (oldIndex < 0) return false;
    if (oldIndex === target) return true;
    if (target < 0 || target >= this.maxSeats) return false;
    if (this.seats[target] !== null) return false;
    // Le registre est mis à jour dans l'ordre : on libère l'ancien siège, puis on pose le même joueur.
    this.seats[oldIndex] = null;
    seat.index = target;
    this.seats[target] = seat;
    return true;
  }

  /** Lot 20/21 — en salle d'attente, un joueur assis choisit un siège libre ; cela vaut validation. */
  private chooseSeat(seat: EngineSeat, payload: Record<string, unknown>): IntentResult {
    if (this.phase !== 'lobby') return { ok: false, error: 'Le choix du siège n’est possible qu’en salle d’attente.' };
    const target = clampInt(payload.seat, -1);
    if (target < 0 || target >= this.maxSeats) return { ok: false, error: 'Siège invalide.' };
    if (this.seats.indexOf(seat) < 0) return { ok: false, error: 'Joueur absent du registre de la table.' };
    if (target === seat.index) {
      this.lobbyReadyTokens.add(seat.token);
      this.touch();
      return { ok: true };
    }
    if (this.seats[target] !== null) return { ok: false, error: 'Ce siège est déjà occupé.' };
    if (!this.moveSeat(seat, target)) return { ok: false, error: 'Changement de siège impossible.' };
    this.lobbyReadyTokens.add(seat.token);
    this.touch();
    return { ok: true };
  }

  /** Lot 21 — l'invité laisse explicitement faire l'hôte pour le choix du siège. */
  private markLobbyReady(seat: EngineSeat): IntentResult {
    if (this.phase !== 'lobby') return { ok: true };
    this.lobbyReadyTokens.add(seat.token);
    this.touch();
    return { ok: true };
  }

  /** Lot 21 — tous les invités humains connectés ont choisi un siège ou laissé faire. */
  allGuestsReady(): boolean {
    const guests = this.humanSeats().filter((s) => s.connected && s.token !== this.hostToken);
    return guests.length > 0 && guests.every((s) => this.lobbyReadyTokens.has(s.token));
  }

  /** Lot 21 — indique si les émotes sont autorisées (réglage hôte). */
  acceptsEmotes(): boolean {
    return this.emotesEnabled;
  }

  /** Lot 21 — réglages de table modifiables par l'hôte en cours de partie, appliqués à la main suivante. */
  private updateSettings(seat: EngineSeat, payload: Record<string, unknown>, now: number): IntentResult {
    if (seat.token !== this.hostToken) return { ok: false, error: 'Seul l’hôte peut modifier les réglages de la table.' };
    if (this.phase === 'lobby' || this.phase === 'finished') return { ok: false, error: 'La partie n’est pas en cours.' };
    const next: { tableName?: string; tournamentSpeed?: string; emotesEnabled?: boolean; soundVolume?: number; rouletteTimer?: number; announceBets?: boolean } = {};
    if (typeof payload.tableName === 'string') next.tableName = sanitizeTableName(payload.tableName);
    if (typeof payload.tournamentSpeed === 'string') {
      const ms = tournamentIntervalMs(payload.tournamentSpeed);
      next.tournamentSpeed = ms === 30_000 ? 'turbo' : ms === 120_000 ? 'long' : 'normal';
    }
    if (typeof payload.emotesEnabled === 'boolean') next.emotesEnabled = payload.emotesEnabled;
    else if (typeof payload.emotes === 'boolean') next.emotesEnabled = payload.emotes;
    if (payload.soundVolume !== undefined && payload.soundVolume !== null) {
      const vol = Number(payload.soundVolume);
      if (Number.isFinite(vol)) next.soundVolume = Math.max(0, Math.min(100, Math.round(vol)));
    }
    // Lot 25 — roulette : temps de mise (15/30/60 s) et annonce des mises par le croupier.
    if (payload.rouletteTimer !== undefined && payload.rouletteTimer !== null) {
      const timer = this.validRouletteTimer(payload.rouletteTimer);
      if (timer !== null) next.rouletteTimer = timer;
    }
    if (typeof payload.announceBets === 'boolean') next.announceBets = payload.announceBets;
    if (Object.keys(next).length === 0) return { ok: false, error: 'Aucun réglage à modifier.' };
    this.pendingSettings = { ...(this.pendingSettings ?? {}), ...next };
    void now;
    this.touch();
    return { ok: true };
  }

  /** Lot 21 — demande de changement de siège entre deux mains, effectif au début de la main suivante.
   *  Lot 24 — en blackjack, le changement s'applique tout de suite entre deux manches. */
  private requestSeatChange(seat: EngineSeat, payload: Record<string, unknown>): IntentResult {
    const poker = this.game === 'poker';
    if (poker) {
      if (this.phase !== 'handover') return { ok: false, error: 'Le changement de siège est possible entre deux mains.' };
    } else if (this.phase !== 'betting' && this.phase !== 'result') {
      return { ok: false, error: 'Le changement de siège est possible entre deux manches.' };
    }
    if (payload.seat === null || payload.seat === undefined) {
      if (this.pendingSeatChanges.delete(seat.token)) this.touch();
      return { ok: true };
    }
    const target = clampInt(payload.seat, -1);
    if (target < 0 || target >= this.maxSeats) return { ok: false, error: 'Siège invalide.' };
    if (target === seat.index) {
      if (this.pendingSeatChanges.delete(seat.token)) this.touch();
      return { ok: true };
    }
    if (this.seats[target] !== null) return { ok: false, error: 'Ce siège est déjà occupé.' };
    if (poker) {
      for (const [token, reserved] of this.pendingSeatChanges) {
        if (token !== seat.token && reserved === target) return { ok: false, error: 'Ce siège est déjà réservé.' };
      }
      this.pendingSeatChanges.set(seat.token, target);
      this.touch();
      return { ok: true };
    }
    if (!this.moveSeat(seat, target)) return { ok: false, error: 'Changement de siège impossible.' };
    this.touch();
    return { ok: true };
  }

  /** Lot 24 — banque de temps : ajoute les 30 s restantes au tour en cours du joueur. */
  private useTimeBank(seat: EngineSeat, now: number): IntentResult {
    if (this.game === 'poker') {
      if (this.phase !== 'hand' || !this.pokerHand || this.pokerHand.phase !== 'betting') {
        return { ok: false, error: 'Ce n’est pas le moment d’utiliser la banque de temps.' };
      }
      const actor = this.pokerHand.toAct;
      if (actor < 0 || this.pokerHand.players[actor]?.id !== seat.id) return { ok: false, error: 'Ce n’est pas votre tour.' };
    } else if (this.game === 'roulette') {
      return { ok: false, error: 'Pas de banque de temps à la roulette : le compte à rebours de mise est commun.' };
    } else if (this.phase !== 'player' || this.bjActor !== seat.id) {
      return { ok: false, error: 'Ce n’est pas votre tour.' };
    }
    const left = this.timeBanks.get(seat.token) ?? 0;
    if (left <= 0) return { ok: false, error: 'Banque de temps vide.' };
    const base = this.deadline ?? now;
    this.deadline = base + left;
    this.actAt = 0;
    this.timeBanks.set(seat.token, 0);
    this.touch();
    return { ok: true };
  }

  private applyPendingSeatChanges(): void {
    if (this.pendingSeatChanges.size === 0) return;
    const moves = [...this.pendingSeatChanges.entries()];
    this.pendingSeatChanges.clear();
    for (const [token, target] of moves) {
      const seat = this.seatByToken(token);
      if (!seat) continue;
      this.moveSeat(seat, target);
    }
  }

  private applyPendingSettings(now: number): void {
    const next = this.pendingSettings;
    if (!next) return;
    this.pendingSettings = null;
    if (next.tableName !== undefined) this.tableName = next.tableName;
    if (next.emotesEnabled !== undefined) this.emotesEnabled = next.emotesEnabled;
    if (next.soundVolume !== undefined) this.soundVolume = next.soundVolume;
    if (next.rouletteTimer !== undefined) this.rouletteCountdownSec = next.rouletteTimer;
    if (next.announceBets !== undefined) this.announceBets = next.announceBets;
    if (next.tournamentSpeed !== undefined) {
      const oldMs = tournamentIntervalMs(this.tournamentSpeed);
      const newMs = tournamentIntervalMs(next.tournamentSpeed);
      this.tournamentSpeed = next.tournamentSpeed;
      if (this.tournament && this.tournamentStartedAt > 0 && newMs !== oldMs) {
        // Conserve le niveau atteint et repart sur un intervalle plein pour le niveau en cours.
        const level = this.tournamentActiveLevel(now);
        this.tournamentStartedAt = now - level * newMs;
        this.tournamentLevel = level;
      }
    }
  }

  /** Lot 21 — vérifie qu'un jeton humain connu n'a pas disparu du registre et le remet en place. */
  private repairRegistry(token: string): boolean {
    if (this.seatByToken(token) || !this.humanIdentities.has(token) || this.phase === 'finished') return false;
    if (this.spectators.includes(token) && this.seatSpectators()) return true;
    const free = this.seats.findIndex((s) => s === null);
    const identity = this.humanIdentities.get(token)!;
    if (free >= 0 && (this.phase === 'lobby' || this.spectators.includes(token))) {
      this.seats[free] = this.makeHumanSeat({ id: token, name: identity.name, avatar: identity.avatar }, free);
      this.disconnectedAt.delete(token);
      if (this.tournament && this.phase !== 'lobby') this.tournamentEntrants += 1;
      return true;
    }
    if (this.phase !== 'lobby' && !this.spectators.includes(token)) {
      this.spectators.push(token);
      return this.seatSpectators() || true;
    }
    return false;
  }

  /**
   * Lance la partie : l'hôte remplit les places libres avec des bots (si demandé)
   * puis distribue la première main de poker ou ouvre les mises du blackjack.
   */
  start(
    hostToken: string,
    opts: {
      fillBots?: boolean;
      maxBots?: number;
      startingStack?: number;
      smallBlind?: number;
      bigBlind?: number;
      tournament?: boolean;
      tournamentSpeed?: string;
      tableName?: string;
      cardBack?: string;
      felt?: string;
      soundVolume?: number;
      straddle?: boolean;
      rouletteTimer?: number;
      announceBets?: boolean;
    } = {},
  ): { ok: boolean; error?: string; bots?: number } {
    if (hostToken !== this.hostToken) return { ok: false, error: 'Seul l’hôte peut lancer la partie.' };
    if (this.phase !== 'lobby') return { ok: false, error: 'La partie a déjà commencé.' };
    const stack = this.validStack(opts.startingStack);
    if (stack !== null) this.startingStack = stack;
    const sb = this.validBlind(opts.smallBlind);
    const bb = this.validBlind(opts.bigBlind);
    if (sb !== null) this.smallBlind = sb;
    if (bb !== null && bb >= this.smallBlind) this.bigBlind = bb;
    if (opts.tournament !== undefined) this.tournament = opts.tournament === true;
    if (opts.straddle !== undefined) this.straddle = opts.straddle === true;
    if (opts.tournamentSpeed !== undefined) {
      const ms = tournamentIntervalMs(opts.tournamentSpeed);
      this.tournamentSpeed = ms === 30_000 ? 'turbo' : ms === 120_000 ? 'long' : 'normal';
    }
    if (opts.tableName !== undefined) this.tableName = sanitizeTableName(opts.tableName);
    if (TABLE_CARDBACKS.includes(opts.cardBack as (typeof TABLE_CARDBACKS)[number])) this.cardBack = opts.cardBack as string;
    if (TABLE_FELTS.includes(opts.felt as (typeof TABLE_FELTS)[number])) this.felt = opts.felt as string;
    if (opts.soundVolume !== undefined) this.soundVolume = Math.max(0, Math.min(100, Math.round(Number(opts.soundVolume) || 0)));
    const rouletteTimer = this.validRouletteTimer(opts.rouletteTimer);
    if (rouletteTimer !== null) this.rouletteCountdownSec = rouletteTimer;
    if (opts.announceBets !== undefined) this.announceBets = opts.announceBets === true;
    // Les réglages choisis avant la partie s'appliquent à tous les sièges déjà assis.
    for (const seat of this.seats) if (seat) seat.stack = this.startingStack;
    const fillBots = opts.fillBots !== false;
    const humans = this.humanSeats().filter((s) => s.connected);
    if (humans.length === 0) return { ok: false, error: 'Aucun joueur connecté.' };
    if (!fillBots && humans.length < 2) {
      return { ok: false, error: 'Il faut au moins 2 joueurs, ou activez les bots pour compléter.' };
    }
    let bots = 0;
    if (fillBots) {
      let poolIdx = 0;
      const botCap = opts.maxBots === undefined ? this.maxSeats : Math.max(0, Math.min(this.maxSeats, Math.trunc(opts.maxBots)));
      for (let i = 0; i < this.maxSeats; i++) {
        if (bots >= botCap) break;
        if (this.seats[i]) continue;
        while (poolIdx < BOT_POOL.length) {
          const profile = BOT_POOL[poolIdx++]!;
          if (this.seats.some((s) => s?.name === profile.name)) continue;
          this.seats[i] = {
            id: `bot-${i + 1}`,
            token: `bot-${i + 1}`,
            index: i,
            name: profile.name,
            avatar: profile.avatar,
            level: profile.level,
            isBot: true,
            connected: true,
            stack: this.startingStack,
            style: profile.style,
          };
          bots++;
          break;
        }
      }
    }
    const now = this.clock();
    this.nowMs = now;
    this.roundId++;
    this.sessionStats.clear();
    this.recentPokerHands = [];
    this.allPokerHands = [];
    this.lobbyReadyTokens.clear();
    this.pendingSeatChanges.clear();
    this.pendingSettings = null;
    this.sitOutIds.clear();
    // Lot 24 — banque de temps : 30 s pour chaque joueur humain assis.
    this.timeBanks.clear();
    for (const s of this.humanSeats()) this.timeBanks.set(s.token, TIME_BANK_MS);
    this.replayFrames = [];
    this.replayHandNo = 0;
    this.tournamentStartedAt = this.tournament ? now : 0;
    this.tournamentLevel = 0;
    this.tournamentEliminated = [];
    this.tournamentEntrants = this.seats.filter(Boolean).length;
    if (this.game === 'poker') {
      this.handNo = 0;
      this.lastButtonSeat = -1;
      this.startNextPokerHand(now);
    } else if (this.game === 'roulette') {
      this.rouletteRoundNo = 0;
      this.rouletteBets.clear();
      this.rouletteResult = null;
      this.rouletteLastResult = null;
      this.rouletteHistory = [];
      this.startRouletteBetting(now);
    } else {
      this.startBjBetting(now);
    }
    this.touch();
    return { ok: true, bots };
  }

  // ============================================================ POKER

  /** Tous les sièges encore en course (pause comprise), pour le classement. */
  private seatsWithChips(): EngineSeat[] {
    return this.seats.filter((s): s is EngineSeat => !!s && (s.stack ?? 0) > 0);
  }

  /** Sièges qui peuvent recevoir une main : en course et pas en pause. */
  private activePokerSeats(): EngineSeat[] {
    return this.seatsWithChips().filter((s) => !this.sitOutIds.has(s.id));
  }

  private tournamentActiveLevel(now: number): number {
    if (!this.tournament || this.tournamentStartedAt <= 0) return 0;
    return Math.max(0, Math.floor((now - this.tournamentStartedAt) / tournamentIntervalMs(this.tournamentSpeed)));
  }

  private blindsAt(now: number): { smallBlind: number; bigBlind: number; level: number } {
    const level = this.tournamentActiveLevel(now);
    if (!this.tournament) return { smallBlind: this.smallBlind, bigBlind: this.bigBlind, level: 0 };
    return { ...tournamentBlinds(this.smallBlind, this.bigBlind, level), level };
  }

  private registerTournamentBusts(): void {
    if (!this.tournament) return;
    const done = new Set(this.tournamentEliminated.map((e) => e.id));
    const out = this.seats.filter((s): s is EngineSeat => !!s && s.stack <= 0 && !done.has(s.id));
    if (out.length === 0) return;
    const remaining = this.seats.filter((s) => !!s && s.stack > 0).length;
    out.forEach((seat, i) => {
      this.tournamentEliminated.push({ id: seat.id, name: seat.name, place: remaining + (out.length - i) });
    });
  }

  private finishTournament(): void {
    this.registerTournamentBusts();
    this.phase = 'finished';
    this.deadline = null;
    this.touch();
  }

  private tournamentState(now: number): TournamentState | null {
    if (!this.tournament) return null;
    const level = this.tournamentActiveLevel(now);
    const blinds = tournamentBlinds(this.smallBlind, this.bigBlind, level);
    const active = this.seatsWithChips()
      .slice()
      .sort((a, b) => b.stack - a.stack);
    const standings: TournamentStanding[] = [
      ...active.map((s, i) => ({ id: s.id, name: s.name, place: i + 1, stack: s.stack, isBot: s.isBot })),
      ...this.tournamentEliminated
        .slice()
        .sort((a, b) => a.place - b.place)
        .map((e) => ({
          id: e.id,
          name: e.name,
          place: e.place,
          stack: 0,
          isBot: this.seats.find((s) => s?.id === e.id)?.isBot ?? false,
        })),
    ];
    return {
      enabled: true,
      level,
      speed: this.tournamentSpeed,
      intervalMs: tournamentIntervalMs(this.tournamentSpeed),
      nextLevelAt:
        this.tournamentStartedAt > 0
          ? this.tournamentStartedAt + (level + 1) * tournamentIntervalMs(this.tournamentSpeed)
          : 0,
      smallBlind: blinds.smallBlind,
      bigBlind: blinds.bigBlind,
      entrants: this.tournamentEntrants,
      standings,
      podium: standings.slice(0, 3),
      finished: this.phase === 'finished',
    };
  }

  private sessionSummaryFor(seat: EngineSeat | null): NonNullable<TableState['sessionSummary']> {
    const stats = seat ? this.sessionStats.get(seat.id) : undefined;
    return {
      seatName: seat?.name ?? '',
      handsPlayed: stats?.handsPlayed ?? 0,
      handsWon: stats?.handsWon ?? 0,
      biggestPot: stats?.biggestPot ?? 0,
      bestHand: stats?.bestHand ?? '',
      finalChips: seat?.stack ?? 0,
      stackHistory: stats?.stackHistory ?? [],
    };
  }

  /** Lot 19 — rue d'une frame de replay, sans dépendre de l'état final de la main. */
  private replayStreet(hand: PokerHand, completeAsResult = false): PokerReplayStreet {
    if (completeAsResult && hand.phase === 'complete') return 'result';
    if (hand.community.length >= 5) return 'river';
    if (hand.community.length === 4) return 'turn';
    if (hand.community.length === 3) return 'flop';
    return 'preflop';
  }

  /** Enregistre une étape publique de la main (cartes adverses cachées avant l'abattage). */
  private captureReplay(
    street: PokerReplayStreet,
    hand: PokerHand,
    action?: string,
    actorId?: string,
    amount?: number,
    reveal = false,
  ): void {
    const seats: PokerReplaySeat[] = hand.players.map((p, i) => ({
      id: p.id,
      name: p.name,
      seat: i,
      stack: p.stack,
      bet: p.bet,
      folded: p.folded,
      allIn: p.allIn,
      hole: reveal && !p.folded ? toUiCards(p.cards) : [],
    }));
    this.replayFrames.push({
      street,
      ...(action ? { action } : {}),
      ...(actorId ? { actorId } : {}),
      ...(amount !== undefined ? { amount } : {}),
      board: toUiCards(hand.community),
      pot: hand.players.reduce((sum, p) => sum + p.totalBet, 0),
      currentBet: hand.currentBet,
      seats,
    });
    if (this.replayFrames.length > 120) this.replayFrames.shift();
  }

  private rememberReplay(): void {
    if (this.replayFrames.length === 0) return;
    this.lastPokerReplay = {
      handNo: this.replayHandNo,
      frames: this.replayFrames.map((f) => ({
        ...f,
        board: f.board.map((c) => ({ ...c })),
        seats: f.seats.map((s) => ({ ...s, hole: s.hole.map((c) => ({ ...c })) })),
      })),
    };
  }

  /** Lot 19 — pause / retour d'un joueur sans quitter la table. */
  private setSitOut(seat: EngineSeat, sitOut: boolean, now: number): IntentResult {
    if (sitOut) {
      if (this.phase === 'finished') return { ok: false, error: 'La session est terminée.' };
      if (!this.sitOutIds.has(seat.id)) {
        this.sitOutIds.add(seat.id);
        seat.sitOut = true;
        // S'il doit parler maintenant, on le couche tout de suite ; sinon la pause
        // prend effet à la fin de la main en cours.
        if (this.phase === 'hand' && this.pokerHand?.phase === 'betting') {
          const actor = this.pokerHand.players.findIndex((p) => p.id === seat.id);
          if (actor >= 0 && this.pokerHand.toAct === actor) this.applyPokerTurn(actor, { type: 'fold' }, now);
        }
        this.touch();
      }
      return { ok: true };
    }
    if (this.sitOutIds.delete(seat.id)) {
      seat.sitOut = false;
      this.touch();
    }
    if (this.phase === 'handover' && this.deadline === null && this.activePokerSeats().length >= 2) {
      this.startNextPokerHand(now);
    }
    return { ok: true };
  }

  private startNextPokerHand(now: number): void {
    // Lot 21 — les changements de siège et réglages demandés s'appliquent au début de la main suivante.
    this.applyPendingSeatChanges();
    this.applyPendingSettings(now);
    // Jetons d'entraînement : recharge automatique en partie libre uniquement ;
    // en tournoi, un joueur à 0 jeton est éliminé et rejoint le classement.
    if (!this.tournament) {
      for (const seat of this.seats) {
        if (seat && seat.stack < this.bigBlind * 5) seat.stack = this.startingStack;
      }
    }
    const active = this.activePokerSeats();
    if (active.length < 2) {
      // Lot 19 — des joueurs en pause gardent leurs jetons : on attend leur retour
      // au lieu de terminer la session ou le tournoi.
      if (this.seatsWithChips().length >= 2) {
        this.phase = 'handover';
        this.deadline = null;
        this.touch();
        return;
      }
      if (this.tournament) {
        this.finishTournament();
        return;
      }
      this.phase = 'finished';
      this.deadline = null;
      this.pokerHand = null;
      return;
    }
    const cur = active.findIndex((s) => s.index === this.lastButtonSeat);
    const nextButton = (cur + 1) % active.length;
    this.lastButtonSeat = active[nextButton]!.index;
    this.handNo++;
    const blinds = this.blindsAt(now);
    this.tournamentLevel = blinds.level;
    const defs = active.map((s) => ({ id: s.id, name: s.name, style: s.style, stack: s.stack }));
    const hand = startHand(
      defs,
      {
        handNumber: this.handNo,
        button: nextButton,
        smallBlind: blinds.smallBlind,
        bigBlind: blinds.bigBlind,
        // Lot 24 — straddle en partie libre uniquement (jamais en tournoi).
        straddle: this.straddle && !this.tournament && active.length >= 3,
      },
      this.rng,
    );
    this.pokerHand = hand;
    this.lastPokerResult = null;
    this.lastPokerAction = null;
    this.shownThisHand.clear();
    this.replayFrames = [];
    this.replayHandNo = this.handNo;
    this.captureReplay('deal', hand);
    this.phase = 'hand';
    this.deadline = null;
    if (hand.phase === 'complete') {
      this.finishPokerHand(now);
      return;
    }
    this.schedulePokerTurn(now);
    this.touch();
  }

  private schedulePokerTurn(now: number): void {
    const hand = this.pokerHand;
    if (!hand || hand.phase !== 'betting' || hand.toAct < 0) return;
    const actorId = hand.players[hand.toAct]?.id;
    const seat = actorId ? this.seatByPublicId(actorId) : null;
    if (seat && seat.isBot) {
      this.actAt = now + BOT_DELAY_MS;
      this.deadline = null;
    } else if (seat && this.sitOutIds.has(seat.id)) {
      // Lot 19 — en pause : la main en cours se termine par un coucher automatique.
      this.actAt = now + 80;
      this.deadline = null;
    } else if (!seat || !seat.connected) {
      this.actAt = now + 1200;
      this.deadline = null;
    } else {
      this.actAt = 0;
      this.deadline = now + POKER_TURN_MS;
    }
  }

  private applyPokerTurn(actor: number, action: PokerAction, now: number): boolean {
    const hand = this.pokerHand;
    if (!hand || hand.phase !== 'betting' || hand.toAct !== actor) return false;
    const actorId = hand.players[actor]?.id ?? '';
    const actorName = hand.players[actor]?.name ?? 'Joueur';
    let actionLabel = '';
    let actionAmount: number | undefined;
    if (action.type === 'fold') actionLabel = 'Se couche';
    else if (action.type === 'check') actionLabel = 'Parole';
    else if (action.type === 'call') {
      actionLabel = 'Suit';
      actionAmount = legalActions(hand, actor).callAmount;
    } else if (action.type === 'allin') {
      actionLabel = 'Tapis';
      actionAmount = hand.players[actor]?.stack ?? 0;
    } else {
      actionLabel = 'Relance';
      actionAmount = action.to;
    }
    void actorName;
    // Lot 22 — dernière action diffusée pour les sons d'action côté clients.
    this.lastPokerAction = { id: actorId, type: action.type };
    const next = applyAction(hand, actor, action);
    if (next === hand) {
      const legal = legalActions(hand, actor);
      const fallback: PokerAction = legal.canCheck ? { type: 'check' } : { type: 'fold' };
      const safe = applyAction(hand, actor, fallback);
      if (safe === hand) return false;
      this.pokerHand = safe;
    } else {
      this.pokerHand = next;
    }
    const updated = this.pokerHand;
    if (updated.phase === 'complete') {
      this.captureReplay(
        updated.outcome?.showdown ? 'showdown' : 'result',
        updated,
        actionLabel,
        actorId,
        actionAmount,
        !!updated.outcome?.showdown,
      );
      this.finishPokerHand(now);
    } else {
      this.captureReplay(this.replayStreet(updated), updated, actionLabel, actorId, actionAmount, false);
      this.phase = 'hand';
      this.schedulePokerTurn(now);
    }
    this.touch();
    return true;
  }

  private finishPokerHand(now: number): void {
    const hand = this.pokerHand;
    if (!hand) return;
    const outcome = hand.outcome;
    let handSummary: PokerRecentHand | null = null;
    for (const p of hand.players) {
      const seat = this.seatByPublicId(p.id);
      if (seat) seat.stack = p.stack;
    }
    const winners: string[] = [];
    const payouts: Record<string, number> = {};
    let pot = 0;
    if (outcome) {
      for (const [idx, amount] of Object.entries(outcome.winnings)) {
        const p = hand.players[Number(idx)];
        if (!p || amount <= 0) continue;
        winners.push(p.id);
        payouts[p.id] = (payouts[p.id] ?? 0) + amount;
        pot += amount;
      }
      // Lot 17 — mémorise la main pour la bande « Dernières mains » (3 max).
      const summary: PokerRecentHand = {
        handNo: this.handNo,
        board: toUiCards(hand.community),
        pot,
        type: outcome.showdown ? 'showdown' : 'fold',
        winners: winners.map((wid) => ({
          id: wid,
          name: hand.players.find((p) => p.id === wid)?.name ?? 'Joueur',
          amount: payouts[wid] ?? 0,
        })),
      };
      this.recentPokerHands = [summary, ...this.recentPokerHands].slice(0, 3);
      handSummary = summary;
      const revealed: Array<{ id: string; hole: Card[]; hand: string }> = outcome.showdown
        ? outcome.reveal.map((idx) => {
            const p = hand.players[idx];
            const hv: HandValue | undefined = outcome.hands[idx];
            return { id: p?.id ?? '', hole: toUiCards(p?.cards ?? []), hand: hv?.name ?? '' };
          })
        : [];
      this.lastPokerResult = {
        winners,
        pot,
        payouts,
        type: outcome.showdown ? 'showdown' : 'fold',
        revealed,
        board: toUiCards(hand.community),
      };
    }
    // Lot 18 — statistiques de session par siège (résumé de fin de session).
    hand.players.forEach((p, idx) => {
      const st = this.sessionStats.get(p.id) ?? { handsPlayed: 0, handsWon: 0, biggestPot: 0, bestHand: '', bestScore: null as number[] | null, stackHistory: [this.startingStack] };
      st.handsPlayed += 1;
      // Lot 20 — évolution du tapis main par main pour la courbe des stats.
      const finalStack = this.seatByPublicId(p.id)?.stack ?? p.stack;
      st.stackHistory = [...(st.stackHistory ?? [this.startingStack]), finalStack].slice(-40);
      const won = payouts[p.id] ?? 0;
      if (won > 0) st.handsWon += 1;
      if (won > st.biggestPot) st.biggestPot = won;
      const hv = outcome?.hands[idx];
      if (hv) {
        const score = [hv.category, ...hv.tiebreak];
        let better = !st.bestScore;
        if (st.bestScore) {
          for (let i = 0; i < Math.max(score.length, st.bestScore.length); i++) {
            const a = score[i] ?? 0;
            const b = st.bestScore[i] ?? 0;
            if (a !== b) {
              better = a > b;
              break;
            }
          }
        }
        if (better) {
          st.bestHand = hv.name;
          st.bestScore = score;
        }
      }
      this.sessionStats.set(p.id, st);
    });
    // Lot 19 — dernière image de la main (tapis finaux, abattage) pour le replay 3D.
    this.captureReplay('result', hand, undefined, undefined, undefined, true);
    this.rememberReplay();
    // Lot 21 — historique complet : chaque main garde son résumé et son replay.
    if (handSummary && this.lastPokerReplay) {
      this.allPokerHands = [{ summary: handSummary, replay: this.lastPokerReplay }, ...this.allPokerHands].slice(0, ALL_HANDS_LIMIT);
    }
    if (this.tournament) this.registerTournamentBusts();
    this.phase = 'handover';
    this.deadline = now + POKER_HANDOVER_MS;
    this.touch();
  }

  private pokerIntent(token: string, action: string, payload: Record<string, unknown>, now: number): IntentResult {
    const seat = this.seatByToken(token);
    // Lot 17 — « Montrer mes cartes » : optionnel, uniquement après la fin de la main.
    if (action === 'poker:show') {
      if (!seat) return { ok: false, error: 'Vous n’êtes pas assis à cette table.' };
      if (!this.pokerHand || this.pokerHand.phase !== 'complete' || this.phase !== 'handover') {
        return { ok: false, error: 'La main n’est pas encore terminée.' };
      }
      if (!this.shownThisHand.has(seat.id)) {
        this.shownThisHand.add(seat.id);
        this.touch();
      }
      return { ok: true };
    }
    if (!seat) return { ok: false, error: 'Vous n’êtes pas assis à cette table.' };
    // Lot 19 — pause / retour : action possible à tout moment, même entre deux mains.
    if (action === 'poker:sitout') return this.setSitOut(seat, true, now);
    if (action === 'poker:return') return this.setSitOut(seat, false, now);
    if (this.phase !== 'hand' || !this.pokerHand) return { ok: false, error: 'Aucune main en cours.' };
    if (action === 'poker:rebuy') return { ok: false, error: 'La recharge d’entraînement est automatique.' };
    if (this.sitOutIds.has(seat.id)) return { ok: false, error: 'Vous êtes en pause. Revenez pour jouer.' };
    const actor = this.pokerHand.toAct;
    if (actor < 0) return { ok: false, error: 'Aucune action attendue.' };
    if (this.pokerHand.players[actor]?.id !== seat.id) return { ok: false, error: 'Ce n’est pas votre tour.' };
    let pokerAction: PokerAction;
    switch (action) {
      case 'poker:fold':
        pokerAction = { type: 'fold' };
        break;
      case 'poker:check':
        pokerAction = { type: 'check' };
        break;
      case 'poker:call':
        pokerAction = { type: 'call' };
        break;
      case 'poker:allin':
        pokerAction = { type: 'allin' };
        break;
      case 'poker:raise': {
        const to = clampInt(payload.amount ?? payload.to, -1);
        if (to <= 0) return { ok: false, error: 'Montant de relance invalide.' };
        pokerAction = { type: 'raise', to };
        break;
      }
      default:
        return { ok: false, error: 'Action inconnue.' };
    }
    const ok = this.applyPokerTurn(actor, pokerAction, now);
    return ok ? { ok: true } : { ok: false, error: 'Action refusée par les règles.' };
  }

  private pokerTick(now: number): boolean {
    if (this.phase === 'handover') {
      if (this.deadline !== null && now >= this.deadline) {
        this.startNextPokerHand(now);
        return true;
      }
      return false;
    }
    if (this.phase !== 'hand' || !this.pokerHand) return false;
    const hand = this.pokerHand;
    if (hand.phase === 'complete') {
      this.finishPokerHand(now);
      return true;
    }
    const actor = hand.toAct;
    if (actor < 0) return false;
    const actorId = hand.players[actor]?.id ?? '';
    const seat = this.seatByPublicId(actorId);
    if (seat && this.sitOutIds.has(seat.id)) {
      return this.applyPokerTurn(actor, { type: 'fold' }, now);
    }
    const isAuto = !seat || seat.isBot || !seat.connected;
    const due = isAuto ? this.actAt : this.deadline;
    if (due === null || now < due) return false;
    let action: PokerAction;
    if (seat && seat.isBot) {
      action = decideBotAction(hand, actor, this.rng);
    } else {
      const legal = legalActions(hand, actor);
      action = legal.canCheck ? { type: 'check' } : { type: 'fold' };
    }
    return this.applyPokerTurn(actor, action, now);
  }

  private publicPoker(viewerToken: string): PokerState {
    const hand = this.pokerHand;
    if (!hand) {
      return {
        handNo: this.handNo,
        button: 0,
        phase: 'waiting',
        actor: null,
        community: [],
        pot: 0,
        currentBet: 0,
        minRaise: 0,
        seats: [],
        lastResult: this.lastPokerResult,
        recentHands: this.recentPokerHands,
        handHistory: this.allPokerHands,
        lastAction: this.lastPokerAction,
        straddleSeat: null,
      };
    }
    const showdown = hand.phase === 'complete' && !!hand.outcome?.showdown;
    const viewerPublicId = this.seatByToken(viewerToken)?.id ?? '';
    // Un spectateur (?watch=CODE ou éliminé) n'a pas d'identifiant de siège : cartes fermées masquées.
    const pot = hand.players.reduce((sum, p) => sum + p.totalBet, 0);
    const seats: PokerSeatState[] = hand.players.map((p, idx) => {
      const seat = this.seatByPublicId(p.id);
      const autoShown = showdown && !p.folded;
      const shown = autoShown || this.shownThisHand.has(p.id);
      const showCards = p.id === viewerPublicId || shown;
      return {
        id: p.id,
        name: p.name,
        seat: idx,
        stack: p.stack,
        bet: p.bet,
        folded: p.folded,
        allIn: p.allIn,
        hole: showCards ? toUiCards(p.cards) : [],
        isBot: seat?.isBot ?? false,
        level: seat?.level ?? null,
        connected: seat?.connected ?? true,
        shown,
        sitOut: this.sitOutIds.has(p.id),
      };
    });
    return {
      handNo: this.handNo,
      button: hand.button,
      phase: hand.phase,
      actor: hand.phase === 'betting' ? hand.toAct : null,
      community: toUiCards(hand.community),
      pot,
      currentBet: hand.currentBet,
      minRaise: hand.currentBet + hand.minRaise,
      seats,
      lastResult: this.lastPokerResult,
      recentHands: this.recentPokerHands,
      handHistory: this.allPokerHands,
      lastAction: this.lastPokerAction,
      straddleSeat: hand.straddleSeat ?? null,
    };
  }

  // ============================================================ BLACKJACK

  private startBjBetting(now: number): void {
    this.applyPendingSettings(now);
    for (const seat of this.seats) {
      if (seat && (seat.stack ?? 0) < TRAINING_MIN_BET) seat.stack = this.startingStack;
    }
    if (this.bjShoe.length < 78) this.bjShoe = createBlackjackShoe(this.rng);
    this.phase = 'betting';
    this.roundId++;
    this.deadline = now + BJ_BETTING_MS;
    this.bjHands = {};
    this.bjDealer = [];
    this.bjActor = null;
    for (const seat of this.seats) {
      if (!seat || !seat.isBot) continue;
      const stake = Math.max(TRAINING_MIN_BET, Math.min(TRAINING_MAX_BET, Math.min(seat.stack, 50)));
      if (seat.stack >= stake) {
        seat.stack -= stake;
        this.bjHands[seat.id] = { bet: stake, cards: [], doubled: false, done: false, outcome: null, returned: 0 };
      }
    }
    this.touch();
  }

  private drawBj(): BjCard {
    if (this.bjShoe.length < 30) this.bjShoe = createBlackjackShoe(this.rng);
    return this.bjShoe.pop() as BjCard;
  }

  private maybeDealBj(now: number): void {
    if (this.phase !== 'betting') return;
    const humans = this.humanSeats().filter((s) => s.connected);
    if (humans.length > 0 && humans.every((s) => !!this.bjHands[s.id])) this.dealBj(now);
  }

  private dealBj(now: number): void {
    const entries = Object.entries(this.bjHands);
    if (entries.length === 0) {
      this.deadline = now + 3000;
      return;
    }
    this.bjDealer = [this.drawBj()];
    for (const [, hand] of entries) {
      hand.cards = [toUiCard(this.drawBj()), toUiCard(this.drawBj())];
      hand.done = isBjNatural(uiToBj(hand.cards));
      hand.outcome = null;
    }
    this.phase = 'player';
    this.advanceBjActor(now);
  }

  /** Fait avancer le tour au prochain siège dont la main n'est pas terminée (id public). */
  private advanceBjActor(now: number): void {
    const order = this.seats.filter((s): s is EngineSeat => !!s).map((s) => s.id);
    const nextId = order.find((id) => this.bjHands[id] && !this.bjHands[id]!.done);
    if (!nextId) {
      this.phase = 'dealer';
      this.bjActor = null;
      this.deadline = now + 1200;
      this.touch();
      return;
    }
    this.bjActor = nextId;
    this.phase = 'player';
    const seat = this.seatByPublicId(nextId);
    if (seat?.isBot) {
      this.actAt = now + BOT_DELAY_MS;
      this.deadline = null;
    } else if (!seat || !seat.connected) {
      this.actAt = now + 1200;
      this.deadline = null;
    } else {
      this.actAt = 0;
      this.deadline = now + BJ_TURN_MS;
    }
    this.touch();
  }

  private blackjackAction(seat: EngineSeat, action: string, now: number): IntentResult {
    if (this.phase !== 'player') return { ok: false, error: 'Ce n’est pas le moment d’agir.' };
    if (this.bjActor !== seat.id) return { ok: false, error: 'Ce n’est pas votre tour.' };
    const hand = this.bjHands[seat.id];
    if (!hand || hand.done) return { ok: false, error: 'Main terminée.' };
    if (action === 'bj:hit') {
      hand.cards.push(toUiCard(this.drawBj()));
      if (bjValue(uiToBj(hand.cards)).total >= 21) hand.done = true;
    } else if (action === 'bj:stand') {
      hand.done = true;
    } else if (action === 'bj:double') {
      if (hand.cards.length !== 2 || hand.doubled) return { ok: false, error: 'Double impossible sur cette main.' };
      if (seat.stack < hand.bet) return { ok: false, error: 'Jetons d’entraînement insuffisants pour doubler.' };
      seat.stack -= hand.bet;
      hand.bet *= 2;
      hand.doubled = true;
      hand.cards.push(toUiCard(this.drawBj()));
      hand.done = true;
    } else {
      return { ok: false, error: 'Action inconnue.' };
    }
    this.advanceBjActor(now);
    return { ok: true };
  }

  private settleBj(now: number): void {
    this.bjDealer = [...this.bjDealer];
    while (bjValue(this.bjDealer).total < 17 || this.bjDealer.length < 2) this.bjDealer.push(this.drawBj());
    const dealerValue = bjValue(this.bjDealer);
    const dealerBust = dealerValue.total > 21;
    const dealerNatural = isBjNatural(this.bjDealer);
    for (const [id, hand] of Object.entries(this.bjHands)) {
      const seat = this.seatByPublicId(id);
      const value = bjValue(uiToBj(hand.cards));
      const natural = isBjNatural(uiToBj(hand.cards)) && !hand.doubled;
      let outcome = 'lose';
      let returned = 0;
      if (value.total > 21) outcome = 'lose';
      else if (dealerNatural) {
        if (natural) {
          outcome = 'push';
          returned = hand.bet;
        }
      } else if (natural) {
        outcome = 'blackjack';
        returned = Math.round(hand.bet * 2.5);
      } else if (dealerBust || value.total > dealerValue.total) {
        outcome = 'win';
        returned = hand.bet * 2;
      } else if (value.total === dealerValue.total) {
        outcome = 'push';
        returned = hand.bet;
      }
      hand.outcome = outcome;
      hand.returned = returned;
      hand.done = true;
      if (seat && returned > 0) seat.stack += returned;
    }
    this.phase = 'result';
    this.deadline = now + BJ_RESULT_MS;
    this.touch();
  }

  private blackjackIntent(token: string, action: string, payload: Record<string, unknown>, now: number): IntentResult {
    const seat = this.seatByToken(token);
    if (!seat) return { ok: false, error: 'Vous n’êtes pas assis à cette table.' };
    if (action === 'bj:bet') {
      if (this.phase !== 'betting') return { ok: false, error: 'Les mises sont fermées.' };
      if (this.bjHands[seat.id]) return { ok: false, error: 'Mise déjà placée pour cette manche.' };
      const amount = clampInt(payload.amount, -1);
      if (amount < TRAINING_MIN_BET) return { ok: false, error: `Mise minimale : ${TRAINING_MIN_BET} jetons d’entraînement.` };
      if (amount > TRAINING_MAX_BET) return { ok: false, error: `Mise maximale : ${TRAINING_MAX_BET} jetons d’entraînement.` };
      if (seat.stack < amount) return { ok: false, error: 'Jetons d’entraînement insuffisants.' };
      seat.stack -= amount;
      this.bjHands[seat.id] = { bet: amount, cards: [], doubled: false, done: false, outcome: null, returned: 0 };
      this.touch();
      this.maybeDealBj(now);
      return { ok: true };
    }
    if (action === 'bj:hit' || action === 'bj:stand' || action === 'bj:double') {
      return this.blackjackAction(seat, action, now);
    }
    return { ok: false, error: 'Action inconnue.' };
  }

  private blackjackTick(now: number): boolean {
    if (this.phase === 'lobby' || this.phase === 'finished') return false;
    if (this.phase === 'betting') {
      if (this.deadline !== null && now >= this.deadline) {
        this.dealBj(now);
        this.touch();
        return true;
      }
      return false;
    }
    if (this.phase === 'player' && this.bjActor) {
      const seat = this.seatByPublicId(this.bjActor);
      const isAuto = !seat || seat.isBot || !seat.connected;
      const due = isAuto ? this.actAt : this.deadline;
      if (due === null || now < due) return false;
      if (seat?.isBot) {
        const hand = this.bjHands[seat.id];
        if (!hand) {
          this.advanceBjActor(now);
          return true;
        }
        const value = bjValue(uiToBj(hand.cards));
        const dealUp = this.bjDealer[0] ? bjValue([this.bjDealer[0]]).total : 10;
        let action: 'bj:hit' | 'bj:stand' | 'bj:double' = 'bj:stand';
        if (value.total === 11 && hand.cards.length === 2 && !hand.doubled && (seat.stack ?? 0) >= hand.bet) action = 'bj:double';
        else if (value.total < 12) action = 'bj:hit';
        else if (value.total <= 16) action = dealUp >= 7 ? 'bj:hit' : 'bj:stand';
        const res = this.blackjackAction(seat, action, now);
        if (!res.ok) {
          hand.done = true;
          this.advanceBjActor(now);
        }
        return true;
      }
      if (!seat) {
        this.bjActor = null;
        this.advanceBjActor(now);
        return true;
      }
      // Joueur humain absent, déconnecté ou hors délai : il reste sur sa main.
      const res = this.blackjackAction(seat, 'bj:stand', now);
      if (!res.ok) {
        const h = this.bjHands[seat.id];
        if (h) h.done = true;
        this.advanceBjActor(now);
      }
      return true;
    }
    if (this.phase === 'dealer') {
      if (this.deadline !== null && now >= this.deadline) {
        this.settleBj(now);
        return true;
      }
      return false;
    }
    if (this.phase === 'result') {
      if (this.deadline !== null && now >= this.deadline) {
        this.startBjBetting(now);
        return true;
      }
      return false;
    }
    return false;
  }

  // ============================================================ ROULETTE (Lot 25)

  /** Démarre une manche de mises : compte à rebours 15/30/60 s, mises remises à zéro, bots servis. */
  private startRouletteBetting(now: number): void {
    this.applyPendingSettings(now);
    for (const seat of this.seats) {
      if (seat && (seat.stack ?? 0) < ROULETTE_MIN_CHIP) seat.stack = this.startingStack;
    }
    this.phase = 'betting';
    this.roundId++;
    this.rouletteRoundNo++;
    this.deadline = now + this.rouletteCountdownSec * 1000;
    this.rouletteBets.clear();
    this.rouletteResult = null;
    this.rouletteLastResult = null;
    for (const seat of this.seats) {
      if (seat?.isBot) this.placeBotRouletteBets(seat);
    }
    this.touch();
  }

  /** Bots : une ou deux mises simples d'entraînement pour animer la table. */
  private placeBotRouletteBets(seat: EngineSeat): void {
    const amount = Math.min(50, Math.floor((seat.stack ?? 0) / 10) * 10);
    if (amount < 10) return;
    const simples: Array<{ type: RouletteBetType; numbers: number[] }> = [
      { type: 'red', numbers: rouletteNumbersFor('red') },
      { type: 'black', numbers: rouletteNumbersFor('black') },
      { type: 'odd', numbers: rouletteNumbersFor('odd') },
      { type: 'even', numbers: rouletteNumbersFor('even') },
      { type: 'low', numbers: rouletteNumbersFor('low') },
      { type: 'high', numbers: rouletteNumbersFor('high') },
    ];
    const pick = simples[randomInt(this.rng, simples.length)]!;
    seat.stack -= amount;
    let list = addRouletteBet(this.rouletteBets.get(seat.id) ?? [], pick.type, pick.numbers, amount);
    // De temps en temps, un plein sur un numéro au hasard.
    const straightAmount = Math.min(10, Math.floor(seat.stack / 5) * 5);
    if (straightAmount >= 5 && randomInt(this.rng, 3) === 0) {
      const n = randomInt(this.rng, 37);
      seat.stack -= straightAmount;
      list = addRouletteBet(list, 'straight', [n], straightAmount);
    }
    this.rouletteBets.set(seat.id, list);
  }

  private rouletteIntent(token: string, action: string, payload: Record<string, unknown>, now: number): IntentResult {
    const seat = this.seatByToken(token);
    if (!seat) return { ok: false, error: 'Vous n’êtes pas assis à cette table.' };
    if (action === 'roulette:bet') {
      if (this.phase !== 'betting') return { ok: false, error: 'Les mises sont fermées.' };
      const type = String(payload.type ?? '') as RouletteBetType;
      const types: RouletteBetType[] = ['straight', 'split', 'street', 'corner', 'red', 'black', 'odd', 'even', 'low', 'high', 'dozen', 'column'];
      if (!types.includes(type)) return { ok: false, error: 'Type de mise invalide.' };
      const numbers = Array.isArray(payload.numbers) ? payload.numbers.map((n) => clampInt(n, -1)) : [];
      if (!isValidRouletteBet(type, numbers)) return { ok: false, error: 'Mise invalide sur le tapis.' };
      const amount = clampInt(payload.amount, -1);
      if (amount <= 0 || amount > 5000) return { ok: false, error: 'Montant de mise invalide.' };
      if ((seat.stack ?? 0) < amount) return { ok: false, error: 'Jetons d’entraînement insuffisants.' };
      const current = this.rouletteBets.get(seat.id) ?? [];
      const next = addRouletteBet(current, type, numbers, amount);
      seat.stack -= amount;
      this.rouletteBets.set(seat.id, next);
      this.touch();
      return { ok: true };
    }
    if (action === 'roulette:undo') {
      if (this.phase !== 'betting') return { ok: false, error: 'Les mises sont fermées.' };
      const current = [...(this.rouletteBets.get(seat.id) ?? [])];
      const last = current.pop();
      if (!last) return { ok: false, error: 'Aucune mise à annuler.' };
      seat.stack += last.amount;
      if (current.length === 0) this.rouletteBets.delete(seat.id);
      else this.rouletteBets.set(seat.id, current);
      this.touch();
      return { ok: true };
    }
    if (action === 'roulette:clear') {
      if (this.phase !== 'betting') return { ok: false, error: 'Les mises sont fermées.' };
      const current = this.rouletteBets.get(seat.id) ?? [];
      if (current.length === 0) return { ok: true };
      seat.stack += totalRouletteBet(current);
      this.rouletteBets.delete(seat.id);
      this.touch();
      return { ok: true };
    }
    if (action === 'roulette:spin') {
      if (seat.token !== this.hostToken) return { ok: false, error: 'Seul l’hôte (croupier) lance la bille.' };
      if (this.phase !== 'betting') return { ok: false, error: 'La bille tourne déjà.' };
      this.startRouletteSpin(now);
      return { ok: true };
    }
    return { ok: false, error: 'Action inconnue.' };
  }

  /** Fin du compte à rebours (ou clic du croupier) : tirage du numéro et lancer de bille. */
  private startRouletteSpin(now: number): void {
    this.phase = 'spinning';
    this.rouletteResult = drawRouletteNumber(this.rng);
    this.deadline = now + ROULETTE_SPIN_MS;
    this.touch();
  }

  /** Fin du lancer : gains calculés selon les règles européennes, jetons crédités, historique. */
  private settleRoulette(now: number): void {
    const result = this.rouletteResult ?? drawRouletteNumber(this.rng);
    this.rouletteResult = result;
    const lines: Record<string, RouletteLineResult[]> = {};
    const returned: Record<string, number> = {};
    const betTotals: Record<string, number> = {};
    const players: RouletteHistoryEntry['players'] = [];
    for (const [id, bets] of this.rouletteBets) {
      if (bets.length === 0) continue;
      const res = evaluateRoulette(bets, result);
      lines[id] = res.lines;
      returned[id] = res.totalReturned;
      betTotals[id] = res.totalBet;
      const seat = this.seatByPublicId(id);
      if (seat) seat.stack += res.totalReturned;
      players.push({ id, name: seat?.name ?? 'Joueur', bet: res.totalBet, returned: res.totalReturned, net: res.net });
    }
    const entry: RouletteHistoryEntry = { roundNo: this.rouletteRoundNo, result, players };
    this.rouletteHistory = [entry, ...this.rouletteHistory].slice(0, 30);
    this.rouletteLastResult = { result, lines, returned, bet: betTotals };
    this.phase = 'result';
    this.deadline = now + ROULETTE_RESULT_MS;
    this.touch();
  }

  private rouletteTick(now: number): boolean {
    if (this.phase === 'betting') {
      if (this.deadline !== null && now >= this.deadline) {
        this.startRouletteSpin(now);
        return true;
      }
      return false;
    }
    if (this.phase === 'spinning') {
      if (this.deadline !== null && now >= this.deadline) {
        this.settleRoulette(now);
        return true;
      }
      return false;
    }
    if (this.phase === 'result') {
      if (this.deadline !== null && now >= this.deadline) {
        this.startRouletteBetting(now);
        return true;
      }
      return false;
    }
    return false;
  }

  /** État public de la roulette : toutes les mises de la manche et l'historique sont visibles. */
  private publicRoulette(): RouletteState {
    const bets: Record<string, RouletteBet[]> = {};
    const totals: Record<string, number> = {};
    const totalByPlayer: RoulettePlayerTotal[] = [];
    for (const seat of this.seats) {
      if (!seat) continue;
      const list = this.rouletteBets.get(seat.id) ?? [];
      if (list.length === 0) continue;
      bets[seat.id] = list.map((b) => ({ ...b, numbers: [...b.numbers] }));
      const total = totalRouletteBet(list);
      totals[seat.id] = total;
      totalByPlayer.push({ id: seat.id, name: seat.name, total });
    }
    return {
      phase: this.phase,
      roundNo: this.rouletteRoundNo,
      countdownSec: this.rouletteCountdownSec,
      announceBets: this.announceBets,
      result: this.rouletteResult,
      bets,
      totals,
      totalByPlayer,
      lastResult: this.rouletteLastResult,
      history: this.rouletteHistory.map((h) => ({ ...h, players: h.players.map((p) => ({ ...p })) })),
    };
  }

  // ============================================================ INTENTIONS / BOUCLE

  /** Nombre de joueurs humains actuellement connectés (hors bots). */
  connectedHumans(): number {
    return this.humanSeats().filter((s) => s.connected).length;
  }

  handleIntent(token: string, action: string, payload: Record<string, unknown> = {}): IntentResult {
    const now = this.clock();
    this.nowMs = now;
    if (typeof action !== 'string') return { ok: false, error: 'Action invalide.' };
    // Lot 20/21 — resynchronisation à la demande (retour d'onglet, choix de siège) :
    // acceptée même sans siège et répare le registre si un humain connu a disparu.
    if (action === 'table:sync') {
      this.repairRegistry(token);
      this.touch();
      return { ok: true };
    }
    const seat = this.seatByToken(token);
    if (!seat) {
      // Lot 21 — un invité connu mais perdu du registre peut se faire réinscrire par une action de salle.
      if (action === 'table:chooseSeat' || action === 'table:ready') {
        if (this.repairRegistry(token)) {
          const repaired = this.seatByToken(token);
          if (repaired) {
            if (action === 'table:chooseSeat') return this.chooseSeat(repaired, payload);
            return this.markLobbyReady(repaired);
          }
        }
      }
      return { ok: false, error: 'Vous n’êtes pas assis à cette table.' };
    }
    if (seat.isBot) return { ok: false, error: 'Action réservée aux joueurs.' };
    if (action === 'table:chooseSeat') return this.chooseSeat(seat, payload);
    if (action === 'table:ready') return this.markLobbyReady(seat);
    if (action === 'table:updateSettings') return this.updateSettings(seat, payload, now);
    // Lot 24 — banque de temps : possible seulement à son tour, en poker comme en blackjack.
    if (action === 'table:timebank') return this.useTimeBank(seat, now);
    if (this.phase === 'lobby') return { ok: false, error: 'L’hôte n’a pas encore lancé la partie.' };
    if (action === 'table:changeSeat') return this.requestSeatChange(seat, payload);
    // Lot 13 — « Rejouer » : relance immédiate d'une main avec les mêmes réglages.
    if (action === 'table:replay') {
      if (this.game === 'poker') {
        if (this.phase === 'finished' && this.tournament) {
          for (const seat of this.seats) if (seat) seat.stack = this.startingStack;
          this.sessionStats.clear();
          this.recentPokerHands = [];
          this.allPokerHands = [];
          this.pendingSeatChanges.clear();
          this.pendingSettings = null;
          this.sitOutIds.clear();
          for (const s of this.seats) if (s) s.sitOut = false;
          this.lastPokerReplay = null;
          // Lot 24 — la banque de temps est réinitialisée pour la revanche.
          this.timeBanks.clear();
          for (const s of this.humanSeats()) this.timeBanks.set(s.token, TIME_BANK_MS);
          this.tournamentEliminated = [];
          this.tournamentStartedAt = now;
          this.tournamentLevel = 0;
          this.tournamentEntrants = this.seats.filter(Boolean).length;
          this.handNo = 0;
          this.lastButtonSeat = -1;
          this.pokerHand = null;
          this.shownThisHand.clear();
          this.lastPokerResult = null;
          this.phase = 'hand';
          this.startNextPokerHand(now);
          this.touch();
          return { ok: true };
        }
        if (this.phase !== 'handover') return { ok: false, error: 'La main n’est pas encore terminée.' };
        this.startNextPokerHand(now);
        return { ok: true };
      }
      if (this.phase !== 'result') return { ok: false, error: 'La manche n’est pas encore terminée.' };
      if (this.game === 'roulette') {
        this.startRouletteBetting(now);
        return { ok: true };
      }
      this.startBjBetting(now);
      return { ok: true };
    }
    if (this.game === 'poker') return this.pokerIntent(token, action, payload, now);
    if (this.game === 'roulette') return this.rouletteIntent(token, action, payload, now);
    return this.blackjackIntent(token, action, payload, now);
  }

  /**
   * Lot 39 — gèle les échéances (banque de temps, tours, bots, déconnexions)
   * pendant que l'application est en arrière-plan. Aucun délai ne s'écoule.
   */
  pauseTimers(pausedMs: number): void {
    if (!Number.isFinite(pausedMs) || pausedMs <= 0) return;
    if (this.deadline !== null) this.deadline += pausedMs;
    if (this.actAt > 0) this.actAt += pausedMs;
    for (const [token, at] of this.disconnectedAt) this.disconnectedAt.set(token, at + pausedMs);
    this.nowMs += pausedMs;
  }

  /** Avance le temps (bots, délais, déconnexions). Renvoie true si l'état a changé. */
  tick(now = this.clock()): boolean {
    this.nowMs = now;
    let changed = this.expireDisconnected(now);
    if (this.game === 'poker' && this.tournament) {
      const level = this.tournamentActiveLevel(now);
      if (level !== this.tournamentLevel) {
        this.tournamentLevel = level;
        changed = true;
      }
    }
    if (this.game === 'poker') changed = this.pokerTick(now) || changed;
    else if (this.game === 'roulette') changed = this.rouletteTick(now) || changed;
    else changed = this.blackjackTick(now) || changed;
    if (changed) this.touch();
    return changed;
  }

  /** Lot 29 — temps restant (ms) avant la prochaine main : échéance réelle en `handover`,
   *  sinon temps restant du tour en cours (humain : `deadline`, bot : `actAt`). */
  private nextHandCountdown(): number {
    if (this.phase === 'handover') {
      return this.deadline != null ? Math.max(0, this.deadline - this.nowMs) : 0;
    }
    if (this.phase === 'hand' && this.pokerHand && this.pokerHand.phase === 'betting') {
      const actor = this.pokerHand.players[this.pokerHand.toAct];
      const seat = actor ? this.seatByPublicId(actor.id) : null;
      if (seat && (seat.isBot || !seat.connected)) {
        return this.actAt > 0 ? Math.max(0, this.actAt - this.nowMs) : 0;
      }
      if (this.deadline != null) return Math.max(0, this.deadline - this.nowMs);
    }
    return 0;
  }

  /** État filtré pour un spectateur donné (jeton privé → siège public `you`, cartes fermées masquées). */
  stateFor(viewerToken: string): TableState {
    const viewerSeat = this.seatByToken(viewerToken);
    const seats: Array<SeatInfo | null> = this.seats.map((s) =>
      s
        ? {
            id: s.id,
            index: s.index,
            name: s.name,
            avatar: s.avatar,
            level: s.level,
            isBot: s.isBot,
            connected: s.connected,
            stack: s.stack,
            sitOut: this.sitOutIds.has(s.id),
            ready: !s.isBot ? this.lobbyReadyTokens.has(s.token) : undefined,
            pendingSeat: !s.isBot ? this.pendingSeatChanges.get(s.token) ?? null : null,
            eliminated: this.tournament && s.stack <= 0 && this.phase !== 'lobby' ? true : undefined,
          }
        : null,
    );
    const currentBlinds = this.blindsAt(this.nowMs);
    const watching = this.watchers.has(viewerToken);
    const base: TableState = {
      id: `p2p-${this.roomCode}`,
      spectating: !viewerSeat && (watching || this.spectators.includes(viewerToken)),
      watching,
      spectatorCount: this.watchers.size + this.eliminatedSpectatorCount(),
      timeBankMs: viewerSeat ? this.timeBanks.get(viewerSeat.token) ?? 0 : 0,
      straddle: this.game === 'poker' ? this.straddle && !this.tournament : undefined,
      game: this.game,
      name: this.name,
      isPrivate: true,
      code: this.roomCode,
      hostId: this.hostId,
      you: viewerSeat?.id ?? null,
      waitForHost: true,
      mode: 'training',
      minBet: this.minBet,
      maxBet: this.maxBet,
      bigBlind: this.game === 'poker' ? currentBlinds.bigBlind : null,
      smallBlind: this.game === 'poker' ? currentBlinds.smallBlind : null,
      buyIn: this.game === 'poker' ? this.startingStack : null,
      maxSeats: this.maxSeats,
      seats,
      phase: this.phase,
      deadline: this.deadline,
      now: this.nowMs,
      roundId: this.roundId,
      history: [],
      prizePool: this.game === 'poker' && this.tournament ? this.startingStack * this.tournamentEntrants : null,
      cosmetics: { cardBack: this.cardBack, felt: this.felt },
      tournament: this.game === 'poker' ? this.tournamentState(this.nowMs) : null,
      sessionSummary: this.sessionSummaryFor(viewerSeat),
      tableName: this.tableName,
      replay: this.game === 'poker' ? this.lastPokerReplay : null,
      pendingSeat: viewerSeat ? this.pendingSeatChanges.get(viewerToken) ?? null : null,
      nextHandInMs: this.game === 'poker' ? this.nextHandCountdown() : undefined,
      emotesEnabled: this.emotesEnabled,
      soundVolume: this.soundVolume,
      baseSmallBlind: this.game === 'poker' ? this.smallBlind : undefined,
      baseBigBlind: this.game === 'poker' ? this.bigBlind : undefined,
      eliminated: this.tournament && !!viewerSeat && (viewerSeat.stack ?? 0) <= 0 && this.phase !== 'lobby' ? true : undefined,
      training: true,
    };
    if (this.game === 'poker') {
      base.poker = this.publicPoker(viewerToken);
      return base;
    }
    if (this.game === 'roulette') {
      base.roulette = this.publicRoulette();
      return base;
    }
    base.blackjack = {
      actor: this.bjActor,
      dealer: toUiCards(this.bjDealer),
      hands: Object.fromEntries(Object.entries(this.bjHands).map(([id, h]) => [id, { ...h, cards: h.cards.map((c) => ({ ...c })) }])),
      phase: this.phase,
    };
    return base;
  }
}

/** Nettoie un texte de chat (utilisé par les sessions). */
export function cleanChat(raw: unknown): string {
  return sanitizeChatText(raw);
}
