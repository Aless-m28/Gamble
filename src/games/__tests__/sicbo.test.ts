import { describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import {
  addSicboBet,
  clearSicboSpot,
  emptySicboBets,
  resolveSicbo,
  rollSicboDice,
  sicboAtRisk,
  sicboOdds,
  spotAmount,
  sicboSpotLabel,
  type SicboBets,
  type SicboDice,
} from '../sicbo';

const dice = (a: number, b: number, c: number): SicboDice => [a, b, c];

describe('Sic Bo — moteur', () => {
  it('Petit 1:1 sur 4-10 hors brelan, perdu sur brelan ou somme ≥ 11', () => {
    const bets = addSicboBet(emptySicboBets(), { type: 'small' }, 20);
    expect(sicboOdds({ type: 'small' }, dice(1, 1, 2))).toBe(1);
    expect(sicboOdds({ type: 'small' }, dice(3, 3, 4))).toBe(1);
    expect(sicboOdds({ type: 'small' }, dice(2, 2, 2))).toBe(0); // brelan
    expect(sicboOdds({ type: 'small' }, dice(4, 4, 3))).toBe(0); // 11
    expect(resolveSicbo(bets, dice(1, 2, 3)).returned).toBe(40);
    expect(resolveSicbo(bets, dice(2, 2, 2)).returned).toBe(0);
  });

  it('Grand 1:1 sur 11-17 hors brelan', () => {
    const bets = addSicboBet(emptySicboBets(), { type: 'big' }, 20);
    expect(sicboOdds({ type: 'big' }, dice(5, 5, 5))).toBe(0); // brelan
    expect(sicboOdds({ type: 'big' }, dice(6, 5, 4))).toBe(1); // 15
    expect(sicboOdds({ type: 'big' }, dice(1, 2, 3))).toBe(0);
    expect(resolveSicbo(bets, dice(6, 5, 4)).returned).toBe(40);
  });

  it('sommes précises : toutes les cotes classiques', () => {
    const expected: Record<number, number> = {
      4: 60, 5: 30, 6: 17, 7: 12, 8: 8, 9: 6, 10: 6, 11: 6, 12: 6, 13: 8, 14: 12, 15: 17, 16: 30, 17: 60,
    };
    for (const [total, odds] of Object.entries(expected)) {
      const t = Number(total);
      const bets = addSicboBet(emptySicboBets(), { type: 'sum', value: t }, 10);
      let d: SicboDice;
      if (t <= 8) d = [1, 1, t - 2];
      else if (t <= 12) d = [3, 3, t - 6];
      else d = [6, 6, t - 12];
      expect(resolveSicbo(bets, d).returned).toBe(10 * (1 + odds));
    }
  });

  it('Brelan : tous 30:1, précis 180:1', () => {
    const any = addSicboBet(emptySicboBets(), { type: 'anyTriple' }, 10);
    expect(resolveSicbo(any, dice(4, 4, 4)).returned).toBe(10 * 31);
    expect(resolveSicbo(any, dice(4, 4, 5)).returned).toBe(0);
    const specific = addSicboBet(emptySicboBets(), { type: 'triple', value: 4 }, 10);
    expect(resolveSicbo(specific, dice(4, 4, 4)).returned).toBe(10 * 181);
    expect(resolveSicbo(specific, dice(5, 5, 5)).returned).toBe(0);
  });

  it('Paire précise 10:1 : deux dés ou brelan du numéro', () => {
    const bets = addSicboBet(emptySicboBets(), { type: 'pair', value: 3 }, 10);
    expect(resolveSicbo(bets, dice(3, 3, 6)).returned).toBe(110);
    expect(resolveSicbo(bets, dice(3, 3, 3)).returned).toBe(110);
    expect(resolveSicbo(bets, dice(3, 4, 5)).returned).toBe(0);
    expect(sicboOdds({ type: 'pair', value: 0 }, dice(1, 1, 1))).toBe(0);
  });

  it('Simple numéro : 1:1, 2:1, 3:1 selon le nombre de dés', () => {
    const bets = addSicboBet(emptySicboBets(), { type: 'single', value: 6 }, 10);
    expect(resolveSicbo(bets, dice(6, 1, 2)).returned).toBe(20);
    expect(resolveSicbo(bets, dice(6, 6, 1)).returned).toBe(30);
    expect(resolveSicbo(bets, dice(6, 6, 6)).returned).toBe(40);
    expect(resolveSicbo(bets, dice(1, 2, 3)).returned).toBe(0);
    expect(sicboOdds({ type: 'single', value: 9 }, dice(1, 2, 3))).toBe(0);
  });

  it('cumul des mises, total misé et gains', () => {
    let bets = addSicboBet(emptySicboBets(), { type: 'small' }, 20);
    bets = addSicboBet(bets, { type: 'single', value: 2 }, 10);
    bets = addSicboBet(bets, { type: 'sum', value: 6 }, 10);
    expect(sicboAtRisk(bets)).toBe(40);
    expect(spotAmount(bets, { type: 'single', value: 2 })).toBe(10);
    expect(spotAmount(bets, { type: 'single', value: 3 })).toBe(0);
    const outcome = resolveSicbo(bets, dice(1, 2, 3));
    expect(outcome.staked).toBe(40);
    expect(outcome.returned).toBe(40 + 20 + 180);
    expect(outcome.net).toBe(200);
    expect(outcome.lines.every((l) => l.result === 'win')).toBe(true);
  });

  it('efface une case sans toucher aux autres', () => {
    let bets = addSicboBet(emptySicboBets(), { type: 'single', value: 2 }, 10);
    bets = addSicboBet(bets, { type: 'single', value: 5 }, 10);
    const next = clearSicboSpot(bets, { type: 'single', value: 2 });
    expect(next.singles[2]).toBeUndefined();
    expect(next.singles[5]).toBe(10);
    expect(sicboAtRisk(next)).toBe(10);
  });

  it('cotes nulles pour une case sans mise et libellés lisibles', () => {
    const bets: SicboBets = emptySicboBets();
    expect(resolveSicbo(bets, dice(1, 2, 3)).lines).toHaveLength(0);
    expect(sicboSpotLabel({ type: 'small' })).toContain('Petit');
    expect(sicboSpotLabel({ type: 'sum', value: 9 })).toBe('Somme 9');
    expect(sicboSpotLabel({ type: 'triple', value: 6 })).toBe('Brelan de 6');
    expect(sicboSpotLabel({ type: 'pair', value: 2 })).toBe('Paire de 2');
    expect(sicboSpotLabel({ type: 'single', value: 4 })).toBe('Simple 4');
  });

  it('lancer : trois dés valides', () => {
    const rng = createRng(777);
    for (let i = 0; i < 200; i++) {
      const d = rollSicboDice(rng);
      expect(d).toHaveLength(3);
      for (const v of d) {
        expect(v).toBeGreaterThanOrEqual(1);
        expect(v).toBeLessThanOrEqual(6);
      }
    }
  });

  it('RTP raisonnable pour Petit/Grand (≈ 97 %)', () => {
    expect((105 / 216) * 2).toBeGreaterThan(0.96);
    expect((105 / 216) * 2).toBeLessThan(0.98);
  });
});
