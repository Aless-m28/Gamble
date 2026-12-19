import type { SlotMachineConfig } from '../../slots/types';
import { makeStrips, STANDARD_BET_STEPS, STANDARD_PAYLINES } from './shared';

/** Las Vegas Retro (bonus 8) : néons roses, cerises et cloches des années 70. */
export const lasVegasRetro: SlotMachineConfig = {
  id: 'las-vegas-retro',
  name: 'Las Vegas Retro',
  tagline: 'Les néons de Vegas, les cerises et les cloches d’antan.',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'cherry', label: 'Cerise', art: 'heart', color: '#b3142e', glow: '#ff5a6e' },
    { id: 'lemon', label: 'Citron', art: 'coin', color: '#b8860b', glow: '#ffe45e' },
    { id: 'bell', label: 'Cloche', art: 'bell', color: '#a06a12', glow: '#ffd45e' },
    { id: 'bar', label: 'Bar', art: 'crown', color: '#1a1a22', glow: '#8fe6ff' },
    { id: 'seven', label: 'Sept', art: 'seven', color: '#e0248a', glow: '#ff4dd2' },
  ],
  strips: makeStrips(
    [
      ['cherry', 4],
      ['lemon', 3],
      ['bell', 2],
      ['bar', 2],
      ['seven', 1],
    ],
    12,
    [67, 89, 131],
  ),
  paylines: STANDARD_PAYLINES,
  paytable: [
    { symbol: 'seven', count: 3, multiplier: 180 },
    { symbol: 'bar', count: 3, multiplier: 80 },
    { symbol: 'bell', count: 3, multiplier: 40 },
    { symbol: 'lemon', count: 3, multiplier: 20 },
    { symbol: 'cherry', count: 3, multiplier: 10 },
    { symbol: 'cherry', count: 2, multiplier: 2 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'seven', row: 1, contributionRate: 0.05, seed: 8000 },
  theme: {
    accent: '#e0248a',
    accentEmissive: '#ff4dd2',
    body: '#160a12',
    headerText: 'LAS VEGAS RETRO',
    panel: '#1c0d18',
    glow: '#ff6ad9',
  },
  music: {
    title: 'Vegas 77',
    bpm: 124,
    notes: [261.63, 329.63, 392.0, 440.0, 523.25, 659.25],
    wave: 'square',
  },
};
