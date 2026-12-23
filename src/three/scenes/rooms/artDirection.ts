import type { RoomId } from '../../../data/rooms';

/**
 * Phase 22 — Direction artistique minimaliste.
 * Une seule palette par salle (noir profond + 2 accents), une brume légère,
 * un éclairage conique doux et des budgets visuels stricts par salle.
 * Toutes les salles lisent leurs couleurs ici : aucune valeur dispersée.
 */
export interface RoomArt {
  /** Nom court de la direction (diagnostic / documentation). */
  name: string;
  /** Fond de brume et couleur de brume (noir profond légèrement teinté). */
  fogColor: number;
  fogDensity: number;
  /** Matériau de lambris : marbre, bois ou laque. */
  wainscot: 'marble' | 'wood' | 'lacquer';
  /** Teinte du lambris (multiplication). */
  wainscotTint: number;
  /** Couleur des murs hauts (mate, sombre). */
  upper: number;
  /** Accent principal (liseré, signalétique, lumière clé). */
  accent: string;
  /** Accent secondaire (lumière d'appoint, reflets). */
  accent2: string;
  /** Intensité du liseré lumineux (sobre). */
  accentGlow: number;
  /** Couleur de la lumière clé conique. */
  keyLight: number;
  /** Couleur de la lumière d'appoint. */
  fillLight: number;
  /** Sol de la salle (matière unie, feutre ou marbre). */
  floor: { kind: 'felt' | 'marble' | 'wood'; color: string };
  /** Signature de texte 3D unifiée (couleur, sous-titre). */
  signColor: string;
  signSubColor: string;
}

const SIGN_SUB = '#c9c2b6';

