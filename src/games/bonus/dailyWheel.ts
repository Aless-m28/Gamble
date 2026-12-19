import { randomInt, type Rng } from '../../slots/rng';

/**
 * Roue de la fortune quotidienne (Phase bonus 8) : un seul tour par jour
 * calendaire local, récompense en Royal Chips ou clé de coffre, anti-abus
 * par date persistée. Le résultat est tiré par le serveur en mode en ligne.
 */
export interface WheelSegment {
  id: string;
  label: string;
  kind: 'rc' | 'key';
  amount: number;
  color: string;
  weight: number;
}

export const DAILY_WHEEL_SEGMENTS: readonly WheelSegment[] = [
  { id: 'rc-20', label: '20 RC', kind: 'rc', amount: 20, color: '#3a2a6a', weight: 20 },
  { id: 'rc-50', label: '50 RC', kind: 'rc', amount: 50, color: '#1f6a4a', weight: 18 },
  { id: 'rc-30', label: '30 RC', kind: 'rc', amount: 30, color: '#7a3c20', weight: 18 },
  { id: 'rc-100', label: '100 RC', kind: 'rc', amount: 100, color: '#8a1f33', weight: 12 },
  { id: 'key-1', label: 'Clé de coffre', kind: 'key', amount: 1, color: '#3d5a8a', weight: 8 },
  { id: 'rc-250', label: '250 RC', kind: 'rc', amount: 250, color: '#9a7a1e', weight: 4 },
  { id: 'rc-40', label: '40 RC', kind: 'rc', amount: 40, color: '#5a2a6a', weight: 16 },
  { id: 'rc-500', label: '500 RC', kind: 'rc', amount: 500, color: '#b8860b', weight: 4 },
];

/** Clé de jour calendaire local (AAAA-MM-JJ) : sert de garde « un tour par jour ». */
export function dayKey(at: number | Date = Date.now()): string {
  const d = at instanceof Date ? at : new Date(at);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function canSpinWheel(lastSpinDay: string | null | undefined, now: number | Date = Date.now()): boolean {
  if (!lastSpinDay) return true;
  return lastSpinDay !== dayKey(now);
}

/** Temps restant avant le prochain tour (minuit local suivant). */
export function msUntilNextWheel(now: number | Date = Date.now()): number {
  const d = now instanceof Date ? now : new Date(now);
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0);
  return Math.max(0, next.getTime() - d.getTime());
}

/** Index du segment tiré selon les poids (déterministe pour un RNG donné). */
export function pickWheelIndex(rng: Rng): number {
  const total = DAILY_WHEEL_SEGMENTS.reduce((sum, s) => sum + s.weight, 0);
  let roll = randomInt(rng, total);
  for (let i = 0; i < DAILY_WHEEL_SEGMENTS.length; i += 1) {
    roll -= DAILY_WHEEL_SEGMENTS[i]!.weight;
    if (roll < 0) return i;
  }
  return DAILY_WHEEL_SEGMENTS.length - 1;
}

/** Angle (degrés) pour que le segment `index` s'arrête sous le pointeur (en haut). */
export function wheelTargetAngle(index: number, turns = 0): number {
  const segment = 360 / DAILY_WHEEL_SEGMENTS.length;
  return turns * 360 + (360 - (index * segment + segment / 2));
}
