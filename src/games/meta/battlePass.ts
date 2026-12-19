/**
 * Battle pass cosmétique (Phase bonus 9) : 30 paliers, piste gratuite et piste
 * premium. Le pass premium s'achète UNIQUEMENT en Royal Chips virtuels (1500 RC),
 * jamais avec de l'argent réel. Aucune récompense n'est un avantage de jeu :
 * uniquement des cosmétiques, des cartes de collection et des Royal Chips virtuels.
 */
import type { SeasonDef } from './season';
import { SEASON_1 } from './season';

export const PASS_TIER_COUNT = 30;
export const PASS_XP_PER_TIER = 150;
export const PASS_MAX_XP = PASS_TIER_COUNT * PASS_XP_PER_TIER;
/** Prix du pass premium en Royal Chips virtuels. */
export const PASS_PREMIUM_PRICE = 1500;

export interface PassReward {
  kind: 'rc' | 'item' | 'card' | 'fragment';
  label: string;
  value: string;
  amount: number;
}

export interface PassTierDef {
  tier: number;
  xpNeeded: number;
  free: PassReward;
  premium: PassReward;
}

const PREMIUM_ITEMS: Record<number, string> = {
  1: 'coin-prism',
  4: 'banner-galaxy',
  7: 'back-cosmos',
  10: 'frame-aurora',
  13: 'emote-pass',
  16: 'coin-obsidian',
  19: 'table-galaxy',
  22: 'banner-royal',
  25: 'victory-tempest',
  28: 'frame-inferno',
  30: 'title-legend-pass',
};

/** Objets premium du pass : ils ne s'achètent pas, ils se gagnent. */
export const PASS_EXCLUSIVE_ITEMS: readonly string[] = Object.values(PREMIUM_ITEMS);

const PREMIUM_ITEM_LABELS: Record<string, string> = {
  'coin-prism': 'Skin de jetons Prisme',
  'banner-galaxy': 'Bannière Galaxie',
  'back-cosmos': 'Dos de carte Cosmos',
  'frame-aurora': 'Cadre Aurore',
  'emote-pass': 'Émotes du Pass',
  'coin-obsidian': 'Jetons Obsidienne',
  'table-galaxy': 'Tapis Galaxie',
  'banner-royal': 'Bannière Couronne',
  'victory-tempest': 'Effet Tempête',
  'frame-inferno': 'Cadre Inferno',
  'title-legend-pass': 'Titre « Légende du Pass »',
  'title-season1': 'Titre « Néon Royal »',
};

export function passRewardLabel(value: string): string {
  return PREMIUM_ITEM_LABELS[value] ?? value;
}

function freeReward(tier: number): PassReward {
  if (tier === 10) return { kind: 'item', label: 'Titre « Néon Royal »', value: 'title-season1', amount: 1 };
  if (tier % 5 === 0) return { kind: 'card', label: 'Carte collector (rare ou mieux)', value: 'rare', amount: 1 };
  if (tier % 3 === 0) return { kind: 'fragment', label: '15 fragments de collection', value: 'fragments', amount: 15 };
  return { kind: 'rc', label: `${20 + tier * 2} RC`, value: 'rc', amount: 20 + tier * 2 };
}

function premiumReward(tier: number): PassReward {
  const item = PREMIUM_ITEMS[tier];
  if (item) return { kind: 'item', label: passRewardLabel(item), value: item, amount: 1 };
  if (tier % 5 === 0) return { kind: 'card', label: 'Carte collector (épique ou mieux)', value: 'epic', amount: 1 };
  if (tier % 2 === 0) return { kind: 'fragment', label: '25 fragments de collection', value: 'fragments', amount: 25 };
  return { kind: 'rc', label: `${50 + tier * 4} RC`, value: 'rc', amount: 50 + tier * 4 };
}

export function passTierDef(tier: number): PassTierDef {
  const t = Math.min(PASS_TIER_COUNT, Math.max(1, Math.floor(tier)));
  return { tier: t, xpNeeded: t * PASS_XP_PER_TIER, free: freeReward(t), premium: premiumReward(t) };
}

export const PASS_TIERS: readonly PassTierDef[] = Array.from({ length: PASS_TIER_COUNT }, (_, i) => passTierDef(i + 1));
export { SEASON_1 as PASS_SEASON };

export interface PassPersisted {
  seasonId: string;
  xp: number;
  premium: boolean;
  claimedFree: number[];
  claimedPremium: number[];
}

