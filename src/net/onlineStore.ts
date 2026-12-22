import { create } from 'zustand';
import { io, type Socket } from 'socket.io-client';
import { isOnlineRoom, normalizeServerUrl, SERVER_URL_STORAGE_KEY, serverUrlFromEnv, type OnlineStatus } from './onlineLogic';
import { useWallet } from '../economy/walletStore';
import { useProfile } from '../progression/profileStore';
import { audio } from '../audio';
import { emitVfx } from '../vfx/vfxStore';
import type { Equipped } from '../progression/catalog';

export interface OnlineProfile {
  id: string;
  pseudo: string;
  avatar: string;
  level: number;
  balance: number;
  xp?: number;
  serverXp?: number;
  title?: string;
  titleId?: string;
  frame?: string;
  color?: string;
  badges?: number;
  achievements?: string[];
  history?: Array<{ at: number; game: string; label?: string; bet: number; win: number; net: number; detail?: string }>;
  victory?: string;
  table?: string;
  counters?: import('../progression/profileStore').ServerCountersLike;
  stats?: import('../progression/profileStore').ServerStatsLike;
  /** false au premier login tant que le joueur n'a pas relié (ou écarté) son solde solo. */
  soloLinked?: boolean;
  /** Miroir du profil solo conservé par le serveur (XP, inventaire, succès) pour le retrouver partout. */
  mirror?: { xp?: number; inventory?: string[]; achievements?: string[] };
  /** true dès que le compte possède un instantané miroir (l'équipement serveur fait alors foi). */
  mirrorSynced?: boolean;
  inventory?: string[];
  equipped?: Equipped;
}

interface ProgUpdate extends OnlineProfile {
  inventory?: string[];
  equipped?: Equipped;
}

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

export interface Card {
  r: string;
  s: string;
}

export interface Payout {
  staked?: number;
  returned?: number;
  net?: number;
  lines?: Array<Record<string, unknown>>;
  pending?: unknown;
}

export interface RouletteRound {
  roundId?: number;
  bets?: Record<string, Array<{ type: string; numbers: number[]; amount: number }>>;
  result?: { number: number; color: string; payouts: Record<string, Payout>; totalStaked: number; totalReturned: number } | null;
}

export interface BaccaratRound {
  bets?: Record<string, { player: number; banker: number; tie: number }>;
  result?: { player: Card[]; banker: Card[]; playerTotal: number; bankerTotal: number; outcome: string; natural: boolean; payouts: Record<string, Payout> } | null;
}

export interface CrapsRound {
  bets?: Record<string, { pass: number; dontPass: number }>;
  result?: { dice: [number, number]; total: number; events: string[]; payouts: Record<string, Payout>; crapsPhase: string; point: number | null } | null;
  crapsPhase?: string;
  point?: number | null;
  lastRoll?: { dice: [number, number]; total: number } | null;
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
}

export interface PokerState {
  handNo: number;
  button: number;
  phase?: string;
  actor?: number | null;
  community?: Card[];
  pot?: number;
  currentBet?: number;
  minRaise?: number;
  seats?: PokerSeatState[];
  lastResult?: {
    winners: string[];
    pot: number;
    payouts: Record<string, number>;
    type: string;
    revealed: Array<{ id: string; hole: Card[]; hand: string }>;
    board: Card[];
  } | null;
}

