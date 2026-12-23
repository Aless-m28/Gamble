/**
 * Carte des boissons du Bar Le Royale. Chaque boisson coûte des Royal Chips et
 * donne un petit effet temporaire d'ambiance ou d'XP de carrière. Aucun effet
 * ne touche aux règles des jeux, aux cotes, aux mises minimales ni aux gains.
 */
import { careerXpMultiplierAt, drinkPriceAt, isHappyHour } from '../events/casinoEvents';

export type BarDrinkId = 'cocktail' | 'cafe' | 'mocktail' | 'champagne' | 'jus';

export type BarDrinkEffect =
  | { kind: 'xp'; percent: number; minutes: number }
  | { kind: 'gift' };

export interface BarDrink {
  id: BarDrinkId;
  name: string;
  price: number;
  effect: BarDrinkEffect;
  /** Effet affiché tel quel sur la carte des boissons. */
  effectLabel: string;
}

/** Boisson servie par défaut (commande historique « Commander un verre »). */
export const DEFAULT_DRINK_ID: BarDrinkId = 'cocktail';

export const BAR_DRINKS: readonly BarDrink[] = [
  {
    id: 'cocktail',
    name: 'Cocktail Royal',
    price: 25,
    effect: { kind: 'xp', percent: 25, minutes: 5 },
    effectLabel: 'XP de carrière +25 % pendant 5 min',
  },
  {
    id: 'cafe',
    name: 'Café Royal',
    price: 15,
    effect: { kind: 'xp', percent: 15, minutes: 10 },
    effectLabel: 'XP de carrière +15 % pendant 10 min',
  },
  {
    id: 'mocktail',
    name: 'Mocktail Lagon',
    price: 30,
    effect: { kind: 'xp', percent: 50, minutes: 3 },
    effectLabel: 'XP de carrière +50 % pendant 3 min',
  },
  {
    id: 'champagne',
    name: 'Coupe de champagne',
    price: 45,
    effect: { kind: 'gift' },
    effectLabel: 'Un verre offert au client voisin',
  },
  {
    id: 'jus',
    name: 'Jus pressé',
    price: 10,
    effect: { kind: 'xp', percent: 10, minutes: 5 },
    effectLabel: 'XP de carrière +10 % pendant 5 min',
  },
];

export function barDrink(id: BarDrinkId): BarDrink {
  return BAR_DRINKS.find((d) => d.id === id) ?? BAR_DRINKS[0]!;
}

/** Affichage du prix d'une boisson à l'instant `now` (Happy Hour : prix barré + prix réduit). */
export interface BarDrinkPriceView {
  /** Prix effectivement débité. */
  price: number;
  /** Prix normal de la carte (barré pendant le Happy Hour). */
  originalPrice: number;
  /** Vrai pendant le Happy Hour : prix à moitié et bonus d'XP de carrière doublé. */
  discounted: boolean;
  /** Effet affiché, avec le bonus d'XP doublé pendant le Happy Hour. */
  effectLabel: string;
}

export function barDrinkPriceView(drink: BarDrink, now: number): BarDrinkPriceView {
  const discounted = isHappyHour(now);
  const price = drinkPriceAt(drink.price, now);
  let effectLabel = drink.effectLabel;
  if (discounted && drink.effect.kind === 'xp') {
    const percent = Math.round(drink.effect.percent * careerXpMultiplierAt('bar', now));
    effectLabel = `XP de carrière +${percent} % pendant ${drink.effect.minutes} min`;
  }
  return { price, originalPrice: drink.price, discounted, effectLabel };
}

/** Durée restante lisible (m:ss) pour un bonus d'XP temporaire. */
export function formatBuffRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}
