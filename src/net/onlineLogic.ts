/**
 * Logique pure du mode en ligne (testée par src/net/__tests__/onlineLogic.test.ts) :
 * URL du serveur au build, libellés d'état, lissage des déplacements, formats d'affichage.
 */
export type OnlineStatus = 'solo' | 'connecting' | 'online' | 'unreachable';

/**
 * URL du serveur, configurée au build par VITE_SERVER_URL. Vide = mode solo uniquement.
 * Valeur spéciale « same-origin » : même origine que la page (proxy de développement Vite
 * ou reverse-proxy en production), pratique pour les tests multi-onglets locaux.
 */
export function serverUrlFromEnv(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const value = raw.trim().replace(/\/+$/, '');
  if (value === 'same-origin') return typeof window !== 'undefined' && window.location ? window.location.origin : '';
  return value;
}

/** Libellé clair de l'indicateur « hors ligne / solo ». */
export function statusLabel(status: OnlineStatus, onlineCount: number, configured: boolean): string {
  if (!configured) return 'Hors ligne · solo';
  if (status === 'online') return `En ligne · ${onlineCount} joueur${onlineCount > 1 ? 's' : ''}`;
  if (status === 'connecting') return 'Connexion…';
  if (status === 'unreachable') return 'Serveur injoignable · solo';
  return 'Hors ligne · solo';
}

/** Facteur de lissage exponentiel (indépendant du nombre d'images par seconde). */
export function smoothFactor(dt: number, rate = 10): number {
  return 1 - Math.exp(-rate * Math.max(0, Math.min(0.1, dt)));
}

/** Interpole un angle en passant par le chemin le plus court. */
export function lerpAngle(a: number, b: number, t: number): number {
  let diff = (b - a) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/** Distance parcourue entre deux positions (pour déclencher l'animation de marche). */
export function planarDistance(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(bx - ax, bz - az);
}

/** Limite la liste des joueurs affichés dans la salle courante (sans doublons). */
export function uniquePresence<T extends { socketId: string }>(list: readonly T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const p of list) {
    if (seen.has(p.socketId)) continue;
    seen.add(p.socketId);
    out.push(p);
  }
  return out;
}

/** Formate une carte de poker (ex. « A♠ », « 10♥ »). */
export function cardLabel(card: { r: string; s: string }): string {
  return `${card.r}${card.s}`;
}

/** Formate un montant de Royal Chips pour les panneaux en ligne. */
export function rc(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(rounded)} RC`;
}

/** Vrai si la salle (ou le couloir) peut être partagée avec les autres joueurs. */
export const ONLINE_ROOMS = ['hall', 'slots', 'blackjack', 'poker', 'roulette', 'craps', 'tournaments', 'vip', 'bar', 'social', 'corridor'] as const;
export function isOnlineRoom(room: string | null | undefined): room is (typeof ONLINE_ROOMS)[number] {
  return typeof room === 'string' && (ONLINE_ROOMS as readonly string[]).includes(room);
}

import { AVATAR_ACCENT as AVATAR_LOOKUP } from '../progression/catalog';
/** Couleur d'accent par avatar (utilisée pour les étiquettes et les tenues). */
export { AVATAR_ACCENT } from '../progression/catalog';

export function avatarAccent(avatar: string | undefined): string {
  if (!avatar) return '#e7b64a';
  // Les couleurs des avatars premium viennent du catalogue de progression.
  return AVATAR_LOOKUP[avatar] ?? '#e7b64a';
}