export function defaultPass(season: SeasonDef = SEASON_1): PassPersisted {
  return { seasonId: season.id, xp: 0, premium: false, claimedFree: [], claimedPremium: [] };
}

export function sanitizePass(raw: unknown, season: SeasonDef = SEASON_1): PassPersisted {
  const base = defaultPass(season);
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  if (d.seasonId !== season.id) return base;
  const tierList = (v: unknown): number[] =>
    Array.isArray(v) ? Array.from(new Set(v.map((x) => Math.floor(Number(x))).filter((x) => x >= 1 && x <= PASS_TIER_COUNT))).sort((a, b) => a - b) : [];
  return {
    seasonId: season.id,
    xp: Math.min(PASS_MAX_XP, Math.max(0, Math.round(Number(d.xp) || 0))),
    premium: d.premium === true,
    claimedFree: tierList(d.claimedFree),
    claimedPremium: tierList(d.claimedPremium),
  };
}

/** Palier atteint (0 à 30) et progression dans le palier suivant. */
export function passProgress(pass: PassPersisted): { tier: number; into: number; need: number; ratio: number; maxed: boolean; next: PassTierDef | null } {
  const tier = Math.min(PASS_TIER_COUNT, Math.floor(pass.xp / PASS_XP_PER_TIER));
  const into = pass.xp - tier * PASS_XP_PER_TIER;
  const maxed = tier >= PASS_TIER_COUNT;
  return {
    tier,
    into: maxed ? 0 : into,
    need: maxed ? 0 : PASS_XP_PER_TIER,
    ratio: maxed ? 1 : into / PASS_XP_PER_TIER,
    maxed,
    next: maxed ? null : passTierDef(tier + 1),
  };
}

export function canClaimTier(pass: PassPersisted, tier: number, track: 'free' | 'premium'): { ok: boolean; error?: string } {
  if (!Number.isInteger(tier) || tier < 1 || tier > PASS_TIER_COUNT) return { ok: false, error: 'Palier invalide.' };
  if (passProgress(pass).tier < tier) return { ok: false, error: 'Palier pas encore atteint.' };
  if (track === 'premium' && !pass.premium) return { ok: false, error: 'Le pass premium est requis.' };
  const list = track === 'premium' ? pass.claimedPremium : pass.claimedFree;
  if (list.includes(tier)) return { ok: false, error: 'Récompense déjà réclamée.' };
  return { ok: true };
}

export function claimTier(pass: PassPersisted, tier: number, track: 'free' | 'premium'): { ok: boolean; error?: string; pass: PassPersisted; reward?: PassReward } {
  const check = canClaimTier(pass, tier, track);
  if (!check.ok) return { ok: false, error: check.error, pass };
  const list = track === 'premium' ? [...pass.claimedPremium, tier] : [...pass.claimedFree, tier];
  const next: PassPersisted = {
    ...pass,
    claimedFree: track === 'free' ? list : pass.claimedFree,
    claimedPremium: track === 'premium' ? list : pass.claimedPremium,
  };
  const reward = track === 'premium' ? passTierDef(tier).premium : passTierDef(tier).free;
  return { ok: true, pass: next, reward };
}

/** Achat du pass premium : Royal Chips virtuels uniquement, une seule fois par saison. */
export function buyPremium(pass: PassPersisted, balance: number): { ok: boolean; error?: string; pass: PassPersisted; price: number } {
  if (pass.premium) return { ok: false, error: 'Pass premium déjà actif.', pass, price: 0 };
  if (balance < PASS_PREMIUM_PRICE) return { ok: false, error: 'Solde insuffisant : 1 500 RC virtuels requis.', pass, price: PASS_PREMIUM_PRICE };
  return { ok: true, pass: { ...pass, premium: true }, price: PASS_PREMIUM_PRICE };
}

/** Bonus d’XP du pass selon les événements live (week-end ×2, heures jackpot ×1,5). */
export function boostedPassXp(baseXp: number, multiplier: number): number {
  return Math.max(0, Math.round(baseXp * Math.max(1, Math.min(3, multiplier))));
}

export function unclaimedCount(pass: PassPersisted): number {
  const reached = passProgress(pass).tier;
  let n = 0;
  for (let t = 1; t <= reached; t++) {
    if (!pass.claimedFree.includes(t)) n++;
    if (pass.premium && !pass.claimedPremium.includes(t)) n++;
  }
  return n;
}
