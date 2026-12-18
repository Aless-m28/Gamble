import { describe, expect, it } from 'vitest';
import {
  AUTO_DOWN_HOLD_MS,
  AUTO_DOWN_MS,
  AUTO_UP_HOLD_MS,
  AUTO_UP_MS,
  autoQualityDecision,
  createAutoQualityState,
  higherQuality,
  lowerQuality,
} from '../perf/perfLogic';

describe('perfLogic — paliers de qualité', () => {
  it('lowerQuality descend sans passer sous low', () => {
    expect(lowerQuality('ultra')).toBe('high');
    expect(lowerQuality('high')).toBe('medium');
    expect(lowerQuality('medium')).toBe('low');
    expect(lowerQuality('low')).toBe('low');
  });

  it('higherQuality monte sans dépasser le plafond', () => {
    expect(higherQuality('low', 'high')).toBe('medium');
    expect(higherQuality('medium', 'high')).toBe('high');
    expect(higherQuality('high', 'high')).toBe('high');
    expect(higherQuality('high', 'ultra')).toBe('ultra');
  });
});

describe('perfLogic — décision automatique', () => {
  it('ne baisse pas avant la durée de maintien', () => {
    let st = createAutoQualityState();
    let now = 0;
    let res = autoQualityDecision(st, now, AUTO_DOWN_MS + 4, 'high', 'high');
    st = res.state;
    expect(res.next).toBe('high');
    now = AUTO_DOWN_HOLD_MS - 100;
    res = autoQualityDecision(st, now, AUTO_DOWN_MS + 4, 'high', 'high');
    expect(res.next).toBe('high');
  });

  it('baisse après AUTO_DOWN_HOLD_MS de frames lentes', () => {
    let st = createAutoQualityState();
    st = autoQualityDecision(st, 0, 30, 'high', 'high').state;
    const res = autoQualityDecision(st, AUTO_DOWN_HOLD_MS, 30, 'high', 'high');
    expect(res.next).toBe('medium');
    expect(res.state.slowSince).toBeNull();
  });

  it('une frame rapide remet le compteur lent à zéro', () => {
    let st = createAutoQualityState();
    st = autoQualityDecision(st, 0, 30, 'high', 'high').state;
    st = autoQualityDecision(st, 1000, 16, 'high', 'high').state;
    expect(st.slowSince).toBeNull();
    const res = autoQualityDecision(st, 3000, 30, 'high', 'high');
    expect(res.next).toBe('high');
  });

  it('remonte après AUTO_UP_HOLD_MS de frames confortables', () => {
    let st = createAutoQualityState();
    st = autoQualityDecision(st, 0, AUTO_UP_MS - 2, 'low', 'high').state;
    const res = autoQualityDecision(st, AUTO_UP_HOLD_MS, AUTO_UP_MS - 2, 'low', 'high');
    expect(res.next).toBe('medium');
  });

  it('ne descend pas sous low', () => {
    let st = createAutoQualityState();
    st = autoQualityDecision(st, 0, 40, 'low', 'high').state;
    const res = autoQualityDecision(st, AUTO_DOWN_HOLD_MS, 40, 'low', 'high');
    expect(res.next).toBe('low');
  });
});
