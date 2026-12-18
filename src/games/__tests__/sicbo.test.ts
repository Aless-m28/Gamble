import { describe, expect, it } from 'vitest';
import {
  addSicBoBet,
  emptySicBoBets,
  evaluateSicBo,
  removeSicBoBet,
  rollSicBo,
  sicBoAtRisk,
  type DieFace,
} from '../sicbo';

const dice = (a: DieFace, b: DieFace, c: DieFace): [DieFace, DieFace, DieFace] => [a, b, c];

describe('Sic Bo', () => {
  it('lance trois dés entre 1 et 6', () => {
    expect(rollSicBo(() => 0)).toEqual([1, 1, 1]);
    expect(rollSicBo(() => 0.999999)).toEqual([6, 6, 6]);
    const [a, b, c] = rollSicBo(() => 0.42);
    for (const d of [a, b, c]) {
      expect(d).toBeGreaterThanOrEqual(1);
      expect(d).toBeLessThanOrEqual(6);
    }
  });

  it('Petit et Grand paient 1:1 et perdent sur un brelan', () => {
    const small = addSicBoBet(emptySicBoBets(), 'small', 20);
    expect(evaluateSicBo(small, dice(2, 3, 4))).toMatchObject({ total: 9, returned: 40 });
    expect(evaluateSicBo(small, dice(4, 5, 6)).total).toBe(15);
    expect(evaluateSicBo(small, dice(4, 5, 6)).returned).toBe(0);
    const big = addSicBoBet(emptySicBoBets(), 'big', 20);
    expect(evaluateSicBo(big, dice(5, 5, 6)).returned).toBe(40);
    expect(evaluateSicBo(big, dice(6, 6, 6)).returned).toBe(0);
    expect(evaluateSicBo(small, dice(1, 1, 1)).returned).toBe(0);
  });

  it('Somme précise : cotes classiques 60:1 à 6:1', () => {
    const cases: Array<[DieFace, DieFace, DieFace, number, number]> = [
      [1, 1, 2, 4, 61],
      [1, 1, 3, 5, 31],
      [1, 2, 3, 6, 18],
      [1, 3, 3, 7, 13],
      [1, 3, 4, 8, 9],
      [1, 3, 5, 9, 7],
      [2, 4, 6, 12, 7],
      [3, 4, 6, 13, 9],
      [4, 5, 5, 14, 13],
      [4, 5, 6, 15, 18],
      [5, 5, 6, 16, 31],
      [5, 6, 6, 17, 61],
    ];
    for (const [a, b, c, sum, ret] of cases) {
      let bets = addSicBoBet(emptySicBoBets(), 'sum', 10);
      bets = { ...bets, sum };
      expect(evaluateSicBo(bets, dice(a, b, c)).returned, `somme ${sum}`).toBe(ret);
      // une autre somme ne paie pas
      expect(evaluateSicBo({ ...bets, sum: sum === 4 ? 5 : 4 }, dice(a, b, c)).returned).toBe(0);
    }
  });

  it('Brelan tous 30:1, brelan précis 180:1, paire précise 10:1', () => {
    let bets = addSicBoBet(emptySicBoBets(), 'tripleAny', 10);
    bets = addSicBoBet(bets, 'triple', 10);
    bets = { ...bets, triple: 6 };
    const win = evaluateSicBo(bets, dice(6, 6, 6));
    expect(win.isTriple).toBe(true);
    expect(win.returned).toBe(10 * 31 + 10 * 181);
    const other = evaluateSicBo({ ...bets, triple: 5 }, dice(6, 6, 6));
    expect(other.returned).toBe(10 * 31);
    const pair = addSicBoBet(emptySicBoBets(), 'pair', 10);
    expect(evaluateSicBo({ ...pair, pair: 4 }, dice(4, 4, 2)).returned).toBe(110);
    expect(evaluateSicBo({ ...pair, pair: 4 }, dice(4, 2, 2)).returned).toBe(0);
  });

  it('Simple numéro : 1:1 pour un dé, 2:1 pour deux, 3:1 pour trois', () => {
    const single = addSicBoBet(emptySicBoBets(), 'single', 10);
    expect(evaluateSicBo({ ...single, single: 3 }, dice(3, 1, 2)).returned).toBe(20);
    expect(evaluateSicBo({ ...single, single: 3 }, dice(3, 3, 1)).returned).toBe(30);
    expect(evaluateSicBo({ ...single, single: 3 }, dice(3, 3, 3)).returned).toBe(40);
    expect(evaluateSicBo({ ...single, single: 5 }, dice(3, 3, 3)).returned).toBe(0);
  });

  it('suit les mises engagées et les retraits sans solde négatif', () => {
    let bets = addSicBoBet(emptySicBoBets(), 'small', 10);
    bets = addSicBoBet(bets, 'sum', 20);
    bets = { ...bets, sum: 4 };
    expect(sicBoAtRisk(bets)).toBe(30);
    bets = removeSicBoBet(bets, 'small', 50);
    expect(sicBoAtRisk(bets)).toBe(20);
    expect(addSicBoBet(bets, 'big', -10).big).toBe(0);
  });
});
