import type { QualityLevel } from '../../config/settings';

/** Seuils de la qualité automatique (temps de frame moyen en ms). */
export const AUTO_DOWN_MS = 21;
export const AUTO_UP_MS = 11.5;
export const AUTO_DOWN_HOLD_MS = 2500;
export const AUTO_UP_HOLD_MS = 8000;

const ORDER: QualityLevel[] = ['low', 'medium', 'high', 'ultra'];

/** Palier immédiatement inférieur (ou identique si déjà au plus bas). */
export function lowerQuality(level: QualityLevel): QualityLevel {
  const i = ORDER.indexOf(level);
  return ORDER[Math.max(0, i - 1)] ?? level;
}

/** Palier immédiatement supérieur, plafonné par `max`. */
export function higherQuality(level: QualityLevel, max: QualityLevel): QualityLevel {
  const i = ORDER.indexOf(level);
  const cap = ORDER.indexOf(max);
  return ORDER[Math.min(cap, i + 1)] ?? level;
}

export interface AutoQualityState {
  /** Horodatage (ms) depuis lequel le temps de frame dépasse le seuil bas, sinon null. */
  slowSince: number | null;
  /** Horodatage (ms) depuis lequel le temps de frame est confortable, sinon null. */
  fastSince: number | null;
}

export function createAutoQualityState(): AutoQualityState {
  return { slowSince: null, fastSince: null };
}

export interface AutoQualityDecision {
  next: QualityLevel;
  state: AutoQualityState;
}

/**
 * Décide d'un changement de palier en qualité Auto.
 * - Baisse après AUTO_DOWN_HOLD_MS de frames moyennes > AUTO_DOWN_MS.
 * - Remonte après AUTO_UP_HOLD_MS de frames moyennes < AUTO_UP_MS (plafonné à `max`).
 * Fonction pure : appelée une fois par seconde environ par la boucle de jeu.
 */
export function autoQualityDecision(
  state: AutoQualityState,
  now: number,
  avgFrameMs: number,
  level: QualityLevel,
  max: QualityLevel,
): AutoQualityDecision {
  let { slowSince, fastSince } = state;

  if (avgFrameMs > AUTO_DOWN_MS) {
    fastSince = null;
    if (slowSince === null) slowSince = now;
    if (now - slowSince >= AUTO_DOWN_HOLD_MS) {
      const next = lowerQuality(level);
      if (next !== level) return { next, state: { slowSince: null, fastSince: null } };
    }
    return { next: level, state: { slowSince, fastSince } };
  }

  if (avgFrameMs < AUTO_UP_MS) {
    slowSince = null;
    if (fastSince === null) fastSince = now;
    if (now - fastSince >= AUTO_UP_HOLD_MS) {
      const next = higherQuality(level, max);
      if (next !== level) return { next, state: { slowSince: null, fastSince: null } };
    }
    return { next: level, state: { slowSince, fastSince } };
  }

  // Zone neutre : on oublie les compteurs.
  return { next: level, state: { slowSince: null, fastSince: null } };
}
