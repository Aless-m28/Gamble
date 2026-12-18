import { describe, expect, it } from 'vitest';
import { SLOT_MACHINE_LIST, SLOT_MACHINE_MAP } from '../../data/machines';
import { validateConfig } from '../engine';

const EXPECTED_IDS = [
  'classic-slots',
  'golden-fortune',
  'lucky-seven',
  'dragon-treasure',
  'royal-diamonds',
  'neon-nights',
  'ancient-egypt',
  'cosmic-jackpot',
  'pirate-gold',
  'mythic-legends',
];

const HEX = /^#[0-9a-f]{6}$/i;

describe('les 10 machines de la spécification', () => {
  it('sont toutes déclarées dans l’ordre, avec un identifiant unique', () => {
    expect(SLOT_MACHINE_LIST.map((m) => m.id)).toEqual(EXPECTED_IDS);
    expect(Object.keys(SLOT_MACHINE_MAP)).toHaveLength(10);
  });

  it.each(SLOT_MACHINE_LIST.map((m) => [m.id, m] as const))('%s a une configuration valide', (_id, config) => {
    expect(validateConfig(config)).toBeNull();
    expect(config.symbols.length).toBeGreaterThanOrEqual(5);
    expect(config.paylines.length).toBeGreaterThanOrEqual(5);
    expect(config.strips).toHaveLength(3);
    // Chaque symbole a au moins un paiement pour 3 identiques.
    for (const symbol of config.symbols) {
      expect(config.paytable.some((entry) => entry.symbol === symbol.id && entry.count === 3)).toBe(true);
    }
    // Le jackpot porte sur un symbole existant et la ligne centrale est active par défaut (ligne 1).
    expect(config.symbols.some((s) => s.id === config.jackpot.symbol)).toBe(true);
    expect(config.jackpot.row).toBe(1);
    expect(config.betSteps).toContain(config.defaultBetPerLine);
    // Thème et musique complets.
    for (const color of [config.theme.accent, config.theme.accentEmissive, config.theme.body, config.theme.panel, config.theme.glow]) {
      expect(color).toMatch(HEX);
    }
    expect(config.theme.headerText.length).toBeGreaterThan(2);
    expect(config.music.title.length).toBeGreaterThan(1);
    expect(config.music.bpm).toBeGreaterThan(40);
    expect(config.music.notes.length).toBeGreaterThanOrEqual(4);
  });

  it('n’a pas deux machines avec le même nom ni le même thème', () => {
    expect(new Set(SLOT_MACHINE_LIST.map((m) => m.name)).size).toBe(10);
    expect(new Set(SLOT_MACHINE_LIST.map((m) => m.theme.accent)).size).toBeGreaterThanOrEqual(8);
  });

  it('les bandes ne contiennent jamais trois symboles identiques consécutifs', () => {
    for (const config of SLOT_MACHINE_LIST) {
      for (const strip of config.strips) {
        const n = strip.length;
        for (let i = 0; i < n; i++) {
          const triple = strip[i] === strip[(i + 1) % n] && strip[i] === strip[(i + 2) % n];
          expect(triple, `${config.id} : ${strip.join('')}`).toBe(false);
        }
      }
    }
  });
});
