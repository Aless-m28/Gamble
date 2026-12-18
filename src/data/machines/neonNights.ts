import type { SlotMachineConfig } from '../../slots/types';
import { makeStrips, STANDARD_BET_STEPS, STANDARD_PAYLINES } from './shared';

/** Neon Nights : éclairs et cœurs néon sur fond magenta et cyan. */
export const neonNights: SlotMachineConfig = {
  id: 'neon-nights',
  name: 'Neon Nights',
  tagline: 'La nuit s’allume en magenta et cyan.',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'moon', label: 'Lune', art: 'moon', color: '#7a3cf0', glow: '#c49bff' },
    { id: 'heart', label: 'Cœur néon', art: 'heart', color: '#e0248a', glow: '#ff5ad9' },
    { id: 'star', label: 'Étoile', art: 'star', color: '#18b6c9', glow: '#5ff2ff' },
    { id: 'diamond', label: 'Diamant', art: 'diamond', color: '#c8107a', glow: '#ff5ad9' },
    { id: 'bolt', label: 'Éclair', art: 'bolt', color: '#f2c21a', glow: '#fff07a' },
  ],
  strips: makeStrips(
    [
      ['moon', 4],
      ['heart', 3],
      ['star', 2],
      ['diamond', 2],
      ['bolt', 1],
    ],
    12,
    [1103, 1217, 1321],
  ),
  paylines: STANDARD_PAYLINES,
  paytable: [
    { symbol: 'bolt', count: 3, multiplier: 140 },
    { symbol: 'diamond', count: 3, multiplier: 55 },
    { symbol: 'star', count: 3, multiplier: 22 },
    { symbol: 'heart', count: 3, multiplier: 11 },
    { symbol: 'moon', count: 3, multiplier: 6 },
    { symbol: 'bolt', count: 2, multiplier: 2 },
    { symbol: 'diamond', count: 2, multiplier: 1 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'bolt', row: 1, contributionRate: 0.05, seed: 9000 },
  theme: {
    accent: '#e0248a',
    accentEmissive: '#ff4dd2',
    body: '#0c0a18',
    headerText: 'NEON NIGHTS',
    panel: '#100c20',
    glow: '#ff5ad9',
  },
  music: {
    title: 'City Lights',
    bpm: 118,
    notes: [220.0, 277.18, 329.63, 440.0, 554.37, 659.25],
    wave: 'sawtooth',
  },
};
