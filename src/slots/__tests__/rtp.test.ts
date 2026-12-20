import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setDemoHour } from '../../games/phase29/grandSoir';
import { classicSlots } from '../../data/machines/classicSlots';
import { createRng } from '../rng';
import { resolveSpin } from '../resolveSpin';

beforeEach(() => setDemoHour(12)); // hors Grand Soir : contribution jackpot normale
afterEach(() => setDemoHour(null));

describe('Classic Slots — simulation de retour joueur', () => {
  it('retourne entre 80 % et 105 % des mises sur 60 000 tours, jackpot compris', () => {
    const SPINS = 60_000;
    const betPerLine = 10;
    const activeLines = 5;
    const rng = createRng(777);
    // Solde fictif élevé : on mesure le retour théorique, pas une faillite.
    let balance = 10_000_000;
    let pool = classicSlots.jackpot.seed;
    let totalBet = 0;
    let totalWon = 0;
    let lineWon = 0;
    let jackpots = 0;
    let winningSpins = 0;
    let lostSpins = 0;

    for (let i = 0; i < SPINS; i++) {
      const res = resolveSpin({ config: classicSlots, balance, jackpotPool: pool, betPerLine, activeLines, rng });
      if (!res.ok) throw new Error(`Tour refusé : ${res.error}`);
      const { outcome } = res;
      balance = balance - outcome.bet + outcome.totalWin;
      pool = outcome.jackpotPoolAfter;
      totalBet += outcome.bet;
      totalWon += outcome.totalWin;
      lineWon += outcome.lineWinTotal;
      if (outcome.jackpotHit) jackpots += 1;
      if (outcome.totalWin > 0) winningSpins += 1;
      else lostSpins += 1;
      // Les gains de ligne sont toujours des multiples entiers de la mise par ligne.
      expect(outcome.lineWinTotal % betPerLine).toBe(0);
      expect(outcome.totalWin).toBeGreaterThanOrEqual(0);
    }

    const rtp = totalWon / totalBet;
    const linesRtp = lineWon / totalBet;
    expect(rtp).toBeGreaterThan(0.8);
    expect(rtp).toBeLessThan(1.05);
    expect(linesRtp).toBeGreaterThan(0.6);
    expect(linesRtp).toBeLessThan(1.0);
    // Le jackpot tombe réellement sur un volume de jeu conséquent (1 chance sur 12³ par tour).
    expect(jackpots).toBeGreaterThan(10);
    // Les gains sont variables : tours gagnants et perdants.
    expect(winningSpins).toBeGreaterThan(SPINS * 0.05);
    expect(lostSpins).toBeGreaterThan(SPINS * 0.5);
    // La cagnotte ne dérive pas : elle reste au-dessus de sa valeur de départ et sous un plafond réaliste.
    expect(pool).toBeGreaterThan(classicSlots.jackpot.seed);
    expect(pool).toBeLessThan(classicSlots.jackpot.seed + 60_000 * 3);
  });
});
