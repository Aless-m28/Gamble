/**
 * Phase bonus 10 — Social : logique pure (testée) pour les amis, invitations,
 * chat de salon (anti-spam, émotes, commandes), spectateurs, classements de
 * salle, replay des coups et objets méta visibles en 3D. Tout marche en solo
 * local ; le serveur (server/src/social.js) porte les mêmes règles autoritaires.
 */

// ------------------------------------------------------------------ AMIS
export type PresenceStatus = 'online' | 'room' | 'offline';
export interface Friend {
  id: string;
  name: string;
  /** Code d'ami à 6 caractères (partageable). */
  code: string;
  status: PresenceStatus;
  room?: string;
  tableId?: string | null;
  since: number;
}
export interface FriendRequest { id: string; fromId: string; fromName: string; fromCode: string; at: number; direction: 'sent' | 'received' }
export interface FriendsState { friends: Friend[]; requests: FriendRequest[]; myCode: string }

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** Code déterministe à partir du pseudo (6 caractères, sans I/O/0/1 ambigus). */
export function friendCodeFor(name: string): string {
  let h = 2166136261;
  const clean = name.trim().toLowerCase() || 'joueur';
  for (let i = 0; i < clean.length; i++) { h ^= clean.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  let out = '';
  for (let i = 0; i < 6; i++) { out += CODE_ALPHABET[h % CODE_ALPHABET.length]; h = Math.floor(h / CODE_ALPHABET.length) + 977 * (i + 1); }
  return out;
}
export function isFriendCode(code: string): boolean {
  return /^[A-HJ-NP-Z2-9]{6}$/.test(code.trim().toUpperCase());
}
export function normalizeFriendCode(code: string): string { return code.trim().toUpperCase(); }
export function presenceLabel(f: Pick<Friend, 'status' | 'room'>): string {
  if (f.status === 'room') return f.room ? `En salle : ${f.room}` : 'En salle';
  if (f.status === 'online') return 'En ligne';
  return 'Hors ligne';
}
export function presenceFromLobby(online: boolean, inRoom: boolean, _room?: string): PresenceStatus {
  if (!online) return 'offline';
  return inRoom ? 'room' : 'online';
}
export function sanitizeFriends(raw: unknown, fallbackName = 'Joueur'): FriendsState {
  const empty: FriendsState = { friends: [], requests: [], myCode: friendCodeFor(fallbackName) };
  if (!raw || typeof raw !== 'object') return empty;
  const d = raw as Record<string, unknown>;
  const str = (v: unknown, max = 24): string => (typeof v === 'string' ? v.slice(0, max) : '');
  const status = (v: unknown): PresenceStatus => (v === 'online' || v === 'room' ? v : 'offline');
  const friends: Friend[] = Array.isArray(d.friends) ? (d.friends as Record<string, unknown>[]).filter((f) => f && typeof f === 'object' && typeof f.name === 'string' && typeof f.code === 'string')
    .map((f) => ({ id: str(f.id, 40) || `f-${str(f.code, 6)}`, name: str(f.name, 16), code: normalizeFriendCode(str(f.code, 6)), status: status(f.status), room: str(f.room, 40) || undefined, tableId: typeof f.tableId === 'string' ? f.tableId.slice(0, 40) : null, since: Number(f.since) || 0 }))
    .slice(0, 80) : [];
  const requests: FriendRequest[] = Array.isArray(d.requests) ? (d.requests as Record<string, unknown>[]).filter((r) => r && typeof r === 'object' && typeof r.fromName === 'string')
    .map((r) => ({ id: str(r.id, 40) || `r-${str(r.fromCode, 6)}`, fromId: str(r.fromId, 40), fromName: str(r.fromName, 16), fromCode: normalizeFriendCode(str(r.fromCode, 6)), at: Number(r.at) || 0, direction: r.direction === 'sent' ? 'sent' as const : 'received' as const }))
    .slice(0, 80) : [];
  const myCode = isFriendCode(str(d.myCode, 6)) ? normalizeFriendCode(str(d.myCode, 6)) : friendCodeFor(fallbackName);
  return { friends, requests, myCode };
}

/** Envoie une demande d'ami (par code ou par pseudo). Refuse soi-même, doublons, déjà amis. */
export function sendFriendRequest(state: FriendsState, input: { code?: string; name?: string; myName: string }, now: number = Date.now()): { ok: boolean; error?: string; state: FriendsState; request?: FriendRequest } {
  const name = (input.name ?? '').trim().slice(0, 16);
  const code = normalizeFriendCode(input.code ?? (name ? friendCodeFor(name) : ''));
  if (!name && !isFriendCode(code)) return { ok: false, error: 'Entrez un pseudo ou un code d’ami valide (6 caractères).', state };
  const finalCode = isFriendCode(code) ? code : friendCodeFor(name);
  const finalName = name || `Joueur ${finalCode.slice(0, 2)}`;
  if (finalCode === state.myCode || finalName.toLowerCase() === input.myName.trim().toLowerCase()) return { ok: false, error: 'Vous ne pouvez pas vous ajouter vous-même.', state };
  if (state.friends.some((f) => f.code === finalCode)) return { ok: false, error: 'Cette personne est déjà votre amie.', state };
  if (state.requests.some((r) => r.fromCode === finalCode)) return { ok: false, error: 'Demande déjà envoyée à cette personne.', state };
  const request: FriendRequest = { id: `sent-${finalCode}`, fromId: state.myCode, fromName: input.myName.trim().slice(0, 16) || 'Joueur', fromCode: state.myCode, at: now, direction: 'sent' };
  // Pour que le destinataire voie la demande, on stocke aussi le destinataire dans une demande "sent" dédiée.
  const sent: FriendRequest = { ...request, id: `sent-${finalCode}`, fromName: finalName, fromCode: finalCode };
  return { ok: true, state: { ...state, requests: [...state.requests, sent] }, request };
}

/** Accepte une demande reçue (ou une demande envoyée confirmée en local) : l'ami rejoint la liste. */
export function acceptFriendRequest(state: FriendsState, requestId: string, now: number = Date.now()): { ok: boolean; error?: string; state: FriendsState } {
  const req = state.requests.find((r) => r.id === requestId);
  if (!req) return { ok: false, error: 'Demande introuvable.', state };
  const friend: Friend = { id: `f-${req.fromCode}`, name: req.fromName, code: req.fromCode, status: 'offline', tableId: null, since: now };
  return { ok: true, state: { ...state, friends: [...state.friends.filter((f) => f.code !== friend.code), friend], requests: state.requests.filter((r) => r.id !== requestId) } };
}
export function refuseFriendRequest(state: FriendsState, requestId: string): { ok: boolean; error?: string; state: FriendsState } {
  if (!state.requests.some((r) => r.id === requestId)) return { ok: false, error: 'Demande introuvable.', state };
  return { ok: true, state: { ...state, requests: state.requests.filter((r) => r.id !== requestId) } };
}
export function removeFriend(state: FriendsState, friendId: string): { ok: boolean; error?: string; state: FriendsState } {
  if (!state.friends.some((f) => f.id === friendId)) return { ok: false, error: 'Ami introuvable.', state };
  return { ok: true, state: { ...state, friends: state.friends.filter((f) => f.id !== friendId) } };
}
export function updateFriendPresence(state: FriendsState, friendId: string, patch: { status?: PresenceStatus; room?: string; tableId?: string | null }): FriendsState {
  return { ...state, friends: state.friends.map((f) => (f.id === friendId ? { ...f, ...patch } : f)) };
}
/** « Rejoindre la salle » n'est possible que si l'ami est en salle. */
export function canJoinFriendRoom(f: Friend): { ok: boolean; error?: string; room?: string } {
  if (f.status !== 'room' || !f.room) return { ok: false, error: 'Cet ami n’est pas dans une salle.' };
  return { ok: true, room: f.room };
}
/** « Inviter à une table » : crée un code de table privée et l'associe à l'invitation. */
export function tableInviteCode(hostName: string, now: number = Date.now()): string {
  const base = friendCodeFor(`${hostName}-${Math.floor(now / 60000)}`);
  return `${base.slice(0, 3)}${now.toString(36).toUpperCase().slice(-3).padStart(3, '0')}`.slice(0, 6);
}

// ------------------------------------------------------------------ INVITATIONS
export interface TableInvite {
  id: string;
  fromName: string;
  fromCode: string;
  toName: string;
  toCode: string;
  game: 'poker' | 'blackjack' | 'roulette';
  tableCode: string;
  at: number;
  status: 'pending' | 'accepted' | 'refused';
}
export function createInvite(input: { fromName: string; fromCode: string; friend: Pick<Friend, 'name' | 'code'>; game?: TableInvite['game']; code?: string }, now: number = Date.now()): TableInvite {
  return {
    id: `inv-${now.toString(36)}-${friendCodeFor(input.friend.name)}`,
    fromName: input.fromName.slice(0, 16), fromCode: normalizeFriendCode(input.fromCode),
    toName: input.friend.name, toCode: normalizeFriendCode(input.friend.code),
    game: input.game ?? 'poker', tableCode: input.code ?? tableInviteCode(input.fromName, now), at: now, status: 'pending',
  };
}
export function respondInvite(invites: TableInvite[], id: string, accept: boolean): { ok: boolean; error?: string; invites: TableInvite[]; invite?: TableInvite } {
  const inv = invites.find((i) => i.id === id);
  if (!inv) return { ok: false, error: 'Invitation introuvable.', invites };
  if (inv.status !== 'pending') return { ok: false, error: 'Invitation déjà traitée.', invites };
  const next = { ...inv, status: accept ? 'accepted' as const : 'refused' as const };
  return { ok: true, invite: next, invites: invites.map((i) => (i.id === id ? next : i)) };
}

// ------------------------------------------------------------------ CHAT : ANTI-SPAM, ÉMOTES, COMMANDES
export const SOCIAL_CHAT_MAX = 160;
export const SOCIAL_RATE_MS = 900;
export const SOCIAL_DUPLICATE_MS = 8000;
export const EMOTE_WHEEL = ['😀', '😂', '😮', '😎', '🤑', '😭', '👏', '🔥', '🍀', '🎲', '♠️', '♥️', '👑', '💎', '🤝', '🎉'];
export const QUICK_REACTIONS = ['👍', '🔥', '😂', '😮', '👏', '💯'];
export const SLASH_COMMANDS = [
  { cmd: '/amis', help: 'Ouvre la liste d’amis.' },
  { cmd: '/inviter', help: 'Invite un ami à une table privée : /inviter <pseudo|code>.' },
  { cmd: '/table', help: 'Affiche ou crée un code de table privée : /table [poker|blackjack|roulette].' },
] as const;

export interface ChatGuardState { lastAt: number; lastText: string }
export function defaultChatGuard(): ChatGuardState { return { lastAt: 0, lastText: '' }; }

/** Filtre + anti-spam (délai minimal, doublons). Mêmes règles que server/src/chat.js. */
export function moderateMessage(raw: string, guard: ChatGuardState, now: number = Date.now()): { ok: boolean; error?: string; text?: string; guard: ChatGuardState } {
  let text = '';
  for (const ch of raw) { const c = ch.charCodeAt(0); text += c < 32 || c === 127 ? ' ' : ch; }
  text = text.replace(/\s+/g, ' ').trim();
  if (!text) return { ok: false, error: 'Message vide.', guard };
  if (text.length > SOCIAL_CHAT_MAX) return { ok: false, error: `Message trop long (${SOCIAL_CHAT_MAX} caractères maximum).`, guard };
  if (/(https?:\/\/|www\.|\.com|\.fr|\.net|\.io)/i.test(text)) return { ok: false, error: 'Les liens ne sont pas autorisés.', guard };
  if (now - guard.lastAt < SOCIAL_RATE_MS) return { ok: false, error: 'Trop vite ! Laissez un instant entre deux messages.', guard };
  if (guard.lastText.toLowerCase() === text.toLowerCase() && now - guard.lastAt < SOCIAL_DUPLICATE_MS) return { ok: false, error: 'Message identique répété.', guard };
  return { ok: true, text, guard: { lastAt: now, lastText: text } };
}

export type SlashAction =
  | { kind: 'friends' }
  | { kind: 'invite'; target: string }
  | { kind: 'table'; game: TableInvite['game'] }
  | { kind: 'text'; text: string };

/** Interprète les commandes simples : /amis, /inviter <cible>, /table [jeu]. */
export function parseSlashCommand(raw: string): SlashAction {
  const text = raw.trim();
  if (!text.startsWith('/')) return { kind: 'text', text };
  const [cmd = '', ...rest] = text.split(/\s+/);
  const arg = rest.join(' ').trim();
  if (cmd.toLowerCase() === '/amis') return { kind: 'friends' };
  if (cmd.toLowerCase() === '/inviter') return { kind: 'invite', target: arg };
  if (cmd.toLowerCase() === '/table') {
    const g = arg.toLowerCase();
    return { kind: 'table', game: g === 'blackjack' || g === 'roulette' ? g : 'poker' };
  }
  return { kind: 'text', text };
}

/** Réaction rapide : renvoie un emoji flottant (position déterministe) + expérience. */
export interface FloatingReaction { id: string; emoji: string; from: string; x: number; at: number }
export function makeReaction(emoji: string, from: string, now: number = Date.now()): FloatingReaction {
  const safe = QUICK_REACTIONS.includes(emoji) || EMOTE_WHEEL.includes(emoji) ? emoji : '👍';
  return { id: `rx-${now.toString(36)}-${Math.floor(Math.random() * 999)}`, emoji: safe, from, x: 10 + Math.floor(Math.random() * 80), at: now };
}

// ------------------------------------------------------------------ SPECTATEURS
export interface Spectator { id: string; name: string; since: number }
export interface SpectatorView { tableId: string; spectators: Spectator[]; hidden: false; canLeave: true }
/** Le mode spectateur montre toutes les cartes (aucune carte cachée) et permet de quitter à tout moment. */
export function spectatorView(tableId: string, spectators: Spectator[]): SpectatorView {
  return { tableId, spectators: [...spectators], hidden: false, canLeave: true };
}
export function addSpectator(list: Spectator[], name: string, now: number = Date.now()): { ok: boolean; error?: string; spectators: Spectator[]; spectator?: Spectator } {
  const clean = name.trim().slice(0, 16);
  if (clean.length < 2) return { ok: false, error: 'Pseudo de spectateur invalide.', spectators: list };
  if (list.length >= 12) return { ok: false, error: 'La table est pleine de spectateurs.', spectators: list };
  if (list.some((s) => s.name.toLowerCase() === clean.toLowerCase())) return { ok: false, error: 'Ce spectateur regarde déjà la table.', spectators: list };
  const sp: Spectator = { id: `sp-${now.toString(36)}-${friendCodeFor(clean)}`, name: clean, since: now };
  return { ok: true, spectators: [...list, sp], spectator: sp };
}
export function removeSpectator(list: Spectator[], id: string): { ok: boolean; error?: string; spectators: Spectator[] } {
  if (!list.some((s) => s.id === id)) return { ok: false, error: 'Spectateur introuvable.', spectators: list };
  return { ok: true, spectators: list.filter((s) => s.id !== id) };
}

// ------------------------------------------------------------------ CLASSEMENTS PAR SALLE
export type BoardRange = 'day' | 'week' | 'season';
export interface BoardEntry { at: number; room: string; game: string; name: string; bet: number; win: number }
export interface BoardRow { rank: number; name: string; score: number; games: number; win: number }
export const BOARD_ROOM_OPTIONS = ['toutes', 'slots', 'roulette', 'blackjack', 'poker', 'baccarat', 'craps', 'bonus'] as const;
export const BOARD_GAME_OPTIONS = ['tous', 'slots', 'roulette', 'blackjack', 'poker', 'baccarat', 'craps', 'bonus'] as const;

export function boardRangeStart(range: BoardRange, now: number = Date.now()): number {
  if (range === 'season') return Date.UTC(2026, 10, 1);
  const d = new Date(now);
  if (range === 'day') return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const day = (d.getDay() + 6) % 7; // lundi = 0
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - day).getTime();
}
/** Agrège des entrées par joueur : score = gains nets positifs, sur la période, la salle et le jeu choisis. */
export function aggregateBoard(entries: readonly BoardEntry[], opts: { room: string; game: string; range: BoardRange; now?: number; limit?: number }): BoardRow[] {
  const now = opts.now ?? Date.now();
  const from = boardRangeStart(opts.range, now);
  const to = opts.range === 'season' ? Date.UTC(2027, 2, 1) : now + 1;
  const map = new Map<string, { score: number; games: number; win: number }>();
  for (const e of entries) {
    if (e.at < from || e.at >= to) continue;
    if (opts.room !== 'toutes' && e.room !== opts.room) continue;
    if (opts.game !== 'tous' && e.game !== opts.game) continue;
    const cur = map.get(e.name) ?? { score: 0, games: 0, win: 0 };
    cur.score += Math.max(0, e.win - e.bet);
    cur.games += 1;
    if (e.win > e.bet) cur.win += 1;
    map.set(e.name, cur);
  }
  return Array.from(map.entries())
    .map(([name, s]) => ({ name, ...s }))
    .sort((a, b) => b.score - a.score || b.win - a.win || a.name.localeCompare(b.name))
    .slice(0, opts.limit ?? 20)
    .map((r, i) => ({ rank: i + 1, ...r }));
}

