/**
 * Phase 14 — Cosmétiques de la Saison 2 « Croisière Astrale » équipés :
 * le tapis Nébuleuse, l'émote Comète et l'effet Tempête du Kraken sont
 * affichés dans les salles 3D (Salon Astral et Taverne du Pirate) quand le
 * joueur les a équipés dans son profil. Fonction pure, testée.
 */
import type { Equipped } from '../../progression/catalog';

export interface AstralCosmetics3D {
  /** Tapis Nébuleuse posé sur les tables des salles Astral et Taverne. */
  nebulaFelt: boolean;
  /** Émote Comète : comète lumineuse en orbite au-dessus de la salle. */
  cometEmote: boolean;
  /** Effet Tempête du Kraken : nuage d'orage, éclairs et pluie tropicale. */
  krakenStorm: boolean;
}

export const NEBULA_FELT_COLOR = '#241a5e';
export const COMET_EMOTE_VALUE = 'comet';
export const KRAKEN_EFFECT_VALUE = 'kraken';

export function astralCosmetics3D(
  equipped: Pick<Equipped, 'table' | 'emote' | 'victory'> | null | undefined,
): AstralCosmetics3D {
  const table = equipped?.table ?? '';
  const emote = equipped?.emote ?? '';
  const victory = equipped?.victory ?? '';
  return {
    nebulaFelt: table === 'nebula' || table === 'table-nebula',
    cometEmote: emote === COMET_EMOTE_VALUE || emote === 'emote-comet',
    krakenStorm: victory === KRAKEN_EFFECT_VALUE || victory === 'effect-kraken',
  };
}
