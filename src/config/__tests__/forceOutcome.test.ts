import { describe, expect, it } from 'vitest';
import {
  BACCARAT_PAYOUT_SHOE,
  BLACKJACK_PAYOUT_SHOE,
  crapsForceDice,
  parseForce,
  rouletteWinningNumber,
} from '../forceOutcome';
import { addRouletteBet, evaluateRoulette, ROULETTE_WHEEL_ORDER } from '../../games/roulette';
import { handValue, isBlackjack, startBlackjackRound } from '../../games/blackjack';
import { baccaratPayouts, playBaccarat, type BaccaratBets } from '../../games/baccarat';
import { cloneCrapsBets, emptyCrapsBets, resolveCrapsRoll } from '../../games/craps';

const REDS = ROULETTE_WHEEL_ORDER.filter((n) => [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36].includes(n));

describe('Phase 47 (lot 9/10) — paramètres de mise au point force', () => {
  it('parseForce reconnaît win, payout et seven-out, et ignore le reste', () => {
    expect(parseForce('')).toBeNull();
    expect(parseForce('?table=roulette')).toBeNull();
    expect(parseForce('?force=WIN')).toBe('win');
    expect(parseForce('?table=roulette&force=win')).toBe('win');
    expect(parseForce('?table=blackjack&force=payout')).toBe('payout');
    expect(parseForce('?table=baccarat&force=payout')).toBe('payout');
    expect(parseForce('?table=craps&force=SEVEN-OUT')).toBe('seven-out');
    expect(parseForce('?table=blackjack&force=gagne')).toBeNull();
  });

  it('force=win choisit un numéro gagnant pour les mises posées', () => {
    const red = addRouletteBet([], 'red', REDS, 20);
    const n = rouletteWinningNumber(red);
    expect(n).not.toBeNull();
    expect(evaluateRoulette(red, n as number).totalReturned).toBe(40);
    const straight = addRouletteBet([], 'straight', [17], 10);
    expect(rouletteWinningNumber(straight)).toBe(17);
    expect(rouletteWinningNumber([])).toBeNull();
  });

  it('force=payout donne un blackjack naturel au joueur (croupier 17)', () => {
    const round = startBlackjackRound([...BLACKJACK_PAYOUT_SHOE], 100, Math.random);
    expect(isBlackjack(round.hands[0]!.cards)).toBe(true);
    expect(round.phase).toBe('dealer');
    expect(handValue(round.dealer).total).toBe(17);
  });

  it('force=payout au baccara : Joueur 9 naturel contre Banque 6', () => {
    const deal = playBaccarat([...BACCARAT_PAYOUT_SHOE]);
    expect(deal.round.playerTotal).toBe(9);
    expect(deal.round.bankerTotal).toBe(6);
    expect(deal.round.outcome).toBe('player');
    expect(deal.round.natural).toBe(true);
    const bets: BaccaratBets = { player: 20, banker: 0, tie: 0 };
    const payouts = baccaratPayouts(bets, deal.round.outcome);
    expect(payouts.totalReturned).toBe(40);
    expect(payouts.net).toBe(20);
  });

  it('force=payout aux craps : 7 au come-out, puis point répété', () => {
    const pass = cloneCrapsBets(emptyCrapsBets());
    pass.pass = 20;
    const comeOut = resolveCrapsRoll('comeout', null, pass, crapsForceDice(null, 'payout'));
    expect(comeOut.total).toBe(7);
    expect(comeOut.totalReturned).toBe(40);
    for (const point of [4, 5, 6, 8, 9, 10]) {
      const dice = crapsForceDice(point, 'payout');
      expect(dice[0] + dice[1]).toBe(point);
      const repeat = resolveCrapsRoll('point', point, pass, dice);
      expect(repeat.pointMade).toBe(true);
      expect(repeat.totalReturned).toBe(40);
    }
  });

  it('force=seven-out aux craps : perte du Pass (7 après point, 3 au come-out)', () => {
    const pass = cloneCrapsBets(emptyCrapsBets());
    pass.pass = 20;
    const atPoint = crapsForceDice(6, 'seven-out');
    expect(atPoint[0] + atPoint[1]).toBe(7);
    expect(resolveCrapsRoll('point', 6, pass, atPoint).totalReturned).toBe(0);
    const comeOut = crapsForceDice(null, 'seven-out');
    expect(comeOut[0] + comeOut[1]).toBe(3);
    expect(resolveCrapsRoll('comeout', null, pass, comeOut).totalReturned).toBe(0);
  });
});
