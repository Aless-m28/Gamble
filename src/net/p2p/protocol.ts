/**
 * Phase 45 — protocole du multi pair à pair : codes de salle courts, codes
 * d'invitation longs (offre/réponse SDP) et messages échangés sur le canal de
 * données WebRTC. Logique pure, testable sans navigateur.
 */
import type { ChatMessage, P2PIdentity, TableState } from './types';

/** Alphabet des codes de salle : ni I, ni O, ni 0, ni 1 (ambiguïtés retirées). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;

export function generateRoomCode(rng: () => number = Math.random): string {
  let out = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const idx = Math.min(ROOM_CODE_ALPHABET.length - 1, Math.max(0, Math.floor(rng() * ROOM_CODE_ALPHABET.length)));
    out += ROOM_CODE_ALPHABET[idx];
  }
  return out;
}

/** Nettoie un code saisi : majuscules, caractères hors alphabet retirés, 6 max. */
export function normalizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let out = '';
  for (const ch of raw.toUpperCase()) {
    if (ROOM_CODE_ALPHABET.includes(ch) && out.length < ROOM_CODE_LENGTH) out += ch;
  }
  return out;
}

export function isValidRoomCode(raw: unknown): boolean {
  return typeof raw === 'string' && /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(raw);
}

/** Identifiant PeerJS public (serveur gratuit peerjs.com) dérivé du code court. */
export function peerIdForRoom(code: string): string {
  return `royale45-${normalizeRoomCode(code)}`;
}

/**
 * Serveurs STUN publics gratuits (aucune clé, aucun compte). Pas de serveur
 * TURN : sur certains réseaux très stricts (NAT symétrique), la connexion
 * directe peut échouer ; c'est une limite documentée dans docs/PHASE45.md.
 */
export const ICE_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

// ------------------------------------------------------------------ CODES LONGS

export type InviteKind = 'offer' | 'answer';
export const INVITE_PREFIX = 'ROYALE45';

function base64UrlEncode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(encoded: string): string {
  const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Encode une offre ou une réponse SDP en code long copiable (Discord, SMS…). */
export function encodeInvite(kind: InviteKind, sdp: string): string {
  const payload = JSON.stringify({ v: 1, k: kind, sdp });
  return `${INVITE_PREFIX}-${kind === 'offer' ? 'OFFER' : 'ANSWER'}:${base64UrlEncode(payload)}`;
}

export type InviteDecodeResult =
  | { ok: true; kind: InviteKind; sdp: string }
  | { ok: false; error: string };

/** Décode un code long, en tolérant les espaces et retours à la ligne du copier-coller. */
export function decodeInvite(raw: unknown): InviteDecodeResult {
  if (typeof raw !== 'string') return { ok: false, error: 'Code d’invitation illisible.' };
  const compact = raw.replace(/\s+/g, '');
  if (!compact) return { ok: false, error: 'Colle un code d’invitation.' };
  const colon = compact.indexOf(':');
  if (colon < 0) return { ok: false, error: 'Code d’invitation incomplet.' };
  const header = compact.slice(0, colon).toUpperCase();
  const body = compact.slice(colon + 1);
  let kind: InviteKind;
  if (header === `${INVITE_PREFIX}-OFFER`) kind = 'offer';
  else if (header === `${INVITE_PREFIX}-ANSWER`) kind = 'answer';
  else return { ok: false, error: 'Ce code n’est pas un code d’invitation Royale.' };
  let parsed: { v?: unknown; k?: unknown; sdp?: unknown };
  try {
    parsed = JSON.parse(base64UrlDecode(body)) as { v?: unknown; k?: unknown; sdp?: unknown };
  } catch {
    return { ok: false, error: 'Code d’invitation corrompu ou incomplet.' };
  }
  if (!parsed || parsed.v !== 1 || parsed.k !== kind || typeof parsed.sdp !== 'string' || !parsed.sdp.includes('v=0')) {
    return { ok: false, error: 'Code d’invitation invalide.' };
  }
  return { ok: true, kind, sdp: parsed.sdp };
}

// ------------------------------------------------------------------ IDENTITÉ

export const DEFAULT_AVATAR = 'fox';
const AVATARS = ['fox', 'wolf', 'owl', 'tiger', 'panda', 'falcon', 'shark', 'viper', 'dragon', 'unicorn', 'lion', 'panther', 'cobra', 'phoenix'];

export function sanitizePlayerName(raw: unknown, fallback = 'Joueur'): string {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16);
  if (clean.length < 2) return fallback;
  return clean;
}

/**
 * Lot 31 — pseudo par défaut distinct par onglet : « Joueur 1 » à « Joueur 999 ».
 * Déterministe à partir de l'identifiant aléatoire de session de l'onglet, sans
 * stockage partagé entre onglets. Le joueur peut le remplacer à tout moment.
 */
export function defaultTabPlayerName(tabId: string): string {
  let hash = 0;
  for (let i = 0; i < tabId.length; i++) hash = (hash * 31 + tabId.charCodeAt(i)) >>> 0;
  return `Joueur ${1 + (hash % 999)}`;
}

export function sanitizeAvatar(raw: unknown): string {
  return typeof raw === 'string' && AVATARS.includes(raw) ? raw : DEFAULT_AVATAR;
}

export function sanitizeIdentity(raw: unknown, fallbackId: string, fallbackName = 'Joueur'): P2PIdentity {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<P2PIdentity>;
  const id = typeof r.id === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(r.id) ? r.id : fallbackId;
  return { id, name: sanitizePlayerName(r.name, fallbackName), avatar: sanitizeAvatar(r.avatar) };
}

export function sanitizeChatText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 140);
}

// ------------------------------------------------------------------ MESSAGES

export type HostToGuestMessage =
  | { t: 'welcome'; you: P2PIdentity; hostId: string; state: TableState }
  | { t: 'state'; state: TableState }
  | { t: 'chat'; message: ChatMessage }
  | { t: 'notice'; text: string }
  | { t: 'host-left'; reason?: string }
  | { t: 'pong' };

export type GuestToHostMessage =
  /** Lot 24 — `watch: true` : lien spectateur (?watch=CODE), aucun siège ni jeton demandés. */
  | { t: 'hello'; player: P2PIdentity; watch?: boolean }
  | { t: 'action'; action: string; payload?: Record<string, unknown> }
  | { t: 'guest-chat'; text: string; kind?: string }
  | { t: 'ping' };

export type P2PMessage = HostToGuestMessage | GuestToHostMessage;

export function parseMessage(raw: unknown): P2PMessage | null {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== 'object') return null;
  const msg = value as { t?: unknown };
  if (typeof msg.t !== 'string') return null;
  return msg as P2PMessage;
}

export function serializeMessage(msg: P2PMessage): string {
  return JSON.stringify(msg);
}

/** Validation minimale d'un état de table reçu d'un hôte (évite les crashs sur message malformé). */
export function isTableState(raw: unknown): raw is TableState {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Partial<TableState>;
  if (s.game !== 'poker' && s.game !== 'blackjack' && s.game !== 'roulette') return false;
  if (!Array.isArray(s.seats)) return false;
  if (typeof s.phase !== 'string') return false;
  if (s.code !== null && typeof s.code !== 'string') return false;
  return true;
}
