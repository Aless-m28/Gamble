import { describe, expect, it } from 'vitest';
import { BLACKJACK_PAYOUT_SHOE, parseForce, rouletteWinningNumber } from '../forceOutcome';
import { addRouletteBet, evaluateRoulette, ROULETTE_WHEEL_ORDER } from '../../games/roulette';
import { handValue, isBlackjack, startBlackjackRound } from '../../games/blackjack';

const REDS = ROULETTE_WHEEL_ORDER.filter((n) => [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36].includes(n));

describe('Phase 47 (lot 9) — paramètres de mise au point force', () => {
  it('parseForce reconnaît win et payout, et ignore le reste', () => {
    expect(parseForce('')).toBeNull();
    expect(parseForce('?table=roulette')).toBeNull();
    expect(parseForce('?force=WIN')).toBe('win');
    expect(parseForce('?table=roulette&force=win')).toBe('win');
    expect(parseForce('?table=blackjack&force=payout')).toBe('payout');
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
});
