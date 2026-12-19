import type { SlotMachineConfig } from '../../slots/types';
import { makeStrips, STANDARD_BET_STEPS, STANDARD_PAYLINES } from './shared';

/** Atlantide (bonus 8) : coquillages, tridents et perles des profondeurs. */
export const atlantis: SlotMachineConfig = {
  id: 'atlantis',
  name: 'Atlantide',
  tagline: 'Les trésors engloutis de la cité perdue.',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'shell', label: 'Coquillage', art: 'moon', color: '#1f5a8a', glow: '#5ad9ff' },
    { id: 'fish', label: 'Poisson', art: 'leaf', color: '#1a6a7a', glow: '#3fd8d8' },
    { id: 'pearl', label: 'Perle', art: 'coin', color: '#5a6a8a', glow: '#e6f4ff' },
    { id: 'trident', label: 'Trident', art: 'bolt', color: '#1a3a7a', glow: '#7aa8ff' },
    { id: 'poseidon', label: 'Poséidon', art: 'key', color: '#0f6a6a', glow: '#5affd9' },
  ],
  strips: makeStrips(
    [
      ['shell', 4],
      ['fish', 3],
      ['pearl', 2],
      ['trident', 2],
      ['poseidon', 1],
    ],
    12,
    [59, 91, 137],
  ),
  paylines: STANDARD_PAYLINES,
  paytable: [
    { symbol: 'poseidon', count: 3, multiplier: 220 },
    { symbol: 'trident', count: 3, multiplier: 100 },
    { symbol: 'pearl', count: 3, multiplier: 50 },
    { symbol: 'fish', count: 3, multiplier: 24 },
    { symbol: 'shell', count: 3, multiplier: 12 },
    { symbol: 'shell', count: 2, multiplier: 2 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'poseidon', row: 1, contributionRate: 0.05, seed: 10000 },
  theme: {
    accent: '#1a8ab0',
    accentEmissive: '#6ae6ff',
    body: '#06121e',
    headerText: 'ATLANTIDE',
    panel: '#081826',
    glow: '#7aeaff',
  },
  music: {
    title: 'Abysses bleues',
    bpm: 104,
    notes: [174.61, 220.0, 261.63, 329.63, 392.0, 493.88],
    wave: 'sine',
  },
};
