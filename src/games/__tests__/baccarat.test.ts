import { describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import type { Card, Rank } from '../blackjack';
import {
  BACCARAT_RESHUFFLE_AT,
  baccaratBankerProfit,
  baccaratCardValue,
  baccaratPayouts,
  baccaratTotal,
  bankerDraws,
  createBaccaratShoe,
  isNatural,
  playBaccarat,
  playerDraws,
  shouldReshuffleBaccarat,
} from '../baccarat';

const rng = createRng(11);

function c(rank: Rank, suit: Card['suit'] = '♠'): Card {
  return { rank, suit };
}

/** Sabot scripté : drawOrder[0] est la 1re carte tirée (p1, p2, b1, b2, p3, b3). */
function scriptedShoe(drawOrder: Card[]): Card[] {
  return [...drawOrder].reverse();
}

describe('baccarat — valeurs et totaux', () => {
  it('valeurs des cartes : as 1, figures et 10 = 0', () => {
    expect(baccaratCardValue(c('A'))).toBe(1);
    expect(baccaratCardValue(c('7'))).toBe(7);
    expect(baccaratCardValue(c('10'))).toBe(0);
    expect(baccaratCardValue(c('J'))).toBe(0);
    expect(baccaratCardValue(c('Q'))).toBe(0);
    expect(baccaratCardValue(c('K'))).toBe(0);
  });

  it('total modulo 10', () => {
    expect(baccaratTotal([c('9'), c('9')])).toBe(8);
    expect(baccaratTotal([c('7'), c('8')])).toBe(5);
    expect(baccaratTotal([c('K'), c('Q')])).toBe(0);
    expect(baccaratTotal([c('A'), c('9'), c('9')])).toBe(9);
  });

  it('naturel sur 8 ou 9 avec deux cartes', () => {
    expect(isNatural([c('4'), c('4')])).toBe(true);
    expect(isNatural([c('4'), c('5')])).toBe(true);
    expect(isNatural([c('4'), c('3')])).toBe(false);
    expect(isNatural([c('4'), c('4'), c('10')])).toBe(false);
  });

  it('sabot de 6 jeux = 312 cartes (Phase 21), remélangé sous 52 cartes', () => {
    const shoe = createBaccaratShoe(rng);
    expect(shoe).toHaveLength(6 * 52);
    expect(shoe).toHaveLength(312);
    expect(shouldReshuffleBaccarat(new Array(BACCARAT_RESHUFFLE_AT - 1).fill(c('2')))).toBe(true);
    expect(shouldReshuffleBaccarat(new Array(BACCARAT_RESHUFFLE_AT).fill(c('2')))).toBe(false);
  });
});

describe('baccarat — table de tirage complète', () => {
  it('le Joueur tire sur 0-5 et reste sur 6-7', () => {
    for (let t = 0; t <= 5; t++) expect(playerDraws(t)).toBe(true);
    expect(playerDraws(6)).toBe(false);
    expect(playerDraws(7)).toBe(false);
  });

  it('Banquier sans 3e carte du Joueur : tire sur 0-5, reste sur 6-9', () => {
    for (let t = 0; t <= 5; t++) expect(bankerDraws(t, null)).toBe(true);
    for (let t = 6; t <= 9; t++) expect(bankerDraws(t, null)).toBe(false);
  });

  it('Banquier avec 3e carte du Joueur : table complète', () => {
    const expected: Record<number, number[]> = {
      0: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
      1: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
      2: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
      3: [0, 1, 2, 3, 4, 5, 6, 7, 9], // reste sur 8
      4: [2, 3, 4, 5, 6, 7], // reste sur 0,1,8,9
      5: [4, 5, 6, 7], // reste sur 0,1,2,3,8,9
      6: [6, 7], // reste sur 0-5,8,9
      7: [], // reste toujours
      8: [],
      9: [],
    };
    for (let b = 0; b <= 9; b++) {
      for (let p = 0; p <= 9; p++) {
        expect(bankerDraws(b, p), `banquier ${b}, 3e carte joueur ${p}`).toBe(expected[b]?.includes(p));
      }
    }
  });
});

describe('baccarat — donne', () => {
  it('naturel : aucune 3e carte', () => {
    const { round, shoe } = playBaccarat(scriptedShoe([c('4'), c('4'), c('3'), c('5'), c('9'), c('9')]));
    expect(round.player).toHaveLength(2);
    expect(round.banker).toHaveLength(2);
    expect(round.playerTotal).toBe(8);
    expect(round.bankerTotal).toBe(8);
    expect(round.outcome).toBe('tie');
    expect(round.natural).toBe(true);
    expect(shoe).toHaveLength(2); // seules les 4 cartes de la donne ont été prises
  });

  it('le Joueur reste sur 6 et le Banquier tire sur 5', () => {
    const { round } = playBaccarat(scriptedShoe([c('2'), c('4'), c('2'), c('3'), c('9'), c('10')]));
    expect(round.player).toHaveLength(2); // 2+4 = 6, reste
    expect(round.playerThirdValue).toBeNull();
    expect(round.banker).toHaveLength(3); // 2+3 = 5, tire un 9 → 4
    expect(round.bankerTotal).toBe(4);
    expect(round.playerTotal).toBe(6);
    expect(round.outcome).toBe('player');
  });

  it('le Joueur tire sur 4, le Banquier avec 3 tire sauf si la 3e carte est un 8', () => {
    // Joueur 2+2=4, tire 8 → 12 → total 2 ; Banquier 1+2=3 → reste (3e carte = 8)
    const standCase = playBaccarat(scriptedShoe([c('2'), c('2'), c('A'), c('2'), c('8'), c('9')]));
    expect(standCase.round.playerThirdValue).toBe(8);
    expect(standCase.round.player).toHaveLength(3);
    expect(standCase.round.banker).toHaveLength(2);
    expect(standCase.round.bankerTotal).toBe(3);
    expect(standCase.round.outcome).toBe('banker');

    // Même main mais 3e carte = 7 : le Banquier tire un 9 → 3+9 = 2 ; Joueur 2+2+7 = 1
    const drawCase = playBaccarat(scriptedShoe([c('2'), c('2'), c('A'), c('2'), c('7'), c('9')]));
    expect(drawCase.round.playerThirdValue).toBe(7);
    expect(drawCase.round.banker).toHaveLength(3);
    expect(drawCase.round.bankerTotal).toBe(2);
    expect(drawCase.round.playerTotal).toBe(1);
    expect(drawCase.round.outcome).toBe('banker');
  });

  it('le Banquier reste sur 4 si la 3e carte du Joueur est 0, 1, 8 ou 9', () => {
    for (const third of [c('10'), c('A'), c('8'), c('9')] as Card[]) {
      // Joueur 2+3=5 tire `third` ; Banquier 1+3=4 → reste
      const { round } = playBaccarat(scriptedShoe([c('2'), c('3'), c('A'), c('3'), third, c('9')]));
      expect(round.player).toHaveLength(3);
      expect(round.banker).toHaveLength(2);
      expect(round.bankerTotal).toBe(4);
    }
  });

  it('le Banquier tire sur 5 si la 3e carte du Joueur est 4 à 7, sinon reste', () => {
    // Joueur 1+2=3 tire 5 → 8 ; Banquier 2+3=5 tire 9 → 4
    const draws = playBaccarat(scriptedShoe([c('A'), c('2'), c('2'), c('3'), c('5'), c('9')]));
    expect(draws.round.banker).toHaveLength(3);
    expect(draws.round.bankerTotal).toBe(4);
    // Joueur 1+2=3 tire 3 → 6 ; Banquier 2+3=5 reste
    const stands = playBaccarat(scriptedShoe([c('A'), c('2'), c('2'), c('3'), c('3'), c('9')]));
    expect(stands.round.banker).toHaveLength(2);
    expect(stands.round.bankerTotal).toBe(5);
  });

  it('Égalité quand les totaux sont identiques', () => {
    // Joueur 3+4=7 reste ; Banquier 2+5=7 reste
    const { round } = playBaccarat(scriptedShoe([c('3'), c('4'), c('2'), c('5'), c('9'), c('9')]));
    expect(round.playerTotal).toBe(7);
    expect(round.bankerTotal).toBe(7);
    expect(round.outcome).toBe('tie');
  });
});

describe('baccarat — paiements et commission', () => {
  it('commission de 5 % sur la Banque', () => {
    expect(baccaratBankerProfit(100)).toBe(95);
    expect(baccaratBankerProfit(200)).toBe(190);
    expect(baccaratBankerProfit(20)).toBe(19);
    expect(baccaratBankerProfit(22)).toBe(20.9);
  });

  it('Joueur 1:1', () => {
    const p = baccaratPayouts({ player: 100, banker: 0, tie: 0 }, 'player');
    expect(p.totalBet).toBe(100);
    expect(p.totalReturned).toBe(200);
    expect(p.net).toBe(100);
  });

  it('Banque 0,95:1 : mise 100 → 195 rendus (5 de commission)', () => {
    const p = baccaratPayouts({ player: 0, banker: 100, tie: 0 }, 'banker');
    expect(p.totalReturned).toBe(195);
    expect(p.net).toBe(95);
  });

  it('Égalité 8:1 : mise 10 → 90 rendus', () => {
    const p = baccaratPayouts({ player: 0, banker: 0, tie: 10 }, 'tie');
    expect(p.totalReturned).toBe(90);
    expect(p.net).toBe(80);
  });

  it('mise perdante quand le camp misé ne gagne pas', () => {
    const p = baccaratPayouts({ player: 50, banker: 50, tie: 10 }, 'banker');
    expect(p.totalBet).toBe(110);
    expect(p.totalReturned).toBe(97.5);
    expect(p.net).toBeCloseTo(-12.5);
    expect(p.lines.find((l) => l.bet === 'player')?.returned).toBe(0);
    expect(p.lines.find((l) => l.bet === 'tie')?.returned).toBe(0);
  });

  it('Égalité : Joueur et Banque récupèrent leur mise (push)', () => {
    const p = baccaratPayouts({ player: 100, banker: 100, tie: 10 }, 'tie');
    expect(p.totalBet).toBe(210);
    // Joueur 100 rendus, Banque 100 rendus, Égalité 10×9 = 90
    expect(p.totalReturned).toBe(290);
    expect(p.net).toBe(80);
    const withoutTie = baccaratPayouts({ player: 100, banker: 100, tie: 0 }, 'tie');
    expect(withoutTie.totalReturned).toBe(200);
    expect(withoutTie.net).toBe(0);
  });
});
