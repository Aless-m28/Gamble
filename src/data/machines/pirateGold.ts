import type { SlotMachineConfig } from '../../slots/types';
import { makeStrips, STANDARD_BET_STEPS, STANDARD_PAYLINES } from './shared';

/** Pirate Gold : ancre, crâne et doublons d'or. */
export const pirateGold: SlotMachineConfig = {
  id: 'pirate-gold',
  name: 'Pirate Gold',
  tagline: 'Le coffre maudit du capitaine.',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'coin', label: 'Doublon', art: 'coin', color: '#c99a1e', glow: '#ffe08a' },
    { id: 'key', label: 'Clé du coffre', art: 'key', color: '#8a6a2a', glow: '#e8c66a' },
    { id: 'anchor', label: 'Ancre', art: 'anchor', color: '#3a4a6a', glow: '#9fb6e0' },
    { id: 'moon', label: 'Lune des pirates', art: 'moon', color: '#1f5a8a', glow: '#8fd0ff' },
    { id: 'skull', label: 'Crâne', art: 'skull', color: '#d8d4c8', glow: '#ffffff' },
  ],
  strips: makeStrips(
    [
      ['coin', 4],
      ['key', 3],
      ['anchor', 2],
      ['moon', 2],
      ['skull', 1],
    ],
    12,
    [2003, 2111, 2213],
  ),
  paylines: STANDARD_PAYLINES,
  paytable: [
    { symbol: 'skull', count: 3, multiplier: 150 },
    { symbol: 'moon', count: 3, multiplier: 60 },
    { symbol: 'anchor', count: 3, multiplier: 25 },
    { symbol: 'key', count: 3, multiplier: 12 },
    { symbol: 'coin', count: 3, multiplier: 6 },
    { symbol: 'skull', count: 2, multiplier: 2 },
    { symbol: 'moon', count: 2, multiplier: 1 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'skull', row: 1, contributionRate: 0.05, seed: 7000 },
  theme: {
    accent: '#c8102e',
    accentEmissive: '#ff3a44',
    body: '#0a101c',
    headerText: 'PIRATE GOLD',
    panel: '#0b1220',
    glow: '#ffd45e',
  },
  music: {
    title: 'L’Abordage',
    bpm: 100,
    notes: [146.83, 174.61, 196.0, 220.0, 261.63, 293.66],
    wave: 'triangle',
  },
};
