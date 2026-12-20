import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setDemoHour } from '../../games/phase29/grandSoir';
import { classicSlots } from '../../data/machines/classicSlots';
import { createRng } from '../rng';
import { resolveSpin, winningCells } from '../resolveSpin';
import { testConfig } from './testConfig';

function stopValue(stripLength: number, stop: number): number {
  return (stop + 0.5) / stripLength;
}

beforeEach(() => setDemoHour(12)); // hors Grand Soir : contribution jackpot normale
afterEach(() => setDemoHour(null));

describe('resolveSpin', () => {
  it('refuse un tour sans solde suffisant sans rien modifier', () => {
    const resolution = resolveSpin({
      config: classicSlots,
      balance: 20,
      jackpotPool: 5000,
      betPerLine: 10,
      activeLines: 5,
      rng: createRng(1),
    });
    expect(resolution).toEqual({ ok: false, error: 'insufficient-funds' });
  });

  it('refuse une mise ou des lignes invalides', () => {
    const base = { config: classicSlots, balance: 10000, jackpotPool: 5000, rng: createRng(1) };
    expect(resolveSpin({ ...base, betPerLine: 7, activeLines: 1 })).toEqual({ ok: false, error: 'invalid-bet' });
    expect(resolveSpin({ ...base, betPerLine: 10, activeLines: 9 })).toEqual({ ok: false, error: 'invalid-lines' });
  });

  it('est déterministe pour une même graine', () => {
    const input = {
      config: classicSlots,
      balance: 10000,
      jackpotPool: 5000,
      betPerLine: 10,
      activeLines: 5,
      rng: createRng(123456),
    };
    const a = resolveSpin(input);
    const b = resolveSpin({ ...input, rng: createRng(123456) });
    expect(a).toEqual(b);
    expect(a.ok).toBe(true);
  });

  it('déduit la mise logiquement : coût = mise × lignes, gains = multiples de la mise', () => {
    const resolution = resolveSpin({
      config: classicSlots,
      balance: 10000,
      jackpotPool: 5000,
      betPerLine: 25,
      activeLines: 3,
      rng: createRng(42),
    });
    expect(resolution.ok).toBe(true);
    if (!resolution.ok) return;
    const { outcome } = resolution;
    expect(outcome.bet).toBe(75);
    expect(outcome.betPerLine).toBe(25);
    expect(outcome.activeLines).toBe(3);
    expect(outcome.lineWins.every((w) => w.amount % 25 === 0)).toBe(true);
    expect(outcome.lineWins.every((w) => w.lineId <= 3)).toBe(true);
    expect(outcome.totalWin).toBe(outcome.lineWinTotal + outcome.jackpotAmount);
    // Chaque tour alimente la cagnotte.
    expect(outcome.jackpotContribution).toBe(4); // 4 % arrondi de 75 = 3.75 → 4
    expect(outcome.jackpotPoolAfter).toBe(outcome.jackpotPoolBefore + outcome.jackpotContribution);
  });

  it('déclenche le jackpot sur trois symboles de jackpot au centre', () => {
    // Choisit la position d'arrêt de chaque rouleau pile sur le symbole J au centre.
    const stopForJackpot = testConfig.strips.map((strip) => {
      const stop = strip.indexOf('J');
      expect(stop).toBeGreaterThanOrEqual(0);
      return stopValue(strip.length, stop);
    });
    let i = 0;
    const rng = () => stopForJackpot[i++] as number;
    const resolution = resolveSpin({
      config: testConfig,
      balance: 500,
      jackpotPool: 990,
      betPerLine: 5,
      activeLines: 3,
      rng,
    });
    expect(resolution.ok).toBe(true);
    if (!resolution.ok) return;
    const { outcome } = resolution;
    expect(outcome.jackpotHit).toBe(true);
    // Grille : chaque bande s'arrête sur J → J au milieu partout.
    expect(outcome.grid.map((reel) => reel[1])).toEqual(['J', 'J', 'J']);
    // Contribution : 5 × 3 × 5 % = 0.75 → minimum 1 chip.
    expect(outcome.jackpotContribution).toBe(1);
    // Ligne milieu : J×3 = 100×5 = 500. Lignes haut et bas : payées selon la grille.
    expect(outcome.lineWinTotal).toBeGreaterThanOrEqual(500);
    expect(outcome.jackpotAmount).toBe(990 + 1);
    expect(outcome.totalWin).toBe(outcome.lineWinTotal + 991);
    expect(outcome.jackpotPoolAfter).toBe(testConfig.jackpot.seed);
    // Les 3 cellules du jackpot sont marquées gagnantes.
    const cells = winningCells(outcome);
    expect(cells.get('0-1')).toContain(0);
    expect(cells.get('1-1')).toContain(0);
    expect(cells.get('2-1')).toContain(0);
  });

  it('conserve la cohérence d’un portefeuille sur une suite de tours', () => {
    const rng = createRng(2026);
    let balance = 100_000;
    let pool = classicSlots.jackpot.seed;
    let totalBet = 0;
    let totalWon = 0;
    for (let n = 0; n < 500; n++) {
      const betPerLine = 10;
      const activeLines = 5;
      const res = resolveSpin({ config: classicSlots, balance, jackpotPool: pool, betPerLine, activeLines, rng });
      expect(res.ok).toBe(true);
      if (!res.ok) break;
      const { outcome } = res;
      balance = balance - outcome.bet + outcome.totalWin;
      pool = outcome.jackpotPoolAfter;
      totalBet += outcome.bet;
      totalWon += outcome.totalWin;
      expect(balance).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(balance)).toBe(true);
      expect(pool).toBeGreaterThanOrEqual(0);
    }
    // Le portefeuille reflète exactement mises et gains.
    expect(balance).toBe(100_000 - totalBet + totalWon);
    expect(totalBet).toBe(500 * 50);
  });
});