export interface TableState {
  id: string;
  game: 'roulette' | 'blackjack' | 'baccarat' | 'craps' | 'poker';
  name: string;
  isPrivate: boolean;
  /** Code de salle à 6 caractères (visible des joueurs assis uniquement). */
  code?: string | null;
  /** Identifiant du joueur hôte (salles par code). */
  hostId?: string | null;
  /** true = la partie attend le lancement par l'hôte. */
  waitForHost?: boolean;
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
  round?: RouletteRound | BaccaratRound | CrapsRound | null;
  blackjack?: { actor: string | null; dealer: Card[]; hands: Record<string, BjHand>; phase: string };
  poker?: PokerState | null;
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

export interface OnlineState {
  initialized: boolean;
  configured: boolean;
  /** Adresse du serveur multijoueur (build ou saisie à l'exécution). */
  serverUrl: string;
  status: OnlineStatus;
  token: string | null;
  profile: OnlineProfile | null;
  authError: string | null;
  room: string;
  lobby: LobbyState;
  presence: PresencePlayer[];
  roomChat: ChatMessage[];
  tableChat: ChatMessage[];
  table: TableState | null;
  tableId: string | null;
  tableReceivedAt: number;
  slots: { jackpots: Record<string, number>; machines: string[]; minBet: number; maxBet: number } | null;
  notice: Notice | null;
  lastSlotWin: { player: { pseudo: string; avatar: string }; machineId: string; win: number; jackpot: boolean; reels: string[] } | null;

