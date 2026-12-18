import type { SlotMachineConfig } from '../../slots/types';
import { makeStrips, STANDARD_BET_STEPS, STANDARD_PAYLINES } from './shared';

/** Royal Diamonds : diamants, couronnes et rubis sur fond de glace. */
export const royalDiamonds: SlotMachineConfig = {
  id: 'royal-diamonds',
  name: 'Royal Diamonds',
  tagline: 'L’éclat des diamants et des couronnes royales.',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'coin', label: 'Pièce', art: 'coin', color: '#8a94a8', glow: '#cfe4ff' },
    { id: 'star', label: 'Étoile', art: 'star', color: '#4a78c8', glow: '#9fd0ff' },
    { id: 'heart', label: 'Rubis', art: 'heart', color: '#c8102e', glow: '#ff4a6a' },
    { id: 'crown', label: 'Couronne', art: 'crown', color: '#c99a1e', glow: '#ffe08a' },
    { id: 'diamond', label: 'Diamant', art: 'diamond', color: '#3aa8e0', glow: '#8fe6ff' },
  ],
  strips: makeStrips(
    [
      ['coin', 4],
      ['star', 3],
      ['heart', 2],
      ['crown', 2],
      ['diamond', 1],
    ],
    12,
    [701, 809, 911],
  ),
  paylines: STANDARD_PAYLINES,
  paytable: [
    { symbol: 'diamond', count: 3, multiplier: 150 },
    { symbol: 'crown', count: 3, multiplier: 60 },
    { symbol: 'heart', count: 3, multiplier: 25 },
    { symbol: 'star', count: 3, multiplier: 12 },
    { symbol: 'coin', count: 3, multiplier: 6 },
    { symbol: 'diamond', count: 2, multiplier: 2 },
    { symbol: 'crown', count: 2, multiplier: 1 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'diamond', row: 1, contributionRate: 0.05, seed: 10000 },
  theme: {
    accent: '#3aa8e0',
    accentEmissive: '#8fe6ff',
    body: '#0a1220',
    headerText: 'ROYAL DIAMONDS',
    panel: '#0b1424',
    glow: '#9fdcff',
  },
  music: {
    title: 'Éclat Royal',
    bpm: 92,
    notes: [329.63, 392.0, 493.88, 523.25, 659.25, 783.99],
    wave: 'sine',
  },
};
