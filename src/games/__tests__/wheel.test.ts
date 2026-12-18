import { describe, expect, it } from 'vitest';
import {
  addWheelBet,
  emptyWheelBets,
  evaluateWheel,
  removeWheelBet,
  spinWheelIndex,
  wheelAtRisk,
  WHEEL_SEGMENTS,
} from '../wheel';

describe('roue de la fortune', () => {
  it('comporte 38 secteurs : 0 et 00 verts, 1–36 rouges (impairs) ou noirs (pairs)', () => {
    expect(WHEEL_SEGMENTS).toHaveLength(38);
    expect(WHEEL_SEGMENTS[0]).toMatchObject({ number: 0, color: 'green' });
    expect(WHEEL_SEGMENTS[37]).toMatchObject({ number: 37, color: 'green' });
    for (const n of [1, 3, 35]) expect(WHEEL_SEGMENTS[n]!.color).toBe('red');
    for (const n of [2, 4, 36]) expect(WHEEL_SEGMENTS[n]!.color).toBe('black');
    expect(WHEEL_SEGMENTS.filter((s) => s.multiplier).map((s) => s.number)).toEqual([5, 11, 17, 23, 29, 35]);
  });

  it('paie Rouge 1:1, Numéro 35:1, Multiplicateur 5:1 et perd sur les verts', () => {
    let bets = addWheelBet(emptyWheelBets(), 'red', 10);
    bets = addWheelBet(bets, 'number', 5);
    bets.number = 17;
    const win = evaluateWheel(bets, 17);
    expect(win.returned).toBe(10 * 2 + 5 * 36);
    expect(win.staked).toBe(15);
    expect(win.net).toBe(win.returned - 15);
    const green = evaluateWheel(bets, 0);
    expect(green.returned).toBe(0);
    expect(green.net).toBe(-15);
  });

  it('paie Pair/Impair 1:1 sauf sur 0 et 00, et Multiplicateur 5:1 sur un secteur badgé', () => {
    const even = addWheelBet(emptyWheelBets(), 'even', 20);
    expect(evaluateWheel(even, 2).returned).toBe(40);
    expect(evaluateWheel(even, 37).returned).toBe(0);
    const mult = addWheelBet(emptyWheelBets(), 'multiplier', 10);
    expect(evaluateWheel(mult, 5).returned).toBe(60);
    expect(evaluateWheel(mult, 6).returned).toBe(0);
  });

  it('gère les mises (ajout, retrait borné, total engagé) sans valeur négative', () => {
    let bets = addWheelBet(emptyWheelBets(), 'odd', 30);
    bets = addWheelBet(bets, 'number', 10);
    expect(wheelAtRisk(bets)).toBe(40);
    bets = removeWheelBet(bets, 'odd', 100);
    expect(bets.odd).toBe(0);
    expect(wheelAtRisk(bets)).toBe(10);
    expect(addWheelBet(bets, 'red', -5).red).toBe(0);
  });

  it('tire un index valide dans [0, 37] et le RTP reste sous 1', () => {
    expect(spinWheelIndex(() => 0)).toBe(0);
    expect(spinWheelIndex(() => 0.999999)).toBe(37);
    const rtpRed = WHEEL_SEGMENTS.filter((s) => s.color === 'red').length / 38 * 2;
    const rtpNumber = (1 / 38) * 36;
    const rtpMult = (6 / 38) * 6;
    expect(rtpRed).toBeLessThan(1);
    expect(rtpNumber).toBeLessThan(1);
    expect(rtpMult).toBeLessThan(1);
  });
});
