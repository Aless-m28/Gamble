import type { SlotMachineConfig } from '../../slots/types';
import { makeStrips, STANDARD_BET_STEPS, STANDARD_PAYLINES } from './shared';

/** Golden Fortune : fortune verte et dorée (2e machine du hall). */
export const goldenFortune: SlotMachineConfig = {
  id: 'golden-fortune',
  name: 'Golden Fortune',
  tagline: 'Trèfles porte-bonheur et couronnes dorées.',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'clover', label: 'Trèfle', art: 'leaf', color: '#1f8a4c', glow: '#2ee07a' },
    { id: 'coin', label: 'Pièce', art: 'coin', color: '#c99a1e', glow: '#ffd45e' },
    { id: 'star', label: 'Étoile', art: 'star', color: '#1f7a8a', glow: '#5fe6ff' },
    { id: 'seven', label: 'Sept', art: 'seven', color: '#1f8a4c', glow: '#2ee07a' },
    { id: 'crown', label: 'Couronne', art: 'crown', color: '#d4a53a', glow: '#ffe08a' },
  ],
  strips: makeStrips(
    [
      ['clover', 4],
      ['coin', 3],
      ['star', 2],
      ['seven', 2],
      ['crown', 1],
    ],
    12,
    [101, 211, 307],
  ),
  paylines: STANDARD_PAYLINES,
  paytable: [
    { symbol: 'crown', count: 3, multiplier: 150 },
    { symbol: 'seven', count: 3, multiplier: 60 },
    { symbol: 'star', count: 3, multiplier: 25 },
    { symbol: 'coin', count: 3, multiplier: 12 },
    { symbol: 'clover', count: 3, multiplier: 6 },
    { symbol: 'crown', count: 2, multiplier: 2 },
    { symbol: 'seven', count: 2, multiplier: 1 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'crown', row: 1, contributionRate: 0.05, seed: 7500 },
  theme: {
    accent: '#1f8a4c',
    accentEmissive: '#2ee07a',
    body: '#0b1410',
    headerText: 'GOLDEN FORTUNE',
    panel: '#0a1510',
    glow: '#45e08c',
  },
  music: {
    title: 'Marche de la Fortune',
    bpm: 104,
    notes: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33],
    wave: 'triangle',
  },
};
