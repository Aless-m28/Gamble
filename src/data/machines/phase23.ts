import type { PaylineDef, SlotMachineConfig } from '../../slots/types';
import { buildStrip } from '../../slots/stripBuilder';
import { STANDARD_BET_STEPS } from './shared';

/** Construit N bandes déterministes (mêmes poids, graines distinctes). */
function stripsFor(
  weights: ReadonlyArray<readonly [string, number]>,
  length: number,
  seeds: readonly number[],
): string[][] {
  return seeds.map((seed) => buildStrip(weights, length, seed));
}

/** 10 lignes d'une grille 5×3 (une rangée par rouleau, 0 = haut, 2 = bas). */
export const FIVE_LINES: readonly PaylineDef[] = [
  { id: 1, name: 'Milieu', rows: [1, 1, 1, 1, 1] },
  { id: 2, name: 'Haut', rows: [0, 0, 0, 0, 0] },
  { id: 3, name: 'Bas', rows: [2, 2, 2, 2, 2] },
  { id: 4, name: 'V', rows: [0, 1, 2, 1, 0] },
  { id: 5, name: 'Λ', rows: [2, 1, 0, 1, 2] },
  { id: 6, name: 'Zigzag', rows: [1, 0, 1, 0, 1] },
  { id: 7, name: 'Zigzag bas', rows: [1, 2, 1, 2, 1] },
  { id: 8, name: 'Montée', rows: [0, 0, 1, 2, 2] },
  { id: 9, name: 'Descente', rows: [2, 2, 1, 0, 0] },
  { id: 10, name: 'Croix', rows: [0, 2, 0, 2, 0] },
];

/**
 * Phase 23 — Royal Five : 5 rouleaux × 3 rangées, 10 lignes.
 * RTP affiché : lignes (hors jackpot progressif).
 */
