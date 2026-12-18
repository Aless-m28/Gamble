import type { Rng } from '../slots/rng';
import type { StorageLike } from '../economy/walletPersistence';

/**
 * Mini-jeux de précision (Phase 4c) :
 * - « Arrêt parfait » : un curseur oscille sur une barre, le joueur l’arrête au centre.
 * - « Lancer sur cible » : un curseur oscille, une cible est placée au hasard, le joueur
 *   arrête le curseur dessus.
 * Le multiplicateur de retour dépend de la distance au centre (mise × multiplicateur).
 */
export const PRECISION_BETS = [10, 20, 50, 100] as const;

export const BARSTOP_ZONES = [
  { maxDistance: 0.035, multiplier: 6, label: 'Parfait' },
  { maxDistance: 0.075, multiplier: 3, label: 'Excellent' },
  { maxDistance: 0.14, multiplier: 2, label: 'Bien' },
] as const;

export const TARGET_ZONES = [
  { maxDistance: 0.035, multiplier: 6, label: 'Parfait' },
  { maxDistance: 0.08, multiplier: 3, label: 'Excellent' },
  { maxDistance: 0.15, multiplier: 2, label: 'Bien' },
] as const;

export interface PrecisionOutcome {
  multiplier: number;
  zone: string;
  staked: number;
  returned: number;
  net: number;
  distance: number;
}

/** Position 0..1 d'un curseur qui fait des allers-retours à la vitesse `speed` (unités/s). */
export function oscillate(elapsedMs: number, speed: number): number {
  const raw = (Math.max(0, elapsedMs) / 1000) * speed;
  const phase = raw % 2;
  return phase <= 1 ? phase : 2 - phase;
}

export function precisionMultiplier(distance: number, zones: readonly { maxDistance: number; multiplier: number; label: string }[]): { multiplier: number; label: string } {
  const d = Math.abs(distance);
  for (const z of zones) if (d <= z.maxDistance + 1e-9) return { multiplier: z.multiplier, label: z.label };
  return { multiplier: 0, label: 'Raté' };
}

function settle(stake: number, distance: number, zones: readonly { maxDistance: number; multiplier: number; label: string }[]): PrecisionOutcome {
  const bet = Math.max(0, Math.round(stake));
  const d = Math.abs(distance);
  const { multiplier, label } = precisionMultiplier(d, zones);
  const returned = bet * multiplier;
  return { multiplier, zone: label, staked: bet, returned, net: returned - bet, distance: d };
}

/** Arrêt sur barre : position du curseur 0..1, centre = 0.5. */
export function resolveBarStop(position: number, stake: number): PrecisionOutcome {
  const pos = Math.max(0, Math.min(1, position));
  return settle(stake, pos - 0.5, BARSTOP_ZONES);
}

/** Cible tirée au hasard entre 0.2 et 0.8 sur la barre. */
export function randomTargetCenter(rng: Rng): number {
  return 0.2 + rng() * 0.6;
}

/** Lancer sur cible : position d'arrêt et centre de la cible, tous deux 0..1. */
export function resolveTargetThrow(cursor: number, targetCenter: number, stake: number): PrecisionOutcome {
  const c = Math.max(0, Math.min(1, cursor));
  const t = Math.max(0, Math.min(1, targetCenter));
  return settle(stake, c - t, TARGET_ZONES);
}

export const BARSTOP_RULES =
  'Un curseur fait des allers-retours sur une barre. Arrêtez-le au centre de la zone dorée. ' +
  'Au centre parfait (zone Parfait) : retour ×6 ; zone Excellent : ×3 ; zone Bien : ×2 ; ailleurs : mise perdue. ' +
  'Le curseur accélère à chaque essai : 10, 20, 50 ou 100 RC par partie.';

export const TARGET_RULES =
  'Une cible est placée au hasard sur la barre, puis un curseur oscille. Arrêtez le curseur sur la cible. ' +
  'En plein centre (Parfait) : retour ×6 ; Excellent : ×3 ; Bien : ×2 ; ailleurs : mise perdue. ' +
  'La cible et la vitesse changent à chaque lancer : 10, 20, 50 ou 100 RC par partie.';

/** Meilleur score de précision (plus petite distance) conservé dans le navigateur. */
export const PRECISION_STORAGE_KEY = 'royale-casino:v2:precision';

export interface PrecisionBest {
  barstop: number | null;
  target: number | null;
  wins: number;
}

export function defaultPrecisionBest(): PrecisionBest {
  return { barstop: null, target: null, wins: 0 };
}

export function sanitizePrecisionBest(raw: unknown): PrecisionBest {
  const base = defaultPrecisionBest();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const dist = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 ? v : null);
  return {
    barstop: dist(d.barstop),
    target: dist(d.target),
    wins: typeof d.wins === 'number' && Number.isFinite(d.wins) ? Math.max(0, Math.round(d.wins)) : 0,
  };
}

export function loadPrecisionBest(storage: StorageLike | null): PrecisionBest {
  if (!storage) return defaultPrecisionBest();
  try {
    const raw = storage.getItem(PRECISION_STORAGE_KEY);
    if (!raw) return defaultPrecisionBest();
    return sanitizePrecisionBest(JSON.parse(raw) as unknown);
  } catch {
    return defaultPrecisionBest();
  }
}

export function savePrecisionBest(storage: StorageLike | null, best: PrecisionBest): void {
  if (!storage) return;
  try {
    storage.setItem(PRECISION_STORAGE_KEY, JSON.stringify(best));
  } catch {
    // Stockage indisponible : les scores restent en mémoire.
  }
}
