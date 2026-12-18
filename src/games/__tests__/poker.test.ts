import { describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import type { Card, Rank } from '../blackjack';
import {
  applyAction,
  buildPots,
  compareHands,
  evaluateBest,
  legalActions,
  startHand,
  totalPot,
  type PokerHand,
  type SeatDef,
} from '../poker';
import { decideBotAction } from '../pokerBots';

function c(rank: Rank, suit: Card['suit'] = '♠'): Card {
  return { rank, suit };
}

function seats(stacks: number[], styles: SeatDef['style'][] = []): SeatDef[] {
  return stacks.map((stack, i) => ({
    id: `p${i}`,
    name: `Joueur ${i}`,
    style: styles[i] ?? 'mathematique',
    stack,
  }));
}

/** Construit un sabot dont les cartes sortent dans l'ordre donné (pop depuis la fin). */
function riggedDeck(popOrder: Card[]): Card[] {
  return [...popOrder].reverse();
}

function checkDownAll(hand: PokerHand): PokerHand {
  let h = hand;
  let guard = 0;
  while (h.phase === 'betting' && guard < 200) {
    const idx = h.toAct;
    const legal = legalActions(h, idx);
    h = applyAction(h, idx, legal.canCheck ? { type: 'check' } : { type: 'call' });
    guard += 1;
  }
  return h;
}

describe('poker — évaluation des mains', () => {
  it('reconnaît les dix catégories, de la carte haute à la quinte flush royale', () => {
    expect(evaluateBest([c('A', '♠'), c('K', '♠'), c('Q', '♠'), c('J', '♠'), c('10', '♠'), c('2', '♥'), c('3', '♦')]).category).toBe(9);
    expect(evaluateBest([c('9', '♥'), c('8', '♥'), c('7', '♥'), c('6', '♥'), c('5', '♥'), c('A', '♠'), c('K', '♦')]).category).toBe(8);
    expect(evaluateBest([c('7', '♠'), c('7', '♥'), c('7', '♦'), c('7', '♣'), c('A', '♠'), c('2', '♦'), c('3', '♣')]).category).toBe(7);
    expect(evaluateBest([c('K', '♠'), c('K', '♥'), c('K', '♦'), c('Q', '♣'), c('Q', '♠'), c('2', '♦'), c('4', '♣')]).category).toBe(6);
    expect(evaluateBest([c('A', '♥'), c('J', '♥'), c('8', '♥'), c('5', '♥'), c('2', '♥'), c('K', '♠'), c('Q', '♦')]).category).toBe(5);
    expect(evaluateBest([c('9', '♠'), c('8', '♥'), c('7', '♦'), c('6', '♣'), c('5', '♠'), c('A', '♥'), c('K', '♦')]).category).toBe(4);
    expect(evaluateBest([c('4', '♠'), c('4', '♥'), c('4', '♦'), c('K', '♣'), c('9', '♠'), c('2', '♦'), c('3', '♣')]).category).toBe(3);
    expect(evaluateBest([c('A', '♠'), c('A', '♥'), c('K', '♦'), c('K', '♣'), c('Q', '♠'), c('2', '♦'), c('3', '♣')]).category).toBe(2);
    expect(evaluateBest([c('Q', '♠'), c('Q', '♥'), c('A', '♦'), c('9', '♣'), c('5', '♠'), c('2', '♦'), c('3', '♣')]).category).toBe(1);
    expect(evaluateBest([c('A', '♠'), c('K', '♥'), c('9', '♦'), c('7', '♣'), c('5', '♠'), c('3', '♦'), c('2', '♣')]).category).toBe(0);
  });

  it('détecte la roue (A-2-3-4-5) comme une suite à 5 haut', () => {
    const wheel = evaluateBest([c('A', '♠'), c('2', '♥'), c('3', '♦'), c('4', '♣'), c('5', '♠'), c('K', '♥'), c('Q', '♦')]);
    expect(wheel.category).toBe(4);
    expect(wheel.tiebreak).toEqual([5]);
    expect(wheel.name).toContain('5');
    // La roue perd contre une suite à 6 haut.
    const sixHigh = evaluateBest([c('6', '♠'), c('2', '♥'), c('3', '♦'), c('4', '♣'), c('5', '♠'), c('K', '♥'), c('Q', '♦')]);
    expect(compareHands(wheel, sixHigh)).toBeLessThan(0);
  });

  it('choisit la meilleure combinaison de 5 cartes parmi 7', () => {
    // Couleur + suite secrète : la couleur l'emporte sur la suite.
    const hand = evaluateBest([
      c('A', '♥'),
      c('K', '♥'),
      c('Q', '♥'),
      c('J', '♥'),
      c('9', '♥'),
      c('10', '♠'),
      c('2', '♦'),
    ]);
    expect(hand.category).toBe(5);
    expect(hand.tiebreak).toEqual([14, 13, 12, 11, 9]);
  });

  it('départage par les kickers', () => {
    const pairAceKing = evaluateBest([c('A', '♠'), c('A', '♥'), c('K', '♦'), c('Q', '♣'), c('9', '♠'), c('2', '♦'), c('3', '♣')]);
    const pairAceQueen = evaluateBest([c('A', '♠'), c('A', '♥'), c('Q', '♦'), c('J', '♣'), c('9', '♠'), c('2', '♦'), c('3', '♣')]);
    expect(compareHands(pairAceKing, pairAceQueen)).toBeGreaterThan(0);

    const twoPairHighKicker = evaluateBest([c('A', '♠'), c('A', '♥'), c('K', '♦'), c('K', '♣'), c('Q', '♠'), c('2', '♦'), c('3', '♣')]);
    const twoPairLowKicker = evaluateBest([c('A', '♠'), c('A', '♥'), c('K', '♦'), c('K', '♣'), c('J', '♠'), c('2', '♦'), c('3', '♣')]);
    expect(compareHands(twoPairHighKicker, twoPairLowKicker)).toBeGreaterThan(0);

    // Même main, couleurs différentes : égalité parfaite.
    const sameA = evaluateBest([c('A', '♠'), c('A', '♥'), c('K', '♦'), c('Q', '♣'), c('9', '♠'), c('2', '♦'), c('3', '♣')]);
    const sameB = evaluateBest([c('A', '♦'), c('A', '♣'), c('K', '♥'), c('Q', '♠'), c('9', '♥'), c('4', '♦'), c('5', '♣')]);
    expect(compareHands(sameA, sameB)).toBe(0);
  });

  it('construit les pots principal et secondaires', () => {
    const hand = startHand(seats([100, 300, 1000]), { handNumber: 1, button: 0, smallBlind: 10, bigBlind: 20 }, createRng(1));
    const players = hand.players.map((p) => ({ ...p, folded: false, totalBet: 0 }));
    players[0]!.totalBet = 100;
    players[1]!.totalBet = 300;
    players[2]!.totalBet = 300;
    const pots = buildPots(players);
    expect(pots).toHaveLength(2);
    expect(pots[0]).toMatchObject({ amount: 300, eligible: [0, 1, 2] });
    expect(pots[1]).toMatchObject({ amount: 400, eligible: [1, 2] });
  });
});

describe('poker — déroulement de la main', () => {
  it('distribue 2 cartes, poste les blindes et donne la parole au premier joueur après la grosse blinde', () => {
    const hand = startHand(seats([1000, 1000, 1000, 1000, 1000]), { handNumber: 1, button: 0, smallBlind: 10, bigBlind: 20 }, createRng(42));
    expect(hand.players).toHaveLength(5);
    expect(hand.players.every((p) => p.cards.length === 2)).toBe(true);
    const seen = new Set(hand.players.flatMap((p) => p.cards.map((x) => `${x.rank}${x.suit}`)));
    expect(seen.size).toBe(10);
    expect(hand.players[1]!.bet).toBe(10);
    expect(hand.players[2]!.bet).toBe(20);
    expect(hand.toAct).toBe(3);
    expect(hand.currentBet).toBe(20);
    expect(hand.minRaise).toBe(20);
    expect(totalPot(hand)).toBe(30);
  });

  it('check/check puis call/check font avancer les rues jusqu’au showdown', () => {
    let hand = startHand(seats([1000, 1000, 1000, 1000, 1000]), { handNumber: 1, button: 0, smallBlind: 10, bigBlind: 20 }, createRng(7));
    const totalBefore = hand.players.reduce((s, p) => s + p.stack + p.totalBet, 0);
    // Préflop : tout le monde suit.
    const order: number[] = [];
    while (hand.street === 'preflop' && hand.phase === 'betting') {
      order.push(hand.toAct);
      const legal = legalActions(hand, hand.toAct);
      hand = applyAction(hand, hand.toAct, legal.canCheck ? { type: 'check' } : { type: 'call' });
    }
    expect(order).toEqual([3, 4, 0, 1, 2]);
    expect(hand.street).toBe('flop');
    expect(hand.community).toHaveLength(3);
    expect(hand.toAct).toBe(1);
    hand = checkDownAll(hand);
    expect(hand.phase).toBe('complete');
    expect(hand.community).toHaveLength(5);
    expect(hand.outcome?.showdown).toBe(true);
    expect(hand.outcome?.reveal).toEqual([0, 1, 2, 3, 4]);
    const winnings = Object.values(hand.outcome?.winnings ?? {}).reduce((s, n) => s + n, 0);
    expect(winnings).toBe(100);
    const totalAfter = hand.players.reduce((s, p) => s + p.stack, 0);
    expect(totalAfter).toBe(totalBefore);
  });

  it('un joueur qui se couche laisse le pot au dernier joueur en jeu', () => {
    // Heads-up : bouton 0 = petite blinde, siège 1 = grosse blinde.
    let hand = startHand(seats([1000, 1000]), { handNumber: 1, button: 0, smallBlind: 10, bigBlind: 20 }, createRng(3));
    expect(hand.toAct).toBe(0);
    hand = applyAction(hand, 0, { type: 'fold' });
    expect(hand.phase).toBe('complete');
    expect(hand.outcome?.showdown).toBe(false);
    expect(hand.outcome?.winnings).toEqual({ 1: 30 });
    expect(hand.players[0]!.stack).toBe(990);
    expect(hand.players[1]!.stack).toBe(1010);
  });

  it('refuse une relance inférieure au minimum et rouvre la parole après une relance', () => {
    const hand = startHand(seats([1000, 1000, 1000, 1000, 1000]), { handNumber: 1, button: 0, smallBlind: 10, bigBlind: 20 }, createRng(5));
    // Relance trop petite (30 < 40) : refusée.
    expect(applyAction(hand, 3, { type: 'raise', to: 30 })).toBe(hand);
    // Relance valide à 60.
    const raised = applyAction(hand, 3, { type: 'raise', to: 60 });
    expect(raised.players[3]!.bet).toBe(60);
    expect(raised.currentBet).toBe(60);
    expect(raised.minRaise).toBe(40);
    expect(raised.toAct).toBe(4);
    // Tout le monde se couche : le relanceur gagne les blindes.
    let h = raised;
    h = applyAction(h, 4, { type: 'fold' });
    h = applyAction(h, 0, { type: 'fold' });
    h = applyAction(h, 1, { type: 'fold' });
    h = applyAction(h, 2, { type: 'fold' });
    expect(h.phase).toBe('complete');
    expect(h.players[3]!.stack).toBe(1030);
    expect(h.outcome?.winnings).toEqual({ 3: 90 });
  });

  it('gère un all-in avec pot secondaire et tapis conservés', () => {
    const popOrder: Card[] = [
      c('K', '♠'), // p1 c1
      c('Q', '♠'), // p2 c1
      c('A', '♠'), // p0 c1
      c('K', '♥'), // p1 c2
      c('Q', '♥'), // p2 c2
      c('A', '♥'), // p0 c2
      c('3', '♠'), // flop
      c('8', '♥'),
      c('9', '♦'),
      c('J', '♣'), // turn
      c('2', '♣'), // river
    ];
    let hand = startHand(seats([100, 300, 1000]), { handNumber: 1, button: 0, smallBlind: 10, bigBlind: 20, deck: riggedDeck(popOrder) }, createRng(1));
    expect(hand.toAct).toBe(0);
    hand = applyAction(hand, 0, { type: 'allin' });
    expect(hand.players[0]!.allIn).toBe(true);
    expect(hand.players[0]!.totalBet).toBe(100);
    hand = applyAction(hand, 1, { type: 'raise', to: 300 });
    expect(hand.players[1]!.allIn).toBe(true);
    expect(hand.toAct).toBe(2);
    hand = applyAction(hand, 2, { type: 'call' });
    // p1 est à tapis lui aussi : le reste du tableau est distribué et le showdown a lieu.
    expect(hand.phase).toBe('complete');
    expect(hand.street).toBe('river');
    expect(hand.community).toHaveLength(5);
    expect(hand.outcome?.showdown).toBe(true);
    // p0 (As) gagne le pot principal (300), p1 (Rois) gagne le pot secondaire (400).
    expect(hand.outcome?.winnings[0]).toBe(300);
    expect(hand.outcome?.winnings[1]).toBe(400);
    expect(hand.outcome?.winnings[2]).toBeUndefined();
    expect(hand.players[0]!.stack).toBe(300);
    expect(hand.players[1]!.stack).toBe(400);
    expect(hand.players[2]!.stack).toBe(700);
    expect(hand.players.reduce((s, p) => s + p.stack, 0)).toBe(1400);
  });

  it('partage le pot en cas d’égalité parfaite', () => {
    // Tableau quinte flush royale : les deux joueurs partagent.
    const popOrder: Card[] = [
      c('2', '♣'), // p1 (SB) c1
      c('3', '♦'), // p0 (BB) c1
      c('4', '♣'), // p1 c2
      c('5', '♦'), // p0 c2
      c('10', '♠'), // flop
      c('J', '♠'),
      c('Q', '♠'),
      c('K', '♠'), // turn
      c('A', '♠'), // river
    ];
    let hand = startHand(seats([1000, 1000]), { handNumber: 1, button: 0, smallBlind: 10, bigBlind: 20, deck: riggedDeck(popOrder) }, createRng(1));
    expect(hand.toAct).toBe(0);
    hand = applyAction(hand, 0, { type: 'call' });
    hand = applyAction(hand, 1, { type: 'check' });
    hand = checkDownAll(hand);
    expect(hand.phase).toBe('complete');
    expect(hand.outcome?.showdown).toBe(true);
    expect(hand.outcome?.hands[0]?.category).toBe(9);
    expect(hand.outcome?.hands[1]?.category).toBe(9);
    expect(hand.outcome?.winnings[0]).toBe(20);
    expect(hand.outcome?.winnings[1]).toBe(20);
    expect(hand.players[0]!.stack).toBe(1000);
    expect(hand.players[1]!.stack).toBe(1000);
  });

  it('les bots ne produisent que des actions légales et les mains se terminent', () => {
    const rng = createRng(2024);
    const styles: SeatDef['style'][] = ['prudent', 'agressif', 'bluffeur', 'mathematique', 'mathematique'];
    let stacks = [1000, 1000, 1000, 1000, 1000];
    let completed = 0;
    for (let h = 0; h < 25; h++) {
      const alive = stacks.filter((s) => s > 0).length;
      if (alive < 2) break;
      let hand = startHand(
        stacks.map((stack, i) => ({ id: `p${i}`, name: `Bot ${i}`, style: styles[i] ?? 'mathematique', stack })),
        { handNumber: h + 1, button: h % 5, smallBlind: 10, bigBlind: 20 },
        rng,
      );
      let guard = 0;
      while (hand.phase === 'betting' && guard < 400) {
        const idx = hand.toAct;
        expect(idx).toBeGreaterThanOrEqual(0);
        const action = decideBotAction(hand, idx, rng);
        const next = applyAction(hand, idx, action);
        expect(next).not.toBe(hand);
        hand = next;
        guard += 1;
      }
      expect(hand.phase).toBe('complete');
      expect(guard).toBeLessThan(400);
      expect(hand.players.reduce((s, p) => s + p.stack, 0)).toBe(stacks.reduce((s, n) => s + n, 0));
      expect(hand.players.every((p) => p.stack >= 0)).toBe(true);
      stacks = hand.players.map((p) => p.stack);
      completed += 1;
    }
    expect(completed).toBeGreaterThan(5);
  });
});
