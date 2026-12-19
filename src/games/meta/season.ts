/**
 * Saison 1 « Néon Royal » (Phase bonus 9). Une saison a des dates, un thème,
 * des couleurs et des récompenses ; elle est persistée en local et côté serveur.
 */
export interface SeasonReward {
  label: string;
  kind: 'rc' | 'item' | 'card';
  value: string;
  amount?: number;
}

export interface SeasonDef {
  id: string;
  number: number;
  name: string;
  theme: string;
  tagline: string
  startAt: number;
  endAt: number;
  colors: [string, string];
  freeRewards: SeasonReward[];
  premiumRewards: SeasonReward[];
}

/** Dates en UTC : saison 1 = 1er novembre 2026 → 1er mars 2027. */
export const SEASON_1: SeasonDef = {
  id: 's1',
  number: 1,
  name: 'Néon Royal',
  theme: 'Néon, or et nights de Las Vegas',
  tagline: 'Trente paliers, trente récompenses : le Hall s’illumine au néon.',
  startAt: Date.UTC(2026, 10, 1, 0, 0, 0),
  endAt: Date.UTC(2027, 2, 1, 0, 0, 0),
  colors: ['#ff3d6e', '#ffd45e'],
  freeRewards: [
    { label: '200 RC de bienvenue', kind: 'rc', value: 'rc', amount: 200 },
    { label: 'Carte collector commune', kind: 'card', value: 'common' },
    { label: 'Titre « Néon Royal »', kind: 'item', value: 'title-season1' },
  ],
  premiumRewards: [
    { label: 'Skin de jetons Prisme', kind: 'item', value: 'coin-prism' },
    { label: 'Bannière Galaxie', kind: 'item', value: 'banner-galaxy' },
    { label: 'Cadre Aurore', kind: 'item', value: 'frame-aurora' },
    { label: 'Titre « Légende du Pass »', kind: 'item', value: 'title-legend-pass' },
    { label: 'Dos de carte Cosmos', kind: 'item', value: 'back-cosmos' },
  ],
};

export const SEASONS: readonly SeasonDef[] = [SEASON_1];

export function seasonById(id: string): SeasonDef | null {
  return SEASONS.find((s) => s.id === id) ?? null;
}

export function seasonAt(now: number): SeasonDef | null {
  for (const s of SEASONS) if (now >= s.startAt && now < s.endAt) return s;
  return null;
}

export function currentSeason(now: number = Date.now()): SeasonDef {
  return seasonAt(now) ?? SEASON_1;
}

export function isSeasonActive(season: SeasonDef, now: number = Date.now()): boolean {
  return now >= season.startAt && now < season.endAt;
}

export function seasonProgress(season: SeasonDef, now: number = Date.now()): { ratio: number; msLeft: number; started: boolean; ended: boolean } {
  const total = season.endAt - season.startAt;
  const ratio = Math.min(1, Math.max(0, (now - season.startAt) / total));
  return { ratio, msLeft: Math.max(0, season.endAt - now), started: now >= season.startAt, ended: now >= season.endAt };
}

/** Remise de saison (boutique) : 20 % pendant la saison active sur les objets marqués. */
export const SEASON_DISCOUNT_PCT = 20;

export function seasonDiscount(item: { seasonal?: boolean }, season: SeasonDef, now: number = Date.now()): number {
  return item.seasonal && isSeasonActive(season, now) ? SEASON_DISCOUNT_PCT : 0;
}
