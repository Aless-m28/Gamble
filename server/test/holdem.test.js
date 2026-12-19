import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createHand, act, legalActions, evaluateFive, evaluateBest, compareValues, buildPots, createDeck,
} from '../src/holdem.js';
import { seededRng } from '../src/rng.js';

const C = (r, s = '♠') => ({ r, s });

test('évaluation : ordre des catégories', () => {
  const royal = evaluateFive([C('A', '♠'), C('K', '♠'), C('Q', '♠'), C('J', '♠'), C('10', '♠')]);
  const quads = evaluateFive([C('9', '♠'), C('9', '♥'), C('9', '♦'), C('9', '♣'), C('2', '♠')]);
  const full = evaluateFive([C('8', '♠'), C('8', '♥'), C('8', '♦'), C('3', '♣'), C('3', '♠')]);
  const flush = evaluateFive([C('A', '♥'), C('J', '♥'), C('8', '♥'), C('5', '♥'), C('2', '♥')]);
  const straight = evaluateFive([C('9', '♠'), C('8', '♥'), C('7', '♦'), C('6', '♣'), C('5', '♠')]);
  const trips = evaluateFive([C('7', '♠'), C('7', '♥'), C('7', '♦'), C('K', '♣'), C('2', '♠')]);
  const twoPair = evaluateFive([C('K', '♠'), C('K', '♥'), C('4', '♦'), C('4', '♣'), C('A', '♠')]);
  const pair = evaluateFive([C('Q', '♠'), C('Q', '♥'), C('9', '♦'), C('5', '♣'), C('2', '♠')]);
  const high = evaluateFive([C('A', '♠'), C('J', '♥'), C('9', '♦'), C('5', '♣'), C('2', '♠')]);
  const order = [high, pair, twoPair, trips, straight, flush, full, quads, royal];
  for (let i = 0; i < order.length - 1; i++) assert.ok(compareValues(order[i + 1], order[i]) > 0, `cat ${i + 1} > ${i}`);
  const wheel = evaluateFive([C('A', '♠'), C('2', '♥'), C('3', '♦'), C('4', '♣'), C('5', '♠')]);
  assert.equal(wheel.cat, 4);
  assert.equal(wheel.tie[0], 5);
  // Meilleure main de 7 cartes.
  const best = evaluateBest([C('A', '♠'), C('A', '♥'), C('K', '♠'), C('K', '♥'), C('K', '♦'), C('3', '♣'), C('2', '♦')]);
  assert.equal(best.cat, 6);
  assert.equal(best.tie[0], 13);
});

test('holdem : blindes, tour de parole, validation et relance', () => {
  const rng = seededRng(11);
  const hand = createHand({ players: [{ id: 'a', stack: 1000 }, { id: 'b', stack: 1000 }, { id: 'c', stack: 1000 }], sb: 5, bb: 10, button: 0, rng });
  // Bouton 0 : SB = 1 (5), BB = 2 (10), le premier à parler est le siège 0.
  assert.equal(hand.seats[1].bet, 5);
  assert.equal(hand.seats[2].bet, 10);
  assert.equal(hand.actor, 0);
  assert.equal(legalActions(hand, 1), null, 'hors tour');
  assert.equal(act(hand, 1, { type: 'call' }).ok, false, 'hors tour refusé');
  assert.equal(act(hand, 0, { type: 'check' }).ok, false, 'check impossible face à la grosse blinde');
  assert.equal(act(hand, 0, { type: 'raise', amount: 15 }).ok, false, 'relance sous le minimum');
  assert.equal(act(hand, 0, { type: 'raise', amount: 30 }).ok, true);
  assert.equal(hand.currentBet, 30);
  assert.equal(hand.seats[0].stack, 970);
  assert.equal(hand.actor, 1);
  assert.equal(legalActions(hand, 1).call, 25);
  assert.equal(act(hand, 1, { type: 'call' }).ok, true);
  assert.equal(act(hand, 2, { type: 'call' }).ok, true);
  // Flop distribué, pot = 90, le premier à parler après le bouton est le siège 1.
  assert.equal(hand.phase, 'flop');
  assert.equal(hand.community.length, 3);
  assert.equal(hand.pot, 90);
  assert.equal(hand.actor, 1);
  assert.equal(legalActions(hand, 1).canCheck, true);
  assert.equal(act(hand, 1, { type: 'check' }).ok, true);
  assert.equal(act(hand, 2, { type: 'check' }).ok, true);
  assert.equal(act(hand, 0, { type: 'check' }).ok, true);
  assert.equal(hand.phase, 'turn');
  assert.equal(hand.community.length, 4);
  assert.equal(hand.seats.reduce((s, p) => s + p.stack, 0) + hand.pot, 3000, 'chips conservés');
});

