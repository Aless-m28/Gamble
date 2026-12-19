import { randomInt, type Rng } from '../../slots/rng';

/**
 * Coffres virtuels (Phase bonus 8) : coffres bronze, argent et or, payés en
 * Royal Chips ou ouverts avec une clé gagnée à la roue quotidienne / au
 * tournoi. Chaque coffre rend des Royal Chips et parfois un cosmétique
 * exclusif (titre), conservé dans l'inventaire.
 */
export type ChestTier = 'bronze' | 'silver' | 'gold';

export interface ChestDef {
  tier: ChestTier;
  name: string;
  priceRc: number;
  keys: number;
  rcMin: number;
  rcMax: number;
  /** Chance en % de trouver un cosmétique exclusif. */
  cosmeticChance: number;
  color: string;
  icon: string;
  cosmetics: readonly string[];
}

export const CHESTS: readonly ChestDef[] = [
  {
    tier: 'bronze',
    name: 'Coffre de bronze',
    priceRc: 150,
    keys: 1,
    rcMin: 40,
    rcMax: 180,
    cosmeticChance: 8,
    color: '#b87333',
    icon: '📦',
    cosmetics: ['title-bronze'],
  },
  {
    tier: 'silver',
    name: 'Coffre d’argent',
    priceRc: 400,
    keys: 1,
    rcMin: 120,
    rcMax: 520,
    cosmeticChance: 14,
    color: '#c0c8d4',
    icon: '🎁',
    cosmetics: ['title-silver'],
  },
  {
    tier: 'gold',
    name: 'Coffre d’or',
    priceRc: 1000,
    keys: 2,
    rcMin: 350,
    rcMax: 1600,
    cosmeticChance: 25,
    color: '#e7b64a',
    icon: '💎',
    cosmetics: ['title-gold', 'title-legend'],
  },
];

export const CHEST_COSMETICS: Readonly<Record<string, { label: string; icon: string }>> = {
  'title-bronze': { label: 'Chercheur de trésor', icon: '🥉' },
  'title-silver': { label: 'Collectionneur', icon: '🥈' },
  'title-gold': { label: 'Gardien du coffre', icon: '🥇' },
  'title-legend': { label: 'Légende dorée', icon: '👑' },
};

export function getChest(tier: ChestTier): ChestDef {
  return CHESTS.find((c) => c.tier === tier) ?? CHESTS[0]!;
}

export interface ChestReward {
  tier: ChestTier;
  rc: number;
  cosmetic: string | null;
  cosmeticLabel: string | null;
}

/** Ouvre un coffre : tirage déterministe pour un RNG donné. */
export function rollChest(tier: ChestTier, rng: Rng): ChestReward {
  const def = getChest(tier);
  // Loi triangulaire centrée : plus de petits lots que de gros.
  const rc = Math.round(def.rcMin + ((randomInt(rng, 101) + randomInt(rng, 101)) / 200) * (def.rcMax - def.rcMin));
  let cosmetic: string | null = null;
  if (randomInt(rng, 100) < def.cosmeticChance) {
    cosmetic = def.cosmetics[randomInt(rng, def.cosmetics.length)] ?? null;
  }
  return { tier, rc, cosmetic, cosmeticLabel: cosmetic ? (CHEST_COSMETICS[cosmetic]?.label ?? cosmetic) : null };
}
