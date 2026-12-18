import type { SlotMachineConfig } from '../../slots/types';
import { makeStrips, STANDARD_BET_STEPS, STANDARD_PAYLINES } from './shared';

/** Cosmic Jackpot : planètes, comètes et trou noir. */
export const cosmicJackpot: SlotMachineConfig = {
  id: 'cosmic-jackpot',
  name: 'Cosmic Jackpot',
  tagline: 'Un jackpot venu d’une autre galaxie.',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'sun', label: 'Soleil', art: 'sun', color: '#c9881a', glow: '#ffd45e' },
    { id: 'star', label: 'Étoile', art: 'star', color: '#5a6ad8', glow: '#9fb0ff' },
    { id: 'planet', label: 'Planète', art: 'moon', color: '#7a3cf0', glow: '#c49bff' },
    { id: 'comet', label: 'Comète', art: 'bolt', color: '#18b6c9', glow: '#5ff2ff' },
    { id: 'blackhole', label: 'Trou noir', art: 'eye', color: '#2a1a5a', glow: '#c49bff' },
  ],
  strips: makeStrips(
    [
      ['sun', 4],
      ['star', 3],
      ['planet', 2],
      ['comet', 2],
      ['blackhole', 1],
    ],
    12,
    [1709, 1811, 1913],
  ),
  paylines: STANDARD_PAYLINES,
  paytable: [
    { symbol: 'blackhole', count: 3, multiplier: 150 },
    { symbol: 'comet', count: 3, multiplier: 60 },
    { symbol: 'planet', count: 3, multiplier: 25 },
    { symbol: 'star', count: 3, multiplier: 12 },
    { symbol: 'sun', count: 3, multiplier: 6 },
    { symbol: 'blackhole', count: 2, multiplier: 2 },
    { symbol: 'comet', count: 2, multiplier: 1 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'blackhole', row: 1, contributionRate: 0.05, seed: 12000 },
  theme: {
    accent: '#6a4df0',
    accentEmissive: '#9f8aff',
    body: '#0a0a1c',
    headerText: 'COSMIC JACKPOT',
    panel: '#0c0c22',
    glow: '#a99bff',
  },
  music: {
    title: 'Orbite Lointaine',
    bpm: 84,
    notes: [130.81, 196.0, 261.63, 311.13, 392.0, 466.16],
    wave: 'sine',
  },
};
