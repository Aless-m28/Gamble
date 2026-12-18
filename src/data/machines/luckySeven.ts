import type { SlotMachineConfig } from '../../slots/types';
import { makeStrips, STANDARD_BET_STEPS, STANDARD_PAYLINES } from './shared';

/** Lucky Seven : le sept violet, porte-bonheur des noctambules (3e machine du hall). */
export const luckySeven: SlotMachineConfig = {
  id: 'lucky-seven',
  name: 'Lucky Seven',
  tagline: 'Le sept chanceux sous les néons violets.',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'club', label: 'Trèfle', art: 'club', color: '#3a2a6a', glow: '#b07bff' },
    { id: 'spade', label: 'Pique', art: 'spade', color: '#241a3d', glow: '#8f9bb3' },
    { id: 'diamond', label: 'Carreau', art: 'diamond', color: '#b3148f', glow: '#ff5ad9' },
    { id: 'star', label: 'Étoile', art: 'star', color: '#c98a12', glow: '#ffd45e' },
    { id: 'seven', label: 'Sept', art: 'seven', color: '#7a3cf0', glow: '#d2a8ff' },
  ],
  strips: makeStrips(
    [
      ['spade', 4],
      ['club', 3],
      ['diamond', 2],
      ['star', 2],
      ['seven', 1],
    ],
    12,
    [53, 71, 97],
  ),
  paylines: STANDARD_PAYLINES,
  paytable: [
    { symbol: 'seven', count: 3, multiplier: 150 },
    { symbol: 'star', count: 3, multiplier: 60 },
    { symbol: 'diamond', count: 3, multiplier: 25 },
    { symbol: 'club', count: 3, multiplier: 12 },
    { symbol: 'spade', count: 3, multiplier: 6 },
    { symbol: 'seven', count: 2, multiplier: 2 },
    { symbol: 'star', count: 2, multiplier: 1 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'seven', row: 1, contributionRate: 0.05, seed: 6000 },
  theme: {
    accent: '#7a3cf0',
    accentEmissive: '#b07bff',
    body: '#100c1c',
    headerText: 'LUCKY SEVEN',
    panel: '#130e24',
    glow: '#c49bff',
  },
  music: {
    title: 'Nuit Violette',
    bpm: 112,
    notes: [220.0, 261.63, 329.63, 392.0, 440.0, 523.25],
    wave: 'sine',
  },
};