  init: () => void;
  /** Crée un compte (pseudo + mot de passe + avatar) et se connecte. */
  register: (pseudo: string, password: string, avatar: string) => Promise<{ ok: boolean; error?: string }>;
  /** Se connecte depuis n'importe quel appareil avec pseudo + mot de passe. */
  login: (pseudo: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  /** Configure l'adresse du serveur multijoueur sans reconstruire le site. */
  setServerUrl: (raw: string) => { ok: boolean; error?: string };
  logout: () => void;
  syncPresence: (zone: string | null, x: number, z: number, yaw: number) => void;
  sendRoomChat: (payload: { text?: string; quick?: string; emote?: string }) => void;
  sendTableChat: (payload: { text?: string; quick?: string; emote?: string }) => void;
  createTable: (opts: { game: string; name?: string; isPrivate?: boolean; waitForHost?: boolean; minBet?: number; maxBet?: number; mode?: string; bots?: number }) => Promise<{ ok: boolean; error?: string; tableId?: string; code?: string | null; phase?: string }>;
  joinTable: (opts: { tableId?: string; code?: string }) => Promise<{ ok: boolean; error?: string; tableId?: string }>;
  quickMatch: (game: string, mode?: string) => Promise<{ ok: boolean; error?: string; tableId?: string }>;
  /** L'hôte lance la partie (les places libres sont complétées par des bots). */
  startTable: () => Promise<{ ok: boolean; error?: string; bots?: number }>;
  /** Première liaison du solde solo au compte (une seule fois) ; false = garder le solde du compte. */
  linkSolo: (useLocalBalance: boolean) => Promise<{ ok: boolean; error?: string }>;
  leaveTable: () => void;
  action: (action: string, payload?: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  spin: (machineId: string, bet: number) => Promise<{ ok: boolean; error?: string; win?: number; reels?: string[]; jackpot?: boolean }>;
  clearNotice: () => void;
  pushNotice: (text: string, tone?: Notice['tone']) => void;
  /** Requête serveur avec acquittement (progression, boutique, classements). */
  emitAck: <T = { ok: boolean; error?: string }>(event: string, payload?: unknown) => Promise<T>;
  /** Classement serveur (joueurs réels). */
  leaderboard: (kind: string, game: string | null) => Promise<{ ok: boolean; rows: Array<{ id: string; name: string; avatar: string; title?: string; level: number; value: number }>; error?: string }>;
}

const STORAGE_KEY = 'royale_online_session_v1';
const MAX_CHAT = 60;
const ENV_SERVER_URL = serverUrlFromEnv(import.meta.env.VITE_SERVER_URL);

interface PendingAuth {
  mode: 'register' | 'login';
  pseudo: string;
  password: string;
  avatar?: string;
}

let socket: Socket | null = null;
let lastPresenceSent = 0;
let pendingAuth: PendingAuth | null = null;
let noticeSeq = 0;
// Synchronisation du profil (miroir) : hydraté depuis le serveur avant tout écho, jamais écrasé par un appareil neuf.
let mirrorReady = false;
let lastEquippedSig = '';
let lastMirrorSig = '';
let applyingServer = false;
let pushLocalMirror: () => void = () => {};

function resetMirrorState(): void {
  mirrorReady = false;
  lastEquippedSig = '';
  lastMirrorSig = '';
}

function loadServerUrl(): string {
  try {
    if (typeof localStorage === 'undefined') return '';
    return normalizeServerUrl(localStorage.getItem(SERVER_URL_STORAGE_KEY) ?? '');
  } catch {
    return '';
  }
}
function saveServerUrl(url: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (url) localStorage.setItem(SERVER_URL_STORAGE_KEY, url);
    else localStorage.removeItem(SERVER_URL_STORAGE_KEY);
  } catch {
    // stockage indisponible : l'adresse reste en mémoire
  }
}

/** Miroir de la progression serveur dans le profil local (XP en ligne, succès, historique). */
function mergeServerProg(profile: Partial<OnlineProfile>): void {
  if (!profile) return;
  const prof = useProfile.getState();
  if (Array.isArray(profile.achievements) || Array.isArray(profile.history) || typeof profile.serverXp === 'number') {
    prof.applyServerProgress({ xp: profile.serverXp ?? 0, achievements: profile.achievements ?? [], history: profile.history, counters: profile.counters, stats: profile.stats });
  }
}

/** Reflète le pseudo et l'avatar du compte dans le profil réel local (même profil partout). */
function syncAccountIdentity(profile: Partial<OnlineProfile>): void {
  if (!profile) return;
  useProfile.getState().syncAccountIdentity({ pseudo: profile.pseudo, avatar: profile.avatar });
}

/**
 * Aligne le portefeuille local sur le solde serveur. Tant que le solde solo n'a pas été
 * relié (premier login), le portefeuille local n'est pas modifié. Ensuite le serveur fait foi :
 * aucun gain local n'est crédité automatiquement (anti-triche).
 */
function syncServerWallet(profile: Partial<OnlineProfile> | undefined): void {
  if (!profile || typeof profile.balance !== 'number' || !Number.isFinite(profile.balance)) return;
  if (profile.soloLinked === false) return;
  useWallet.getState().adoptServerBalance(profile.balance);
}

function mirrorSignature(local: { xp: number; inventory: string[]; achievements: Record<string, unknown> }, includeEquipped: boolean, equipped: Equipped): string {
  const inv = [...(local.inventory ?? [])].sort();
  const ach = Object.keys(local.achievements ?? {}).sort();
  return JSON.stringify([inv, ach, Math.round(local.xp ?? 0), includeEquipped ? equipped : null]);
}

function applyProgUpdate(data: ProgUpdate): void {
  // Premier instantané du compte : l'équipement local (solo) est conservé puis envoyé au serveur.
  // Ensuite le serveur fait foi pour l'équipement ; XP, inventaire et succès sont fusionnés sans perte.
  const firstSync = data.mirrorSynced !== true;
  applyingServer = true;
  try {
    const before = useProfile.getState().profile.achievements;
    setProfileFields(data);
    const fresh = (data.achievements ?? []).filter((id) => !before[id]);
    if (fresh.length > 0) audio.notify('achievement');
    const prof = useProfile.getState();
    if (Array.isArray(data.inventory)) {
      for (const id of data.inventory) prof.grantItem(id);
    }
    syncAccountIdentity(data);
    mergeServerProg(data);
    syncServerWallet(data);
    useProfile.getState().hydrateAccountMirror({
      xp: data.mirror?.xp,
      inventory: data.mirror?.inventory,
      achievements: data.mirror?.achievements,
      equipped: firstSync ? undefined : data.equipped,
    });
    lastEquippedSig = JSON.stringify(useProfile.getState().profile.equipped);
  } finally {
    applyingServer = false;
  }
  if (!mirrorReady) {
    mirrorReady = true;
    pushMirror(true, firstSync);
  }
}

/** Envoie le miroir local au serveur (fusion additive côté serveur). */
function pushMirror(initial: boolean, firstSync: boolean): void {
  if (!socket || !socket.connected || useOnlineStore.getState().status !== 'online') return;
  const local = useProfile.getState().profile;
  const eqSig = JSON.stringify(local.equipped);
  const equipChanged = initial ? firstSync : eqSig !== lastEquippedSig;
  const payload: Record<string, unknown> = {
    inventory: local.inventory,
    achievements: Object.keys(local.achievements),
    xp: local.xp,
  };
  if (equipChanged) {
    payload.equipped = local.equipped;
    if (!firstSync) payload.equipChange = true;
  }
  const sig = mirrorSignature(local, equipChanged, local.equipped);
  if (!initial && sig === lastMirrorSig) return;
  lastMirrorSig = sig;
  socket.emit('prog:mirror', payload);
  if (equipChanged) lastEquippedSig = eqSig;
}

let setProfileFields: (profile: OnlineProfile) => void = () => {};

function loadSession(): { token: string; pseudo: string; avatar: string } | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: unknown; pseudo?: unknown; avatar?: unknown };
    if (typeof parsed.token === 'string' && parsed.token.length > 10) {
      return { token: parsed.token, pseudo: String(parsed.pseudo ?? ''), avatar: String(parsed.avatar ?? 'fox') };
    }
  } catch {
    // stockage indisponible ou corrompu : mode solo
  }
  return null;
}
function saveSession(token: string, pseudo: string, avatar: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ token, pseudo, avatar }));
  } catch {
    // stockage indisponible : la session reste en mémoire
  }
}
function clearSession(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // rien
  }
}