// ------------------------------------------------------------------ REPLAY DES COUPS
export type ReplayGame = 'roulette' | 'blackjack' | 'poker' | 'craps';
export interface ReplayStep { index: number; label: string; detail: string; pot?: number; win?: number }
export interface ReplayRecord {
  id: string;
  game: ReplayGame;
  at: number;
  player: string;
  bet: number;
  win: number;
  steps: ReplayStep[];
}
export const REPLAY_SPEEDS = [0.5, 1, 2, 4] as const;
export function makeReplay(input: { game: ReplayGame; player: string; bet: number; win: number; steps: Array<{ label: string; detail: string; pot?: number; win?: number }>; at?: number }, now: number = Date.now()): ReplayRecord {
  const at = input.at ?? now;
  const steps = input.steps.slice(0, 40).map((s, index) => ({ index, label: (s.label ?? '').slice(0, 40), detail: (s.detail ?? '').slice(0, 160), pot: s.pot, win: s.win }));
  const id = `rp-${input.game}-${at.toString(36)}-${friendCodeFor(`${String(input.player ?? 'Joueur')}-${at}-${steps.length}`)}`;
  return { id, game: input.game, at, player: input.player.slice(0, 16) || 'Joueur', bet: Math.max(0, Math.round(input.bet)), win: Math.max(0, Math.round(input.win)), steps };
}
/** Code de replay partageable : lisible et vérifié par une somme de contrôle. */
export function replayCode(rp: ReplayRecord): string {
  const payload = `${rp.game}:${rp.at.toString(36)}:${rp.bet}:${rp.win}:${rp.steps.length}:${rp.player}`.toLowerCase();
  let h = 5381;
  for (let i = 0; i < payload.length; i++) h = ((h * 33) ^ payload.charCodeAt(i)) >>> 0;
  return `${payload}:${h.toString(36)}`.toUpperCase();
}
export function isReplayCode(code: string): boolean {
  const parts = code.trim().toUpperCase().split(':');
  if (parts.length !== 7) return false;
  const [game, , bet, win, steps, , check] = parts;
  if (!game || !['ROULETTE', 'BLACKJACK', 'POKER', 'CRAPS'].includes(game)) return false;
  if (![bet, win, steps].every((x) => typeof x === 'string' && /^\d+$/.test(x))) return false;
  let h = 5381;
  const payload = parts.slice(0, 6).join(':').toLowerCase();
  for (let i = 0; i < payload.length; i++) h = ((h * 33) ^ payload.charCodeAt(i)) >>> 0;
  return h.toString(36).toUpperCase() === check;
}
export function stepAt(rp: ReplayRecord, index: number): ReplayStep | null {
  return rp.steps[Math.max(0, Math.min(rp.steps.length - 1, Math.floor(index)))] ?? null;
}
export function nextStepIndex(index: number, total: number, delta: number): number {
  return Math.max(0, Math.min(Math.max(0, total - 1), Math.floor(index) + delta));
}
export function stepDurationMs(speed: number): number {
  const s = REPLAY_SPEEDS.includes(speed as (typeof REPLAY_SPEEDS)[number]) ? speed : 1;
  return Math.round(1400 / s);
}