export const royalFive: SlotMachineConfig = {
  id: 'royal-five',
  name: 'Royal Five',
  tagline: 'Cinq rouleaux, dix lignes, le grand jeu du Royale.',
  reels: 5,
  rows: 3,
  symbols: [
    { id: 'spade', label: 'Pique', art: 'spade', color: '#1b1b22', glow: '#9fb0cf' },
    { id: 'club', label: 'Trèfle', art: 'club', color: '#12241a', glow: '#49c98a' },
    { id: 'heart', label: 'Cœur', art: 'heart', color: '#8e1424', glow: '#ff4a66' },
    { id: 'diamond', label: 'Carreau', art: 'diamond', color: '#1c3a6b', glow: '#6fb7ff' },
    { id: 'star', label: 'Étoile', art: 'star', color: '#c98a12', glow: '#ffd45e' },
    { id: 'crown', label: 'Couronne', art: 'crown', color: '#e0b24a', glow: '#ffe9a8' },
  ],
  strips: stripsFor(
    [
      ['spade', 5],
      ['club', 4],
      ['heart', 3],
      ['diamond', 2],
      ['star', 2],
      ['crown', 1],
    ],
    12,
    [2301, 2311, 2321, 2333, 2347],
  ),
  paylines: FIVE_LINES,
  paytable: [
    { symbol: 'crown', count: 5, multiplier: 1485 },
    { symbol: 'crown', count: 4, multiplier: 180 },
    { symbol: 'crown', count: 3, multiplier: 33 },
    { symbol: 'crown', count: 2, multiplier: 5 },
    { symbol: 'star', count: 5, multiplier: 530 },
    { symbol: 'star', count: 4, multiplier: 75 },
    { symbol: 'star', count: 3, multiplier: 15 },
    { symbol: 'diamond', count: 5, multiplier: 300 },
    { symbol: 'diamond', count: 4, multiplier: 43 },
    { symbol: 'diamond', count: 3, multiplier: 8 },
    { symbol: 'heart', count: 5, multiplier: 180 },
    { symbol: 'heart', count: 4, multiplier: 26 },
    { symbol: 'heart', count: 3, multiplier: 5 },
    { symbol: 'club', count: 5, multiplier: 115 },
    { symbol: 'club', count: 4, multiplier: 16 },
    { symbol: 'club', count: 3, multiplier: 3 },
    { symbol: 'spade', count: 5, multiplier: 75 },
    { symbol: 'spade', count: 4, multiplier: 10 },
    { symbol: 'spade', count: 3, multiplier: 2 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'crown', row: 1, contributionRate: 0.02, seed: 5000 },
  rtp: 0.95,
  theme: {
    accent: '#b98a2e',
    accentEmissive: '#ffd98a',
    body: '#0b0a0c',
    headerText: 'ROYAL FIVE',
    panel: '#100e0b',
    glow: '#e6c37a',
  },
  music: {
    title: 'Cinq Royales',
    bpm: 108,
    notes: [261.63, 329.63, 392.0, 523.25, 659.25],
    wave: 'triangle',
  },
};

/**
 * Phase 23 — Double Bonus : 3 rouleaux, 2 symboles bonus ou plus doublent les
 * gains de lignes ; 3 bonus ajoutent 10 fois la mise totale.
 */
export const doubleBonus: SlotMachineConfig = {
  id: 'double-bonus',
  name: 'Double Bonus',
  tagline: 'Deux bonus doublent vos lignes, trois bonus font sauter la banque.',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'spade', label: 'Pique', art: 'spade', color: '#1b1b22', glow: '#9fb0cf' },
    { id: 'club', label: 'Trèfle', art: 'club', color: '#12241a', glow: '#49c98a' },
    { id: 'diamond', label: 'Carreau', art: 'diamond', color: '#8e1424', glow: '#ff4a66' },
    { id: 'seven', label: 'Sept', art: 'seven', color: '#c8961e', glow: '#ffd45e' },
    { id: 'bonus', label: 'Bonus', art: 'star', color: '#d4a53a', glow: '#ffe9a8' },
  ],
  strips: stripsFor(
    [
      ['spade', 4],
      ['club', 3],
      ['diamond', 2],
      ['seven', 1],
      ['bonus', 1],
    ],
    12,
    [3111, 3221, 3331],
  ),
  paylines: [
    { id: 1, name: 'Milieu', rows: [1, 1, 1] },
    { id: 2, name: 'Haut', rows: [0, 0, 0] },
    { id: 3, name: 'Bas', rows: [2, 2, 2] },
    { id: 4, name: 'V', rows: [0, 1, 2] },
    { id: 5, name: 'Λ', rows: [2, 1, 0] },
  ],
  paytable: [
    { symbol: 'seven', count: 3, multiplier: 54 },
    { symbol: 'bonus', count: 3, multiplier: 7 },
    { symbol: 'diamond', count: 3, multiplier: 22 },
    { symbol: 'club', count: 3, multiplier: 11 },
    { symbol: 'spade', count: 3, multiplier: 5 },
    { symbol: 'seven', count: 2, multiplier: 2 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'seven', row: 1, contributionRate: 0.03, seed: 1200 },
  feature: { kind: 'double-bonus', symbol: 'bonus', bonusMultiplier: 2, tripleMultiplier: 7 },
  rtp: 0.93,
  theme: {
    accent: '#c8102e',
    accentEmissive: '#ff5a6e',
    body: '#0c0909',
    headerText: 'DOUBLE BONUS',
    panel: '#130c0b',
    glow: '#ff6b7a',
  },
  music: {
    title: 'Double Étincelle',
    bpm: 112,
    notes: [293.66, 349.23, 440.0, 587.33, 698.46],
    wave: 'square',
  },
};

/**
 * Phase 23 — Couronne Expansible : une couronne sur la rangée centrale
 * remplit toute la colonne avant le calcul des lignes.
 */
