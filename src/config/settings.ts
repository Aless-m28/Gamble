/** Paramètres globaux du jeu : qualité graphique, joueur, contrôles. */

export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';

export interface QualityPreset {
  label: string;
  pixelRatio: number;
  antialias: boolean;
  shadows: boolean;
  shadowMapSize: number;
  bloom: boolean;
  bloomStrength: number;
  floorReflection: boolean;
  reflectionSize: number;
  envIntensity: number;
  maxTouchLookSpeed: number;
}

export const QUALITY_PRESETS: Record<QualityLevel, QualityPreset> = {
  low: {
    label: 'Faible',
    pixelRatio: 1,
    antialias: false,
    shadows: false,
    shadowMapSize: 512,
    bloom: false,
    bloomStrength: 0.16,
    floorReflection: false,
    reflectionSize: 256,
    envIntensity: 0.62,
    maxTouchLookSpeed: 1,
  },
  medium: {
    label: 'Moyenne',
    pixelRatio: 1.25,
    antialias: true,
    shadows: false,
    shadowMapSize: 1024,
    bloom: true,
    bloomStrength: 0.19,
    floorReflection: false,
    reflectionSize: 256,
    envIntensity: 0.7,
    maxTouchLookSpeed: 1,
  },
  high: {
    label: 'Élevée',
    pixelRatio: 1.6,
    antialias: true,
    shadows: true,
    shadowMapSize: 1024,
    bloom: true,
    bloomStrength: 0.23,
    floorReflection: true,
    reflectionSize: 512,
    envIntensity: 0.78,
    maxTouchLookSpeed: 1,
  },
  ultra: {
    label: 'Ultra',
    pixelRatio: 2,
    antialias: true,
    shadows: true,
    shadowMapSize: 2048,
    bloom: true,
    bloomStrength: 0.27,
    floorReflection: true,
    reflectionSize: 1024,
    envIntensity: 0.86,
    maxTouchLookSpeed: 1,
  },
};

export const QUALITY_ORDER: QualityLevel[] = ['low', 'medium', 'high', 'ultra'];

/** Contrôles du joueur (unités : mètres, secondes). */
export const PLAYER = {
  eyeHeight: 1.68,
  radius: 0.38,
  walkSpeed: 4.4,
  acceleration: 22,
  damping: 12,
  mouseSensitivity: 0.0021,
  touchLookSensitivity: 0.0052,
  pitchLimit: Math.PI / 2 - 0.06,
  interactDistance: 3.2,
  interactAngle: Math.cos(0.5),
  bobAmplitude: 0.028,
  bobFrequency: 8.5,
} as const;

export const GAME_INFO = {
  title: 'Royale Casino',
  tagline: 'Le grand casino 3D — en monnaie virtuelle uniquement',
  creditsBody:
    'Royale Casino est un jeu de divertissement. Toute la monnaie du jeu (Royal Chips) est virtuelle et offerte : elle ne peut jamais être achetée, vendue ou échangée contre de l’argent réel. Aucun dépôt, aucun retrait, aucun paiement.',
  startingChips: 10_000,
  currency: 'Royal Chips',
} as const;

/** Détecte un appareil tactile / mobile pour choisir la qualité par défaut. */
export function detectDefaultQuality(): QualityLevel {
  if (typeof window === 'undefined') return 'high';
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency ?? 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  if (coarse && (cores <= 4 || memory <= 3)) return 'low';
  if (coarse) return 'medium';
  if (cores <= 4 || memory <= 4) return 'medium';
  return 'high';
}

export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  // `?touch=1` force l'interface tactile (tablettes hybrides, tests).
  if (new URLSearchParams(window.location.search).has('touch')) return true;
  return window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
}
