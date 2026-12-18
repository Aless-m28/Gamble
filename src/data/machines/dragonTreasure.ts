import type { SlotMachineConfig } from '../../slots/types';
import { makeStrips, STANDARD_BET_STEPS, STANDARD_PAYLINES } from './shared';

/** Dragon Treasure : jade, or et œil du dragon. */
export const dragonTreasure: SlotMachineConfig = {
  id: 'dragon-treasure',
  name: 'Dragon Treasure',
  tagline: 'Réveillez le dragon et conquérez son trésor.',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'jade', label: 'Jade', art: 'leaf', color: '#1c7a5a', glow: '#4de3b0' },
    { id: 'key', label: 'Clé dorée', art: 'key', color: '#a8741a', glow: '#ffd45e' },
    { id: 'coin', label: 'Pièce', art: 'coin', color: '#c99a1e', glow: '#ffe08a' },
    { id: 'pearl', label: 'Perle de feu', art: 'sun', color: '#c9421a', glow: '#ff8a4a' },
    { id: 'dragon', label: 'Dragon', art: 'eye', color: '#c8102e', glow: '#ff3a2a' },
  ],
  strips: makeStrips(
    [
      ['jade', 4],
      ['key', 3],
      ['coin', 2],
      ['pearl', 2],
      ['dragon', 1],
    ],
    12,
    [401, 509, 613],
  ),
  paylines: STANDARD_PAYLINES,
  paytable: [
    { symbol: 'dragon', count: 3, multiplier: 150 },
    { symbol: 'pearl', count: 3, multiplier: 60 },
    { symbol: 'coin', count: 3, multiplier: 25 },
    { symbol: 'key', count: 3, multiplier: 12 },
    { symbol: 'jade', count: 3, multiplier: 6 },
    { symbol: 'dragon', count: 2, multiplier: 2 },
    { symbol: 'pearl', count: 2, multiplier: 1 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'dragon', row: 1, contributionRate: 0.05, seed: 8000 },
  theme: {
    accent: '#c8102e',
    accentEmissive: '#ff5a2a',
    body: '#1a0d08',
    headerText: 'DRAGON TREASURE',
    panel: '#1c0d09',
    glow: '#ff7a3a',
  },
  music: {
    title: 'Danse du Dragon',
    bpm: 108,
    notes: [196.0, 220.0, 261.63, 293.66, 349.23, 392.0],
    wave: 'triangle',
  },
};
