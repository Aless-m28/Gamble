import { describe, expect, it } from 'vitest';
import {
  crapsAtRisk,
  dontOddsReturn,
  emptyCrapsBets,
  passOddsReturn,
  placeReturn,
  resolveCrapsRoll,
  rollDice,
  type CrapsBets,
} from '../craps';
import { createRng } from '../../slots/rng';

function bets(partial: Partial<CrapsBets>): CrapsBets {
  return { ...emptyCrapsBets(), ...partial };
}

describe('craps — come-out', () => {
  it('7 ou 11 gagnent la Pass Line 1:1 et 2, 3, 12 la font perdre', () => {
    const win7 = resolveCrapsRoll('comeout', null, bets({ pass: 20 }), [3, 4]);
    expect(win7.total).toBe(7);
    expect(win7.totalReturned).toBe(40);
    expect(win7.totalStaked).toBe(20);
    expect(win7.betsAfter.pass).toBe(0);
    expect(win7.phaseAfter).toBe('comeout');
    expect(win7.pointAfter).toBeNull();

    const win11 = resolveCrapsRoll('comeout', null, bets({ pass: 20 }), [5, 6]);
    expect(win11.totalReturned).toBe(40);

    for (const dice of [[1, 1], [1, 2], [6, 6]] as [number, number][]) {
      const lose = resolveCrapsRoll('comeout', null, bets({ pass: 20 }), dice);
      expect(lose.totalReturned).toBe(0);
      expect(lose.totalStaked).toBe(20);
      expect(lose.betsAfter.pass).toBe(0);
    }
  });

  it('Don’t Pass : 2 ou 3 gagnent, 12 annule, 7 ou 11 perdent', () => {
    const win = resolveCrapsRoll('comeout', null, bets({ dontPass: 20 }), [1, 1]);
    expect(win.totalReturned).toBe(40);
    const push = resolveCrapsRoll('comeout', null, bets({ dontPass: 20 }), [6, 6]);
    expect(push.totalReturned).toBe(20);
    expect(push.lines[0]?.result).toBe('push');
    expect(push.betsAfter.dontPass).toBe(0);
    const lose = resolveCrapsRoll('comeout', null, bets({ dontPass: 20 }), [3, 4]);
    expect(lose.totalReturned).toBe(0);
  });

  it('un total 4-6 ou 8-10 établit le point et conserve la mise Pass', () => {
    const roll = resolveCrapsRoll('comeout', null, bets({ pass: 20 }), [2, 4]);
    expect(roll.phaseAfter).toBe('point');
    expect(roll.pointAfter).toBe(6);
    expect(roll.lines).toHaveLength(0);
    expect(roll.totalStaked).toBe(0);
    expect(roll.betsAfter.pass).toBe(20);
    expect(roll.events.join(' ')).toContain('Point établi : 6');
  });
});

describe('craps — point, Odds et 7-out', () => {
  it('répéter le point fait gagner Pass 1:1 et les Odds Pass au bon tarif, puis revient au come-out', () => {
    // Point 4 : Odds Pass 20 paient 2:1 (rendu 60).
    const p4 = resolveCrapsRoll('point', 4, bets({ pass: 20, oddsPass: 20 }), [2, 2]);
    expect(p4.pointMade).toBe(true);
    expect(p4.phaseAfter).toBe('comeout');
    expect(p4.pointAfter).toBeNull();
    expect(p4.lines.find((l) => l.key === 'pass')).toMatchObject({ returned: 40 });
    expect(p4.lines.find((l) => l.key === 'oddsPass')).toMatchObject({ bet: 20, returned: 60 });
    expect(p4.totalReturned).toBe(100);
    expect(p4.totalStaked).toBe(40);
    expect(p4.sevenOut).toBe(false);
  });

  it('7-out : toutes les mises sont perdues sauf les mises Don’t / Come gagnantes', () => {
    const roll = resolveCrapsRoll(
      'point',
      5,
      bets({ pass: 20, oddsPass: 20, place6: 12, comePoints: [{ point: 4, amount: 20 }], come: 10 }),
      [3, 4],
    );
    expect(roll.sevenOut).toBe(true);
    expect(roll.phaseAfter).toBe('comeout');
    expect(roll.pointAfter).toBeNull();
    // Come en attente : 7 gagne 1:1 (rendu 20). Le reste perd.
    expect(roll.lines.find((l) => l.key === 'come')).toMatchObject({ returned: 20, result: 'win' });
    expect(roll.lines.find((l) => l.key === 'pass')).toMatchObject({ returned: 0, result: 'lose' });
    expect(roll.lines.find((l) => l.key === 'oddsPass')).toMatchObject({ returned: 0, result: 'lose' });
    expect(roll.lines.find((l) => l.key === 'place6')).toMatchObject({ returned: 0, result: 'lose' });
    expect(roll.lines.find((l) => l.key === 'comePoint')).toMatchObject({ returned: 0, result: 'lose' });
    expect(roll.totalStaked).toBe(82);
    expect(roll.totalReturned).toBe(20);
    expect(crapsAtRisk(roll.betsAfter)).toBe(0);
  });

  it('Don’t Pass et Odds Don’t gagnent sur un 7 pendant le point, avec les inverses exacts', () => {
    const roll = resolveCrapsRoll('point', 6, bets({ dontPass: 20, oddsDont: 60, pass: 20 }), [2, 5]);
    expect(roll.sevenOut).toBe(true);
    expect(roll.lines.find((l) => l.key === 'dontPass')).toMatchObject({ returned: 40 });
    // Odds Don’t sur 6 : 5:6 → 60 + 50 = 110.
    expect(roll.lines.find((l) => l.key === 'oddsDont')).toMatchObject({ bet: 60, returned: 110 });
    expect(roll.lines.find((l) => l.key === 'pass')).toMatchObject({ returned: 0 });
    expect(roll.totalReturned).toBe(150);
    expect(roll.totalStaked).toBe(100);
  });

  it('Odds Pass : 2:1 sur 4/10, 3:2 sur 5/9, 6:5 sur 6/8', () => {
    expect(passOddsReturn(4, 20)).toBe(60);
    expect(passOddsReturn(10, 20)).toBe(60);
    expect(passOddsReturn(5, 20)).toBe(50);
    expect(passOddsReturn(9, 20)).toBe(50);
    expect(passOddsReturn(6, 20)).toBe(44);
    expect(passOddsReturn(8, 20)).toBe(44);
  });

  it('Odds Don’t : 1:2 sur 4/10, 2:3 sur 5/9, 5:6 sur 6/8', () => {
    expect(dontOddsReturn(4, 60)).toBe(90);
    expect(dontOddsReturn(10, 60)).toBe(90);
    expect(dontOddsReturn(5, 60)).toBe(100);
    expect(dontOddsReturn(9, 60)).toBe(100);
    expect(dontOddsReturn(6, 60)).toBe(110);
    expect(dontOddsReturn(8, 60)).toBe(110);
  });

  it('Place 6/8 paie 7:6 et perd sur un 7', () => {
    expect(placeReturn(12)).toBe(26);
    const win6 = resolveCrapsRoll('point', 5, bets({ place6: 12, place8: 12 }), [2, 4]);
    expect(win6.lines).toHaveLength(1);
    expect(win6.lines[0]).toMatchObject({ key: 'place6', bet: 12, returned: 26, result: 'win' });
    expect(win6.betsAfter.place6).toBe(0);
    expect(win6.betsAfter.place8).toBe(12);
    const lose = resolveCrapsRoll('point', 5, bets({ place6: 12, place8: 12 }), [3, 4]);
    expect(lose.lines.filter((l) => l.result === 'lose')).toHaveLength(2);
    expect(lose.betsAfter.place8).toBe(0);
  });
});