export const ROOM_ART: Record<RoomId, RoomArt> = {
  hall: {
    name: 'Seuil d’or',
    fogColor: 0x060508,
    fogDensity: 0.007,
    wainscot: 'marble',
    wainscotTint: 0x8d8880,
    upper: 0x0a090d,
    accent: '#d4af37',
    accent2: '#efe6d4',
    accentGlow: 0.35,
    keyLight: 0xfff0dc,
    fillLight: 0xd4af37,
    floor: { kind: 'marble', color: '#0b0a0e' },
    signColor: '#e8c66a',
    signSubColor: SIGN_SUB,
  },
  slots: {
    name: 'Néon confidentiel',
    fogColor: 0x080512,
    fogDensity: 0.011,
    wainscot: 'lacquer',
    wainscotTint: 0x1c1430,
    upper: 0x090711,
    accent: '#ff3d6e',
    accent2: '#8f7bff',
    accentGlow: 0.45,
    keyLight: 0xff6f9c,
    fillLight: 0x9f8fff,
    floor: { kind: 'felt', color: '#0d0a17' },
    signColor: '#ff8aa8',
    signSubColor: SIGN_SUB,
  },
  blackjack: {
    name: 'Vert émeraude',
    fogColor: 0x050a08,
    fogDensity: 0.01,
    wainscot: 'wood',
    wainscotTint: 0x4f4032,
    upper: 0x07100c,
    accent: '#2fbf71',
    accent2: '#d9c8a6',
    accentGlow: 0.35,
    keyLight: 0xe2ffe9,
    fillLight: 0x2fbf71,
    floor: { kind: 'felt', color: '#08150f' },
    signColor: '#8ef0b8',
    signSubColor: SIGN_SUB,
  },
  poker: {
    name: 'Bleu nuit',
    fogColor: 0x050810,
    fogDensity: 0.01,
    wainscot: 'wood',
    wainscotTint: 0x3f3a3c,
    upper: 0x070c16,
    accent: '#3d8bff',
    accent2: '#d9c8a6',
    accentGlow: 0.35,
    keyLight: 0xdbe9ff,
    fillLight: 0x3d8bff,
    floor: { kind: 'felt', color: '#080d18' },
    signColor: '#8fbaff',
    signSubColor: SIGN_SUB,
  },
  roulette: {
    name: 'Rouge braise',
    fogColor: 0x0b0506,
    fogDensity: 0.01,
    wainscot: 'wood',
    wainscotTint: 0x4b2f27,
    upper: 0x100607,
    accent: '#e0362f',
    accent2: '#d4af37',
    accentGlow: 0.4,
    keyLight: 0xffe3d4,
    fillLight: 0xe0362f,
    floor: { kind: 'felt', color: '#16080a' },
    signColor: '#ff9a8f',
    signSubColor: SIGN_SUB,
  },
  craps: {
    name: 'Turquoise désert',
    fogColor: 0x050b0c,
    fogDensity: 0.01,
    wainscot: 'wood',
    wainscotTint: 0x3c3a33,
    upper: 0x061013,
    accent: '#19b8c9',
    accent2: '#e8e0cf',
    accentGlow: 0.35,
    keyLight: 0xe0fbff,
    fillLight: 0x19b8c9,
    floor: { kind: 'felt', color: '#071416' },
    signColor: '#8ceaf3',
    signSubColor: SIGN_SUB,
  },
  tournaments: {
    name: 'Violet scène',
    fogColor: 0x07050c,
    fogDensity: 0.011,
    wainscot: 'lacquer',
    wainscotTint: 0x1c1628,
    upper: 0x0a0812,
    accent: '#a45cff',
    accent2: '#e6c15c',
    accentGlow: 0.45,
    keyLight: 0xe9d9ff,
    fillLight: 0xa45cff,
    floor: { kind: 'felt', color: '#0c0a16' },
    signColor: '#cfa9ff',
    signSubColor: SIGN_SUB,
  },
  vip: {
    name: 'Bordeaux privé',
    fogColor: 0x080406,
    fogDensity: 0.011,
    wainscot: 'marble',
    wainscotTint: 0x5c4e45,
    upper: 0x110709,
    accent: '#ffcc4d',
    accent2: '#7a1c2c',
    accentGlow: 0.4,
    keyLight: 0xffe6c8,
    fillLight: 0xffb24a,
    floor: { kind: 'marble', color: '#0d0809' },
    signColor: '#ffe08a',
    signSubColor: SIGN_SUB,
  },
  bar: {
    name: 'Ambre cuivré',
    fogColor: 0x090604,
    fogDensity: 0.011,
    wainscot: 'wood',
    wainscotTint: 0x4a3624,
    upper: 0x0f0a06,
    accent: '#ff9f43',
    accent2: '#d9c8a6',
    accentGlow: 0.4,
    keyLight: 0xffd9b0,
    fillLight: 0xff9f43,
    floor: { kind: 'wood', color: '#120c07' },
    signColor: '#ffb066',
    signSubColor: SIGN_SUB,
  },
  social: {
    name: 'Terracotta calme',
    fogColor: 0x0a0706,
    fogDensity: 0.009,
    wainscot: 'marble',
    wainscotTint: 0x8a7462,
    upper: 0x120c09,
    accent: '#ff8a5c',
    accent2: '#d9c8a6',
    accentGlow: 0.35,
    keyLight: 0xffe2c8,
    fillLight: 0xff8a5c,
    floor: { kind: 'marble', color: '#100c09' },
    signColor: '#ffb38f',
    signSubColor: SIGN_SUB,
  },
  astral: {
    name: 'Violet orbital',
    fogColor: 0x050618,
    fogDensity: 0.012,
    wainscot: 'lacquer',
    wainscotTint: 0x161238,
    upper: 0x06081a,
    accent: '#8f7bff',
    accent2: '#5ad8ff',
    accentGlow: 0.45,
    keyLight: 0xc9bcff,
    fillLight: 0x5ad8ff,
    floor: { kind: 'felt', color: '#080a20' },
    signColor: '#b7a8ff',
    signSubColor: '#8fe8ff',
  },
  taverne: {
    name: 'Ambre marin',
    fogColor: 0x090503,
    fogDensity: 0.012,
    wainscot: 'wood',
    wainscotTint: 0x3c2617,
    upper: 0x0e0805,
    accent: '#ffb25e',
    accent2: '#b89b6a',
    accentGlow: 0.4,
    keyLight: 0xffd2a0,
    fillLight: 0xffb25e,
    floor: { kind: 'wood', color: '#110a06' },
    signColor: '#ffcf8f',
    signSubColor: SIGN_SUB,
  },
  cabaret: {
    name: 'Or, velours et scène',
    fogColor: 0x080604,
    fogDensity: 0.012,
    wainscot: 'lacquer',
    wainscotTint: 0x2a1a18,
    upper: 0x0b0707,
    accent: '#f6c453',
    accent2: '#b3203a',
    accentGlow: 0.5,
    keyLight: 0xffe4b8,
    fillLight: 0xf6c453,
    floor: { kind: 'marble', color: '#0d0908' },
    signColor: '#ffe08a',
    signSubColor: '#f6c453',
  },
  prestige: {
    name: 'Or et pourpre',
    fogColor: 0x060509,
    fogDensity: 0.011,
    wainscot: 'marble',
    wainscotTint: 0x2b2530,
    upper: 0x09070d,
    accent: '#e6c15c',
    accent2: '#7a1c2c',
    accentGlow: 0.4,
    keyLight: 0xffe0b0,
    fillLight: 0xffc27a,
    floor: { kind: 'marble', color: '#0b090e' },
    signColor: '#f1d48a',
    signSubColor: '#e6c15c',
  },
  lagoon: {
    name: 'Lagon bleu-vert',
    fogColor: 0x041416,
    fogDensity: 0.014,
    wainscot: 'wood',
    wainscotTint: 0x234b4a,
    upper: 0x06171a,
    accent: '#19c7c0',
    accent2: '#8ff7ef',
    accentGlow: 0.4,
    keyLight: 0x9ff5e8,
    fillLight: 0x19c7c0,
    floor: { kind: 'wood', color: '#07181a' },
    signColor: '#8ff7ef',
    signSubColor: '#ffd166',
  },
  belvedere: {
    name: 'Nuit vitrée',
    fogColor: 0x050914,
    fogDensity: 0.01,
    wainscot: 'marble',
    wainscotTint: 0x3e4c66,
    upper: 0x060a16,
    accent: '#7fb6ff',
    accent2: '#e6c15c',
    accentGlow: 0.4,
    keyLight: 0xdbe9ff,
    fillLight: 0x7fb6ff,
    floor: { kind: 'marble', color: '#070b16' },
    signColor: '#b8d6ff',
    signSubColor: '#e6c15c',
  },
  studio: {
    name: 'Plateau télévisé',
    fogColor: 0x0b0714,
    fogDensity: 0.012,
    wainscot: 'lacquer',
    wainscotTint: 0x241a32,
    upper: 0x0a0714,
    accent: '#ff4d8d',
    accent2: '#5ad8ff',
    accentGlow: 0.5,
    keyLight: 0xffe6f0,
    fillLight: 0xff4d8d,
    floor: { kind: 'marble', color: '#0e0a16' },
    signColor: '#ff8fb8',
    signSubColor: '#ffd166',
  },
  encheres: {
    name: 'Or et cramoisi',
    fogColor: 0x120b08,
    fogDensity: 0.013,
    wainscot: 'wood',
    wainscotTint: 0x3a2416,
    upper: 0x140c08,
    accent: '#e0a13c',
    accent2: '#ffb347',
    accentGlow: 0.5,
    keyLight: 0xffe6c4,
    fillLight: 0xffb347,
    floor: { kind: 'wood', color: '#1c120c' },
    signColor: '#ffd88a',
    signSubColor: '#ffb347',
  },
  // Phase 39 — trois nouvelles salles thématiques.
  neon80: {
    name: 'Néon 80',
    fogColor: 0x0e0518,
    fogDensity: 0.015,
    wainscot: 'lacquer',
    wainscotTint: 0x2a1740,
    upper: 0x0c0616,
    accent: '#ff2bd6',
    accent2: '#22e6ff',
    accentGlow: 0.6,
    keyLight: 0xff7ae4,
    fillLight: 0x25d9ff,
    floor: { kind: 'marble', color: '#100a1c' },
    signColor: '#ff6ae6',
    signSubColor: '#8ef4ff',
  },
  vista: {
    name: 'Terrasse Vista',
    fogColor: 0x050b16,
    fogDensity: 0.01,
    wainscot: 'marble',
    wainscotTint: 0x5c6470,
    upper: 0x070d18,
    accent: '#38cfff',
    accent2: '#ffe2a8',
    accentGlow: 0.45,
    keyLight: 0xffe9cc,
    fillLight: 0x49b8ff,
    floor: { kind: 'wood', color: '#3a2a1e' },
    signColor: '#7fdcff',
    signSubColor: '#d8e8ff',
  },
  highroller: {
    name: 'Cercle d’Or',
    fogColor: 0x08060a,
    fogDensity: 0.012,
    wainscot: 'marble',
    wainscotTint: 0x8a7752,
    upper: 0x0b0810,
    accent: '#f2c14e',
    accent2: '#b0182e',
    accentGlow: 0.45,
    keyLight: 0xffe1a8,
    fillLight: 0xd9a13a,
    floor: { kind: 'marble', color: '#0d0a0e' },
    signColor: '#f6d77a',
    signSubColor: '#e0cba0',
  },
  // Phase 48 — Le Stud : Art déco nuit bleue et or.
  stud: {
    name: 'Nuit bleue et or',
    fogColor: 0x060a18,
    fogDensity: 0.013,
    wainscot: 'lacquer',
    wainscotTint: 0x14203c,
    upper: 0x070c1c,
    accent: '#e6c15c',
    accent2: '#3c5fd9',
    accentGlow: 0.42,
    keyLight: 0xffe6b8,
    fillLight: 0x4a6eff,
    floor: { kind: 'marble', color: '#070c1b' },
    signColor: '#f2d27a',
    signSubColor: '#a9c4ff',
  },
};