// ------------------------------------------------------------------ OBJETS MÉTA EN 3D
export interface Table3DLook { felt: string; effect: string; emote: string; name: string }
const TABLE_FELT_3D: Record<string, string> = {
  'table-classic': '#0f5a38', 'table-bordeaux': '#4a1224', 'table-night': '#10224a', 'table-gold': '#2a2214',
  'table-ocean': '#0d3a66', 'table-sunset': '#7a2c4a', 'table-galaxy': '#1e1a52', 'table-emerald': '#0f6a4a',
  'table-nebula': '#241a5e',
};
export const EMOTE_BUBBLE_EMOJI = ['😀', '😂', '😮', '😎', '🤑', '👏', '🔥', '🍀', '☄️'];
export function tableFelt3D(equippedTable: string): string {
  return TABLE_FELT_3D[equippedTable] ?? TABLE_FELT_3D[`table-${equippedTable}`] ?? TABLE_FELT_3D['table-classic']!;
}
/**
 * Objet méta 3D du joueur : tapis (couleur de feutrine), émote (bulle au-dessus
 * du personnage), effet lié au joueur (couleur/halo). Utilisé par la scène de
 * démonstration 3D et par les tables Three (feutrine).
 */
export function meta3DLook(input: { table?: string; effect?: string; emote?: string; name?: string }): Table3DLook {
  const effect = input.effect === 'effect-kraken' || input.effect === 'kraken' ? 'kraken' : input.effect === 'victory-tempest' || input.effect === 'tempest' ? 'tempest' : input.effect === 'victory-royal' || input.effect === 'royal' ? 'royal' : input.effect === 'victory-gold' || input.effect === 'gold' ? 'gold' : 'none';
  return {
    felt: tableFelt3D(input.table ?? 'table-classic'),
    effect,
    emote: EMOTE_BUBBLE_EMOJI.includes(input.emote ?? '') ? (input.emote as string) : '😀',
    name: (input.name ?? 'Joueur').slice(0, 16),
  };
}
export { TABLE_FELT_3D };
