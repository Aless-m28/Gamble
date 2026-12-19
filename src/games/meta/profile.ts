/**
 * Profil enrichi (Phase bonus 9) : niveau de compte, vitrine (titre, cadre,
 * bannière, objet épinglé, statistiques) et résumé de collection.
 */
import { levelFromXp, xpForLevel, type Equipped } from '../../progression/catalog';
import { ALBUM_TOTAL } from './album';

export interface ShowcasePersisted {
  /** Objet cosmétique épinglé dans la vitrine (id boutique meta ou vide). */
  pinned: string;
  /** Bannière de vitrine (id meta) ou vide. */
  banner: string;
  /** Titre de vitrine (id de titre meta) ou vide pour utiliser le titre du profil. */
  title: string;
  /** Cadre de vitrine (id meta) ou vide pour utiliser le cadre du profil. */
  frame: string;
  /** Skin de jetons équipé (id meta). */
  coin: string;
  /** Dos de carte équipé (id meta). */
  cardBack: string;
  /** Message court de vitrine. */
  bio: string;
}

export function defaultShowcase(): ShowcasePersisted {
  return { pinned: '', banner: '', title: '', frame: '', coin: 'coin-gold', cardBack: 'back-classic', bio: '' };
}

export function sanitizeShowcase(raw: unknown): ShowcasePersisted {
  const base = defaultShowcase();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const s = (k: keyof ShowcasePersisted, fallback = ''): string => (typeof d[k] === 'string' ? (d[k] as string).slice(0, 120) : fallback);
  return {
    pinned: s('pinned'), banner: s('banner'), title: s('title'), frame: s('frame'),
    coin: s('coin', 'coin-gold') || 'coin-gold', cardBack: s('cardBack', 'back-classic') || 'back-classic',
    bio: typeof d.bio === 'string' ? d.bio.trim().slice(0, 80) : '',
  };
}

/** Niveau de compte : XP du profil + XP serveur + bonus de pass (500 XP par 10 paliers). */
export function accountXp(profileXp: number, serverXp: number, passXp: number): number {
  return Math.max(0, profileXp) + Math.max(0, serverXp) + Math.floor(Math.max(0, passXp) / 3);
}

export function accountLevel(xp: number): { level: number; into: number; need: number; ratio: number } {
  const level = levelFromXp(xp);
  const floor = xpForLevel(level);
  const ceil = xpForLevel(level + 1);
  const need = Math.max(1, ceil - floor);
  return { level, into: Math.max(0, xp - floor), need, ratio: Math.min(1, Math.max(0, (xp - floor) / need)) };
}

export interface ShowcaseStats {
  played: number; wins: number; winRate: number; bestWin: number; staked: number; won: number;
  level: number; passTier: number; cardsOwned: number; cardsTotal: number; itemsOwned: number; achievements: number;
}

export function buildShowcaseStats(input: {
  played: number; wins: number; bestWin: number; staked: number; won: number;
  level: number; passTier: number; cardsOwned: number; itemsOwned: number; achievements: number;
}): ShowcaseStats {
  const played = Math.max(0, Math.round(input.played));
  const wins = Math.min(played, Math.max(0, Math.round(input.wins)));
  return {
    played, wins,
    winRate: played > 0 ? Math.round((wins / played) * 1000) / 10 : 0,
    bestWin: Math.max(0, Math.round(input.bestWin)),
    staked: Math.max(0, Math.round(input.staked)),
    won: Math.max(0, Math.round(input.won)),
    level: Math.max(1, Math.round(input.level)),
    passTier: Math.max(0, Math.round(input.passTier)),
    cardsOwned: Math.min(ALBUM_TOTAL, Math.max(0, Math.round(input.cardsOwned))),
    cardsTotal: ALBUM_TOTAL,
    itemsOwned: Math.max(0, Math.round(input.itemsOwned)),
    achievements: Math.max(0, Math.round(input.achievements)),
  };
}

/** Choisit le titre/cadre/bannière visibles dans la vitrine (meta sinon profil). */
export function showcaseLook(showcase: ShowcasePersisted, equipped: Equipped): { title: string; frame: string; coin: string; cardBack: string; banner: string; pinned: string } {
  return {
    title: showcase.title || equipped.title,
    frame: showcase.frame || equipped.frame,
    coin: showcase.coin || 'coin-gold',
    cardBack: showcase.cardBack || 'back-classic',
    banner: showcase.banner,
    pinned: showcase.pinned,
  };
}

/** Attributs CSS appliqués en jeu (portefeuille, barre en ligne, cartes) depuis la vitrine. */
export function gameSkinAttributes(showcase: ShowcasePersisted): { 'data-coin': string; 'data-cardback': string; 'data-banner': string } {
  return { 'data-coin': showcase.coin || 'coin-gold', 'data-cardback': showcase.cardBack || 'back-classic', 'data-banner': showcase.banner || '' };
}
