import { describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import { evaluateFive, type Card, type Rank, type Suit } from '../poker';
import {
  CARIBBEAN_STUD_PAYTABLE,
  caribbeanStudRaiseMultiplier,
  dealerQualifiesCaribbeanStud,
  dealCaribbeanStud,
  foldCaribbeanStud,
  measureCaribbeanStudRtp,
  playCaribbeanStud,
  raiseCaribbeanStud,
  settleCaribbeanStud,
  shouldRaiseCaribbeanStud,
  startCaribbeanStudRound,
} from '../caribbeanStud';

const c = (rank: Rank, suit: Suit): Card => ({ rank, suit });

const ROYAL_SPADES = [c('A', '♠'), c('K', '♠'), c('Q', '♠'), c('J', '♠'), c('10', '♠')];
const DEALER_AK_HIGH = [c('A', '♠'), c('K', '♥'), c('7', '♦'), c('5', '♣'), c('2', '♠')];
const DEALER_J_HIGH = [c('J', '♠'), c('10', '♥'), c('8', '♦'), c('5', '♣'), c('2', '♠')];

describe('Caribbean Stud Poker — table de paiement et qualification', () => {
  it('table standard complète de la relance : deux paires 2:1, brelan 3:1, suite 4:1, couleur 5:1, full 7:1, carré 20:1, quinte flush 50:1, royale 100:1', () => {
    // La table réduite sans les paliers 2:1 / 3:1 / 4:1 mesure ~83,6 % de RTP : les paliers standard sont rétablis.
    expect(CARIBBEAN_STUD_PAYTABLE).toEqual({
      twoPair: 2,
      threeOfAKind: 3,
      straight: 4,
      flush: 5,
      fullHouse: 7,
      fourOfAKind: 20,
      straightFlush: 50,
      royalFlush: 100,
    });
    const cases: Array<[Card[], number]> = [
      [[c('A', '♠'), c('K', '♠'), c('Q', '♠'), c('J', '♠'), c('10', '♠')], 100],
      [[c('9', '♥'), c('8', '♥'), c('7', '♥'), c('6', '♥'), c('5', '♥')], 50],
      [[c('7', '♠'), c('7', '♥'), c('7', '♦'), c('7', '♣'), c('2', '♠')], 20],
      [[c('K', '♠'), c('K', '♥'), c('K', '♦'), c('4', '♣'), c('4', '♠')], 7],
      [[c('A', '♠'), c('J', '♠'), c('8', '♠'), c('6', '♠'), c('3', '♠')], 5],
      [[c('5', '♠'), c('6', '♥'), c('7', '♦'), c('8', '♣'), c('9', '♠')], 4],
      [[c('8', '♠'), c('8', '♥'), c('8', '♦'), c('K', '♣'), c('2', '♠')], 3],
      [[c('K', '♠'), c('K', '♥'), c('4', '♦'), c('4', '♣'), c('9', '♠')], 2],
      [[c('10', '♠'), c('10', '♥'), c('3', '♦'), c('5', '♣'), c('8', '♠')], 1],
      [[c('A', '♠'), c('K', '♥'), c('9', '♦'), c('5', '♣'), c('3', '♠')], 1],
    ];
    for (const [cards, mult] of cases) {
      expect(caribbeanStudRaiseMultiplier(evaluateFive(cards))).toBe(mult);
    }
  });

  it('le croupier se qualifie avec As-Roi ou mieux : As-Roi qualifie, As-Dame non, toute paire qualifie', () => {
    expect(dealerQualifiesCaribbeanStud(evaluateFive(DEALER_AK_HIGH))).toBe(true);
    expect(dealerQualifiesCaribbeanStud(evaluateFive([c('A', '♠'), c('Q', '♥'), c('J', '♦'), c('9', '♣'), c('8', '♠')]))).toBe(false);
    expect(dealerQualifiesCaribbeanStud(evaluateFive(DEALER_J_HIGH))).toBe(false);
    expect(dealerQualifiesCaribbeanStud(evaluateFive([c('2', '♠'), c('2', '♥'), c('7', '♦'), c('5', '♣'), c('9', '♠')]))).toBe(true);
    expect(dealerQualifiesCaribbeanStud(evaluateFive([c('K', '♠'), c('Q', '♥'), c('J', '♦'), c('10', '♣'), c('2', '♠')]))).toBe(false);
    expect(dealerQualifiesCaribbeanStud(evaluateFive([c('A', '♠'), c('K', '♥'), c('Q', '♦'), c('J', '♣'), c('2', '♠')]))).toBe(true);
  });

  it('stratégie de relance : paire ou mieux, sinon seulement les mains As-Roi selon la carte visible', () => {
    const v = (cards: Card[]) => evaluateFive(cards);
    // Paire ou mieux : toujours relancer, quelle que soit la carte visible.
    expect(shouldRaiseCaribbeanStud(v([c('2', '♠'), c('2', '♥'), c('7', '♦'), c('5', '♣'), c('9', '♠')]), c('A', '♥'))).toBe(true);
    expect(shouldRaiseCaribbeanStud(v([c('3', '♠'), c('4', '♥'), c('5', '♦'), c('6', '♣'), c('7', '♠')]), c('A', '♥'))).toBe(true);
    // Moins qu'As-Roi : se coucher.
    expect(shouldRaiseCaribbeanStud(v([c('K', '♠'), c('Q', '♥'), c('J', '♦'), c('9', '♣'), c('7', '♠')]), c('2', '♥'))).toBe(false);
    expect(shouldRaiseCaribbeanStud(v([c('A', '♠'), c('Q', '♥'), c('J', '♦'), c('9', '♣'), c('8', '♠')]), c('2', '♥'))).toBe(false);
    // As-Roi sans paire : A-K-7-3-2.
    const ak732 = v([c('A', '♠'), c('K', '♥'), c('7', '♦'), c('3', '♣'), c('2', '♠')]);
    expect(shouldRaiseCaribbeanStud(ak732, c('5', '♥'))).toBe(false); // aucune correspondance, pas de Dame
    // A-K-Q-7-3 : les trois règles de la Dame / correspondence.
    const akq73 = v([c('A', '♠'), c('K', '♥'), c('Q', '♦'), c('7', '♣'), c('3', '♠')]);
    expect(shouldRaiseCaribbeanStud(akq73, c('7', '♥'))).toBe(true); // la carte visible (2 à Dame) reprend le 7
    expect(shouldRaiseCaribbeanStud(akq73, c('Q', '♥'))).toBe(true); // la carte visible reprend la Dame
    expect(shouldRaiseCaribbeanStud(akq73, c('9', '♣'))).toBe(false); // aucune correspondance et 9 > 4e carte (7)
    expect(shouldRaiseCaribbeanStud(akq73, c('5', '♣'))).toBe(true); // aucune correspondance, Dame en main, 5 < 7
    expect(shouldRaiseCaribbeanStud(akq73, c('K', '♦'))).toBe(true); // carte visible Roi et Dame en main
    // A-K-J-3-2 : carte visible As ou Roi avec un Valet en main.
    const akj32 = v([c('A', '♠'), c('K', '♥'), c('J', '♦'), c('3', '♣'), c('2', '♠')]);
    expect(shouldRaiseCaribbeanStud(akj32, c('A', '♥'))).toBe(true);
    expect(shouldRaiseCaribbeanStud(akj32, c('K', '♦'))).toBe(true);
    expect(shouldRaiseCaribbeanStud(akj32, c('10', '♣'))).toBe(false);
    expect(shouldRaiseCaribbeanStud(akj32, c('5', '♣'))).toBe(false);
  });
});

describe('Caribbean Stud Poker — distribution et paiements', () => {
  it('sabot de 52 cartes reproductible avec la même graine', () => {
    const a = dealCaribbeanStud(createRng(2024));
    const b = dealCaribbeanStud(createRng(2024));
    expect(a.deck).toHaveLength(52);
    expect(a.playerCards).toHaveLength(5);
    expect(a.dealerCards).toHaveLength(5);
    expect(a.playerCards).toEqual(b.playerCards);
    expect(a.dealerCards).toEqual(b.dealerCards);
    expect(a.deck).toEqual(b.deck);
    const dealt = [...a.playerCards, ...a.dealerCards];
    expect(new Set(dealt.map((card) => `${card.rank}${card.suit}`)).size).toBe(10);
    expect(dealCaribbeanStud(createRng(2025)).playerCards).not.toEqual(a.playerCards);
  });

  it('croupier non qualifié : Ante payé 1:1 et relance rendue, sans bonus de table', () => {
    const player = [c('K', '♣'), c('9', '♥'), c('7', '♦'), c('4', '♣'), c('2', '♠')];
    const s = settleCaribbeanStud('raise', player, DEALER_J_HIGH, { ante: 10 });
    expect(s.qualified).toBe(false);
    expect(s.action).toBe('raise');
    expect(s.raise).toBe(20);
    expect(s.result).toBe('win');
    expect(s.anteOutcome).toBe('win');
    expect(s.raiseOutcome).toBe('push');
    expect(s.raiseMultiplier).toBe(0);
    expect(s.wagered).toBe(30);
    expect(s.returned).toBe(40); // Ante 10 payé 1:1 (20) + relance rendue (20)
    expect(s.net).toBe(10);

    // Même une quinte flush royale ne touche aucun bonus si le croupier ne se qualifie pas.
    const royal = settleCaribbeanStud('raise', ROYAL_SPADES, DEALER_J_HIGH, { ante: 10 });
    expect(royal.qualified).toBe(false);
    expect(royal.raiseMultiplier).toBe(0);
    expect(royal.returned).toBe(40);
    expect(royal.net).toBe(10);
  });

  it('Abandon (fold) : l’Ante est perdu, aucune relance n’est mise', () => {
    const s = settleCaribbeanStud('fold', ROYAL_SPADES, DEALER_AK_HIGH, { ante: 10 });
    expect(s.action).toBe('fold');
    expect(s.result).toBe('fold');
    expect(s.anteOutcome).toBe('fold');
    expect(s.raiseOutcome).toBe('none');
    expect(s.raiseMultiplier).toBe(0);
    expect(s.wagered).toBe(10);
    expect(s.returned).toBe(0);
    expect(s.net).toBe(-10);
  });

  it('croupier qualifié, main gagnante : Ante 1:1 et relance sur la table de paiement (dont quinte flush royale 100:1)', () => {
    const expected: Array<[Card[], number]> = [
      [ROYAL_SPADES, 100],
      [[c('9', '♥'), c('8', '♥'), c('7', '♥'), c('6', '♥'), c('5', '♥')], 50],
      [[c('7', '♠'), c('7', '♥'), c('7', '♦'), c('7', '♣'), c('2', '♠')], 20],
      [[c('K', '♠'), c('K', '♥'), c('K', '♦'), c('4', '♣'), c('4', '♠')], 7],
      [[c('A', '♠'), c('J', '♠'), c('8', '♠'), c('6', '♠'), c('3', '♠')], 5],
      [[c('5', '♠'), c('6', '♥'), c('7', '♦'), c('8', '♣'), c('9', '♠')], 4],
      [[c('8', '♠'), c('8', '♥'), c('8', '♦'), c('K', '♣'), c('2', '♠')], 3],
      [[c('K', '♠'), c('K', '♥'), c('4', '♦'), c('4', '♣'), c('9', '♠')], 2],
      [[c('2', '♠'), c('2', '♥'), c('3', '♦'), c('4', '♣'), c('5', '♠')], 1], // paire : 1:1
    ];
    for (const [player, mult] of expected) {
      const s = settleCaribbeanStud('raise', player, DEALER_AK_HIGH, { ante: 10 });
      expect(s.qualified).toBe(true);
      expect(s.result).toBe('win');
      expect(s.anteOutcome).toBe('win');
      expect(s.raiseOutcome).toBe('win');
      expect(s.raiseMultiplier).toBe(mult);
      expect(s.wagered).toBe(30);
      expect(s.returned).toBe(20 + 20 * (1 + mult)); // Ante 1:1 + relance (mise + gain)
      expect(s.net).toBe(s.returned - 30);
    }
    // Quinte flush royale : 20 (Ante) + 20 × 101 (relance) = 2 040.
    const royal = settleCaribbeanStud('raise', ROYAL_SPADES, DEALER_AK_HIGH, { ante: 10 });
    expect(royal.returned).toBe(2040);
    expect(royal.net).toBe(2010);
  });

  it('croupier qualifié, main égale : personne ne paie (Ante et relance rendus)', () => {
    const dealerRoyalHearts = [c('A', '♥'), c('K', '♥'), c('Q', '♥'), c('J', '♥'), c('10', '♥')];
    const s = settleCaribbeanStud('raise', ROYAL_SPADES, dealerRoyalHearts, { ante: 10 });
    expect(s.qualified).toBe(true);
    expect(s.result).toBe('push');
    expect(s.anteOutcome).toBe('push');
    expect(s.raiseOutcome).toBe('push');
    expect(s.raiseMultiplier).toBe(0);
    expect(s.wagered).toBe(30);
    expect(s.returned).toBe(30);
    expect(s.net).toBe(0);
  });

  it('croupier qualifié, main perdante : Ante et relance sont perdus', () => {
    const player = [c('K', '♣'), c('9', '♥'), c('7', '♦'), c('4', '♣'), c('2', '♠')];
    const s = settleCaribbeanStud('raise', player, DEALER_AK_HIGH, { ante: 10 });
    expect(s.qualified).toBe(true);
    expect(s.result).toBe('lose');
    expect(s.anteOutcome).toBe('lose');
    expect(s.raiseOutcome).toBe('lose');
    expect(s.returned).toBe(0);
    expect(s.net).toBe(-30);
  });
});

describe('Caribbean Stud Poker — tour de jeu, ordres et solde', () => {
  it('débit de l’Ante à la distribution, puis débit de la relance et crédit des gains', () => {
    const started = startCaribbeanStudRound(createRng(4804), { ante: 10, balance: 100 });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    expect(started.state.stage).toBe('decision');
    expect(started.state.balance).toBe(90);
    expect(started.orders).toEqual([{ kind: 'debit', amount: 10, reason: 'ante', label: 'Caribbean Stud · Ante' }]);
    const state = started.state;
    expect(state.dealerUpcard).toEqual(state.dealerCards[0]);
    expect(state.playerCards).toHaveLength(5);
    expect(state.dealerCards).toHaveLength(5);

    const raised = raiseCaribbeanStud(state);
    expect(raised.ok).toBe(true);
    if (!raised.ok) return;
    const s = raised.state.settlement!;
    expect(raised.state.stage).toBe('settled');
    expect(raised.state.action).toBe('raise');
    expect(s).toEqual(settleCaribbeanStud('raise', state.playerCards, state.dealerCards, { ante: 10 }));
    // La relance vaut 2× l'Ante, et le solde miroir suit exactement les ordres émis.
    expect(raised.orders[0]).toEqual({ kind: 'debit', amount: 20, reason: 'raise', label: 'Caribbean Stud · relance' });
    expect(raised.orders.filter((o) => o.kind === 'credit')).toEqual(
      s.returned > 0
        ? [{ kind: 'credit', amount: s.returned, reason: 'payout', label: 'Caribbean Stud · gains' }]
        : [],
    );
    expect(raised.state.balance).toBe(90 - 20 + s.returned);
    const allOrders = [...started.orders, ...raised.orders];
    const delta = allOrders.reduce((sum, o) => sum + (o.kind === 'credit' ? o.amount : -o.amount), 0);
    expect(raised.state.balance - 100).toBe(delta);
    // Une seconde décision est refusée.
    expect(raiseCaribbeanStud(raised.state)).toEqual({ ok: false, error: 'action-impossible' });
    expect(foldCaribbeanStud(raised.state)).toEqual({ ok: false, error: 'action-impossible' });
  });

  it('Abandon : aucun ordre de crédit, le solde miroir reste diminué de l’Ante', () => {
    const started = startCaribbeanStudRound(createRng(4805), { ante: 10, balance: 100 });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const folded = foldCaribbeanStud(started.state);
    expect(folded.ok).toBe(true);
    if (!folded.ok) return;
    expect(folded.orders).toEqual([]);
    expect(folded.state.stage).toBe('settled');
    expect(folded.state.action).toBe('fold');
    expect(folded.state.balance).toBe(90);
    expect(folded.state.settlement!.net).toBe(-10);
  });

  it('relance impossible faute de solde : refus sans toucher au solde ni à l’état, l’Abandon reste possible', () => {
    const started = startCaribbeanStudRound(createRng(4806), { ante: 10, balance: 25 });
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    const state = started.state;
    expect(state.balance).toBe(15); // 25 - Ante 10 ; il manque 5 RC pour la relance de 20
    const before = JSON.stringify(state);
    const refused = raiseCaribbeanStud(state);
    expect(refused).toEqual({ ok: false, error: 'solde-insuffisant' });
    expect(JSON.stringify(state)).toBe(before);
    expect(state.balance).toBe(15);
    expect(state.stage).toBe('decision');
    // L'Abandon, lui, ne demande aucun débit supplémentaire.
    const folded = foldCaribbeanStud(state);
    expect(folded.ok).toBe(true);
    if (!folded.ok) return;
    expect(folded.state.balance).toBe(15);
    expect(folded.orders).toEqual([]);
  });

  it('mise invalide ou Ante supérieur au solde : refus à la distribution, aucun ordre émis', () => {
    expect(startCaribbeanStudRound(createRng(1), { ante: 0, balance: 100 })).toEqual({ ok: false, error: 'mise-invalide' });
    expect(startCaribbeanStudRound(createRng(1), { ante: -5, balance: 100 })).toEqual({ ok: false, error: 'mise-invalide' });
    expect(startCaribbeanStudRound(createRng(1), { ante: 2.5, balance: 100 })).toEqual({ ok: false, error: 'mise-invalide' });
    expect(startCaribbeanStudRound(createRng(1), { ante: 10, balance: 9 })).toEqual({ ok: false, error: 'solde-insuffisant' });
    expect(startCaribbeanStudRound(createRng(1), { ante: 10, balance: 0 })).toEqual({ ok: false, error: 'solde-insuffisant' });
  });
});

describe('Caribbean Stud Poker — simulation et RTP', () => {
  it('joue une main complète avec la stratégie simple par défaut et émet les ordres', () => {
    const rng = createRng(77);
    let raises = 0;
    let folds = 0;
    for (let i = 0; i < 200; i++) {
      const r = playCaribbeanStud(rng);
      expect(r.playerCards).toHaveLength(5);
      expect(r.dealerCards).toHaveLength(5);
      const upcard = r.dealerCards[0] as Card;
      expect(r.action === 'raise' ? shouldRaiseCaribbeanStud(r.playerValue, upcard) : !shouldRaiseCaribbeanStud(r.playerValue, upcard)).toBe(true);
      expect(r.settlement.wagered).toBe(r.action === 'raise' ? 3 : 1);
      expect(r.orders[0]).toEqual({ kind: 'debit', amount: 1, reason: 'ante', label: 'Caribbean Stud · Ante' });
      if (r.action === 'raise') raises++;
      else folds++;
      // Rejeu déterministe de la même main : mêmes cartes, mêmes paiements.
      const replay = settleCaribbeanStud(r.action, r.playerCards, r.dealerCards, { ante: 1 });
      expect(replay).toEqual(r.settlement);
    }
    expect(raises).toBeGreaterThan(0);
    expect(folds).toBeGreaterThan(0);
  });

  it('RTP mesuré sur 100 000 donnes : ~94,8 % par Ante (≈95 %), ~97,4 % du total misé', () => {
    const r = measureCaribbeanStudRtp(createRng(4804), 100_000);
    expect(r.hands).toBe(100_000);
    expect(r.raises + r.folds).toBe(100_000);
    expect(r.totalAnte).toBe(100_000);
    // Table standard, stratégie simple : avantage maison 5,225 % de l'Ante → RTP 94,775 % par Ante.
    // Écart-type ≈ 0,35 point sur 100 000 donnes pour le RTP sur le total misé.
    expect(r.rtpPerAnte).toBeGreaterThan(93.8);
    expect(r.rtpPerAnte).toBeLessThan(95.8);
    expect(r.rtp).toBeGreaterThan(96.6);
    expect(r.rtp).toBeLessThan(98.3);
    // eslint-disable-next-line no-console
    console.info(
      `[Le Cercle] RTP Caribbean Stud Poker 100k = ${r.rtpPerAnte.toFixed(2)} % par Ante · ${r.rtp.toFixed(2)} % sur le total misé (${r.raises} relances / ${r.folds} abandons, mises totales ${r.totalWagered})`,
    );
  }, 30_000);
});