test('holdem : abandons, show-down, partage et side pots', () => {
  const rng = seededRng(5);
  // 1) Tout le monde se couche jusqu'à la grosse blinde.
  let hand = createHand({ players: [{ id: 'a', stack: 500 }, { id: 'b', stack: 500 }], sb: 5, bb: 10, button: 0, rng });
  assert.equal(hand.actor, 0);
  assert.equal(act(hand, 0, { type: 'fold' }).ok, true);
  assert.equal(hand.phase, 'handover');
  assert.equal(hand.seats[1].stack, 505);
  assert.equal(hand.seats[0].stack, 495);
  assert.deepEqual(hand.result.winners, ['b']);

  // 2) Show-down : A a AA, B a 72, tableau sans surprise.
  hand = createHand({ players: [{ id: 'a', stack: 500 }, { id: 'b', stack: 500 }], sb: 5, bb: 10, button: 0, rng });
  hand.seats[0].hole = [C('A', '♠'), C('A', '♥')];
  hand.seats[1].hole = [C('7', '♣'), C('2', '♦')];
  // Prochaines cartes tirées (pop) : flop, turn, river.
  hand.deck = [C('2', '♣'), C('9', '♥'), C('4', '♦'), C('K', '♣'), C('J', '♥')];
  assert.equal(act(hand, 0, { type: 'call' }).ok, true);
  assert.equal(act(hand, 1, { type: 'check' }).ok, true);
  for (let i = 0; i < 6; i++) assert.equal(act(hand, hand.actor, { type: 'check' }).ok, true);
  assert.equal(hand.phase, 'showdown');
  assert.deepEqual(hand.result.winners, ['a']);
  assert.equal(hand.seats[0].stack, 510);
  assert.equal(hand.seats[1].stack, 490);
  assert.equal(hand.result.revealed.length, 2);

  // 3) Side pot : A all-in 100, B et C à 1000. A gagne le pot principal, B le side pot.
  const players = [{ id: 'a', stack: 100 }, { id: 'b', stack: 1000 }, { id: 'c', stack: 1000 }];
  hand = createHand({ players, sb: 5, bb: 10, button: 0, rng });
  hand.seats[0].hole = [C('A', '♠'), C('A', '♦')];
  hand.seats[1].hole = [C('K', '♠'), C('K', '♦')];
  hand.seats[2].hole = [C('7', '♣'), C('2', '♦')];
  hand.deck = [C('2', '♣'), C('9', '♥'), C('4', '♦'), C('5', '♣'), C('J', '♥')];
  assert.equal(act(hand, 0, { type: 'allin' }).ok, true);
  assert.equal(act(hand, 1, { type: 'raise', amount: 400 }).ok, true);
  assert.equal(act(hand, 2, { type: 'call' }).ok, true);
  // A est all-in : il ne reste que B et C, qui checkent jusqu'au bout.
  while (hand.phase !== 'showdown' && hand.phase !== 'handover') {
    const actor = hand.actor;
    const legal = legalActions(hand, actor);
    assert.ok(legal, 'un acteur est attendu');
    assert.equal(act(hand, actor, legal.canCheck ? { type: 'check' } : { type: 'call' }).ok, true);
  }
  assert.equal(hand.phase, 'showdown');
  // A (AA) : 100×3 = 300. B (KK) : 400×2 = 800. C : 0.
  assert.equal(hand.seats[0].stack, 300);
  assert.equal(hand.seats[1].stack, 1200);
  assert.equal(hand.seats[2].stack, 600);
  assert.equal(hand.seats.reduce((s, p) => s + p.stack, 0), 2100, 'chips conservés');

  // 4) Jetons impairs partagés : le premier après le bouton reçoit le jeton restant.
  const pots = buildPots([
    { id: 'a', totalBet: 10, folded: false },
    { id: 'b', totalBet: 10, folded: false },
    { id: 'c', totalBet: 10, folded: false },
    { id: 'd', totalBet: 20, folded: true },
  ]);
  assert.equal(pots[0].amount, 40);
  assert.deepEqual(pots[0].eligible, ['a', 'b', 'c']);
  assert.equal(pots[1].amount, 10);
  assert.deepEqual(pots[1].eligible, []);
});

test('holdem : deck complet de 52 cartes uniques', () => {
  const deck = createDeck(seededRng(3));
  assert.equal(deck.length, 52);
  assert.equal(new Set(deck.map((c) => c.r + c.s)).size, 52);
});
