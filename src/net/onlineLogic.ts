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

/** Lot 24 — lien spectateur : ouvre la table en observation, sans siège ni jetons. */
export function watchShareLink(origin: string, pathname: string, code: string): string {
  const clean = code.trim().toUpperCase();
  if (!clean) return `${origin}${pathname}`;
  return `${origin}${pathname}?watch=${encodeURIComponent(clean)}`;
}

import { tournamentSpeedLabel } from './p2p/tableOptions';

/** Lot 23 — structure de dotation d'un tournoi entre amis : cave × joueurs, répartition par place. */
export interface PrizeSlice {
  place: number;
  percent: number;
  amount: number;
}
export interface PrizeStructure {
  buyIn: number;
  players: number;
  pool: number;
  winnerTakesAll: boolean;
  slices: PrizeSlice[];
}

export function prizeStructure(buyIn: number, players: number): PrizeStructure | null {
  const n = Math.max(0, Math.trunc(Number.isFinite(players) ? players : 0));
  const stake = Math.max(0, Math.round(Number.isFinite(buyIn) ? buyIn : 0));
  if (n < 2 || stake <= 0) return null;
  const pool = stake * n;
  // 2 joueurs : le gagnant rafle tout. 3 joueurs : 65/35. 4 et plus : 60/25/15.
  const percents = n === 2 ? [100] : n === 3 ? [65, 35] : [60, 25, 15];
  const amounts = percents.map((p, i) => (i === 0 ? 0 : Math.floor((pool * p) / 100)));
  amounts[0] = pool - amounts.slice(1).reduce((sum, v) => sum + v, 0);
  const slices: PrizeSlice[] = percents.map((percent, i) => ({
    place: i + 1,
    percent,
    amount: amounts[i] ?? 0,
  }));
  return { buyIn: stake, players: n, pool, winnerTakesAll: n === 2, slices };
}

/** Lot 23 — libellé de la structure de blindes (cave et blindes de départ) pour le résumé de session. */
export function blindStructureLabel(table: {
  smallBlind?: number | null;
  bigBlind?: number | null;
  baseSmallBlind?: number | null;
  baseBigBlind?: number | null;
  tournament?: { enabled?: boolean; speed?: string; intervalMs?: number } | null;
}, lang: 'fr' | 'en' = 'fr'): string {
  const sb = table.baseSmallBlind ?? table.smallBlind;
  const bb = table.baseBigBlind ?? table.bigBlind;
  if (!sb || !bb) return '—';
  const base = `${sb}/${bb}`;
  if (!table.tournament?.enabled) return base;
  const speed = tournamentSpeedLabel(table.tournament.speed, lang);
  const sec = table.tournament.intervalMs ? Math.round(table.tournament.intervalMs / 1000) : 0;
  return sec > 0 ? `${base} · ${speed} (×2 toutes les ${sec} s)` : `${base} · ${speed}`;
}

/** Lot 23 — nombre de joueurs humains éliminés qui restent à la table en spectateurs. */
export function countTournamentSpectators(table: {
  tournament?: { enabled?: boolean } | null;
  seats?: ReadonlyArray<{ isBot?: boolean; eliminated?: boolean; stack?: number } | null>;
} | null | undefined): number {
  if (!table?.tournament?.enabled || !Array.isArray(table.seats)) return 0;
  let n = 0;
  for (const seat of table.seats) {
    if (!seat || seat.isBot) continue;
    if (seat.eliminated || (seat.stack ?? 0) <= 0) n += 1;
  }
  return n;
}

/** Lot 23 — une main en texte clair (numéro, cartes communes, gagnant, pot). */
export function handSummaryLine(hand: {
  handNo: number;
  board?: Array<{ r: string; s: string }>;
  winners?: Array<{ name?: string; amount?: number }>;
  pot?: number;
}): string {
  const board = hand.board && hand.board.length > 0 ? hand.board.map((c) => `${c.r}${c.s}`).join(' ') : '—';
  const winners =
    hand.winners && hand.winners.length > 0
      ? hand.winners.map((w) => `${w.name ?? 'Joueur'} +${jt(w.amount ?? 0)}`).join(' · ')
      : 'Sans gagnant';
  return `#${hand.handNo} · Cartes : ${board} · Gagnant : ${winners} · Pot : ${jt(hand.pot ?? 0)}`;
}

export function buildHandText(hand: Parameters<typeof handSummaryLine>[0]): string {
  return `Main ${handSummaryLine(hand)}`;
}

/** Lot 23 — historique complet des mains de la table en texte, prêt à copier. */
export function buildHandHistoryText(table: {
  tableName?: string;
  code?: string | null;
  poker?: {
    handHistory?: Array<{ summary: Parameters<typeof handSummaryLine>[0] }>;
    recentHands?: Array<Parameters<typeof handSummaryLine>[0]>;
  } | null;
}): string {
  const title = table.tableName?.trim() ? table.tableName.trim() : 'Table entre amis';
  const history = table.poker?.handHistory?.map((e) => e.summary) ?? [];
  const hands = (history.length > 0 ? history : table.poker?.recentHands ?? [])
    .slice()
    .sort((a, b) => a.handNo - b.handNo);
  const lines: string[] = [];
  lines.push(`♠ ${title}${table.code ? ` · salle ${table.code}` : ''} — historique des mains (${hands.length})`);
  lines.push('');
  if (hands.length === 0) {
    lines.push('Aucune main terminée.');
  } else {
    for (const hand of hands) lines.push(handSummaryLine(hand));
  }
  lines.push('', 'Jetons d’entraînement uniquement, aucun Royal Chip réel en jeu.');
  return lines.join('\n');
}

/** Lot 22 — résumé de session copiable (classement, mains, plus gros pot, meilleure main, jetons finaux). */
export function buildSessionSummaryText(table: {
  tableName?: string;
  code?: string | null;
  seats?: ReadonlyArray<{ name?: string; stack?: number; isBot?: boolean } | null>;
  buyIn?: number | null;
  smallBlind?: number | null;
  bigBlind?: number | null;
  baseSmallBlind?: number | null;
  baseBigBlind?: number | null;
  tournament?: { enabled?: boolean; speed?: string; intervalMs?: number; level?: number; standings?: Array<{ place: number; name: string; stack: number; isBot?: boolean }> } | null;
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
  const blinds = blindStructureLabel(table);
  if (table.buyIn != null || blinds !== '—') {
    lines.push('', 'Structure de la partie :');
    if (table.buyIn != null) lines.push(`Cave : ${jt(table.buyIn)}`);
    if (blinds !== '—') lines.push(`Blindes : ${blinds}`);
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
