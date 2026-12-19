import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRouletteBet, evaluateRoulette, isValidRouletteBet, rouletteBetNumbers,
  makeShoe, playBaccarat, baccaratPayouts, baccaratTotal,
  bjHandValue, isBlackjack, bjSettle, startBlackjack, bjHit, bjPlayDealer, bjDouble,
  resolveCraps, rollDice,
} from '../src/rules.js';
import { seededRng } from '../src/rng.js';

test('roulette : zones valides et invalides', () => {
  assert.equal(isValidRouletteBet('straight', [17]), true);
  assert.equal(isValidRouletteBet('straight', [37]), false);
  assert.equal(isValidRouletteBet('split', [1, 2]), true);
  assert.equal(isValidRouletteBet('split', [1, 3]), false);
  assert.equal(isValidRouletteBet('split', [0, 3]), true);
  assert.equal(isValidRouletteBet('street', [1, 2, 3]), true);
  assert.equal(isValidRouletteBet('street', [2, 3, 4]), false);
  assert.equal(isValidRouletteBet('corner', [1, 2, 4, 5]), true);
  assert.equal(isValidRouletteBet('corner', [3, 4, 6, 7]), false);
  assert.equal(isValidRouletteBet('red', rouletteBetNumbers('red')), true);
  assert.equal(isValidRouletteBet('dozen', rouletteBetNumbers('dozen', 2)), true);
  assert.equal(isValidRouletteBet('column', rouletteBetNumbers('column', 3)), true);
  assert.equal(isValidRouletteBet('column', [1, 2, 3]), false);
});

test('roulette : normalisation des intentions', () => {
  const ok = normalizeRouletteBet({ type: 'straight', selector: 7, amount: 10 });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.bet.numbers, [7]);
  assert.equal(normalizeRouletteBet({ type: 'straight', selector: 7, amount: -5 }).ok, false);
  assert.equal(normalizeRouletteBet({ type: 'straight', selector: 7, amount: 1.5 }).ok, false);
  assert.equal(normalizeRouletteBet({ type: 'hack', selector: 7, amount: 10 }).ok, false);
  assert.equal(normalizeRouletteBet({ type: 'split', selector: [1, 20], amount: 10 }).ok, false);
});

test('roulette : paiements exacts', () => {
  const bets = [
    { type: 'straight', numbers: [19], amount: 10 },
    { type: 'red', numbers: rouletteBetNumbers('red'), amount: 20 },
    { type: 'dozen', numbers: rouletteBetNumbers('dozen', 2), amount: 5 },
    { type: 'straight', numbers: [3], amount: 10 },
  ];
  const r = evaluateRoulette(bets, 19);
  assert.equal(r.totalBet, 45);
  // 19 (rouge, 2e douzaine) : plein 35:1 -> 360 ; rouge 1:1 -> 40 ; douzaine 2:1 -> 15 ; plein 3 perdu.
  assert.equal(r.lines[0].returned, 360);
  assert.equal(r.lines[1].returned, 40);
  assert.equal(r.lines[2].returned, 15);
  assert.equal(r.lines[3].returned, 0);
  assert.equal(r.totalReturned, 415);
  // Le zéro fait perdre toutes les chances simples.
  const zero = evaluateRoulette([{ type: 'red', numbers: rouletteBetNumbers('red'), amount: 50 }], 0);
  assert.equal(zero.totalReturned, 0);
});

test('baccarat : règles et paiements', () => {
  const rng = seededRng(42);
  let shoe = makeShoe(8, rng);
  for (let i = 0; i < 30; i++) {
    const dealt = playBaccarat(shoe);
    shoe = dealt.shoe;
    assert.ok([0, 1, 2, 3].includes(dealt.round.player.length));
    assert.ok([0, 1, 2, 3].includes(dealt.round.banker.length));
    assert.equal(baccaratTotal(dealt.round.player), dealt.round.playerTotal);
    assert.ok(['player', 'banker', 'tie'].includes(dealt.round.outcome));
  }
  const p = baccaratPayouts({ player: 10, banker: 10, tie: 10 }, 'banker');
  assert.equal(p.lines[0].returned, 0);
  assert.equal(p.lines[1].returned, 10 + 9.5);
  assert.equal(p.lines[2].returned, 0);
  const tie = baccaratPayouts({ player: 10, banker: 10, tie: 10 }, 'tie');
  assert.equal(tie.lines[0].returned, 10);
  assert.equal(tie.lines[1].returned, 10);
  assert.equal(tie.lines[2].returned, 90);
});

