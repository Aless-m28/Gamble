/**
 * Phase 28 — La vie du casino : cycle jour/nuit, foule et réaction des croupiers.
 * Données pures, testables, sans accès DOM ni Three.js.
 */

/** Un « jour casino » complet dure 6 minutes : le cycle est visible en jeu. */
export const CASINO_DAY_MS = 6 * 60 * 1000;

export type DayPhase = 'dawn' | 'day' | 'dusk' | 'night';

export interface DayMoment {
  phase: DayPhase;
  /** 0 = plein jour, 1 = nuit noire. */
  darkness: number;
  labelFr: string;
  labelEn: string;
  /** Multiplicateur d'intensité des lumières de salle (1 en plein jour, 1,35 la nuit). */
  lightGain: number;
  /** Part de la foule présente (0,55 tôt le matin, 1 le soir). */
  crowd: number;
}

const PHASE_LABEL: Record<DayPhase, [string, string]> = {
  dawn: ['Aube', 'Dawn'],
  day: ['Jour', 'Day'],
  dusk: ['Crépuscule', 'Dusk'],
  night: ['Nuit', 'Night'],
};

/** Position dans le cycle : 0 = minuit, 0,25 = 6 h, 0,5 = midi, 0,75 = 18 h. */
export function cyclePosition(nowMs: number): number {
  const t = ((nowMs % CASINO_DAY_MS) + CASINO_DAY_MS) % CASINO_DAY_MS;
  return t / CASINO_DAY_MS;
}

/** Courbe douce de l'obscurité : clair de 8 h à 18 h, nuit de 21 h à 5 h. */
export function darknessAt(nowMs: number): number {
  const p = cyclePosition(nowMs);
  // p en heures (0..24)
  const h = p * 24;
  const smooth = (t: number) => {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  };
  // 0 à 5 h : nuit ; 5 → 8 h : aube (nuit → jour) ; 8 → 18 h : jour ; 18 → 21 h : crépuscule ; 21 → 24 h : nuit.
  if (h < 5) return 1;
  if (h < 8) return 1 - smooth((h - 5) / 3);
  if (h < 18) return 0;
  if (h < 21) return smooth((h - 18) / 3);
  return 1;
}

export function dayMomentAt(nowMs: number): DayMoment {
  const p = cyclePosition(nowMs);
  const h = p * 24;
  const darkness = Math.round(darknessAt(nowMs) * 1000) / 1000;
  let phase: DayPhase;
  if (h >= 5 && h < 8) phase = 'dawn';
  else if (h >= 8 && h < 18) phase = 'day';
  else if (h >= 18 && h < 21) phase = 'dusk';
  else phase = 'night';
  const [labelFr, labelEn] = PHASE_LABEL[phase];
  // Foule : creux la nuit (0,55), pointe au crépuscule et en soirée (1).
  const evening = h >= 18 && h < 24 ? 1 : h >= 0 && h < 2 ? 0.85 : h >= 2 && h < 8 ? 0.55 : h >= 8 && h < 12 ? 0.7 : 0.85;
  return {
    phase,
    darkness,
    labelFr,
    labelEn,
    lightGain: Math.round((1 + darkness * 0.35) * 100) / 100,
    crowd: evening,
  };
}

/**
 * Ambiance lumineuse et affluence à partir d'un facteur de nuit 0..1
 * (utile aux tests et au rendu 3D qui ne calcule qu'une fois par seconde).
 */
export function lifeFromDarkness(darkness: number): { lightGain: number; crowd: number } {
  const d = Math.max(0, Math.min(1, Number.isFinite(darkness) ? darkness : 0));
  return { lightGain: Math.round((1 + d * 0.35) * 100) / 100, crowd: Math.round((0.55 + d * 0.45) * 100) / 100 };
}

/** Réaction du croupier selon le résultat de la main. */
export type DealerReaction = 'nod-win' | 'nod-lose' | 'neutral';

export function dealerReactionFor(result: 'win' | 'lose' | 'push'): DealerReaction {
  if (result === 'win') return 'nod-win';
  if (result === 'lose') return 'nod-lose';
  return 'neutral';
}

/** Durée (s) de l'acquiescement du croupier. */
export const DEALER_NOD_SECONDS = 0.9;

/** Paramètres du hochement de tête : angle max et nombre de battements. */
export function dealerNodPose(kind: 'win' | 'lose', t: number): { pitch: number; yaw: number } {
  const s = Math.max(0, Math.min(1, t / DEALER_NOD_SECONDS));
  if (s >= 1) return { pitch: 0, yaw: 0 };
  const waves = kind === 'win' ? 2 : 1;
  const env = Math.sin(Math.PI * s);
  const pitch = Math.sin(s * Math.PI * 2 * waves) * 0.22 * env;
  const yaw = kind === 'win' ? Math.sin(s * Math.PI * 2) * 0.1 : 0;
  return { pitch, yaw };
}
