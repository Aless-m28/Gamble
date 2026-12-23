import { describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import { evaluateFive, type Card, type Rank, type Suit } from '../poker';
import {
  dealLetItRide,
  LET_IT_RIDE_PAYTABLE,
  letItRideMultiplier,
  measureLetItRideRtp,
  playLetItRide,
  settleLetItRide,
  shouldKeepSecondBet,
  shouldKeepThirdBet,
} from '../letItRide';

const c = (rank: Rank, suit: Suit): Card => ({ rank, suit });

describe('Let It Ride — table de paiement et évaluation', () => {
  it('applique la table complète sur les 5 cartes du joueur', () => {
    const cases: Array<[Card[], number]> = [
      [[c('A', '♠'), c('K', '♠'), c('Q', '♠'), c('J', '♠'), c('10', '♠')], 1000],
      [[c('9', '♠'), c('8', '♠'), c('7', '♠'), c('6', '♠'), c('5', '♠')], 200],
      [[c('7', '♠'), c('7', '♥'), c('7', '♦'), c('7', '♣'), c('2', '♠')], 50],
      [[c('K', '♠'), c('K', '♥'), c('K', '♦'), c('4', '♣'), c('4', '♠')], 11],
      [[c('A', '♠'), c('J', '♠'), c('8', '♠'), c('6', '♠'), c('3', '♠')], 8],
      [[c('5', '♠'), c('6', '♥'), c('7', '♦'), c('8', '♣'), c('9', '♠')], 5],
      [[c('7', '♠'), c('7', '♥'), c('7', '♦'), c('2', '♣'), c('9', '♠')], 3],
      [[c('K', '♠'), c('K', '♥'), c('4', '♦'), c('4', '♣'), c('9', '♠')], 2],
      [[c('10', '♠'), c('10', '♥'), c('3', '♦'), c('5', '♣'), c('8', '♠')], 1],
      [[c('J', '♠'), c('J', '♥'), c('3', '♦'), c('5', '♣'), c('8', '♠')], 1],
      [[c('9', '♠'), c('9', '♥'), c('3', '♦'), c('5', '♣'), c('8', '♠')], 0],
      [[c('A', '♠'), c('K', '♥'), c('9', '♦'), c('5', '♣'), c('3', '♠')], 0],
    ];
    for (const [cards, mult] of cases) {
      expect(letItRideMultiplier(evaluateFive(cards))).toBe(mult);
    }
    expect(LET_IT_RIDE_PAYTABLE.royalFlush).toBe(1000);
  });

  it('quinte flush royale : 1000:1 sur chaque mise conservée', () => {
    const player = [c('A', '♠'), c('K', '♠'), c('Q', '♠')];
    const dealer = [c('J', '♠'), c('10', '♠')];
    const s = settleLetItRide(player, dealer, [10, 10, 10], { second: true, third: true });
    expect(s.hand.category).toBe(9);
    expect(s.multiplier).toBe(1000);
    expect(s.wagered).toBe(30);
    expect(s.returned).toBe(30 * 1001);
    expect(s.net).toBe(30000);
  });

  it('paire de 10 ou mieux payée 1:1, petite paire perdante', () => {
    const win = settleLetItRide(
      [c('10', '♠'), c('10', '♥'), c('2', '♦')],
      [c('5', '♣'), c('8', '♠')],
      [1, 1, 1],
      { second: true, third: true },
    );
    expect(win.multiplier).toBe(1);
    expect(win.wagered).toBe(3);
    expect(win.returned).toBe(6);
    expect(win.net).toBe(3);

    const lose = settleLetItRide(
      [c('9', '♠'), c('9', '♥'), c('2', '♦')],
      [c('5', '♣'), c('8', '♠')],
      [1, 1, 1],
      { second: true, third: true },
    );
    expect(lose.multiplier).toBe(0);
    expect(lose.wagered).toBe(3);
    expect(lose.returned).toBe(0);
    expect(lose.net).toBe(-3);
  });

  it('retrait des mises : la mise 2 après 3 cartes, la mise 3 après la 4e carte', () => {
    const player = [c('A', '♠'), c('K', '♠'), c('Q', '♠')];
    const dealer = [c('J', '♠'), c('10', '♠')];

    // On retire la mise 2, on garde la 3 : mises 1 et 3 seulement.
    const pullSecond = settleLetItRide(player, dealer, [10, 10, 10], { second: false, third: true });
    expect(pullSecond.kept).toEqual([true, false, true]);
    expect(pullSecond.wagered).toBe(20);
    expect(pullSecond.returned).toBe(20 * 1001);
    expect(pullSecond.net).toBe(20000);

    // On retire la mise 3, on garde la 2 : mises 1 et 2.
    const pullThird = settleLetItRide(player, dealer, [10, 10, 10], { second: true, third: false });
    expect(pullThird.kept).toEqual([true, true, false]);
    expect(pullThird.wagered).toBe(20);

    // On retire les deux : seule la mise 1 reste toujours en jeu.
    const pullBoth = settleLetItRide(player, dealer, [10, 10, 10], { second: false, third: false });
    expect(pullBoth.kept).toEqual([true, false, false]);
    expect(pullBoth.wagered).toBe(10);
    expect(pullBoth.returned).toBe(10 * 1001);
    expect(pullBoth.net).toBe(10000);

    // Main perdante avec mises retirées : on ne perd que les mises conservées.
    const lose = settleLetItRide(
      [c('9', '♠'), c('9', '♥'), c('2', '♦')],
      [c('5', '♣'), c('8', '♠')],
      [10, 10, 10],
      { second: false, third: false },
    );
    expect(lose.wagered).toBe(10);
    expect(lose.net).toBe(-10);
  });
});

describe('Let It Ride — stratégie optimale', () => {
  it('décision sur la mise 2 après les 3 premières cartes', () => {
    // Mains déjà payantes
    expect(shouldKeepSecondBet([c('10', '♠'), c('10', '♥'), c('2', '♦')])).toBe(true);
    expect(shouldKeepSecondBet([c('A', '♠'), c('A', '♥'), c('2', '♦')])).toBe(true);
    expect(shouldKeepSecondBet([c('5', '♠'), c('5', '♥'), c('5', '♦')])).toBe(true);
    expect(shouldKeepSecondBet([c('9', '♠'), c('9', '♥'), c('2', '♦')])).toBe(false);
    // Tirages de quinte flush
    expect(shouldKeepSecondBet([c('Q', '♠'), c('K', '♠'), c('A', '♠')])).toBe(true);
    expect(shouldKeepSecondBet([c('3', '♠'), c('4', '♠'), c('5', '♠')])).toBe(true);
    expect(shouldKeepSecondBet([c('2', '♠'), c('3', '♠'), c('4', '♠')])).toBe(false);
    expect(shouldKeepSecondBet([c('A', '♠'), c('2', '♠'), c('3', '♠')])).toBe(false);
    expect(shouldKeepSecondBet([c('A', '♠'), c('2', '♠'), c('4', '♠')])).toBe(false);
    expect(shouldKeepSecondBet([c('A', '♠'), c('3', '♠'), c('4', '♠')])).toBe(false);
    expect(shouldKeepSecondBet([c('10', '♠'), c('J', '♠'), c('K', '♠')])).toBe(true);
    expect(shouldKeepSecondBet([c('9', '♠'), c('10', '♠'), c('Q', '♠')])).toBe(true);
    expect(shouldKeepSecondBet([c('8', '♠'), c('9', '♠'), c('J', '♠')])).toBe(true); // 1 trou, 1 carte haute
    expect(shouldKeepSecondBet([c('9', '♠'), c('J', '♠'), c('K', '♠')])).toBe(true);
    expect(shouldKeepSecondBet([c('7', '♠'), c('9', '♠'), c('J', '♠')])).toBe(false);
    // Trois cartes dépareillées hautes : on retire.
    expect(shouldKeepSecondBet([c('A', '♠'), c('K', '♥'), c('Q', '♦')])).toBe(false);
  });

  it('décision sur la mise 3 après la 4e carte', () => {
    expect(shouldKeepThirdBet([c('10', '♠'), c('10', '♥'), c('2', '♦'), c('7', '♣')])).toBe(true);
    expect(shouldKeepThirdBet([c('9', '♠'), c('9', '♥'), c('2', '♦'), c('7', '♣')])).toBe(false);
    expect(shouldKeepThirdBet([c('K', '♠'), c('K', '♥'), c('4', '♦'), c('4', '♣')])).toBe(true);
    expect(shouldKeepThirdBet([c('6', '♠'), c('6', '♥'), c('6', '♦'), c('7', '♣')])).toBe(true);
    // Tirage couleur
    expect(shouldKeepThirdBet([c('2', '♠'), c('6', '♠'), c('9', '♠'), c('J', '♠')])).toBe(true);
    // Quinte ouverte avec carte haute
    expect(shouldKeepThirdBet([c('7', '♠'), c('8', '♥'), c('9', '♦'), c('10', '♣')])).toBe(true);
    expect(shouldKeepThirdBet([c('10', '♠'), c('J', '♥'), c('Q', '♦'), c('K', '♣')])).toBe(true);
    // Quinte ouverte sans carte haute (indifférent, on retire) et quinte fermée
    expect(shouldKeepThirdBet([c('2', '♠'), c('3', '♥'), c('4', '♦'), c('5', '♣')])).toBe(false);
    expect(shouldKeepThirdBet([c('9', '♠'), c('10', '♥'), c('J', '♦'), c('A', '♣')])).toBe(false);
    expect(shouldKeepThirdBet([c('J', '♠'), c('Q', '♥'), c('K', '♦'), c('A', '♣')])).toBe(false);
  });
});

describe('Let It Ride — distribution et RTP', () => {
  it('sabot de 52 cartes reproductible avec la même graine', () => {
    const a = dealLetItRide(createRng(4242));
    const b = dealLetItRide(createRng(4242));
    expect(a.deck).toHaveLength(52);
    expect(a.playerCards).toEqual(b.playerCards);
    expect(a.dealerCards).toEqual(b.dealerCards);
    expect(a.playerCards).toHaveLength(3);
    expect(a.dealerCards).toHaveLength(2);
    const dealt = [...a.playerCards, ...a.dealerCards];
    expect(new Set(dealt.map((card) => `${card.rank}${card.suit}`)).size).toBe(5);
    expect(dealLetItRide(createRng(4243)).playerCards).not.toEqual(a.playerCards);
  });

  it('joue une main complète avec la stratégie optimale', () => {
    const rng = createRng(99);
    for (let i = 0; i < 200; i++) {
      const r = playLetItRide(rng, [5, 5, 5]);
      expect(r.playerCards).toHaveLength(3);
      expect(r.dealerCards).toHaveLength(2);
      expect(r.kept[0]).toBe(true);
      expect(r.wagered).toBe(5 * (1 + Number(r.kept[1]) + Number(r.kept[2])));
      // Rejeu déterministe : mêmes cartes, même paiement.
      const replay = settleLetItRide(r.playerCards, r.dealerCards, [5, 5, 5], {
        second: r.kept[1],
        third: r.kept[2],
      });
      expect(replay.returned).toBe(r.returned);
      expect(replay.net).toBe(r.net);
    }
  });

  it('RTP mesuré sur 100 000 donnes (stratégie optimale)', () => {
    const r = measureLetItRideRtp(createRng(4803), 100_000);
    expect(r.hands).toBe(100_000);
    expect(r.totalWagered).toBeGreaterThan(100_000);
    expect(r.totalWagered).toBeLessThan(300_000);
    // Ordre de grandeur attendu : ~97,2 % (théorique 97,15 %, écart-type ≈ 1,3 point sur 100 000 donnes).
    expect(r.rtp).toBeGreaterThan(96);
    expect(r.rtp).toBeLessThan(98.5);
    // eslint-disable-next-line no-console
    console.info(
      `[p48] RTP Let It Ride 100k = ${r.rtp.toFixed(2)} % (mises totales ${r.totalWagered})`,
    );
  }, 30_000);
});