describe('craps — Come et Don’t Come', () => {
  it('Come : 7/11 gagnent au lancer suivant, 2/3/12 perdent, sinon la mise suit son numéro', () => {
    expect(resolveCrapsRoll('comeout', null, bets({ come: 20 }), [3, 4]).totalReturned).toBe(40);
    expect(resolveCrapsRoll('comeout', null, bets({ come: 20 }), [1, 1]).totalReturned).toBe(0);
    const travel = resolveCrapsRoll('comeout', null, bets({ come: 20 }), [2, 2]);
    expect(travel.betsAfter.come).toBe(0);
    expect(travel.betsAfter.comePoints).toEqual([{ point: 4, amount: 20 }]);
    // Le numéro 4 sort avant le 7 : le Come gagne 1:1.
    const win = resolveCrapsRoll('point', 5, travel.betsAfter, [1, 3]);
    expect(win.lines.find((l) => l.key === 'comePoint')).toMatchObject({ returned: 40, result: 'win' });
    expect(win.betsAfter.comePoints).toHaveLength(0);
  });

  it('Don’t Come : 2/3 gagnent, 12 annule, 7/11 perdent, puis gagne sur un 7', () => {
    expect(resolveCrapsRoll('comeout', null, bets({ dontCome: 20 }), [1, 2]).totalReturned).toBe(40);
    const push = resolveCrapsRoll('comeout', null, bets({ dontCome: 20 }), [6, 6]);
    expect(push.totalReturned).toBe(20);
    expect(push.lines[0]?.result).toBe('push');
    expect(resolveCrapsRoll('comeout', null, bets({ dontCome: 20 }), [5, 6]).totalReturned).toBe(0);
    const travel = resolveCrapsRoll('comeout', null, bets({ dontCome: 20 }), [2, 4]);
    expect(travel.betsAfter.dontComePoints).toEqual([{ point: 6, amount: 20 }]);
    // 7 avant le 6 : Don't Come gagne.
    const win = resolveCrapsRoll('point', 5, travel.betsAfter, [3, 4]);
    expect(win.lines.find((l) => l.key === 'dontComePoint')).toMatchObject({ returned: 40, result: 'win' });
    // 6 avant le 7 : Don't Come perd.
    const lose = resolveCrapsRoll('point', 5, travel.betsAfter, [2, 4]);
    expect(lose.lines.find((l) => l.key === 'dontComePoint')).toMatchObject({ returned: 0, result: 'lose' });
  });
});

describe('craps — dés', () => {
  it('deux dés entre 1 et 6, totaux entre 2 et 12', () => {
    const rng = createRng(99);
    for (let i = 0; i < 200; i++) {
      const [d1, d2] = rollDice(rng);
      expect(d1).toBeGreaterThanOrEqual(1);
      expect(d1).toBeLessThanOrEqual(6);
      expect(d2).toBeGreaterThanOrEqual(1);
      expect(d2).toBeLessThanOrEqual(6);
    }
  });
});
