/**
 * Phase 45 — magasin du multi pair à pair « entre amis » (entraînement).
 *
 * Il n'y a PLUS de serveur multijoueur : pas de Socket.IO, pas de compte, pas
 * d'URL de serveur. L'hôte ouvre une salle dans son navigateur et fait autorité
 * (moteur HostEngine) ; les invités s'y connectent directement en WebRTC :
 *   1. code de salle court via le service public gratuit PeerJS (aucun compte) ;
 *   2. repli obligatoire par code d'invitation long (offre/réponse SDP).
 *
 * Isolation du solo : ce magasin n'importe ni le portefeuille, ni le profil,
 * ni la boutique. Les seuls jetons sont des jetons d'entraînement (JT), remis
 * à 1 000 au lancement de chaque session. Les champs `status`/`profile`/
 * `configured` restent présents pour les modules solo historiques qui testent
 * « suis-je sur un serveur ? » : ils valent toujours « non ».
 */
import { create } from 'zustand';
import { HostEngine } from './p2p/hostEngine';
import {
  DEFAULT_AVATAR,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  sanitizeAvatar,
  sanitizeChatText,
  sanitizePlayerName,
  defaultTabPlayerName,
} from './p2p/protocol';
import { GuestSession, HostSession } from './p2p/session';
import {
  blindsFor,
  loadTableOptions,
  sanitizeTableOptions,
  saveTableOptions,
  type TableOptions,
} from './p2p/tableOptions';
import {
  connectPeerGuest,
  createManualHost,
  joinManualOffer,
  startPeerHost,
  type DataLink,
  type ManualGuestHandle,
  type ManualHostHandle,
  type PeerHostHandle,
} from './p2p/transport';

import type {
  BjHand,
  Card,
  ChatMessage,
  P2PGame,
  P2PIdentity,
  PokerSeatState,
  PokerState,
  SeatInfo,
  TableState,
} from './p2p/types';
import { useTrainingStats } from './p2p/trainingStatsStore';

export type {
  BjHand,
  Card,
  ChatMessage,
  P2PGame,
  P2PIdentity,
  PokerSeatState,
  PokerState,
  SeatInfo,
  TableState,
};

// Types historiques encore importés par les modules de présence 3D (vides en P2P).
export interface PresencePlayer {
  socketId: string;
  id: string;
  name: string;
  avatar: string;
  level?: string | null;
  title?: string;
  frame?: string;
  color?: string;
  badges?: number;
  x: number;
  z: number;
  yaw: number;
  bot: boolean;
  seated?: boolean;
}

export interface OnlineUser {
  id: string;
  pseudo: string;
  avatar: string;
  level: number;
  balance: number;
  room: string;
  title?: string;
  frame?: string;
  color?: string;
  badges?: number;
}

export interface TableSummary {
  id: string;
  game: string;
  name: string;
  isPrivate: boolean;
  mode: string | null;
  minBet: number;
  maxBet: number;
  bigBlind: number | null;
  buyIn: number | null;
  players: number;
  humans: number;
  maxSeats: number;
  phase: string;
}

interface LobbyState {
  online: number;
  onlineList: OnlineUser[];
  tables: TableSummary[];
}

interface Notice {
  text: string;
  at: number;
  tone: 'info' | 'win' | 'error';
}

export type P2PMode = 'idle' | 'host' | 'guest';
export type ResyncState = 'idle' | 'syncing' | 'failed';
export type P2PStatus = 'idle' | 'starting' | 'waiting' | 'connecting' | 'connected' | 'host-left' | 'error';
export type P2PTransportMode = 'peerjs' | 'manual' | null;
export type ManualPhase = 'idle' | 'offer-ready' | 'answer-ready' | 'connecting' | 'done';

export interface ManualState {
  active: boolean;
  role: 'host' | 'guest' | null;
  phase: ManualPhase;
  /** Code long local : offre (hôte) ou réponse (invité). */
  localCode: string;
  /** Code long reçu de l'autre côté (réponse côté hôte, offre côté invité). */
  remoteCode: string;
  error: string | null;
}

export interface OnlineState {
  initialized: boolean;
  /** Identité de table locale (pseudo + avatar), sans compte ni mot de passe. */
  me: P2PIdentity;
  mode: P2PMode;
  game: P2PGame | null;
  roomCode: string;
  p2pStatus: P2PStatus;
  p2pError: string | null;
  /** Lot 14 — tentative de connexion en cours (1 à connectAttempts). */
  connectAttempt: number;
  connectAttempts: number;
  transportMode: P2PTransportMode;
  signaling: 'idle' | 'peerjs' | 'failed' | 'manual';
  manual: ManualState;
  table: TableState | null;
  hostId: string | null;
  hostLeft: boolean;
  hostLeftReason: string;
  tableChat: ChatMessage[];
  /** Lot 20 — état de la resynchronisation au retour sur l'onglet (invité). */
  resync: ResyncState;
  /** Lot 21 — lien avec l'hôte perdu côté invité (silence prolongé ou fermeture). */
  linkLost: boolean;
  /** Lot 22 — après reconnexion, l'invité affiche « Rattrapage en cours » jusqu'à l'état à jour. */
  catchUp: boolean;
  /** Lot 24 — lien spectateur ?watch=CODE : la connexion invitée demande le mode spectateur. */
  watching: boolean;
  notice: Notice | null;
  fillBots: boolean;
  /** Lot 13 — options de table (mémorisées dans le navigateur de l'hôte). */
  tableOptions: TableOptions;
  /** vrai pour les salons créés depuis l'interface : la partie démarre dès qu'un ami rejoint. */
  autoStart: boolean;
  /** Compatibilité modules solo : toujours « solo » à l'exécution, jamais « online ». */
  status: 'solo' | 'online';
  configured: boolean;
  serverUrl: string;
  profile: OnlineUser | null;
  authError: null;
  lobby: LobbyState;
  presence: PresencePlayer[];
  room: string;
  slots: null;
  lastSlotWin: null;

