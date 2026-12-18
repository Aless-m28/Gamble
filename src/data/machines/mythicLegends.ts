import type { SlotMachineConfig } from '../../slots/types';
import { makeStrips, STANDARD_BET_STEPS, STANDARD_PAYLINES } from './shared';

/** Mythic Legends : la foudre des dieux et les lauriers de l'Olympe. */
export const mythicLegends: SlotMachineConfig = {
  id: 'mythic-legends',
  name: 'Mythic Legends',
  tagline: 'Les légendes des dieux de l’Olympe.',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'moon', label: 'Séléné', art: 'moon', color: '#1f6a4a', glow: '#6fe8b0' },
    { id: 'leaf', label: 'Laurier', art: 'leaf', color: '#1f8a4c', glow: '#6fe89a' },
    { id: 'star', label: 'Étoile', art: 'star', color: '#c99a1e', glow: '#ffe08a' },
    { id: 'bolt', label: 'Foudre', art: 'bolt', color: '#4a78c8', glow: '#9fd0ff' },
    { id: 'crown', label: 'Couronne d’Olympe', art: 'crown', color: '#d4a53a', glow: '#ffe08a' },
  ],
  strips: makeStrips(
    [
      ['moon', 4],
      ['leaf', 3],
      ['star', 2],
      ['bolt', 2],
      ['crown', 1],
    ],
    12,
    [2309, 2411, 2513],
  ),
  paylines: STANDARD_PAYLINES,
  paytable: [
    { symbol: 'crown', count: 3, multiplier: 150 },
    { symbol: 'bolt', count: 3, multiplier: 60 },
    { symbol: 'star', count: 3, multiplier: 25 },
    { symbol: 'leaf', count: 3, multiplier: 12 },
    { symbol: 'moon', count: 3, multiplier: 6 },
    { symbol: 'crown', count: 2, multiplier: 2 },
    { symbol: 'bolt', count: 2, multiplier: 1 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'crown', row: 1, contributionRate: 0.05, seed: 15000 },
  theme: {
    accent: '#2a8a6a',
    accentEmissive: '#6fe8b0',
    body: '#0a1410',
    headerText: 'MYTHIC LEGENDS',
    panel: '#0b1712',
    glow: '#9ff0c8',
  },
  music: {
    title: 'Mont Olympe',
    bpm: 90,
    notes: [246.94, 293.66, 369.99, 392.0, 493.88, 587.33],
    wave: 'triangle',
  },
};
