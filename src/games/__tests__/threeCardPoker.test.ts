import { describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import type { Card, Rank, Suit } from '../poker';
import {
  anteBonusMultiplier,
  compareThreeCards,
  dealThreeCard,
  dealerQualifies,
  evaluateThreeCards,
  measureThreeCardRtp,
  pairPlusMultiplier,
  playThreeCard,
  settleThreeCard,
  shouldPlayThreeCard,
} from '../threeCardPoker';

const c = (rank: Rank, suit: Suit): Card => ({ rank, suit });

describe('Three Card Poker — évaluation des mains', () => {
  it('classe les mains à 3 cartes : quinte flush > brelan > suite > couleur > paire > carte haute', () => {
    const sf = evaluateThreeCards([c('A', '♠'), c('K', '♠'), c('Q', '♠')]);
    const trips = evaluateThreeCards([c('5', '♠'), c('5', '♥'), c('5', '♦')]);
    const straight = evaluateThreeCards([c('8', '♥'), c('9', '♦'), c('10', '♣')]);
    const flush = evaluateThreeCards([c('A', '♠'), c('J', '♠'), c('7', '♠')]);
    const pair = evaluateThreeCards([c('2', '♠'), c('2', '♥'), c('7', '♦')]);
    const high = evaluateThreeCards([c('K', '♣'), c('7', '♥'), c('2', '♠')]);
    expect([sf.category, trips.category, straight.category, flush.category, pair.category, high.category]).toEqual([5, 4, 3, 2, 1, 0]);
    expect(compareThreeCards(straight, flush)).toBeGreaterThan(0);
    expect(compareThreeCards(trips, straight)).toBeGreaterThan(0);
    expect(compareThreeCards(sf, trips)).toBeGreaterThan(0);
    expect(compareThreeCards(pair, high)).toBeGreaterThan(0);
  });

  it('reconnaît la suite A-2-3 et la quinte flush royale', () => {
    const wheel = evaluateThreeCards([c('A', '♠'), c('2', '♥'), c('3', '♦')]);
    expect(wheel.category).toBe(3);
    expect(wheel.tiebreak).toEqual([3]);
    const wheelSf = evaluateThreeCards([c('A', '♠'), c('2', '♠'), c('3', '♠')]);
    expect(wheelSf.category).toBe(5);
    expect(wheelSf.tiebreak).toEqual([3]);
    const royal = evaluateThreeCards([c('A', '♥'), c('K', '♥'), c('Q', '♥')]);
    expect(royal.category).toBe(5);
    expect(royal.tiebreak).toEqual([14]);
  });

  it('seuil de décision Q-6-4 et qualification du croupier à Dame ou mieux', () => {
    const q64 = evaluateThreeCards([c('Q', '♠'), c('6', '♥'), c('4', '♦')]);
    const q63 = evaluateThreeCards([c('Q', '♠'), c('6', '♥'), c('3', '♦')]);
    const j108 = evaluateThreeCards([c('J', '♠'), c('10', '♥'), c('8', '♦')]);
    const k52 = evaluateThreeCards([c('K', '♣'), c('5', '♥'), c('2', '♦')]);
    const pairTwos = evaluateThreeCards([c('2', '♠'), c('2', '♥'), c('7', '♦')]);
    expect(shouldPlayThreeCard(q64)).toBe(true);
    expect(shouldPlayThreeCard(q63)).toBe(false);
    expect(shouldPlayThreeCard(k52)).toBe(true);
    expect(shouldPlayThreeCard(pairTwos)).toBe(true);
    expect(shouldPlayThreeCard(j108)).toBe(false);
    // Qualification : Q-6-3 (Dame haute) et Q-5-2 qualifient, J-10-8 non ; toute paire qualifie.
    expect(dealerQualifies(q63)).toBe(true);
    expect(dealerQualifies(evaluateThreeCards([c('Q', '♣'), c('5', '♥'), c('2', '♦')]))).toBe(true);
    expect(dealerQualifies(j108)).toBe(false);
    expect(dealerQualifies(pairTwos)).toBe(true);
  });

  it('tables de bonus Ante et Pair Plus', () => {
    const sf = evaluateThreeCards([c('A', '♠'), c('K', '♠'), c('Q', '♠')]);
    const trips = evaluateThreeCards([c('7', '♠'), c('7', '♥'), c('7', '♦')]);
    const straight = evaluateThreeCards([c('8', '♥'), c('9', '♦'), c('10', '♣')]);
    const flush = evaluateThreeCards([c('A', '♠'), c('J', '♠'), c('7', '♠')]);
    const pair = evaluateThreeCards([c('2', '♠'), c('2', '♥'), c('7', '♦')]);
    const high = evaluateThreeCards([c('K', '♣'), c('7', '♥'), c('2', '♠')]);
    expect([sf, trips, straight, flush, pair, high].map(anteBonusMultiplier)).toEqual([5, 4, 1, 0, 0, 0]);
    expect([sf, trips, straight, flush, pair, high].map(pairPlusMultiplier)).toEqual([40, 30, 6, 4, 1, 0]);
  });
});

describe('Three Card Poker — distribution et paiements', () => {
  it('sabot de 52 cartes reproductible avec la même graine', () => {
    const a = dealThreeCard(createRng(2024));
    const b = dealThreeCard(createRng(2024));
    expect(a.deck).toHaveLength(52);
    expect(a.playerCards).toEqual(b.playerCards);
    expect(a.dealerCards).toEqual(b.dealerCards);
    expect(a.deck).toEqual(b.deck);
    const dealt = [...a.playerCards, ...a.dealerCards];
    expect(new Set(dealt.map((card) => `${card.rank}${card.suit}`)).size).toBe(6);
    const c2 = dealThreeCard(createRng(2025));
    expect(c2.playerCards).not.toEqual(a.playerCards);
  });

  it('croupier non qualifié : le Play est payé 1:1 et l’Ante est rendu', () => {
    const player = [c('K', '♣'), c('7', '♥'), c('2', '♠')];
    const dealer = [c('J', '♠'), c('10', '♥'), c('8', '♦')];
    const s = settleThreeCard('play', player, dealer, { ante: 10 });
    expect(s.qualified).toBe(false);
    expect(s.result).toBe('win');
    expect(s.anteOutcome).toBe('push');
    expect(s.playOutcome).toBe('win');
    expect(s.wagered).toBe(20);
    expect(s.returned).toBe(30); // Ante rendu (10) + Play payé 1:1 (20)
    expect(s.net).toBe(10);
  });

  it('croupier qualifié : main perdante, main gagnante et égalité (push)', () => {
    const dealer = [c('Q', '♠'), c('8', '♥'), c('4', '♦')];
    const lose = settleThreeCard('play', [c('J', '♠'), c('9', '♥'), c('3', '♦')], dealer, { ante: 10 });
    expect(lose.qualified).toBe(true);
    expect(lose.result).toBe('lose');
    expect(lose.wagered).toBe(20);
    expect(lose.returned).toBe(0);
    expect(lose.net).toBe(-20);

    // Égalité exacte (mêmes rangs, couleurs différentes) : Ante et Play rendus.
    const tie = settleThreeCard('play', [c('Q', '♥'), c('8', '♣'), c('4', '♠')], dealer, { ante: 10 });
    expect(tie.result).toBe('push');
    expect(tie.anteOutcome).toBe('push');
    expect(tie.playOutcome).toBe('push');
    expect(tie.returned).toBe(20);
    expect(tie.net).toBe(0);

    // Même carte haute (Dame) mais kicker plus faible : le croupier gagne.
    const tieHigh = settleThreeCard('play', [c('Q', '♥'), c('8', '♣'), c('3', '♠')], dealer, { ante: 10 });
    expect(tieHigh.result).toBe('lose');
    expect(tieHigh.playOutcome).toBe('lose');
  });

  it('Fold : l’Ante est perdu, le Play n’est pas misé, le Pair Plus reste réglé', () => {
    const player = [c('2', '♠'), c('2', '♥'), c('7', '♦')];
    const dealer = [c('A', '♠'), c('K', '♥'), c('Q', '♦')];
    const avk = settleThreeCard('fold', player, dealer, { ante: 10 });
    expect(avk.result).toBe('fold');
    expect(avk.anteOutcome).toBe('fold');
    expect(avk.playOutcome).toBe('none');
    expect(avk.wagered).toBe(10);
    expect(avk.returned).toBe(0);
    expect(avk.net).toBe(-10);

    // Avec Pair Plus : la paire de 2 paie 1:1, même après un Fold.
    const withPp = settleThreeCard('fold', player, dealer, { ante: 10, pairPlus: 5 });
    expect(withPp.pairPlusMultiplier).toBe(1);
    expect(withPp.pairPlusReturn).toBe(10);
    expect(withPp.anteBonus).toBe(0);
    expect(withPp.wagered).toBe(15);
    expect(withPp.returned).toBe(10);
    expect(withPp.net).toBe(-5);
  });

  it('Pair Plus : table complète sur les cartes du joueur, indépendamment du croupier', () => {
    const dealer = [c('A', '♥'), c('K', '♥'), c('Q', '♥')];
    const cases: Array<[Card[], number]> = [
      [[c('2', '♠'), c('2', '♥'), c('7', '♦')], 1],
      [[c('A', '♠'), c('J', '♠'), c('7', '♠')], 4],
      [[c('8', '♣'), c('9', '♦'), c('10', '♣')], 6],
      [[c('7', '♠'), c('7', '♥'), c('7', '♦')], 30],
      [[c('A', '♠'), c('K', '♠'), c('Q', '♠')], 40],
      [[c('K', '♣'), c('7', '♥'), c('2', '♠')], 0],
    ];
    for (const [player, mult] of cases) {
      const s = settleThreeCard('play', player, dealer, { ante: 5, pairPlus: 2 });
      expect(s.pairPlusMultiplier).toBe(mult);
      expect(s.pairPlusReturn).toBe(mult > 0 ? 2 * (1 + mult) : 0);
      expect(s.pairPlusProfit).toBe(mult > 0 ? 2 * mult : -2);
    }
  });

  it('bonus Ante payé sur la main du joueur même si le croupier gagne', () => {
    const player = [c('8', '♥'), c('9', '♦'), c('10', '♣')]; // suite
    const dealer = [c('3', '♣'), c('3', '♦'), c('3', '♥')]; // brelan, qualifié
    const s = settleThreeCard('play', player, dealer, { ante: 10, play: 10 });
    expect(s.result).toBe('lose');
    expect(s.anteBonusMultiplier).toBe(1);
    expect(s.anteBonus).toBe(10);
    expect(s.returned).toBe(10);
    expect(s.net).toBe(-10);

    // Couleur : pas de bonus Ante dans la table standard 5-4-1.
    const flush = settleThreeCard('play', [c('A', '♠'), c('J', '♠'), c('7', '♠')], [c('3', '♣'), c('3', '♦'), c('3', '♥')], { ante: 10 });
    expect(flush.anteBonus).toBe(0);

    // Quinte flush : 5:1 sur l'Ante, et elle gagne aussi la main.
    const royal = settleThreeCard('play', [c('A', '♠'), c('K', '♠'), c('Q', '♠')], dealer, { ante: 10 });
    expect(royal.anteBonusMultiplier).toBe(5);
    expect(royal.anteBonus).toBe(50);
    expect(royal.result).toBe('win');
    expect(royal.returned).toBe(20 + 20 + 50);
    expect(royal.net).toBe(70);
  });

  it('joue une main complète avec la stratégie Q-6-4 par défaut', () => {
    const rng = createRng(77);
    const folds: number[] = [];
    const plays: number[] = [];
    for (let i = 0; i < 200; i++) {
      const r = playThreeCard(rng);
      expect(r.playerCards).toHaveLength(3);
      expect(r.dealerCards).toHaveLength(3);
      expect(r.action === 'play' ? shouldPlayThreeCard(r.playerValue) : !shouldPlayThreeCard(r.playerValue)).toBe(true);
      expect(r.settlement.wagered).toBe(r.action === 'play' ? 2 : 1);
      if (r.action === 'fold') folds.push(i);
      else plays.push(i);
      // Rejeu déterministe de la même main : mêmes cartes, mêmes paiements.
      const replay = settleThreeCard(r.action, r.playerCards, r.dealerCards, { ante: 1 });
      expect(replay).toEqual(r.settlement);
    }
    expect(folds.length).toBeGreaterThan(0);
    expect(plays.length).toBeGreaterThan(0);
  });

  it('RTP mesuré sur 100 000 donnes (Ante + Play, stratégie optimale, sans Pair Plus)', () => {
    const r = measureThreeCardRtp(createRng(4801), 100_000);
    expect(r.hands).toBe(100_000);
    expect(r.plays + r.folds).toBe(100_000);
    expect(r.totalAnte).toBe(100_000);
    // Ordre de grandeur attendu : ~97,4 % (96,63 % par Ante, 97,99 % sur le total misé).
    expect(r.rtpPerAnte).toBeGreaterThan(95.5);
    expect(r.rtpPerAnte).toBeLessThan(97.5);
    expect(r.rtp).toBeGreaterThan(96.5);
    expect(r.rtp).toBeLessThan(99);
    // eslint-disable-next-line no-console
    console.info(
      `[p48] RTP Three Card Poker 100k = ${r.rtp.toFixed(2)} % sur le total misé · ${r.rtpPerAnte.toFixed(2)} % par Ante (${r.plays} jouées / ${r.folds} plis)`,
    );
  }, 30_000);
});
