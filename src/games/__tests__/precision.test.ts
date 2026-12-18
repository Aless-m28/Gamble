import { describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import {
  BARSTOP_ZONES,
  defaultPrecisionBest,
  loadPrecisionBest,
  oscillate,
  precisionMultiplier,
  randomTargetCenter,
  resolveBarStop,
  resolveTargetThrow,
  sanitizePrecisionBest,
  savePrecisionBest,
  TARGET_ZONES,
} from '../precision';
import type { StorageLike } from '../../economy/walletPersistence';

describe('Mini-jeux de précision — moteur', () => {
  it('oscillation : 0 → 1 → 0 en triangle, bornée', () => {
    expect(oscillate(0, 1)).toBeCloseTo(0);
    expect(oscillate(500, 1)).toBeCloseTo(0.5);
    expect(oscillate(1000, 1)).toBeCloseTo(1);
    expect(oscillate(1500, 1)).toBeCloseTo(0.5);
    expect(oscillate(2000, 1)).toBeCloseTo(0);
    expect(oscillate(2500, 1)).toBeCloseTo(0.5);
    for (let t = -100; t < 5000; t += 37) {
      const p = oscillate(t, 0.9);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
    }
  });

  it('zones de la barre : ×6 parfait, ×3 excellent, ×2 bien, sinon 0', () => {
    expect(resolveBarStop(0.5, 20).multiplier).toBe(6);
    expect(resolveBarStop(0.5 + 0.035, 20).multiplier).toBe(6);
    expect(resolveBarStop(0.5 + 0.036, 20).multiplier).toBe(3);
    expect(resolveBarStop(0.5 - 0.075, 20).multiplier).toBe(3);
    expect(resolveBarStop(0.5 + 0.076, 20).multiplier).toBe(2);
    expect(resolveBarStop(0.5 - 0.14, 20).multiplier).toBe(2);
    expect(resolveBarStop(0.5 + 0.141, 20).multiplier).toBe(0);
    expect(resolveBarStop(0, 20).multiplier).toBe(0);
    expect(resolveBarStop(1, 20).multiplier).toBe(0);
  });

  it('gains et pertes de l’arrêt sur barre', () => {
    const perfect = resolveBarStop(0.5, 50);
    expect(perfect.returned).toBe(300);
    expect(perfect.net).toBe(250);
    expect(perfect.zone).toBe('Parfait');
    const miss = resolveBarStop(0.9, 50);
    expect(miss.returned).toBe(0);
    expect(miss.net).toBe(-50);
    expect(miss.zone).toBe('Raté');
    expect(resolveBarStop(5, 10).multiplier).toBe(0);
    expect(resolveBarStop(-5, 10).multiplier).toBe(0);
    expect(resolveBarStop(0.5, -10).staked).toBe(0);
  });

  it('cible : centre aléatoire borné et gains selon la distance', () => {
    const rng = createRng(123);
    for (let i = 0; i < 100; i++) {
      const c = randomTargetCenter(rng);
      expect(c).toBeGreaterThanOrEqual(0.2);
      expect(c).toBeLessThanOrEqual(0.8);
    }
    const center = 0.53;
    expect(resolveTargetThrow(0.53, center, 10).multiplier).toBe(6);
    expect(resolveTargetThrow(0.53 + 0.035, center, 10).multiplier).toBe(6);
    expect(resolveTargetThrow(0.53 + 0.05, center, 10).multiplier).toBe(3);
    expect(resolveTargetThrow(center - 0.08, center, 10).multiplier).toBe(3);
    expect(resolveTargetThrow(center + 0.12, center, 10).multiplier).toBe(2);
    expect(resolveTargetThrow(center + 0.2, center, 10).multiplier).toBe(0);
    expect(resolveTargetThrow(0.53, center, 20).returned).toBe(120);
    expect(resolveTargetThrow(0, center, 20).net).toBe(-20);
  });

  it('zones : multiplicateur cohérent avec les tables de zones', () => {
    expect(precisionMultiplier(0.01, BARSTOP_ZONES).multiplier).toBe(6);
    expect(precisionMultiplier(0.01, TARGET_ZONES).multiplier).toBe(6);
    expect(precisionMultiplier(0.2, BARSTOP_ZONES).multiplier).toBe(0);
    expect(precisionMultiplier(0.2, TARGET_ZONES).multiplier).toBe(0);
  });

  it('RTP théorique sous 100 % (arrêt sur barre ≈ 92 %, cible ≈ 97 %)', () => {
    const rtpBar = 0.07 * 6 + 0.08 * 3 + 0.13 * 2;
    const rtpTarget = 0.07 * 6 + 0.09 * 3 + 0.14 * 2;
    expect(rtpBar).toBeGreaterThan(0.85);
    expect(rtpBar).toBeLessThan(1);
    expect(rtpTarget).toBeGreaterThan(0.85);
    expect(rtpTarget).toBeLessThan(1);
  });

  it('nettoyage et sauvegarde des meilleurs scores', () => {
    expect(sanitizePrecisionBest(null)).toEqual(defaultPrecisionBest());
    expect(sanitizePrecisionBest({ barstop: 0.04, target: -1, wins: 3.7 })).toEqual({ barstop: 0.04, target: null, wins: 4 });
    expect(sanitizePrecisionBest({ barstop: 'x', target: 2, wins: 'y' })).toEqual({ barstop: null, target: null, wins: 0 });
    const data: Record<string, string> = {};
    const storage: StorageLike = { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
    savePrecisionBest(storage, { barstop: 0.02, target: 0.05, wins: 2 });
    expect(loadPrecisionBest(storage)).toEqual({ barstop: 0.02, target: 0.05, wins: 2 });
    expect(loadPrecisionBest(null)).toEqual(defaultPrecisionBest());
  });
});
