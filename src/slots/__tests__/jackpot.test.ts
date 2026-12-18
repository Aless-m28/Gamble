import { describe, expect, it } from 'vitest';
import { growJackpot, jackpotContribution, settleJackpot } from '../jackpot';
import { testConfig } from './testConfig';

const rule = testConfig.jackpot; // taux 5 %, cagnotte de départ 100

describe('jackpot', () => {
  it('verse au moins 1 chip et 5 % de la mise totale', () => {
    expect(jackpotContribution(0, rule)).toBe(0);
    expect(jackpotContribution(10, rule)).toBe(1);
    expect(jackpotContribution(50, rule)).toBe(3);
    expect(jackpotContribution(200, rule)).toBe(10);
  });

  it('fait monter la cagnotte à chaque tour sans jackpot', () => {
    let pool = 100;
    for (let i = 0; i < 10; i++) pool = growJackpot(pool, jackpotContribution(50, rule));
    expect(pool).toBe(130);
  });

  it('paie toute la cagnotte et repart de la valeur de départ si le jackpot tombe', () => {
    const after = growJackpot(1000, 25);
    const hit = settleJackpot(after, true, rule);
    expect(hit).toEqual({ amount: 1025, poolAfter: 100 });
    const miss = settleJackpot(after, false, rule);
    expect(miss).toEqual({ amount: 0, poolAfter: 1025 });
  });

  it('sanitize une cagnotte négative ou invalide', () => {
    expect(growJackpot(-500, 10)).toBe(10);
    expect(growJackpot(Number.NaN, 10)).toBe(10);
  });
});
