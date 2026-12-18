import { describe, expect, it } from 'vitest';
import { betCost, buildGrid, evaluateLines, hasJackpotCombo, validateConfig, validateSpinRequest, visibleRows } from '../engine';
import { classicSlots } from '../../data/machines/classicSlots';
import { testConfig } from './testConfig';

describe('validateConfig', () => {
  it('accepte Classic Slots', () => {
    expect(validateConfig(classicSlots)).toBeNull();
  });

  it('refuse une bande avec un symbole inconnu', () => {
    const broken = {
      ...testConfig,
      strips: [
        ['A', 'B', 'X'],
        ['A', 'B', 'A'],
        ['A', 'B', 'A'],
      ],
    } as typeof testConfig;
    expect(validateConfig(broken)).toContain('symbole inconnu');
  });

  it('refuse des bandes de longueurs différentes', () => {
    const broken = {
      ...testConfig,
      strips: [['A', 'B', 'J'], ['A', 'B', 'A', 'J'], ['A', 'B', 'A']],
    } as typeof testConfig;
    expect(validateConfig(broken)).toContain('même longueur');
  });

  it('refuse une mise par défaut absente des mises proposées', () => {
    const broken = { ...testConfig, defaultBetPerLine: 7 };
    expect(validateConfig(broken)).toContain('mise par défaut');
  });

  it('refuse un taux de jackpot hors de ]0,1[', () => {
    const broken = { ...testConfig, jackpot: { ...testConfig.jackpot, contributionRate: 1.2 } };
    expect(validateConfig(broken)).toContain('taux de jackpot');
  });
});

describe('validateSpinRequest', () => {
  it('accepte une mise valide avec solde suffisant', () => {
    expect(validateSpinRequest(classicSlots, 100, 10, 5)).toBeNull();
  });

  it('refuse une mise hors des mises proposées', () => {
    expect(validateSpinRequest(classicSlots, 1000, 11, 1)).toBe('invalid-bet');
  });

  it('refuse un nombre de lignes invalide', () => {
    expect(validateSpinRequest(classicSlots, 1000, 10, 0)).toBe('invalid-lines');
    expect(validateSpinRequest(classicSlots, 1000, 10, 6)).toBe('invalid-lines');
    expect(validateSpinRequest(classicSlots, 1000, 10, 2.5)).toBe('invalid-lines');
  });

  it('refuse de miser plus que son solde', () => {
    expect(validateSpinRequest(classicSlots, 49, 10, 5)).toBe('insufficient-funds');
    expect(validateSpinRequest(classicSlots, 50, 10, 5)).toBeNull();
    expect(betCost(10, 5)).toBe(50);
  });
});

describe('rouleaux', () => {
  it('visibleRows renvoie [haut, milieu, bas] autour de la position d’arrêt', () => {
    const strip = ['A', 'B', 'J', 'A', 'B', 'A'];
    expect(visibleRows(strip, 0)).toEqual(['B', 'A', 'A']); // bord circulaire
    expect(visibleRows(strip, 2)).toEqual(['A', 'J', 'B']);
  });

  it('buildGrid place les symboles du rouleau au bon endroit', () => {
    const grid = buildGrid(testConfig, [0, 0, 0]);
    expect(grid).toHaveLength(3);
    expect(grid[0]).toEqual(['B', 'A', 'A']);
    expect(grid[1]).toEqual(['B', 'A', 'B']);
    expect(grid[2]).toEqual(['J', 'A', 'A']);
  });
});

describe('evaluateLines', () => {
  const grid = [
    ['J', 'A', 'B'],
    ['J', 'A', 'B'],
    ['J', 'A', 'B'],
  ];

  it('paie les trois symboles identiques sur la ligne active', () => {
    const { lineWins, total } = evaluateLines(testConfig, grid, 5, 1);
    expect(lineWins).toHaveLength(1);
    expect(lineWins[0]).toMatchObject({ lineId: 1, symbol: 'A', count: 3, multiplier: 10, amount: 50 });
    expect(lineWins[0]?.cells).toEqual([
      { reel: 0, row: 1 },
      { reel: 1, row: 1 },
      { reel: 2, row: 1 },
    ]);
    expect(total).toBe(50);
  });

  it('ne paie que les lignes actives', () => {
    const { lineWins, total } = evaluateLines(testConfig, grid, 5, 3);
    // Milieu, Haut et Bas sont tous gagnants : A×3 (10x), J×3 (100x), B×3 (5x) × 5 chips.
    expect(lineWins.map((w) => w.lineId)).toEqual([1, 2, 3]);
    expect(total).toBe(10 * 5 + 100 * 5 + 5 * 5);
  });

  it('paie deux symboles identiques depuis le rouleau de gauche seulement', () => {
    const pairGrid = [
      ['B', 'A', 'B'],
      ['B', 'A', 'B'],
      ['A', 'B', 'A'],
    ];
    const { lineWins } = evaluateLines(testConfig, pairGrid, 5, 3);
    // Milieu : A-A puis B (2 identiques) → A×2 = 1x. Haut : B-B puis A → pas de paiement 2 pour B.
    const middle = lineWins.find((w) => w.lineId === 1);
    expect(middle).toMatchObject({ symbol: 'A', count: 2, amount: 5 });
    expect(middle?.cells).toEqual([
      { reel: 0, row: 1 },
      { reel: 1, row: 1 },
    ]);
    expect(lineWins.find((w) => w.lineId === 2)).toBeUndefined();
  });

  it('ne paie rien sans alignement', () => {
    const none = [
      ['A', 'B', 'A'],
      ['B', 'B', 'B'],
      ['A', 'A', 'A'],
    ];
    const { lineWins, total } = evaluateLines(testConfig, none, 10, 5);
    expect(lineWins).toEqual([]);
    expect(total).toBe(0);
  });

  it('gère les lignes en V et en Λ', () => {
    const vGrid = [
      ['A', 'B', 'B'],
      ['B', 'A', 'B'],
      ['B', 'B', 'A'],
    ];
    const { lineWins } = evaluateLines(testConfig, vGrid, 5, 4);
    const line4 = lineWins.find((w) => w.lineId === 4);
    expect(line4).toMatchObject({ symbol: 'A', count: 3, amount: 50 });
    expect(line4?.cells).toEqual([
      { reel: 0, row: 0 },
      { reel: 1, row: 1 },
      { reel: 2, row: 2 },
    ]);
  });
});

describe('hasJackpotCombo', () => {
  it('détecte trois symboles de jackpot sur la rangée centrale', () => {
    const win = [
      ['A', 'J', 'A'],
      ['B', 'J', 'B'],
      ['A', 'J', 'A'],
    ];
    expect(hasJackpotCombo(testConfig, win)).toBe(true);
  });

  it('ignore la combinaison hors de la rangée centrale', () => {
    const no = [
      ['J', 'A', 'A'],
      ['J', 'B', 'B'],
      ['A', 'A', 'B'],
    ];
    expect(hasJackpotCombo(testConfig, no)).toBe(false);
  });
});
