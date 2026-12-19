import { describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import {
  addRouletteBet,
  drawRouletteNumber,
  evaluateRoulette,
  isValidRouletteBet,
  makeRouletteBetKey,
  ROULETTE_NUMBERS,
  ROULETTE_PAYOUTS,
  ROULETTE_WHEEL_ORDER,
  rouletteBetLabel,
  rouletteBetNumbers,
  rouletteColor,
  totalRouletteBet,
  type RouletteBet,
  type RouletteBetType,
} from '../roulette';

function bet(type: RouletteBetType, numbers: number[], amount: number): RouletteBet {
  return { key: makeRouletteBetKey(type, numbers), type, numbers, amount, label: rouletteBetLabel(type, numbers) };
}

describe('roulette — roue et couleurs', () => {
  it('la roue européenne contient les 37 numéros une seule fois', () => {
    expect(ROULETTE_WHEEL_ORDER).toHaveLength(ROULETTE_NUMBERS);
    expect(new Set(ROULETTE_WHEEL_ORDER).size).toBe(37);
    expect([...ROULETTE_WHEEL_ORDER].sort((a, b) => a - b)).toEqual(Array.from({ length: 37 }, (_, i) => i));
  });

  it('couleurs correctes', () => {
    expect(rouletteColor(0)).toBe('green');
    expect(rouletteColor(1)).toBe('red');
    expect(rouletteColor(2)).toBe('black');
    expect(rouletteColor(36)).toBe('red');
    expect(rouletteColor(32)).toBe('red');
    expect(rouletteColor(26)).toBe('black');
  });

  it('tirage uniforme déterministe dans 0..36', () => {
    const rng = createRng(42);
    for (let i = 0; i < 500; i++) {
      const n = drawRouletteNumber(rng);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(36);
    }
    expect(drawRouletteNumber(createRng(42))).toBe(drawRouletteNumber(createRng(42)));
  });
});

describe('roulette — validation des mises', () => {
  it('accepte les mises valides', () => {
    expect(isValidRouletteBet('straight', [17])).toBe(true);
    expect(isValidRouletteBet('straight', [0])).toBe(true);
    expect(isValidRouletteBet('split', [17, 20])).toBe(true);
    expect(isValidRouletteBet('split', [1, 2])).toBe(true);
    expect(isValidRouletteBet('split', [0, 3])).toBe(true);
    expect(isValidRouletteBet('street', [1, 2, 3])).toBe(true);
    expect(isValidRouletteBet('street', [0, 1, 2])).toBe(true);
    expect(isValidRouletteBet('corner', [1, 2, 4, 5])).toBe(true);
    expect(isValidRouletteBet('corner', [32, 33, 35, 36])).toBe(true);
    expect(isValidRouletteBet('dozen', rouletteBetNumbers('dozen', 2))).toBe(true);
    expect(isValidRouletteBet('column', rouletteBetNumbers('column', 3))).toBe(true);
    expect(isValidRouletteBet('red', rouletteBetNumbers('red'))).toBe(true);
  });

  it('refuse les combinaisons impossibles', () => {
    expect(isValidRouletteBet('split', [3, 4])).toBe(false);
    expect(isValidRouletteBet('split', [1, 5])).toBe(false);
    expect(isValidRouletteBet('street', [2, 3, 4])).toBe(false);
    expect(isValidRouletteBet('corner', [3, 4, 6, 7])).toBe(false);
    expect(isValidRouletteBet('corner', [34, 35, 36, 37])).toBe(false);
    expect(isValidRouletteBet('straight', [37])).toBe(false);
    expect(isValidRouletteBet('dozen', [1, 2, 13])).toBe(false);
    expect(isValidRouletteBet('red', [1, 2])).toBe(false);
  });
});

describe('roulette — paiements', () => {
  it('table des multiplications', () => {
    expect(ROULETTE_PAYOUTS.straight).toBe(35);
    expect(ROULETTE_PAYOUTS.split).toBe(17);
    expect(ROULETTE_PAYOUTS.corner).toBe(8);
    expect(ROULETTE_PAYOUTS.street).toBe(11);
    expect(ROULETTE_PAYOUTS.dozen).toBe(2);
    expect(ROULETTE_PAYOUTS.column).toBe(2);
    expect(ROULETTE_PAYOUTS.red).toBe(1);
  });

  it('numéro plein payé 35:1 (mise rendue + 35 fois)', () => {
    const r = evaluateRoulette([bet('straight', [17], 10)], 17);
    expect(r.totalReturned).toBe(360);
    expect(r.net).toBe(350);
    expect(evaluateRoulette([bet('straight', [17], 10)], 18).totalReturned).toBe(0);
  });

  it('cheval 17:1, carré 8:1 et transversale 11:1', () => {
    expect(evaluateRoulette([bet('split', [17, 20], 10)], 20).totalReturned).toBe(180);
    expect(evaluateRoulette([bet('corner', [1, 2, 4, 5], 10)], 5).totalReturned).toBe(90);
    expect(evaluateRoulette([bet('street', [1, 2, 3], 10)], 2).totalReturned).toBe(120);
  });

  it('douzaine et colonne 2:1', () => {
    expect(evaluateRoulette([bet('dozen', rouletteBetNumbers('dozen', 2), 20)], 13).totalReturned).toBe(60);
    expect(evaluateRoulette([bet('dozen', rouletteBetNumbers('dozen', 2), 20)], 12).totalReturned).toBe(0);
    expect(evaluateRoulette([bet('column', rouletteBetNumbers('column', 1), 20)], 34).totalReturned).toBe(60);
    expect(evaluateRoulette([bet('column', rouletteBetNumbers('column', 1), 20)], 35).totalReturned).toBe(0);
  });

  it('chances simples payées 1:1', () => {
    for (const [type, win, lose] of [
      ['red', 19, 20],
      ['black', 20, 19],
      ['odd', 3, 4],
      ['even', 4, 3],
      ['low', 18, 19],
      ['high', 19, 18],
    ] as const) {
      const numbers = rouletteBetNumbers(type);
      expect(evaluateRoulette([bet(type, numbers, 50)], win).totalReturned).toBe(100);
      expect(evaluateRoulette([bet(type, numbers, 50)], lose).totalReturned).toBe(0);
    }
  });

  it('le zéro fait perdre toutes les chances simples, douzaines, colonnes et mises sur les autres numéros', () => {
    const bets: RouletteBet[] = [
      bet('red', rouletteBetNumbers('red'), 10),
      bet('black', rouletteBetNumbers('black'), 10),
      bet('odd', rouletteBetNumbers('odd'), 10),
      bet('even', rouletteBetNumbers('even'), 10),
      bet('low', rouletteBetNumbers('low'), 10),
      bet('high', rouletteBetNumbers('high'), 10),
      bet('dozen', rouletteBetNumbers('dozen', 1), 10),
      bet('column', rouletteBetNumbers('column', 1), 10),
      bet('straight', [0, 1].slice(0, 1), 10),
      bet('split', [0, 1], 10),
    ];
    const r = evaluateRoulette(bets, 0);
    for (const line of r.lines) {
      if (line.type === 'straight' || line.type === 'split') {
        expect(line.won).toBe(true);
      } else {
        expect(line.won).toBe(false);
        expect(line.returned).toBe(0);
      }
    }
    expect(r.lines[8]?.returned).toBe(360);
    expect(r.lines[9]?.returned).toBe(180);
  });

  it('total net = gains rendus − mises', () => {
    const bets: RouletteBet[] = [
      bet('red', rouletteBetNumbers('red'), 25),
      bet('straight', [17], 5),
      bet('dozen', rouletteBetNumbers('dozen', 2), 10),
    ];
    expect(totalRouletteBet(bets)).toBe(40);
    const r = evaluateRoulette(bets, 17);
    expect(r.totalBet).toBe(40);
    // 17 est noir : rouge 25 perdue ; plein 17 → 180 ; douzaine 2 (13-24) → 30
    expect(r.totalReturned).toBe(210);
    expect(r.net).toBe(170);
  });
});

describe('roulette — construction des mises', () => {
  it('cumule les mises sur la même zone et ignore les montants invalides', () => {
    let bets = addRouletteBet([], 'red', rouletteBetNumbers('red'), 10);
    bets = addRouletteBet(bets, 'red', rouletteBetNumbers('red'), 5);
    expect(bets).toHaveLength(1);
    expect(bets[0]?.amount).toBe(15);
    bets = addRouletteBet(bets, 'straight', [7], 0);
    expect(bets).toHaveLength(1);
    bets = addRouletteBet(bets, 'split', [3, 4], 10);
    expect(bets).toHaveLength(1);
  });

  it('libellés français', () => {
    expect(rouletteBetLabel('straight', [17])).toBe('Plein 17');
    expect(rouletteBetLabel('split', [20, 17])).toBe('Cheval 17-20');
    expect(rouletteBetLabel('street', [1, 2, 3])).toBe('Transversale 1-2-3');
    expect(rouletteBetLabel('corner', [1, 2, 4, 5])).toBe('Carré 1-2-4-5');
    expect(rouletteBetLabel('dozen', rouletteBetNumbers('dozen', 1))).toBe('1re douzaine');
    expect(rouletteBetLabel('dozen', rouletteBetNumbers('dozen', 3))).toBe('3e douzaine');
    expect(rouletteBetLabel('column', rouletteBetNumbers('column', 2))).toBe('Colonne 2');
    expect(rouletteBetLabel('low', rouletteBetNumbers('low'))).toBe('Manque (1-18)');
  });
});
