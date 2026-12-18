import type { SlotMachineConfig } from '../../slots/types';
import { makeStrips, STANDARD_BET_STEPS, STANDARD_PAYLINES } from './shared';

/** Ancient Egypt : scarabée, œil d'Horus et soleil de Râ. */
export const ancientEgypt: SlotMachineConfig = {
  id: 'ancient-egypt',
  name: 'Ancient Egypt',
  tagline: 'Les secrets dorés des pharaons.',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'ankh', label: 'Ankh', art: 'ankh', color: '#1f7a8a', glow: '#4fd6e8' },
    { id: 'moon', label: 'Croissant', art: 'moon', color: '#8a6a1e', glow: '#e8c66a' },
    { id: 'eye', label: 'Œil d’Horus', art: 'eye', color: '#1a5a8a', glow: '#5fb6ff' },
    { id: 'sun', label: 'Soleil de Râ', art: 'sun', color: '#c9881a', glow: '#ffd45e' },
    { id: 'scarab', label: 'Scarabée', art: 'scarab', color: '#1c7a5a', glow: '#4de3b0' },
  ],
  strips: makeStrips(
    [
      ['ankh', 4],
      ['moon', 3],
      ['eye', 2],
      ['sun', 2],
      ['scarab', 1],
    ],
    12,
    [1409, 1511, 1613],
  ),
  paylines: STANDARD_PAYLINES,
  paytable: [
    { symbol: 'scarab', count: 3, multiplier: 150 },
    { symbol: 'sun', count: 3, multiplier: 60 },
    { symbol: 'eye', count: 3, multiplier: 25 },
    { symbol: 'moon', count: 3, multiplier: 12 },
    { symbol: 'ankh', count: 3, multiplier: 6 },
    { symbol: 'scarab', count: 2, multiplier: 2 },
    { symbol: 'sun', count: 2, multiplier: 1 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'scarab', row: 1, contributionRate: 0.05, seed: 11000 },
  theme: {
    accent: '#c9881a',
    accentEmissive: '#ffd45e',
    body: '#1a1208',
    headerText: 'ANCIENT EGYPT',
    panel: '#1a1409',
    glow: '#ffd45e',
  },
  music: {
    title: 'Sable des Rois',
    bpm: 88,
    notes: [174.61, 196.0, 233.08, 261.63, 311.13, 349.23],
    wave: 'triangle',
  },
};
