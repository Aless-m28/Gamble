import { randomInt, type Rng } from '../../slots/rng';

/**
 * Phase 30 — Roue du Grand Soir : 12 secteurs équiprobables, mise fixe de 20 RC.
 * Multiplicateurs : 0, ×0,5, ×1, ×2, ×3. Retour théorique = 11 / 12 = 91,67 %.
 * La roue n'ouvre que pendant Le Grand Soir (20 h – 23 h, ou horloge forcée ?p29=21).
 */
export const ROUE_SOIR_STAKE = 20;
export const ROUE_SOIR_SECTORS = [0, 0.5, 1, 2, 0, 1, 0, 3, 0.5, 1, 2, 0] as const;
export const ROUE_SOIR_RTP = ROUE_SOIR_SECTORS.reduce<number>((sum, m) => sum + m, 0) / ROUE_SOIR_SECTORS.length;

export interface RoueSoirSpin {
  sector: number;
  multiplier: number;
  stake: number;
  returned: number;
  net: number;
}

export function spinRoueSoir(rng: Rng, stake: number = ROUE_SOIR_STAKE): RoueSoirSpin {
  const sector = randomInt(rng, ROUE_SOIR_SECTORS.length);
  const multiplier = ROUE_SOIR_SECTORS[sector] ?? 0;
  const returned = Math.round(stake * multiplier);
  return { sector, multiplier, stake, returned, net: returned - stake };
}

export function roueSoirSectorLabel(multiplier: number): string {
  if (multiplier <= 0) return 'Perdu';
  if (multiplier < 1) return '×0,5';
  return `×${multiplier}`;
}
