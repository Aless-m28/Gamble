/**
 * Logique pure partagée par le multi « entre amis » (Phase 45) et les avatars
 * 3D de présence : lissage des déplacements, formats d'affichage, accents.
 * Le multi ne dépend d'aucun serveur : voir src/net/p2p/.
 */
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

/** Formate un montant de Royal Chips (solo uniquement). */
export function rc(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(rounded)} RC`;
}

/** Formate un montant de jetons d'entraînement (multi entre amis, aucun RC réel). */
export function jt(value: number): string {
  const rounded = Math.round(value);
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(rounded)} JT`;
}

/** Vrai si la salle (ou le couloir) peut être partagée avec les autres joueurs. */
export const ONLINE_ROOMS = ['hall', 'slots', 'blackjack', 'poker', 'roulette', 'craps', 'tournaments', 'vip', 'bar', 'social', 'corridor'] as const;
export function isOnlineRoom(room: string | null | undefined): room is (typeof ONLINE_ROOMS)[number] {
  return typeof room === 'string' && (ONLINE_ROOMS as readonly string[]).includes(room);
}

import { AVATAR_ACCENT as AVATAR_LOOKUP } from '../progression/catalog';
/** Couleur d'accent par avatar (utilisée pour les étiquettes et les tenues). */
export { AVATAR_ACCENT } from '../progression/catalog';

/** Étiquette de blinde d'un siège de main (BTN, SB, BB) selon le bouton du donneur. */
export type BlindTag = 'BTN' | 'SB' | 'BB' | null;
export function blindTags(count: number, button: number): BlindTag[] {
  const n = Math.max(0, Math.trunc(count));
  const out: BlindTag[] = Array.from({ length: n }, () => null);
  if (n <= 0) return out;
  const btn = ((Math.trunc(button) % n) + n) % n;
  out[btn] = 'BTN';
  if (n === 2) {
    out[(btn + 1) % n] = 'BB';
  } else if (n >= 3) {
    out[(btn + 1) % n] = 'SB';
    out[(btn + 2) % n] = 'BB';
  } else {
    out[btn] = 'BTN';
  }
  return out;
}

/** Lot 17 — nombre réel de joueurs assis à la table (humains et bots, sièges occupés). */
export function countSeatedPlayers(table: { seats: ReadonlyArray<unknown | null> } | null | undefined): number {
  if (!table || !Array.isArray(table.seats)) return 0;
  let n = 0;
  for (const seat of table.seats) if (seat) n++;
  return n;
}

/** Lien de partage d'une salle (le code est repris à l'ouverture du salon). */
export function joinShareLink(origin: string, pathname: string, code: string): string {
  const clean = code.trim().toUpperCase();
  if (!clean) return `${origin}${pathname}`;
  return `${origin}${pathname}?join=${encodeURIComponent(clean)}`;
}

/** Lot 22 — résumé de session copiable (classement, mains, plus gros pot, meilleure main, jetons finaux). */
export function buildSessionSummaryText(table: {
  tableName?: string;
  code?: string | null;
  seats?: ReadonlyArray<{ name?: string; stack?: number; isBot?: boolean } | null>;
  tournament?: { standings?: Array<{ place: number; name: string; stack: number; isBot?: boolean }> } | null;
  sessionSummary?: { handsPlayed?: number; biggestPot?: number; bestHand?: string; finalChips?: number; seatName?: string } | null;
}): string {
  const lines: string[] = [];
  const title = table.tableName?.trim() ? table.tableName.trim() : 'Table entre amis';
  lines.push(`🏆 ${title}${table.code ? ` · salle ${table.code}` : ''} — résumé de session`);
  const standings = table.tournament?.standings;
  if (standings && standings.length > 0) {
    lines.push('', 'Classement :');
    const medals: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' };
    for (const row of standings) {
      lines.push(`${medals[row.place] ?? `${row.place}.`} ${row.name}${row.isBot ? ' (bot)' : ''} — ${jt(row.stack)}`);
    }
  } else if (table.seats && table.seats.length > 0) {
    const players = table.seats
      .filter((s): s is NonNullable<typeof s> => !!s)
      .slice()
      .sort((a, b) => (b.stack ?? 0) - (a.stack ?? 0));
    if (players.length > 0) {
      lines.push('', 'Classement :');
      players.forEach((p, i) => lines.push(`${i + 1}. ${p.name ?? 'Joueur'} — ${jt(p.stack ?? 0)}`));
    }
  }
  const s = table.sessionSummary;
  lines.push('', 'Ta session :');
  lines.push(`Mains jouées : ${s?.handsPlayed ?? 0}`);
  lines.push(`Plus gros pot gagné : ${s && (s.biggestPot ?? 0) > 0 ? jt(s.biggestPot ?? 0) : '—'}`);
  lines.push(`Meilleure main : ${s?.bestHand || '—'}`);
  lines.push(`Jetons finaux : ${jt(s?.finalChips ?? 0)}`);
  lines.push('', 'Jetons d’entraînement uniquement, aucun Royal Chip réel en jeu.');
  return lines.join('\n');
}

export function avatarAccent(avatar: string | undefined): string {
  if (!avatar) return '#e7b64a';
  // Les couleurs des avatars premium viennent du catalogue de progression.
  return AVATAR_LOOKUP[avatar] ?? '#e7b64a';
}
