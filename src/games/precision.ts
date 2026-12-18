import type { Rng } from '../slots/rng';

/**
 * Mini-jeux de précision (Phase 4c) :
 *  - « Arrêt parfait » : un curseur balaie une barre, le joueur l'arrête ; la zone atteinte paie.
 *  - « Cible » : un curseur oscille sur une cible circulaire, le joueur lance ; la distance au centre paie.
 * Les zones sont définies par un rayon (en fraction de la demi-barre pour la barre, du rayon pour la cible).
 */
export type PrecisionKind = 'barstop' | 'target';

export interface PrecisionZone {
  /** Rayon / demi-largeur de la zone (dans l'unité normalisée du jeu). */
  radius: number;
  /** Multiplicateur de retour (mise comprise). */
  multiplier: number;
  label: string;
}

export interface PrecisionOutcome {
  kind: PrecisionKind;
  /** Position du réticule, normalisée dans [-1, 1]. */
  position: number;
  /** Zone touchée, ou null si hors zone. */
  zoneIndex: number | null;
  returned: number;
  net: number;
  staked: number;
  label: string;
  multiplier: number;
}

/** Zones du jeu d'arrêt sur barre : demi-largeur en fraction de la barre (0 à 1). */
export const BAR_ZONES: readonly PrecisionZone[] = [
  { radius: 0.035, multiplier: 6, label: 'Zone parfaite ×6' },
  { radius: 0.075, multiplier: 3, label: 'Grande zone ×3' },
  { radius: 0.14, multiplier: 2, label: 'Zone ×2' },
];

/** Zones du jeu de cible : rayon en fraction du rayon de la cible (0 à 1). */
export const TARGET_ZONES: readonly PrecisionZone[] = [
  { radius: 0.035, multiplier: 6, label: 'Cœur de cible ×6' },
  { radius: 0.08, multiplier: 3, label: 'Intérieur ×3' },
  { radius: 0.15, multiplier: 2, label: 'Cercle ×2' },
];

export const PRECISION_CHIPS = [10, 20, 50, 100] as const;

/** Multiplicateur de retour pour une distance normalisée (0 = centre parfait). */
export function precisionMultiplier(kind: PrecisionKind, distance: number): { zoneIndex: number | null; multiplier: number; label: string } {
  const zones = kind === 'barstop' ? BAR_ZONES : TARGET_ZONES;
  const d = Math.abs(distance) + 1e-9;
  for (let i = 0; i < zones.length; i++) {
    if (d <= zones[i]!.radius) return { zoneIndex: i, multiplier: zones[i]!.multiplier, label: zones[i]!.label };
  }
  return { zoneIndex: null, multiplier: 0, label: 'Hors zone' };
}

/** Règle un essai : la mise est déjà débitée, le retour est mise × multiplicateur (0 si raté). */
export function resolvePrecision(kind: PrecisionKind, position: number, staked: number): PrecisionOutcome {
  const stake = Math.max(0, Math.round(staked));
  const pos = Math.max(-1, Math.min(1, position));
  const { zoneIndex, multiplier, label } = precisionMultiplier(kind, pos);
  const returned = stake * multiplier;
  return { kind, position: pos, zoneIndex, returned, net: returned - stake, staked: stake, label, multiplier };
}

/**
 * Progression du curseur de la barre : va-et-vient sinusoïdal entre -1 et 1.
 * `t` en secondes, `period` = durée d'un aller-retour complet.
 */
export function barPosition(t: number, period = 1.6): number {
  return Math.cos((t / Math.max(0.1, period)) * Math.PI * 2);
}

/** Position pseudo-aléatoire d'un lancer sur la cible (gaussienne bornée à 1). */
export function targetThrow(rng: Rng): number {
  // Somme de 3 uniformes → distribution centrée, facile à viser mais jamais garantie.
  const u = (rng() + rng() + rng()) / 3; // moyenne 0.5, écart-type ~0.167
  const offset = (u - 0.5) * 2 * 1.25; // ±1.25
  return Math.max(-1, Math.min(1, offset));
}

/** Position du curseur de la cible (va-et-vient rapide, le joueur choisit le moment du lancer). */
export function targetPosition(t: number, period = 1.1): number {
  return Math.sin((t / Math.max(0.1, period)) * Math.PI * 2);
}

export const PRECISION_RULES: Record<PrecisionKind, string> = {
  barstop:
    'Un curseur balaie la barre de gauche à droite. Arrêtez-le au bon moment : au centre (zone parfaite) la mise est rendue ×6, ' +
    'un peu à côté ×3, plus loin ×2, sinon la mise est perdue. Chaque essai coûte la mise choisie.',
  target:
    'Le réticule oscille sur la cible : lancez au moment où il est au centre. Cœur de cible ×6, intérieur ×3, cercle ×2, ' +
    'extérieur perdu. Chaque lancer coûte la mise choisie.',
};

export const PRECISION_TITLES: Record<PrecisionKind, string> = {
  barstop: 'Arrêt parfait',
  target: 'Lancer sur cible',
};
