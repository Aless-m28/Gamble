import type { SlotMachineConfig } from '../../slots/types';
import { makeStrips, STANDARD_BET_STEPS, STANDARD_PAYLINES } from './shared';

/** Wild West (bonus 8) : cactus, fers à cheval et shérifs au coucher du soleil. */
export const wildWest: SlotMachineConfig = {
  id: 'wild-west',
  name: 'Wild West',
  tagline: 'Duels au soleil couchant et pépites de shérif.',
  reels: 3,
  rows: 3,
  symbols: [
    { id: 'cactus', label: 'Cactus', art: 'leaf', color: '#1f6a3a', glow: '#45e08c' },
    { id: 'horseshoe', label: 'Fer à cheval', art: 'coin', color: '#8a6a2a', glow: '#ffd45e' },
    { id: 'hat', label: 'Chapeau', art: 'crown', color: '#5a3418', glow: '#e0a35e' },
    { id: 'badge', label: 'Étoile', art: 'star', color: '#b8860b', glow: '#ffe45e' },
    { id: 'sheriff', label: 'Shérif', art: 'skull', color: '#a3301a', glow: '#ff7a3a' },
  ],
  strips: makeStrips(
    [
      ['cactus', 4],
      ['hat', 3],
      ['horseshoe', 2],
      ['badge', 2],
      ['sheriff', 1],
    ],
    12,
    [43, 79, 113],
  ),
  paylines: STANDARD_PAYLINES,
  paytable: [
    { symbol: 'sheriff', count: 3, multiplier: 200 },
    { symbol: 'badge', count: 3, multiplier: 90 },
    { symbol: 'horseshoe', count: 3, multiplier: 45 },
    { symbol: 'hat', count: 3, multiplier: 22 },
    { symbol: 'cactus', count: 3, multiplier: 12 },
    { symbol: 'cactus', count: 2, multiplier: 2 },
  ],
  betSteps: STANDARD_BET_STEPS,
  defaultBetPerLine: 10,
  jackpot: { symbol: 'sheriff', row: 1, contributionRate: 0.05, seed: 9000 },
  theme: {
    accent: '#c96a1a',
    accentEmissive: '#ffb45e',
    body: '#1a0f08',
    headerText: 'WILD WEST',
    panel: '#1f120a',
    glow: '#ffc27a',
  },
  music: {
    title: 'Soleil de cuivre',
    bpm: 118,
    notes: [196.0, 246.94, 293.66, 329.63, 392.0, 440.0],
    wave: 'triangle',
  },
};
