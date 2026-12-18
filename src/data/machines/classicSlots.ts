import type { SlotMachineConfig } from '../../slots/types';
import { makeStrips, STANDARD_BET_STEPS, STANDARD_PAYLINES } from './shared';

/** Classic Slots : la machine de référence, entièrement jouable et testée. */
export const classicSlots: SlotMachineConfig = {
  id: 'classic-slots',
  name: 'Classic Slots',
  tagline: 'Les grands classiques du hall, trois rouleaux et cinq lignes.',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'spade', label: 'Pique', art: 'spade', color: '#1b1b22', glow: '#8f9bb3' },
    { id: 'club', label: 'Trèfle', art: 'club', color: '#12241a', glow: '#49c98a' },
    { id: 'diamond', label: 'Carreau', art: 'diamond', color: '#b3141f', glow: '#ff4a55' },
    { id: 'star', label: 'Étoile', art: 'star', color: '#c98a12', glow: '#ffd45e' },
    { id: 'seven', label: 'Sept', art: 'seven', color: '#c8102e', glow: '#ff334e' },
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
    [11, 29, 47],
  ),
  paylines: STANDARD_PAYLINES,
  paytable: [
    { symbol: 'seven', count: 3, multiplier: 140 },
    { symbol: 'star', count: 3, multiplier: 55 },
    { symbol: 'diamond', count: 3, multiplier: 22 },
    { symbol: 'club', count: 3, multiplier: 11 },
    { symbol: 'spade', count: 3, multiplier: 6 },
    { symbol: 'seven', count: 2, multiplier: 2 },
    { symbol: 'star', count: 2, multiplier: 1 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'seven', row: 1, contributionRate: 0.05, seed: 5000 },
  theme: {
    accent: '#c8102e',
    accentEmissive: '#ff2a44',
    body: '#14090c',
    headerText: 'CLASSIC SLOTS',
    panel: '#1a0a0e',
    glow: '#ff4d5e',
  },
  music: {
    title: 'Valse du Hall',
    bpm: 96,
    notes: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25],
    wave: 'triangle',
  },
};