const emptyLobby: LobbyState = { online: 0, onlineList: [], tables: [] };

export const useOnlineStore = create<OnlineState>((set, get) => {
  function chatEntry(payload: ChatMessage): ChatMessage {
    return { ...payload, id: `${payload.at}-${payload.from.id}-${Math.random().toString(36).slice(2, 8)}` };
  }

  function currentRoom(): string {
    const { room } = get();
    return isOnlineRoom(room) ? room : 'hall';
  }

  function emitAuth(): void {
    if (!socket) return;
    resetMirrorState();
    const { token } = get();
    if (token) {
      socket.emit('auth', { token, room: currentRoom() }, onAuth);
    } else if (pendingAuth) {
      socket.emit('auth', { ...pendingAuth, room: currentRoom() }, onAuth);
    } else {
      set({ status: 'solo' });
    }
  }

  function onAuth(res: { ok: boolean; error?: string; token?: string; profile?: OnlineProfile; room?: string; table?: TableState | null }): void {
    if (!res || !res.ok) {
      const hadToken = !!get().token;
      pendingAuth = null;
      if (hadToken) clearSession();
      set({ authError: res?.error ?? 'Connexion impossible.', status: 'solo', token: null });
      return;
    }
    pendingAuth = null;
    if (res.token && res.profile) saveSession(res.token, res.profile.pseudo, res.profile.avatar);
    set({
      status: 'online',
      token: res.token ?? get().token,
      profile: res.profile ?? get().profile,
      authError: null,
      room: res.room ?? get().room,
      table: res.table ?? get().table,
      tableId: res.table?.id ?? get().tableId,
    });
    if (res.profile) {
      syncAccountIdentity(res.profile);
      mergeServerProg(res.profile);
      syncServerWallet(res.profile);
      // Le miroir local est envoyé après réception de `prog:update` (hydratation serveur d'abord),
      // pour qu'un nouvel appareil n'écrase jamais le profil du compte avec ses valeurs par défaut.
    }
    if (socket) {
      socket.emit('chat:history', { room: res.room ?? get().room });
      socket.emit('slot:state');
    }
  }

  function ensureSocket(): Socket | null {
    const url = get().serverUrl;
    if (!url) return null;
    if (socket) return socket;
    const s = io(url, { transports: ['websocket', 'polling'], reconnection: true, reconnectionDelay: 1500, reconnectionDelayMax: 8000, timeout: 6000 });
    socket = s;
    s.on('connect', () => {
      if (socket !== s) return;
      set({ status: get().token || pendingAuth ? 'connecting' : get().status });
      emitAuth();
    });
    s.on('connect_error', () => {
      if (socket !== s) return;
      if (get().status !== 'online') set({ status: 'unreachable' });
    });
    s.on('disconnect', () => {
      if (socket !== s) return;
      resetMirrorState();
      if (get().token || pendingAuth) set({ status: 'connecting', presence: [] });
      else set({ status: 'solo' });
    });
    s.on('lobby', (lobby: LobbyState) => set({ lobby }));
    socket.on('profile', (profile: OnlineProfile) => {
      set({ profile });
      syncAccountIdentity(profile);
      mergeServerProg(profile);
      syncServerWallet(profile);
    });
    socket.on('prog:update', (data: ProgUpdate) => applyProgUpdate(data));
    socket.on('room:presence', (payload: { room: string; players: PresencePlayer[] }) => {
      if (payload.room === get().room) set({ presence: payload.players });
    });
    socket.on('room:chat', (msg: ChatMessage) => {
      set((s) => ({ roomChat: [...s.roomChat, chatEntry(msg)].slice(-MAX_CHAT) }));
    });
    socket.on('room:chat:history', (payload: { room: string; messages: ChatMessage[] }) => {
      if (payload.room === get().room) set({ roomChat: payload.messages.map(chatEntry).slice(-MAX_CHAT) });
    });
    socket.on('table:state', (payload: { table: TableState }) => {
      const prevId = get().tableId;
      set({ table: payload.table, tableId: payload.table.id, tableReceivedAt: Date.now(), ...(prevId !== payload.table.id ? { tableChat: [] } : {}) });
    });
    socket.on('table:chat', (msg: ChatMessage) => {
      set((s) => ({ tableChat: [...s.tableChat, chatEntry(msg)].slice(-MAX_CHAT) }));
    });
    socket.on('slots:state', (state: { jackpots: Record<string, number>; machines: string[]; minBet: number; maxBet: number }) => {
      set({ slots: { jackpots: state.jackpots, machines: state.machines, minBet: state.minBet, maxBet: state.maxBet } });
    });
    socket.on('slots:win', (win: { player: { pseudo: string; avatar: string }; machineId: string; win: number; jackpot: boolean; reels: string[] }) => {
      // Son synchronisé avec le résultat diffusé par le serveur (jackpot, gros gain ou petit gain).
      if (win.jackpot) { audio.jackpot(); emitVfx('jackpot', { amount: win.win }); }
      else if (win.win >= 250) { audio.winBig(); emitVfx('bigwin', { amount: win.win }); }
      else { audio.winSmall(); emitVfx('win', { amount: win.win }); }
      set({
        lastSlotWin: win,
        notice: { text: win.jackpot ? `🎉 Jackpot ! ${win.player.pseudo} gagne ${Math.round(win.win)} RC sur ${win.machineId}` : `${win.player.pseudo} gagne ${Math.round(win.win)} RC`, at: ++noticeSeq, tone: 'win' },
      });
    });
    s.on('session:replaced', () => {
      if (socket !== s) return;
      // Le compte vient de se connecter sur un autre appareil : on ne se reconnecte pas en boucle.
      pendingAuth = null;
      resetMirrorState();
      clearSession();
      socket = null;
      s.disconnect();
      set({
        status: 'solo', token: null, profile: null, presence: [], roomChat: [], lobby: emptyLobby,
        table: null, tableId: null, tableChat: [], authError: 'Session ouverte sur un autre appareil. Reconnectez-vous ici si besoin.',
      });
    });
    socket.on('notice', (n: { text: string }) => set({ notice: { text: n.text, at: ++noticeSeq, tone: 'info' } }));
    socket.on('chat:error', (n: { error: string }) => set({ notice: { text: n.error, at: ++noticeSeq, tone: 'error' } }));
    return s;
  }

  pushLocalMirror = () => {
    if (applyingServer) return;
    if (get().status !== 'online' || !mirrorReady) return;
    pushMirror(false, false);
  };

  function beginAuth(auth: PendingAuth): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      if (!get().configured || !get().serverUrl) {
        resolve({ ok: false, error: 'Serveur multijoueur non configuré : indiquez son adresse ou jouez en solo.' });
        return;
      }
      pendingAuth = auth;
      set({ authError: null, status: 'connecting' });
      const s = ensureSocket();
      if (!s) {
        resolve({ ok: false, error: 'Serveur indisponible.' });
        return;
      }
      if (s.connected) emitAuth();
      const started = Date.now();
      const wait = () => {
        const st = get();
        if (st.authError) {
          resolve({ ok: false, error: st.authError });
          return;
        }
        if (st.status === 'online' && st.profile) {
          resolve({ ok: true });
          return;
        }
        if (Date.now() - started > 6000) {
          pendingAuth = null;
          set({ status: 'unreachable' });
          resolve({ ok: false, error: 'Serveur injoignable pour le moment. Le solo reste disponible.' });
          return;
        }
        window.setTimeout(wait, 80);
      };
      wait();
    });
  }

  setProfileFields = (profile) =>
    set((s) => {
      const prev = s.profile;
      const next = { ...(prev ?? {}), ...profile } as OnlineProfile;
      if (!profile.pseudo && prev?.pseudo) next.pseudo = prev.pseudo;
      if (!profile.id && prev?.id) next.id = prev.id;
      return { profile: next };
    });

  return {
    initialized: false,
    configured: ENV_SERVER_URL !== '',
    serverUrl: ENV_SERVER_URL,
    status: 'solo',
    token: null,
    profile: null,
    authError: null,
    room: 'hall',
    lobby: emptyLobby,
    presence: [],
    roomChat: [],
    tableChat: [],
    table: null,
    tableId: null,
    tableReceivedAt: 0,
    slots: null,
    notice: null,
    lastSlotWin: null,

    init: () => {
      if (get().initialized) return;
      const url = loadServerUrl() || ENV_SERVER_URL;
      set({ initialized: true, serverUrl: url, configured: !!url });
      if (!url) return;
      const saved = loadSession();
      if (saved) {
        set({ token: saved.token, status: 'connecting' });
        ensureSocket();
      }
    },

    setServerUrl: (raw) => {
      const url = normalizeServerUrl(raw);
      if (!url) {
        const error = 'Adresse invalide : utilisez https://… ou http://localhost:8787.';
        set({ authError: error });
        return { ok: false, error };
      }
      saveServerUrl(url);
      socket?.disconnect();
      socket = null;
      pendingAuth = null;
      resetMirrorState();
      clearSession();
      set({
        serverUrl: url, configured: true, status: 'solo', token: null, profile: null, authError: null,
        presence: [], roomChat: [], table: null, tableId: null, tableChat: [], lobby: emptyLobby, notice: null,
      });
      return { ok: true };
    },

    register: (pseudo, password, avatar) => beginAuth({ mode: 'register', pseudo, password, avatar }),
    login: (pseudo, password) => beginAuth({ mode: 'login', pseudo, password }),

    logout: () => {
      const token = get().token;
      const old = socket;
      socket = null;
      pendingAuth = null;
      resetMirrorState();
      clearSession();
      if (old) {
        if (token && old.connected) {
          // Révoque le jeton de cet appareil côté serveur, puis ferme la connexion.
          old.emit('auth:logout', { token }, () => { try { old.disconnect(); } catch { /* rien */ } });
          window.setTimeout(() => { try { old.disconnect(); } catch { /* rien */ } }, 250);
        } else {
          old.disconnect();
        }
      }
      set({ status: 'solo', token: null, profile: null, presence: [], table: null, tableId: null, tableChat: [], lobby: emptyLobby, roomChat: [] });
    },

    syncPresence: (zone, x, z, yaw) => {
      const s = get();
      if (s.status !== 'online' || !socket || !socket.connected || !isOnlineRoom(zone)) return;
      const now = performance.now();
      if (zone !== s.room) {
        set({ room: zone, presence: [], roomChat: [] });
        socket.emit('room:join', { room: zone });
        socket.emit('chat:history', { room: zone });
      }
      // 8 messages par seconde au maximum : le serveur lisse et diffuse à 10 Hz.
      if (now - lastPresenceSent < 120) return;
      lastPresenceSent = now;
      socket.emit('move', { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, yaw: Math.round(yaw * 100) / 100 });
    },

    sendRoomChat: (payload) => {
      if (!socket || get().status !== 'online') return;
      socket.emit('chat:room', payload);
    },

    sendTableChat: (payload) => {
      const { tableId, status } = get();
      if (!socket || status !== 'online' || !tableId) return;
      socket.emit('chat:table', { tableId, ...payload });
    },

    createTable: (opts) =>
      new Promise((resolve) => {
        if (!socket || get().status !== 'online') {
          resolve({ ok: false, error: 'Connectez-vous pour créer une table.' });
          return;
        }
        socket.emit('table:create', opts, (res: { ok: boolean; error?: string; tableId?: string; code?: string | null }) => {
          if (!res.ok) set({ notice: { text: res.error ?? 'Création impossible.', at: ++noticeSeq, tone: 'error' } });
          resolve(res);
        });
      }),

    joinTable: (opts) =>
      new Promise((resolve) => {
        if (!socket || get().status !== 'online') {
          resolve({ ok: false, error: 'Connectez-vous pour rejoindre une table.' });
          return;
        }
        socket.emit('table:join', opts, (res: { ok: boolean; error?: string; tableId?: string }) => {
          if (!res.ok) set({ notice: { text: res.error ?? 'Impossible de rejoindre cette table.', at: ++noticeSeq, tone: 'error' } });
          resolve(res);
        });
      }),

    quickMatch: (game, mode) =>
      new Promise((resolve) => {
        if (!socket || get().status !== 'online') {
          resolve({ ok: false, error: 'Connectez-vous pour jouer en multijoueur.' });
          return;
        }
        socket.emit('table:quick', { game, mode }, (res: { ok: boolean; error?: string; tableId?: string }) => {
          if (!res.ok) set({ notice: { text: res.error ?? 'Aucune table disponible.', at: ++noticeSeq, tone: 'error' } });
          resolve(res);
        });
      }),

    leaveTable: () => {
      const { tableId } = get();
      socket?.emit('table:leave', { tableId }, () => {
        // confirmation serveur ignorée : l'état local est déjà remis à zéro
      });
      set({ table: null, tableId: null, tableChat: [] });
    },

    startTable: () =>
      new Promise((resolve) => {
        const { tableId, status } = get();
        if (!socket || !tableId || status !== 'online') {
          resolve({ ok: false, error: 'Action impossible hors ligne.' });
          return;
        }
        socket.emit('table:start', { tableId }, (res: { ok: boolean; error?: string; bots?: number } | undefined) => {
          if (!res || !res.ok) {
            const error = res?.error ?? 'Lancement impossible.';
            set({ notice: { text: error, at: ++noticeSeq, tone: 'error' } });
            resolve({ ok: false, error });
            return;
          }
          resolve(res);
        });
      }),

    linkSolo: async (useLocalBalance) => {
      const profile = get().profile;
      if (!profile || profile.soloLinked !== false) return { ok: false, error: 'Liaison indisponible.' };
      const localBalance = useLocalBalance ? Math.max(0, Math.round(useWallet.getState().balance)) : null;
      const res = await get().emitAck<{ ok: boolean; error?: string; balance?: number }>('wallet:link-solo', { balance: localBalance });
      if (!res || !res.ok) {
        const error = res?.error ?? 'Liaison impossible.';
        set({ notice: { text: error, at: ++noticeSeq, tone: 'error' } });
        return { ok: false, error };
      }
      const balance = typeof res.balance === 'number' && Number.isFinite(res.balance) ? res.balance : profile.balance;
      const merged = { ...get().profile, ...profile, balance, soloLinked: true } as OnlineProfile;
      setProfileFields(merged);
      syncServerWallet(merged);
      set({
        notice: {
          text: useLocalBalance ? `Solde solo relié au compte : ${Math.round(balance)} RC` : `Solde du compte conservé : ${Math.round(balance)} RC`,
          at: ++noticeSeq, tone: 'win',
        },
      });
      return { ok: true };
    },

    action: (action, payload = {}) =>
      new Promise((resolve) => {
        const { tableId } = get();
        if (!socket || !tableId || get().status !== 'online') {
          resolve({ ok: false, error: 'Action impossible hors ligne.' });
          return;
        }
        socket.emit('table:action', { tableId, action, payload }, (res: { ok: boolean; error?: string }) => {
          if (res && !res.ok) set({ notice: { text: res.error ?? 'Action refusée.', at: ++noticeSeq, tone: 'error' } });
          resolve(res ?? { ok: false, error: 'Pas de réponse du serveur.' });
        });
      }),

    spin: (machineId, bet) =>
      new Promise((resolve) => {
        if (!socket || get().status !== 'online') {
          resolve({ ok: false, error: 'Connectez-vous pour jouer aux machines en ligne.' });
          return;
        }
        socket.emit('slot:spin', { machineId, bet }, (res: { ok: boolean; error?: string; spin?: { win: number; reels: string[]; jackpot: boolean }; balance?: number }) => {
          if (!res || !res.ok) {
            set({ notice: { text: res?.error ?? 'Tour refusé.', at: ++noticeSeq, tone: 'error' } });
            resolve({ ok: false, error: res?.error });
            return;
          }
          if (res.spin) {
            set({ notice: { text: res.spin.win > 0 ? `Gain : ${Math.round(res.spin.win)} RC` : 'Aucun gain cette fois.', at: ++noticeSeq, tone: res.spin.win > 0 ? 'win' : 'info' } });
          }
          resolve({ ok: true, win: res.spin?.win, reels: res.spin?.reels, jackpot: res.spin?.jackpot });
        });
      }),

    clearNotice: () => set({ notice: null }),
    pushNotice: (text, tone = 'info') => set({ notice: { text, at: ++noticeSeq, tone } }),

    emitAck: <T,>(event: string, payload: unknown = {}) =>
      new Promise<T>((resolve) => {
        if (!socket || !socket.connected || get().status !== 'online') {
          resolve({ ok: false, error: 'Connexion au serveur requise.' } as unknown as T);
          return;
        }
        let done = false;
        const timer = window.setTimeout(() => {
          if (done) return;
          done = true;
          resolve({ ok: false, error: 'Le serveur ne répond pas.' } as unknown as T);
        }, 6000);
        socket.emit(event, payload, (res: T) => {
          if (done) return;
          done = true;
          window.clearTimeout(timer);
          resolve(res ?? ({ ok: false, error: 'Pas de réponse du serveur.' } as unknown as T));
        });
      }),

    leaderboard: (kind, game) =>
      new Promise((resolve) => {
        if (!socket || !socket.connected || get().status !== 'online') {
          resolve({ ok: false, rows: [], error: 'Classement en ligne indisponible hors connexion.' });
          return;
        }
        socket.emit('leaderboard:get', { kind, game }, (res: { ok: boolean; rows?: Array<{ id: string; name: string; avatar: string; title?: string; level: number; value: number }>; error?: string }) => {
          resolve({ ok: !!res?.ok, rows: res?.rows ?? [], error: res?.error });
        });
      }),
  };
});

// Toute modification locale du profil (XP, inventaire, cosmétiques, succès) est répercutée au compte
// quand la session en ligne est hydratée : le profil reste identique sur les autres appareils.
useProfile.subscribe((state, prev) => {
  if (state.profile === prev.profile) return;
  pushLocalMirror();
});
