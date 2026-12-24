/** Paramètres globaux du jeu : qualité graphique, joueur, contrôles. */

export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';
/** Mode de qualité : un palier fixe, ou « auto » qui s'adapte au temps de frame. */
export type QualityMode = 'auto' | QualityLevel;

/** Réglages de qualité appliqués à la volée à la scène déjà construite. */
export interface QualityRuntime {
  floorReflection: boolean;
  reflectionInterval: number;
}

export interface QualityPreset {
  label: string;
  pixelRatio: number;
  antialias: boolean;
  shadows: boolean;
  shadowMapSize: number;
  bloom: boolean;
  bloomStrength: number;
  /** Échelle de résolution du bloom par rapport à l'écran (0.5 = demi-résolution). */
  bloomScale: number;
  floorReflection: boolean;
  reflectionSize: number;
  /** Une frame sur N maximum est rendue dans le miroir du sol (1 = chaque frame). */
  reflectionInterval: number;
  envIntensity: number;
  maxTouchLookSpeed: number;
}

export const QUALITY_PRESETS: Record<QualityLevel, QualityPreset> = {
  low: {
    label: 'Faible',
    pixelRatio: 0.8,
    antialias: false,
    shadows: false,
    shadowMapSize: 512,
    bloom: false,
    bloomStrength: 0.14,
    bloomScale: 0.4,
    floorReflection: false,
    reflectionSize: 256,
    reflectionInterval: 8,
    envIntensity: 0.8,
    maxTouchLookSpeed: 1,
  },
  medium: {
    label: 'Moyenne',
    pixelRatio: 1,
    antialias: true,
    shadows: false,
    shadowMapSize: 1024,
    bloom: true,
    bloomStrength: 0.18,
    bloomScale: 0.5,
    floorReflection: false,
    reflectionSize: 256,
    reflectionInterval: 4,
    envIntensity: 0.98,
    maxTouchLookSpeed: 1,
  },
  high: {
    label: 'Élevée',
    pixelRatio: 1.5,
    antialias: true,
    shadows: true,
    shadowMapSize: 2048,
    bloom: true,
    bloomStrength: 0.22,
    bloomScale: 0.55,
    floorReflection: false,
    reflectionSize: 512,
    reflectionInterval: 2,
    envIntensity: 1.1,
    maxTouchLookSpeed: 1,
  },
  ultra: {
    label: 'Ultra',
    pixelRatio: 2,
    antialias: true,
    shadows: true,
    shadowMapSize: 2048,
    bloom: true,
    bloomStrength: 0.25,
    bloomScale: 0.6,
    floorReflection: false,
    reflectionSize: 512,
    reflectionInterval: 1,
    envIntensity: 1.18,
    maxTouchLookSpeed: 1,
  },
};

export const QUALITY_ORDER: QualityLevel[] = ['low', 'medium', 'high', 'ultra'];
export const QUALITY_MODE_ORDER: QualityMode[] = ['auto', 'low', 'medium', 'high', 'ultra'];

/** Qualité « maximale » utilisée pour construire la scène une seule fois (tout est créé, puis activé/désactivé à la volée). */
export const BUILD_PRESET: QualityPreset = {
  ...QUALITY_PRESETS.high,
  shadows: true,
  floorReflection: true,
  reflectionSize: 512,
  pixelRatio: 1.5,
};

/** Réglages persistés (qualité choisie). */
const SETTINGS_STORAGE_KEY = 'royale-casino:v2:settings';

export function loadQualityMode(fallback: QualityMode = 'auto'): QualityMode {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as { qualityMode?: string };
    const mode = parsed.qualityMode;
    if (mode === 'auto' || mode === 'low' || mode === 'medium' || mode === 'high' || mode === 'ultra') return mode;
  } catch {
    // stockage indisponible : on garde la valeur par défaut
  }
  return fallback;
}

export function saveQualityMode(mode: QualityMode): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ qualityMode: mode }));
  } catch {
    // stockage indisponible ou plein : sans conséquence
  }
}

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
export interface DeviceQualityCaps {
  coarse: boolean;
  cores: number;
  memoryGb: number;
  width: number;
  height: number;
  saveData?: boolean;
}

/** Lot 26 — palier par défaut : petit écran OU appareil tactile peu puissant → faible. */
export function detectDefaultQualityFor(caps: DeviceQualityCaps): QualityLevel {
  const shortSide = Math.min(caps.width, caps.height);
  const smallScreen = shortSide <= 500 || caps.width < 700;
  if (caps.saveData) return 'low';
  if (caps.coarse) {
    if (smallScreen || caps.cores <= 4 || caps.memoryGb <= 4) return 'low';
    return 'medium';
  }
  if (smallScreen) return 'low';
  if (caps.cores <= 4 || caps.memoryGb <= 4) return 'medium';
  return 'high';
}

/** Lot 26 — résolution plafonnée pour les scènes 3D secondaires (tables entre amis, bonus). */
export function cappedPixelRatio(dpr: number, low: boolean, width: number, height: number): number {
  const shortSide = Math.min(width, height);
  const max = low || shortSide <= 500 || width < 700 ? 0.85 : 1.5;
  return Math.min(Math.max(0.5, dpr || 1), max);
}

export function detectDefaultQuality(): QualityLevel {
  if (typeof window === 'undefined') return 'high';
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return detectDefaultQualityFor({
    coarse: window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window,
    cores: nav.hardwareConcurrency ?? 4,
    memoryGb: nav.deviceMemory ?? 4,
    width: window.innerWidth || 1280,
    height: window.innerHeight || 800,
    saveData: nav.connection?.saveData === true,
  });
}

export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  // `?touch=1` force l'interface tactile (tablettes hybrides, tests).
  if (new URLSearchParams(window.location.search).has('touch')) return true;
  return window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
}
