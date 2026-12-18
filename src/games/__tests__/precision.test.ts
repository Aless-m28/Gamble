import { describe, expect, it } from 'vitest';
import {
  BAR_ZONES,
  barPosition,
  precisionMultiplier,
  resolvePrecision,
  TARGET_ZONES,
  targetPosition,
  targetThrow,
} from '../precision';

describe('mini-jeux de précision', () => {
  it('zones de la barre : centre ×6, puis ×3, puis ×2, sinon perdu', () => {
    expect(precisionMultiplier('barstop', 0)).toMatchObject({ zoneIndex: 0, multiplier: 6 });
    expect(precisionMultiplier('barstop', 0.03).multiplier).toBe(6);
    expect(precisionMultiplier('barstop', 0.035).multiplier).toBe(6);
    expect(precisionMultiplier('barstop', 0.05).multiplier).toBe(3);
    expect(precisionMultiplier('barstop', 0.1).multiplier).toBe(2);
    expect(precisionMultiplier('barstop', 0.14).multiplier).toBe(2);
    expect(precisionMultiplier('barstop', 0.15).multiplier).toBe(0);
    expect(precisionMultiplier('barstop', -0.1).multiplier).toBe(2);
  });

  it('zones de la cible et multiplicateurs cohérents', () => {
    expect(precisionMultiplier('target', 0).multiplier).toBe(6);
    expect(precisionMultiplier('target', 0.06).multiplier).toBe(3);
    expect(precisionMultiplier('target', 0.12).multiplier).toBe(2);
    expect(precisionMultiplier('target', 0.5).multiplier).toBe(0);
    for (const z of [...BAR_ZONES, ...TARGET_ZONES]) {
      expect(z.multiplier).toBeGreaterThan(1);
      expect(z.radius).toBeGreaterThan(0);
      expect(z.radius).toBeLessThan(1);
    }
  });

  it('règle un essai : retour = mise × multiplicateur, net négatif si raté', () => {
    const perfect = resolvePrecision('barstop', 0.01, 20);
    expect(perfect).toMatchObject({ multiplier: 6, returned: 120, net: 100, staked: 20, zoneIndex: 0 });
    const miss = resolvePrecision('target', 0.6, 20);
    expect(miss).toMatchObject({ multiplier: 0, returned: 0, net: -20, zoneIndex: null });
    expect(resolvePrecision('barstop', 5, 10).position).toBe(1);
    expect(resolvePrecision('barstop', 0, -10).staked).toBe(0);
  });

  it('curseurs animés et lancer sur cible restent bornés dans [-1, 1]', () => {
    expect(barPosition(0)).toBeCloseTo(1, 10);
    expect(barPosition(0.8)).toBeCloseTo(-1, 10);
    expect(barPosition(1.6)).toBeCloseTo(1, 10);
    expect(targetPosition(0)).toBeCloseTo(0, 10);
    expect(targetPosition(0.275)).toBeCloseTo(1, 6);
    for (let i = 0; i < 200; i++) {
      const t = targetThrow(() => i / 200);
      expect(t).toBeGreaterThanOrEqual(-1);
      expect(t).toBeLessThanOrEqual(1);
    }
    expect(targetThrow(() => 0.5)).toBeCloseTo(0, 10);
  });
});
