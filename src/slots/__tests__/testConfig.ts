import type { SlotMachineConfig } from '../types';

/** Petite machine déterministe pour tester les fonctions pures ligne par ligne. */
export const testConfig: SlotMachineConfig = {
  id: 'test-machine',
  name: 'Test Machine',
  tagline: 'Machine de test',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'A', label: 'A', art: 'spade', color: '#000000', glow: '#ffffff' },
    { id: 'B', label: 'B', art: 'star', color: '#000000', glow: '#ffffff' },
    { id: 'J', label: 'Jackpot', art: 'seven', color: '#000000', glow: '#ffffff' },
  ],
  strips: [
    ['A', 'B', 'A', 'J', 'B', 'A'],
    ['A', 'B', 'J', 'A', 'A', 'B'],
    ['A', 'J', 'B', 'A', 'B', 'A'],
  ],
  paylines: [
    { id: 1, name: 'Milieu', rows: [1, 1, 1] },
    { id: 2, name: 'Haut', rows: [0, 0, 0] },
    { id: 3, name: 'Bas', rows: [2, 2, 2] },
    { id: 4, name: 'V', rows: [0, 1, 2] },
    { id: 5, name: 'Λ', rows: [2, 1, 0] },
  ],
  paytable: [
    { symbol: 'J', count: 3, multiplier: 100 },
    { symbol: 'A', count: 3, multiplier: 10 },
    { symbol: 'B', count: 3, multiplier: 5 },
    { symbol: 'J', count: 2, multiplier: 2 },
    { symbol: 'A', count: 2, multiplier: 1 },
  ],
  betSteps: [1, 5, 10, 25],
  defaultBetPerLine: 5,
  jackpot: { symbol: 'J', row: 1, contributionRate: 0.05, seed: 100 },
  theme: {
    accent: '#ff0000',
    accentEmissive: '#ff5555',
    body: '#000000',
    headerText: 'TEST',
    panel: '#000000',
    glow: '#ff0000',
  },
  music: { title: 'Test', bpm: 100, notes: [220, 330], wave: 'sine' },
};