/** Budgets visuels par salle (après fusion statique, hors PNJ et machines à sous dynamiques). */
export const VISUAL_BUDGET = {
  /** Nombre maximal de maillages (draw calls statiques fusionnés) par salle, hors machines à sous. */
  maxMeshesPerRoom: 55,
  /** Nombre maximal de triangles du décor par salle, hors machines à sous. */
  maxTrianglesPerRoom: 50_000,
  /** Nombre maximal de lumières par salle (clé + appoint ; 3 suspensions pour les machines). */
  maxLightsPerRoom: 3,
  /** Nombre maximal de matériaux distincts par salle, hors machines à sous. */
  maxMaterialsPerRoom: 55,
  /** Salle des machines Phase 23 : 12 machines légères + décor, < 150 draw calls et < 150 000 triangles. */
  maxSlotsMeshes: 150,
  maxSlotsTriangles: 150_000,
  /** Plafond du nombre de particules DOM simultanées (VFX). */
  maxParticles: 24,
} as const;

export function roomArt(roomId: RoomId): RoomArt {
  return ROOM_ART[roomId];
}

/** Brume par salle : remplace l'ancienne brume unique du couloir. */
export function roomFog(roomId: RoomId): { color: number; density: number } {
  const art = ROOM_ART[roomId];
  return { color: art.fogColor, density: art.fogDensity };
}