  init: () => void;
  setIdentity: (name: string, avatar: string) => void;
  setFillBots: (value: boolean) => void;
  setTableOptions: (patch: Partial<TableOptions>) => void;
  hostGame: (game: P2PGame, opts?: { autoStart?: boolean }) => Promise<{ ok: boolean; error?: string }>;
  joinByCode: (raw: string) => Promise<{ ok: boolean; error?: string }>;
  /** Lot 24 — rejoindre la table en spectateur (?watch=CODE), sans siège ni jetons. */
  watchByCode: (raw: string) => Promise<{ ok: boolean; error?: string }>;
  useManualHost: () => Promise<{ ok: boolean; error?: string }>;
  acceptManualAnswer: (raw: string) => Promise<{ ok: boolean; error?: string }>;
  submitManualOffer: (raw: string) => Promise<{ ok: boolean; error?: string }>;
  startTable: () => Promise<{ ok: boolean; error?: string; bots?: number }>;
  action: (action: string, payload?: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  resyncTable: () => void;
  reconnectGuest: () => Promise<{ ok: boolean; error?: string }>;
  sendTableChat: (payload: { text?: string; quick?: string; emote?: string }) => void;
  leaveTable: () => void;
  clearHostLeft: () => void;
  clearNotice: () => void;
  pushNotice: (text: string, tone?: Notice['tone']) => void;

  // Stubs de compatibilité : l'ancien multi serveur est désactivé.
  register: (pseudo: string, password: string, avatar: string) => Promise<{ ok: boolean; error?: string }>;
  login: (pseudo: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  setServerUrl: (raw: string) => { ok: boolean; error?: string };
  logout: () => void;
  linkSolo: (useLocalBalance: boolean) => Promise<{ ok: boolean; error?: string }>;
  syncPresence: (zone: string | null, x: number, z: number, yaw: number) => void;
  sendRoomChat: (payload: { text?: string; quick?: string; emote?: string }) => void;
  quickMatch: (game: string, mode?: string) => Promise<{ ok: boolean; error?: string; tableId?: string }>;
  spin: (machineId: string, bet: number) => Promise<{ ok: boolean; error?: string }>;
  emitAck: <T = { ok: boolean; error?: string }>(event: string, payload?: unknown) => Promise<T>;
  leaderboard: (kind: string, game: string | null) => Promise<{ ok: boolean; rows: Array<{ id: string; name: string; avatar: string; title?: string; level: number; value: number }>; error?: string }>;
}

const ID_KEY = 'royale_p2p_player_id_v1';
const IDENTITY_KEY = 'royale_p2p_identity_v1';
const MAX_CHAT = 60;
const emptyLobby: LobbyState = { online: 0, onlineList: [], tables: [] };
const emptyManual: ManualState = { active: false, role: null, phase: 'idle', localCode: '', remoteCode: '', error: null };

let noticeSeq = 0;
let hostEngine: HostEngine | null = null;
let hostSession: HostSession | null = null;
let hostTransport: PeerHostHandle | null = null;
let hostManual: ManualHostHandle | null = null;
let hostTicker: number | null = null;
/** Lot 39 — instant où l'hôte est passé en arrière-plan (0 = visible). */
let hostHiddenAt = 0;
let guestSession: GuestSession | null = null;
let guestTransport: PeerHostHandle | null = null;
let manualGuest: ManualGuestHandle | null = null;
let guestWelcomeTimer: number | null = null;
let resyncTimer: number | null = null;
/** Lot 20/21 — fenêtre de 45 s en salle pour laisser l'invité choisir son siège ; le lancement auto attend aussi son accord explicite. */
let autoStartAt = 0;
let lastStateBroadcastAt = 0;
/** Lot 21 — dernier état reçu de l'hôte par l'invité (détection du lien mort sans événement close). */
let lastHostStateAt = 0;
const GUEST_LINK_TIMEOUT_MS = 5000;
const AUTO_START_GRACE_MS = 45000;
/** Lot 22 — dernière table connue de l'invité (snapshot léger) pour afficher la table pendant le rattrapage. */
const LAST_TABLE_KEY = 'royale_p2p_last_table_v1';

function storageGet(key: string): string {
  try {
    if (typeof sessionStorage === 'undefined') return '';
    return sessionStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}
function storageSet(key: string, value: string): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(key, value);
  } catch {
    // stockage indisponible : l'identité reste en mémoire pour l'onglet
  }
}

/** Lot 22 — snapshot léger (sans historique lourd) pour réafficher la table pendant la reconnexion. */
let lastSnapshotKey = '';
let lastSnapshotAt = 0;
function saveLastTableSnapshot(table: TableState): void {
  if (!table.code) return;
  const key = `${table.code}:${table.phase}:${table.poker?.handNo ?? 0}:${table.you ?? ''}:${table.roundId}`;
  const now = Date.now();
  if (key === lastSnapshotKey && now - lastSnapshotAt < 8000) return;
  lastSnapshotKey = key;
  lastSnapshotAt = now;
  try {
    const light: TableState = {
      ...table,
      replay: null,
      poker: table.poker ? { ...table.poker, handHistory: undefined } : table.poker,
    };
    storageSet(LAST_TABLE_KEY, JSON.stringify({ code: table.code, table: light }));
  } catch {
    // stockage plein ou indisponible : le rattrapage se fera sans aperçu
  }
}

function loadLastTableSnapshot(code: string): TableState | null {
  try {
    const raw = storageGet(LAST_TABLE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { code?: unknown; table?: TableState };
    if (parsed.code !== code || !parsed.table || typeof parsed.table !== 'object') return null;
    return parsed.table;
  } catch {
    return null;
  }
}

function clearLastTableSnapshot(): void {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(LAST_TABLE_KEY);
  } catch {
    // rien
  }
}

function randomId(): string {
  const bytes = new Uint8Array(9);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return `p-${Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('')}`;
}

function loadIdentity(): P2PIdentity {
  let id = storageGet(ID_KEY);
  if (!/^[a-zA-Z0-9_-]{6,64}$/.test(id)) {
    id = randomId();
    storageSet(ID_KEY, id);
  }
  // Lot 31 — pseudo par défaut distinct par onglet tant que le joueur ne l'a pas changé.
  const fallbackName = defaultTabPlayerName(id);
  let name = fallbackName;
  let avatar = DEFAULT_AVATAR;
  try {
    const parsed = JSON.parse(storageGet(IDENTITY_KEY) || '{}') as { name?: unknown; avatar?: unknown };
    const storedName = sanitizePlayerName(parsed.name, fallbackName);
    name = storedName === 'Joueur' ? fallbackName : storedName;
    avatar = sanitizeAvatar(parsed.avatar);
  } catch {
    // identité par défaut
  }
  return { id, name, avatar };
}

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function clearGuestWelcomeTimer(): void {
  if (guestWelcomeTimer !== null) {
    window.clearTimeout(guestWelcomeTimer);
    guestWelcomeTimer = null;
  }
}

function clearResyncTimer(): void {
  if (resyncTimer !== null) {
    window.clearTimeout(resyncTimer);
    resyncTimer = null;
  }
}

function stopHostTicker(): void {
  if (hostTicker !== null) {
    window.clearInterval(hostTicker);
    hostTicker = null;
  }
}

/** Ferme tout (hôte ou invité) sans prévenir personne : utilisé avant un nouveau salon. */
function resetSessions(): void {
  stopHostTicker();
  clearGuestWelcomeTimer();
  clearResyncTimer();
  autoStartAt = 0;
  lastStateBroadcastAt = 0;
  lastHostStateAt = 0;
  const session = hostSession;
  const transport = hostTransport;
  const manualHost = hostManual;
  hostSession = null;
  hostEngine = null;
  hostTransport = null;
  hostManual = null;
  try {
    session?.closeAll('Session fermée.');
  } catch {
    // rien
  }
  // Laisse le temps au message « host-left » de partir avant de couper le transport.
  if (transport || manualHost) {
    globalThis.setTimeout(() => {
      try {
        transport?.close();
      } catch {
        // rien
      }
      try {
        manualHost?.close();
      } catch {
        // rien
      }
    }, 150);
  }
  try {
    guestSession?.leave();
  } catch {
    // rien
  }
  guestSession = null;
  try {
    guestTransport?.close();
  } catch {
    // rien
  }
  guestTransport = null;
  try {
    manualGuest?.close();
  } catch {
    // rien
  }
  manualGuest = null;
}

function resetTransient(): Pick<
  OnlineState,
  'mode' | 'game' | 'roomCode' | 'p2pStatus' | 'p2pError' | 'connectAttempt' | 'connectAttempts' | 'transportMode' | 'signaling' | 'manual' | 'table' | 'hostId' | 'hostLeft' | 'hostLeftReason' | 'tableChat' | 'resync' | 'linkLost' | 'catchUp' | 'autoStart' | 'watching'
> {
  return {
    autoStart: false,
    resync: 'idle',
    linkLost: false,
    catchUp: false,
    watching: false,
    mode: 'idle',
    game: null,
    roomCode: '',
    p2pStatus: 'idle',
    p2pError: null,
    connectAttempt: 0,
    connectAttempts: 3,
    transportMode: null,
    signaling: 'idle',
    manual: { ...emptyManual },
    table: null,
    hostId: null,
    hostLeft: false,
    hostLeftReason: '',
    tableChat: [],
  };
}

export const useOnlineStore = create<OnlineState>((set, get) => {
  function pushChat(message: ChatMessage): void {
    set((s) => ({ tableChat: [...s.tableChat, message].slice(-MAX_CHAT) }));
  }

  /**
   * Lot 20/21 — lance la partie automatiquement quand un ami est assis depuis
   * 45 s ET que tous les invités ont choisi un siège ou laissé faire l'hôte.
   * Sans accord explicite de l'invité, seul le bouton « Lancer la partie » lance.
   */
  function maybeAutoStart(now: number): boolean {
    if (!hostEngine || get().mode !== 'host') return false;
    const waiting = get().autoStart && hostEngine.tablePhase === 'lobby' && hostEngine.connectedHumans() >= 2;
    if (!waiting) {
      autoStartAt = 0;
      return false;
    }
    if (autoStartAt === 0) {
      autoStartAt = now + AUTO_START_GRACE_MS;
      return false;
    }
    if (now < autoStartAt) return false;
    if (!hostEngine.allGuestsReady()) return false;
    autoStartAt = 0;
    const opt = get().tableOptions;
    const blinds = blindsFor(opt.blinds);
        const started = hostEngine.start(get().me.id, {
      fillBots: true,
      maxBots: opt.bots,
      startingStack: opt.startingStack,
      smallBlind: blinds.smallBlind,
      bigBlind: blinds.bigBlind,
      tournament: opt.tournament,
      tournamentSpeed: opt.tournamentSpeed,
      tableName: opt.tableName,
      cardBack: opt.cardBack,
      felt: opt.felt,
      soundVolume: opt.soundVolume,
      straddle: opt.straddle,
      rouletteTimer: opt.rouletteTimer,
      announceBets: opt.announceBets,
    });
    if (started.ok) {
      hostSession?.broadcastState();
      return true;
    }
    return false;
  }

  /** Lot 21 — silence prolongé de l'hôte : le lien est probablement mort sans événement close. */
  function checkGuestLink(): void {
    const s = get();
    if (s.mode !== 'guest' || !s.table || s.hostLeft) return;
    if (lastHostStateAt === 0 || Date.now() - lastHostStateAt <= GUEST_LINK_TIMEOUT_MS) return;
    if (s.linkLost) return;
    set({ linkLost: true });
    // Tente une resynchronisation immédiate ; si le lien répond, onState efface linkLost.
    s.resyncTable();
  }

  function syncHostState(): void {
    if (!hostEngine || get().mode !== 'host') return;
    maybeAutoStart(Date.now());
    const table = hostEngine.stateFor(get().me.id);
    set({
      table,
      hostId: hostEngine.hostId,
      game: hostEngine.game,
      roomCode: hostEngine.roomCode,
    });
    // Lot 24 — statistiques d'entraînement cumulées sur l'appareil.
    useTrainingStats.getState().observe(table);
  }

  function hostTick(): void {
    if (!hostEngine || get().mode !== 'host') return;
    const now = Date.now();
    // Lot 39 — application en arrière-plan : on gèle les délais du moteur (dont la
    // banque de temps) et on les décale du temps passé masqué au retour.
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      if (hostHiddenAt === 0) hostHiddenAt = now;
      return;
    }
    if (hostHiddenAt > 0) {
      const hiddenMs = now - hostHiddenAt;
      hostHiddenAt = 0;
      hostEngine.pauseTimers(hiddenMs);
    }
    const changed = hostEngine.tick(now);
    const started = maybeAutoStart(now);
    // Lot 21 — heartbeat de registre : les deux côtés convergent même si un message d'état s'est perdu.
    const heartbeat = now - lastStateBroadcastAt >= 1000;
    if (changed || started || heartbeat) {
      hostSession?.broadcastState();
      syncHostState();
      lastStateBroadcastAt = now;
    }
  }

  function attachHostLink(link: DataLink): void {
    if (!hostSession) {
      link.close();
      return;
    }
    hostSession.attach(link);
  }

  const LINK_OPEN_TIMEOUT_MS = 20000;
  const MANUAL_GUEST_TIMEOUT_MS = 180000;

  /** Attend l'ouverture réelle du canal WebRTC (ou échoue avec un message clair). */
  function waitLinkOpen(link: DataLink, timeoutMs = LINK_OPEN_TIMEOUT_MS): Promise<void> {
    return new Promise((resolve, reject) => {
      if (link.open) {
        resolve();
        return;
      }
      let settled = false;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          link.close();
        } catch {
          // rien
        }
        reject(new Error('Le canal WebRTC ne s’est pas ouvert à temps (réseau trop restrictif ?). Réessaie ou essaie un autre réseau.'));
      }, timeoutMs);
      const prevOpen = link.onOpen;
      link.onOpen = () => {
        prevOpen?.();
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve();
      };
      const prevClose = link.onClose;
      link.onClose = () => {
        prevClose?.();
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(new Error('Le canal WebRTC s’est fermé avant son ouverture.'));
      };
    });
  }

  async function startManualHostFallback(): Promise<{ ok: boolean; error?: string }> {
    if (!hostEngine || get().mode !== 'host') return { ok: false, error: 'Aucune salle à héberger.' };
    try {
      hostManual?.close();
      hostManual = null;
      const handle = await createManualHost();
      if (!hostEngine || get().mode !== 'host') {
        handle.close();
        return { ok: false, error: 'Salon fermé.' };
      }
      hostManual = handle;
      set({
        transportMode: 'manual',
        manual: { active: true, role: 'host', phase: 'offer-ready', localCode: handle.offerCode, remoteCode: '', error: null },
      });
      return { ok: true };
    } catch (err) {
      const error = errorText(err, 'Impossible de créer le code d’invitation long.');
      set({ transportMode: 'manual', manual: { active: true, role: 'host', phase: 'idle', localCode: '', remoteCode: '', error }, p2pError: error });
      return { ok: false, error };
    }
  }

  function ensureGuestSession(): GuestSession {
    if (guestSession) return guestSession;
    const session = new GuestSession({
      me: get().me,
      watch: get().watching,
      onState: (state) => {
        clearGuestWelcomeTimer();
        // Lot 20 — toute réponse de l'hôte (dont table:sync) vaut resynchronisation réussie.
        clearResyncTimer();
        lastHostStateAt = Date.now();
        const prev = get().table;
        // Lot 22 — l'état reçu remplace d'un coup l'ancien (main, tapis, pot, tour) : fin du rattrapage.
        saveLastTableSnapshot(state);
        set((s) => ({
          table: state,
          game: state.game,
          hostId: state.hostId ?? null,
          p2pStatus: 'connected',
          p2pError: null,
          resync: 'idle',
          linkLost: false,
          catchUp: false,
          tableChat: prev && prev.id !== state.id ? [] : s.tableChat,
          manual: { ...s.manual, active: false, phase: 'done' },
        }));
        // Lot 24 — statistiques d'entraînement cumulées sur l'appareil (hôte et invité).
        useTrainingStats.getState().observe(state);
      },
      onHostLeft: (reason) => {
        clearGuestWelcomeTimer();
        try {
          guestTransport?.close();
        } catch {
          // rien
        }
        guestTransport = null;
        clearResyncTimer();
        set({
          hostLeft: true,
          hostLeftReason: reason,
          p2pStatus: 'host-left',
          resync: 'idle',
          linkLost: true,
          catchUp: false,
          manual: { ...get().manual, active: false },
        });
      },
      onConnectFailed: (error) => {
        clearGuestWelcomeTimer();
        try {
          guestTransport?.close();
        } catch {
          // rien
        }
        guestTransport = null;
        if (get().mode === 'guest' && (!get().table || get().catchUp)) {
          set({
            p2pError: error,
            p2pStatus: get().table ? 'error' : 'idle',
            signaling: get().transportMode === 'manual' ? 'manual' : 'failed',
            manual: { active: true, role: 'guest', phase: get().manual.phase === 'answer-ready' ? 'answer-ready' : 'idle', localCode: get().manual.localCode, remoteCode: get().manual.remoteCode, error },
          });
        }
      },
      onChat: pushChat,
      onNotice: (text) => set({ notice: { text, at: ++noticeSeq, tone: 'error' } }),
    });
    guestSession = session;
    return session;
  }

  function startGuestLink(link: DataLink): void {
    const session = ensureGuestSession();
    session.attach(link);
    clearGuestWelcomeTimer();
    guestWelcomeTimer = window.setTimeout(() => {
      if (get().mode !== 'guest' || (get().table && !get().catchUp)) return;
      try {
        link.close();
      } catch {
        // rien
      }
      set({
        p2pError: 'L’hôte a ouvert la connexion mais n’a pas répondu. Vérifie que son lobby est bien ouvert, puis appuie sur Réessayer ou utilise le code d’invitation long ci-dessous.',
        p2pStatus: get().table ? 'error' : 'idle',
        signaling: 'failed',
        connectAttempt: 0,
        catchUp: false,
        linkLost: !!get().table,
        resync: get().table ? 'failed' : 'idle',
        manual: { active: true, role: 'guest', phase: 'idle', localCode: '', remoteCode: '', error: null },
      });
    }, 12000);
  }

  /** Lot 24 — connexion invitée commune : joueur normal ou spectateur (?watch=CODE). */
  async function beginGuest(raw: string, watch: boolean): Promise<{ ok: boolean; error?: string }> {
    const code = normalizeRoomCode(raw);
    if (!isValidRoomCode(code)) return { ok: false, error: 'Code de salle invalide : 6 caractères (sans I, O, 0 ni 1).' };
    resetSessions();
    if (!get().initialized) get().init();
    const me = get().me;
    guestSession = null;
    // Lot 22 — après un rechargement (reconnexion), on réaffiche la dernière table connue
    // en mode « Rattrapage en cours » jusqu'à ce que l'hôte renvoie son état complet.
    // Un spectateur ne reprend jamais de siège : pas de snapshot de joueur.
    const snap = watch ? null : loadLastTableSnapshot(code);
    set({
      ...resetTransient(),
      me,
      mode: 'guest',
      watching: watch,
      roomCode: code,
      table: snap,
      catchUp: !!snap,
      linkLost: !!snap,
      resync: snap ? 'syncing' : 'idle',
      p2pStatus: 'connecting',
      connectAttempt: 0,
      connectAttempts: 3,
      signaling: 'peerjs',
      transportMode: 'peerjs',
      manual: { active: false, role: 'guest', phase: 'idle', localCode: '', remoteCode: '', error: null },
    });
    const transport = connectPeerGuest(code, {
      attempts: 3,
      attemptTimeoutMs: 14000,
      retryDelayMs: 1500,
      onAttempt: (attempt, total) => {
        if (get().mode !== 'guest' || get().table) return;
        set({ p2pStatus: 'connecting', p2pError: null, connectAttempt: attempt, connectAttempts: total });
      },
      onLink: (link) => {
        if (guestTransport !== transport) {
          link.close();
          return;
        }
        startGuestLink(link);
      },
      onFatal: (error) => {
        if (guestTransport !== transport) return;
        failGuestShortCode(error);
      },
    });
    guestTransport = transport;
    return { ok: true };
  }

  function failGuestShortCode(error: string): void {
    if (get().mode !== 'guest' || (get().table && !get().catchUp)) return;
    clearGuestWelcomeTimer();
    try {
      guestTransport?.close();
    } catch {
      // rien
    }
    guestTransport = null;
    const roomMissing = /introuvable|Aucune salle trouvée/i.test(error);
    set({
      p2pError: roomMissing
        ? 'Salle introuvable, vérifie le code (ou l’hôte a fermé la salle).'
        : `${error} Vérifie que l’hôte a bien son lobby ouvert, puis appuie sur Réessayer (ou utilise le code long ci-dessous).`,
      p2pStatus: get().table ? 'error' : 'idle',
      catchUp: false,
      linkLost: !!get().table,
      resync: get().table ? 'failed' : 'idle',
      signaling: 'failed',
      connectAttempt: 0,
      // Code inconnu / salle fermée : message clair, sans repli manuel inutile.
      manual: { active: !roomMissing, role: 'guest', phase: 'idle', localCode: '', remoteCode: '', error: null },
    });
  }

  return {
    initialized: false,
    me: { id: 'local', name: 'Joueur', avatar: DEFAULT_AVATAR },
    mode: 'idle',
    game: null,
    roomCode: '',
    p2pStatus: 'idle',
    p2pError: null,
    transportMode: null,
    signaling: 'idle',
    manual: { ...emptyManual },
    table: null,
    hostId: null,
    hostLeft: false,
    hostLeftReason: '',
    tableChat: [],
    resync: 'idle',
    linkLost: false,
    catchUp: false,
    watching: false,
    notice: null,
    connectAttempt: 0,
    connectAttempts: 3,
    fillBots: true,
    tableOptions: loadTableOptions(),
    autoStart: false,
    status: 'solo',
    configured: false,
    serverUrl: '',
    profile: null,
    authError: null,
    lobby: emptyLobby,
    presence: [],
    room: 'hall',
    slots: null,
    lastSlotWin: null,

    init: () => {
      if (get().initialized) return;
      set({ initialized: true, me: loadIdentity() });
      // Lot 19 — si l’hôte recharge ou ferme sa page, prévenir les invités tout de suite.
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        const notifyHostLeft = () => {
          if (!hostSession) return;
          try {
            hostSession.closeAll('L’hôte a quitté la table.');
          } catch {
            // rien
          }
        };
        window.addEventListener('pagehide', notifyHostLeft);
        window.addEventListener('beforeunload', notifyHostLeft);
        // Lot 20 — au retour sur l'onglet (visibilité ou focus), l'invité redemande l'état à l'hôte.
        const resyncOnReturn = () => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
          const s = get();
          if (s.mode === 'guest' && s.table && !s.hostLeft) s.resyncTable();
        };
        window.addEventListener('focus', resyncOnReturn);
        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') resyncOnReturn();
          });
        }
        // Lot 21 — chien de garde : un lien WebRTC mort sans événement close est détecté par silence.
        window.setInterval(checkGuestLink, 1000);
      }
    },

    setIdentity: (name, avatar) => {
      const prev = get().me;
      const cleanName = sanitizePlayerName(name, prev.name);
      const cleanAvatar = sanitizeAvatar(avatar);
      const me = { ...prev, name: cleanName, avatar: cleanAvatar };
      storageSet(IDENTITY_KEY, JSON.stringify({ name: me.name, avatar: me.avatar }));
      guestSession?.updateIdentity(me);
      set({ me });
    },

    setFillBots: (value) => set({ fillBots: !!value }),

    setTableOptions: (patch) => {
      const next = sanitizeTableOptions({ ...get().tableOptions, ...patch });
      saveTableOptions(next);
      set({ tableOptions: next });
    },

    hostGame: async (game, opts) => {
      resetSessions();
      clearLastTableSnapshot();
      if (!get().initialized) get().init();
      const me = get().me;
      const code = generateRoomCode();
      const options = get().tableOptions;
      const blinds = blindsFor(options.blinds);
      try {
        hostEngine = new HostEngine({
          roomCode: code,
          game,
          host: me,
          startingStack: options.startingStack,
          smallBlind: blinds.smallBlind,
          bigBlind: blinds.bigBlind,
          tournament: options.tournament,
          tournamentSpeed: options.tournamentSpeed,
          tableName: options.tableName,
          cardBack: options.cardBack,
          felt: options.felt,
          soundVolume: options.soundVolume,
          straddle: options.straddle,
          rouletteTimer: options.rouletteTimer,
          announceBets: options.announceBets,
        });
      } catch (err) {
        return { ok: false, error: errorText(err, 'Impossible de créer la salle.') };
      }
      hostSession = new HostSession({
        engine: hostEngine,
        onStateChange: () => syncHostState(),
        onChat: pushChat,
        onError: (text) => get().pushNotice(text, 'error'),
      });
      set({
        ...resetTransient(),
        me,
        mode: 'host',
        game,
        autoStart: !!opts?.autoStart,
        roomCode: code,
        p2pStatus: 'starting',
        signaling: 'peerjs',
        transportMode: 'peerjs',
        table: hostEngine.stateFor(me.id),
        hostId: hostEngine.hostId,
      });
      hostHiddenAt = 0;
      hostTicker = window.setInterval(hostTick, 250);
      const engineAtStart = hostEngine;
      hostTransport = startPeerHost(code, {
        onLink: (link) => {
          if (hostEngine === engineAtStart) attachHostLink(link);
          else link.close();
        },
        onReady: () => {
          if (hostEngine !== engineAtStart) return;
          if (get().p2pStatus === 'starting') set({ p2pStatus: 'waiting' });
        },
        onFatal: (error) => {
          if (hostEngine !== engineAtStart) return;
          hostTransport = null;
          const cur = get();
          // Le repli long (ou un invité déjà connecté manuellement) ne doit jamais être
          // écrasé par un échec tardif du code court PeerJS.
          if (cur.transportMode === 'manual' || cur.manual.active || cur.manual.phase === 'done' || cur.manual.localCode) {
            if (cur.manual.phase !== 'done') {
              set({ p2pError: `${error} Passe par le code d’invitation long ci-dessous.`, signaling: 'failed', p2pStatus: 'waiting' });
            }
            return;
          }
          set({ p2pError: `${error} Passe par le code d’invitation long ci-dessous.`, signaling: 'failed', p2pStatus: 'waiting' });
          void startManualHostFallback();
        },
      });
      return { ok: true };
    },

    joinByCode: (raw) => beginGuest(raw, false),

    watchByCode: (raw) => beginGuest(raw, true),

    useManualHost: async () => {
      if (get().mode !== 'host' || !hostEngine) return { ok: false, error: 'Crée d’abord une salle en tant qu’hôte.' };
      set({ transportMode: 'manual', signaling: 'failed', p2pError: null });
      try {
        hostTransport?.close();
      } catch {
        // rien
      }
      hostTransport = null;
      return startManualHostFallback();
    },

    acceptManualAnswer: async (raw) => {
      if (get().mode !== 'host' || !hostEngine) return { ok: false, error: 'Aucune salle hébergée.' };
      const pending = hostManual;
      if (!pending) return { ok: false, error: 'Génère d’abord un code d’invitation long.' };
      let link: DataLink;
      try {
        link = await pending.acceptAnswer(raw);
        hostManual = null;
      } catch (err) {
        // Réponse invalide : l'offre reste valable, on peut réessayer avec la bonne réponse.
        const error = errorText(err, 'Réponse invalide.');
        set((s) => ({ manual: { ...s.manual, error } }));
        return { ok: false, error };
      }
      // L'offre est consommée : on masque l'ancien code et on attend l'ouverture réelle du canal.
      set((s) => ({ manual: { ...s.manual, phase: 'connecting', localCode: '', remoteCode: raw, error: null } }));
      attachHostLink(link);
      try {
        await waitLinkOpen(link);
      } catch (err) {
        const error = errorText(err, 'Le canal WebRTC ne s’est pas ouvert.');
        set((s) => ({
          p2pStatus: 'waiting',
          p2pError: error,
          manual: { ...s.manual, phase: 'idle', localCode: '', remoteCode: '', error },
        }));
        return { ok: false, error };
      }
      if (get().mode !== 'host' || !hostEngine) {
        try {
          link.close();
        } catch {
          // rien
        }
        return { ok: false, error: 'Salon fermé.' };
      }
      set((s) => ({
        manual: { ...s.manual, phase: 'done', localCode: '', remoteCode: '', error: null },
        transportMode: 'manual',
        signaling: 'manual',
        p2pStatus: 'waiting',
      }));
      return { ok: true };
    },

    submitManualOffer: async (raw) => {
      // Repli direct depuis l'écran d'accueil ou abandon d'une tentative de code court :
      // on repart d'une session invitée propre.
      resetSessions();
      if (!get().initialized) get().init();
      guestSession = null;
      set({
        ...resetTransient(),
        me: get().me,
        mode: 'guest',
        p2pStatus: 'idle',
        signaling: 'manual',
        manual: { active: true, role: 'guest', phase: 'idle', localCode: '', remoteCode: '', error: null },
      });
      try {
        set({
          p2pStatus: 'connecting',
          transportMode: 'manual',
          signaling: 'manual',
          p2pError: null,
          manual: { active: true, role: 'guest', phase: 'connecting', localCode: '', remoteCode: raw, error: null },
        });
        const handle = await joinManualOffer(raw);
        if (get().mode !== 'guest') {
          handle.close();
          return { ok: false, error: 'Session fermée.' };
        }
        manualGuest = handle;
        set((s) => ({ manual: { ...s.manual, phase: 'answer-ready', localCode: handle.answerCode, error: null } }));
        const linkPromise = new Promise<DataLink>((resolve, reject) => {
          const timer = window.setTimeout(() => {
            reject(new Error('L’hôte n’a pas validé la réponse dans le délai imparti (3 minutes). Vérifie avec lui, puis réessaie ou utilise le code court.'));
          }, MANUAL_GUEST_TIMEOUT_MS);
          handle.link.then(
            (link) => {
              window.clearTimeout(timer);
              resolve(link);
            },
            (err: unknown) => {
              window.clearTimeout(timer);
              reject(err);
            },
          );
        });
        void linkPromise
          .then((link) => {
            if (manualGuest !== handle || get().mode !== 'guest') {
              link.close();
              return;
            }
            startGuestLink(link);
          })
          .catch((err: unknown) => {
            if (manualGuest !== handle) return;
            try {
              handle.close();
            } catch {
              // rien
            }
            manualGuest = null;
            const error = errorText(err, 'Connexion manuelle impossible.');
            set((s) => ({
              p2pStatus: 'idle',
              transportMode: 'manual',
              signaling: 'manual',
              p2pError: error,
              manual: { ...s.manual, phase: 'idle', localCode: '', remoteCode: '', error },
            }));
          });
        return { ok: true };
      } catch (err) {
        const error = errorText(err, 'Code d’invitation long invalide.');
        set((s) => ({ p2pStatus: 'idle', manual: { ...s.manual, phase: 'idle', localCode: '', error } }));
        return { ok: false, error };
      }
    },

    startTable: async () => {
      if (get().mode !== 'host' || !hostEngine) return { ok: false, error: 'Seul l’hôte peut lancer la partie.' };
      const opt = get().tableOptions;
      const blinds = blindsFor(opt.blinds);
      const res = hostEngine.start(get().me.id, {
        fillBots: true,
        maxBots: opt.bots,
        startingStack: opt.startingStack,
        smallBlind: blinds.smallBlind,
        bigBlind: blinds.bigBlind,
        tournament: opt.tournament,
        tournamentSpeed: opt.tournamentSpeed,
        tableName: opt.tableName,
        cardBack: opt.cardBack,
        felt: opt.felt,
        soundVolume: opt.soundVolume,
        straddle: opt.straddle,
        rouletteTimer: opt.rouletteTimer,
        announceBets: opt.announceBets,
      });
      if (res.ok) {
        hostSession?.broadcastState();
        syncHostState();
      }
      return res;
    },

    action: async (action, payload = {}) => {
      const s = get();
      if (s.mode === 'host' && hostEngine) {
        const res = hostEngine.handleIntent(s.me.id, action, payload);
        if (res.ok) {
          hostSession?.broadcastState();
          syncHostState();
        }
        return res;
      }
      if (s.mode === 'guest' && guestSession) {
        const res = guestSession.sendAction(action, payload);
        if (!res.ok) get().pushNotice(res.error ?? 'Connexion à l’hôte indisponible.', 'error');
        return res;
      }
      return { ok: false, error: 'Aucune table active.' };
    },

    resyncTable: () => {
      const s = get();
      if (s.mode !== 'guest' || !s.table) return;
      clearResyncTimer();
      set({ resync: 'syncing' });
      const res = guestSession?.sendAction('table:sync') ?? { ok: false };
      if (!res.ok) {
        set({ resync: 'failed' });
        return;
      }
      resyncTimer = window.setTimeout(() => {
        resyncTimer = null;
        if (get().mode === 'guest' && get().resync === 'syncing') set({ resync: 'failed' });
      }, 3500);
    },

    reconnectGuest: async () => {
      const s = get();
      if (s.mode !== 'guest' || !s.roomCode) return { ok: false, error: 'Aucune salle à rejoindre.' };
      // Lot 21 — on garde la table affichée pendant la reconnexion : joinByCode remettrait
      // table à null et l'écran retomberait sur le hall sans interface de reconnexion.
      clearGuestWelcomeTimer();
      clearResyncTimer();
      lastHostStateAt = 0;
      const oldSession = guestSession;
      guestSession = null;
      try {
        oldSession?.leave();
      } catch {
        // rien
      }
      try {
        guestTransport?.close();
      } catch {
        // rien
      }
      guestTransport = null;
      set({
        p2pStatus: 'connecting',
        p2pError: null,
        linkLost: true,
        catchUp: true,
        resync: 'idle',
        connectAttempt: 0,
        connectAttempts: 3,
      });
      const code = s.roomCode;
      const transport = connectPeerGuest(code, {
        attempts: 3,
        attemptTimeoutMs: 14000,
        retryDelayMs: 1500,
        onAttempt: (attempt, total) => {
          if (guestTransport !== transport || (get().table && !get().catchUp)) return;
          set({ p2pStatus: 'connecting', p2pError: null, linkLost: true, catchUp: true, connectAttempt: attempt, connectAttempts: total });
        },
        onLink: (link) => {
          if (guestTransport !== transport) {
            link.close();
            return;
          }
          startGuestLink(link);
        },
        onFatal: (error) => {
          if (guestTransport !== transport) return;
          guestTransport = null;
          set({ p2pStatus: 'error', p2pError: error, linkLost: true, catchUp: false, resync: 'failed' });
          get().pushNotice(`${error} Reconnexion impossible.`, 'error');
        },
      });
      guestTransport = transport;
      return { ok: true };
    },

    sendTableChat: (payload) => {
      const s = get();
      const text = sanitizeChatText(payload.text ?? payload.quick ?? payload.emote ?? '');
      if (!text) return;
      // Lot 21 — émotes coupées par l'hôte : on n'envoie rien.
      if (payload.emote && hostEngine && !hostEngine.acceptsEmotes()) return;
      if (s.mode === 'host' && hostSession) {
        const pub = hostEngine?.player(s.me.id);
        const message: ChatMessage = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          from: { id: pub?.id ?? s.me.id, pseudo: pub?.name ?? s.me.name, avatar: pub?.avatar ?? s.me.avatar },
          text,
          kind: payload.emote ? 'emote' : 'text',
          at: Date.now(),
        };
        pushChat(message);
        hostSession.broadcastChat(message);
      } else if (s.mode === 'guest' && guestSession) {
        guestSession.sendChat(text, payload.emote ? 'emote' : 'text');
      }
    },

    leaveTable: () => {
      resetSessions();
      clearLastTableSnapshot();
      set({ ...resetTransient() });
    },

    clearHostLeft: () => {
      resetSessions();
      clearLastTableSnapshot();
      set({ ...resetTransient() });
    },

    clearNotice: () => set({ notice: null }),
    pushNotice: (text, tone = 'info') => set({ notice: { text, at: ++noticeSeq, tone } }),

    // ---------------------------------------------------------- Stubs historiques
    register: async () => ({ ok: false, error: 'Pas de compte : le multi entre amis ne demande ni inscription ni mot de passe.' }),
    login: async () => ({ ok: false, error: 'Pas de compte : le multi entre amis ne demande ni inscription ni mot de passe.' }),
    setServerUrl: () => ({ ok: false, error: 'Aucun serveur : le multi est pair à pair entre navigateurs.' }),
    logout: () => {
      resetSessions();
      set({ ...resetTransient() });
    },
    linkSolo: async () => ({ ok: false, error: 'Les jetons d’entraînement sont séparés du solde solo.' }),
    syncPresence: () => {},
    sendRoomChat: () => {},
    quickMatch: async () => ({ ok: false, error: 'Pas de partie rapide sans serveur : crée ou rejoins une salle entre amis.' }),
    spin: async () => ({ ok: false, error: 'Les machines à sous en ligne serveur sont désactivées.' }),
    emitAck: async <T,>() => ({ ok: false, error: 'Serveur multijoueur désactivé (multi pair à pair local).' }) as unknown as T,
    leaderboard: async () => ({ ok: false, rows: [], error: 'Classement en ligne serveur désactivé.' }),
  };
});

