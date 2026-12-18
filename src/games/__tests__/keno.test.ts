import { describe, expect, it } from 'vitest';
import {
  drawKeno,
  KENO_NUMBERS,
  KENO_PAYTABLE,
  kenoHits,
  kenoMultiplier,
  kenoProbability,
  kenoReturn,
  kenoRtp,
} from '../keno';

describe('Keno', () => {
  it('table de gains cohérente : une ligne par nombre de cochés (1 à 10), croissante avec les trouvés', () => {
    for (let spots = 1; spots <= 10; spots++) {
      const row = KENO_PAYTABLE[spots]!;
      expect(row).toHaveLength(spots + 1);
      expect(row[0]).toBe(0);
      for (let h = 1; h <= spots; h++) expect(row[h]!).toBeGreaterThanOrEqual(row[h - 1]!);
    }
    expect(kenoMultiplier(10, 10)).toBe(50000);
    expect(kenoMultiplier(1, 1)).toBe(3);
    expect(kenoMultiplier(5, 0)).toBe(0);
    expect(kenoMultiplier(10, 3)).toBe(1);
  });

  it('tire 20 numéros distincts triés entre 1 et 80', () => {
    const draw = drawKeno(() => 0.42);
    expect(draw).toHaveLength(20);
    expect(new Set(draw).size).toBe(20);
    expect(draw[0]).toBeGreaterThanOrEqual(1);
    expect(draw[19]).toBeLessThanOrEqual(KENO_NUMBERS);
    expect([...draw].sort((a, b) => a - b)).toEqual(draw);
  });

  it('compte les numéros trouvés et calcule le retour', () => {
    const draw = [1, 5, 9, 12, 17, 20, 22, 25, 30, 33, 35, 38, 40, 42, 45, 50, 55, 60, 70, 80];
    expect(kenoHits([1, 2, 3, 5, 7], draw)).toBe(2);
    expect(kenoReturn([1, 2, 3, 5, 7], draw, 50)).toBe(0); // 5 cochés, 2 trouvés = perdu
    expect(kenoReturn([1, 5, 9, 12, 80], draw, 50)).toBe(50 * 600); // 5 trouvés sur 5 → ×600
    expect(kenoReturn([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], draw, 10)).toBe(10 * 1); // 10 cochés, 3 trouvés → ×1
  });

  it('probabilités hypergéométriques et RTP raisonnable pour chaque nombre de cochés', () => {
    expect(kenoProbability(1, 1)).toBeCloseTo(20 / 80, 10);
    expect(kenoProbability(10, 10)).toBeCloseTo(1.122118951341556e-7, 12);
    expect(kenoProbability(10, 10)).toBeLessThan(kenoProbability(10, 9));
    let total = 0;
    for (let h = 0; h <= 10; h++) total += kenoProbability(10, h);
    expect(total).toBeCloseTo(1, 8);
    for (let spots = 1; spots <= 10; spots++) {
      const rtp = kenoRtp(spots);
      expect(rtp, `spots ${spots}`).toBeGreaterThan(0.25);
      expect(rtp, `spots ${spots}`).toBeLessThanOrEqual(1);
    }
  });
});