test('blackjack : valeurs, blackjack naturel et règlement', () => {
  assert.deepEqual(bjHandValue([{ r: 'A', s: '♠' }, { r: '6', s: '♥' }]), { total: 17, soft: true, bust: false });
  assert.equal(bjHandValue([{ r: 'A', s: '♠' }, { r: '6', s: '♥' }, { r: '9', s: '♣' }]).total, 16);
  assert.equal(isBlackjack([{ r: 'A', s: '♠' }, { r: 'K', s: '♦' }]), true);
  assert.equal(isBlackjack([{ r: 'A', s: '♠' }, { r: 'K', s: '♦' }, { r: '2', s: '♦' }]), false);
  const shoe = [{ r: '5', s: '♠' }, { r: '9', s: '♦' }, { r: '7', s: '♣' }, { r: 'A', s: '♠' }, { r: 'K', s: '♦' }];
  const hand = startBlackjack(shoe, 10);
  assert.equal(hand.player.length, 2);
  assert.equal(isBlackjack(hand.player), true);
  const settled = bjSettle(bjPlayDealer(hand));
  assert.equal(settled.outcome, 'blackjack');
  assert.equal(settled.returned, 25);
  const push = bjSettle({ player: [{ r: '10', s: '♠' }, { r: '8', s: '♦' }], dealer: [{ r: '9', s: '♠' }, { r: '9', s: '♦' }], bet: 10, doubled: false });
  assert.equal(push.outcome, 'push');
  assert.equal(push.returned, 10);
  const bust = bjHit({ shoe: [{ r: '5', s: '♠' }], bet: 10, player: [{ r: '10', s: '♠' }, { r: '9', s: '♦' }], dealer: [{ r: '6', s: '♣' }], doubled: false, settled: false });
  assert.equal(bjSettle(bust).outcome, 'lose');
  const doubled = bjDouble({ shoe: [{ r: '5', s: '♠' }], bet: 10, player: [{ r: '6', s: '♠' }, { r: '5', s: '♦' }], dealer: [{ r: '6', s: '♣' }], doubled: false, settled: false });
  assert.equal(doubled.bet, 20);
  assert.equal(bjSettle(doubled).outcome, 'win');
});

test('craps : come-out, point et seven-out', () => {
  assert.deepEqual(resolveCraps({ phase: 'comeout', point: null }, 7).returns, { pass: 1, dontPass: 0 });
  assert.deepEqual(resolveCraps({ phase: 'comeout', point: null }, 3).returns, { pass: 0, dontPass: 1 });
  assert.deepEqual(resolveCraps({ phase: 'comeout', point: null }, 12).returns, { pass: 0, dontPass: 0 });
  const etabli = resolveCraps({ phase: 'comeout', point: null }, 6);
  assert.equal(etabli.phase, 'point');
  assert.equal(etabli.point, 6);
  const relance = resolveCraps({ phase: 'point', point: 6 }, 9);
  assert.equal(relance.phase, 'point');
  assert.deepEqual(relance.returns, { pass: 0, dontPass: 0 });
  const gagne = resolveCraps({ phase: 'point', point: 6 }, 6);
  assert.deepEqual(gagne.returns, { pass: 1, dontPass: 0 });
  assert.equal(gagne.phase, 'comeout');
  const seven = resolveCraps({ phase: 'point', point: 6 }, 7);
  assert.deepEqual(seven.returns, { pass: 0, dontPass: 1 });
  const rng = seededRng(7);
  for (let i = 0; i < 50; i++) {
    const [a, b] = rollDice(rng);
    assert.ok(a >= 1 && a <= 6 && b >= 1 && b <= 6);
  }
});
