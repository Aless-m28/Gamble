/**
 * Phase 41 — Zoom caméra (molette souris et pincement tactile).
 * Fonctions pures : décalage de champ de vision (FOV) borné pour éviter les
 * extrêmes, conversion de la molette et du pincement en delta de zoom.
 * Convention : un offset négatif réduit le FOV (zoom avant), positif (zoom arrière).
 */
export const ZOOM_MIN_OFFSET = -24;
export const ZOOM_MAX_OFFSET = 30;
export const ZOOM_WHEEL_SENSITIVITY = 0.035;
export const ZOOM_PINCH_SENSITIVITY = 0.12;
export const ZOOM_PINCH_STEP_MAX = 6;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampZoomOffset(offset: number): number {
  if (!Number.isFinite(offset)) return 0;
  return clamp(offset, ZOOM_MIN_OFFSET, ZOOM_MAX_OFFSET);
}

/** FOV effectif pour un FOV de base et un décalage de zoom, borné entre 32° et 88°. */
export function zoomFov(baseFov: number, offset: number): number {
  const base = Number.isFinite(baseFov) ? baseFov : 57;
  return clamp(base + clampZoomOffset(offset), 32, 88);
}

/** Delta de zoom produit par la molette (deltaY > 0 = dézoomer). */
export function wheelZoomDelta(deltaY: number): number {
  if (!Number.isFinite(deltaY)) return 0;
  return clamp(deltaY, -240, 240) * ZOOM_WHEEL_SENSITIVITY;
}

/** Delta de zoom produit par un pincement : écarter les doigts (distance ↑) zoome avant. */
export function pinchZoomDelta(previousDistance: number, distance: number): number {
  if (!Number.isFinite(previousDistance) || !Number.isFinite(distance) || previousDistance <= 0 || distance <= 0) return 0;
  return clamp((previousDistance - distance) * ZOOM_PINCH_SENSITIVITY, -ZOOM_PINCH_STEP_MAX, ZOOM_PINCH_STEP_MAX);
}