export const expandingCrown: SlotMachineConfig = {
  id: 'expanding-crown',
  name: 'Couronne Expansible',
  tagline: 'Une couronne au centre s’étire et remplit toute la colonne.',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'spade', label: 'Pique', art: 'spade', color: '#1b1b22', glow: '#9fb0cf' },
    { id: 'club', label: 'Trèfle', art: 'club', color: '#12241a', glow: '#49c98a' },
    { id: 'diamond', label: 'Carreau', art: 'diamond', color: '#8e1424', glow: '#ff4a66' },
    { id: 'star', label: 'Étoile', art: 'star', color: '#1f6f7a', glow: '#5fe6ff' },
    { id: 'crown', label: 'Couronne', art: 'crown', color: '#d4a53a', glow: '#ffe08a' },
  ],
  strips: stripsFor(
    [
      ['spade', 4],
      ['club', 3],
      ['diamond', 2],
      ['star', 2],
      ['crown', 1],
    ],
    12,
    [4111, 4221, 4331],
  ),
  paylines: [
    { id: 1, name: 'Milieu', rows: [1, 1, 1] },
    { id: 2, name: 'Haut', rows: [0, 0, 0] },
    { id: 3, name: 'Bas', rows: [2, 2, 2] },
    { id: 4, name: 'V', rows: [0, 1, 2] },
    { id: 5, name: 'Λ', rows: [2, 1, 0] },
  ],
  paytable: [
    { symbol: 'crown', count: 3, multiplier: 100 },
    { symbol: 'star', count: 3, multiplier: 49 },
    { symbol: 'diamond', count: 3, multiplier: 17 },
    { symbol: 'club', count: 3, multiplier: 12 },
    { symbol: 'spade', count: 3, multiplier: 6 },
    { symbol: 'crown', count: 2, multiplier: 2 },
    { symbol: 'star', count: 2, multiplier: 1 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'crown', row: 1, contributionRate: 0.03, seed: 1000 },
  feature: { kind: 'expanding', symbol: 'crown' },
  rtp: 0.95,
  theme: {
    accent: '#7a4bd6',
    accentEmissive: '#b68cff',
    body: '#0a080e',
    headerText: 'COURONNE EXPANSIBLE',
    panel: '#100c18',
    glow: '#c3a0ff',
  },
  music: {
    title: 'Couronne Large',
    bpm: 100,
    notes: [220.0, 277.18, 329.63, 440.0, 554.37],
    wave: 'sine',
  },
};

/**
 * Phase 23 — Jackpot Commun : la cagnotte commune de la salle (alimentée par
 * les 12 machines) peut tomber au hasard sur chaque tour, une chance sur 5 000.
 */
export const sharedJackpot: SlotMachineConfig = {
  id: 'shared-jackpot',
  name: 'Jackpot Commun',
  tagline: 'La cagnotte de toute la salle peut tomber à chaque tour.',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'spade', label: 'Pique', art: 'spade', color: '#1b1b22', glow: '#9fb0cf' },
    { id: 'club', label: 'Trèfle', art: 'club', color: '#12241a', glow: '#49c98a' },
    { id: 'diamond', label: 'Carreau', art: 'diamond', color: '#8e1424', glow: '#ff4a66' },
    { id: 'star', label: 'Étoile', art: 'star', color: '#1f7a8a', glow: '#5fe6ff' },
    { id: 'seven', label: 'Sept', art: 'seven', color: '#c8961e', glow: '#ffd45e' },
  ],
  strips: stripsFor(
    [
      ['spade', 4],
      ['club', 3],
      ['diamond', 2],
      ['star', 2],
      ['seven', 1],
    ],
    12,
    [5111, 5221, 5331],
  ),
  paylines: [
    { id: 1, name: 'Milieu', rows: [1, 1, 1] },
    { id: 2, name: 'Haut', rows: [0, 0, 0] },
    { id: 3, name: 'Bas', rows: [2, 2, 2] },
    { id: 4, name: 'V', rows: [0, 1, 2] },
    { id: 5, name: 'Λ', rows: [2, 1, 0] },
  ],
  paytable: [
    { symbol: 'seven', count: 3, multiplier: 174 },
    { symbol: 'star', count: 3, multiplier: 62 },
    { symbol: 'diamond', count: 3, multiplier: 27 },
    { symbol: 'club', count: 3, multiplier: 11 },
    { symbol: 'spade', count: 3, multiplier: 6 },
    { symbol: 'seven', count: 2, multiplier: 2 },
    { symbol: 'star', count: 2, multiplier: 1 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'seven', row: 1, contributionRate: 0.02, seed: 5000 },
  feature: { kind: 'shared-jackpot', chance: 0.0002 },
  rtp: 0.94,
  theme: {
    accent: '#19b8c9',
    accentEmissive: '#6ff0ff',
    body: '#080c0d',
    headerText: 'JACKPOT COMMUN',
    panel: '#0a1315',
    glow: '#7ae9ff',
  },
  music: {
    title: 'Cagnotte Commune',
    bpm: 106,
    notes: [246.94, 293.66, 392.0, 493.88, 587.33],
    wave: 'triangle',
  },
};

/** Les 4 nouvelles machines de la Phase 23. */
export const ROOM_JACKPOT_KEY = 'room-jackpot';

export const PHASE23_SLOT_MACHINE_LIST: readonly SlotMachineConfig[] = [
  royalFive,
  doubleBonus,
  expandingCrown,
  sharedJackpot,
];
