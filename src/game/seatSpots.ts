/**
 * Emplacements des sièges « habitables » : tabourets du bar Le Royale et
 * transats du Lagon. Partagés par le décor, la caméra et les interactions pour
 * rester alignés au centimètre.
 */

/** Abscisse des tabourets (devant le comptoir du bar, bx - 1.45 avec bx = 34.6). */
export const BAR_STOOL_X = 33.15;

/** Trois tabourets libres le long du comptoir (z croissants). */
export const BAR_STOOL_ZS = [9.2, 12, 14.8] as const;

export interface SunbedSpot {
  x: number;
  z: number;
  /** Lacet de la caméra allongée, tournée vers le bassin central (76 ; 12,5). */
  yaw: number;
}

/** Quatre transats au bord sud du bassin du Lagon, regard vers l'eau. */
export const SUNBED_SPOTS: readonly SunbedSpot[] = [
  { x: 71, z: 8.2, yaw: -2.28 },
  { x: 73, z: 8.2, yaw: -2.53 },
  { x: 79, z: 8.2, yaw: 2.53 },
  { x: 81, z: 8.2, yaw: 2.28 },
];
