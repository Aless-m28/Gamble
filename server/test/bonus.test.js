import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BINGO_BALLS,
  BINGO_BETS,
  BINGO_PAYOUT,
  TOURNAMENT_ENTRY_FEE,
  TOURNAMENT_REWARDS,
  TOURNAMENT_SPINS,
  bingoLetter,
  bingoMultiplier,
  completedLines,
  dayKey,
  drawBalls,
  evaluateBingo,
  generateTicket,
  isValidTicket,
  makeBotScores,
  pickWheelIndex,
  playBingo,
  playTournament,
  settleTournament,
  spinDailyWheel,
} from '../src/bonus.js';
import { seededRng } from '../src/rng.js';

describe('bonus serveur — bingo 75', () => {
  it('génère des cartons valides et uniques', () => {
    for (let seed = 1; seed <= 15; seed += 1) {
      const t = generateTicket(seededRng(seed));
      assert.equal(isValidTicket(t), true);
      assert.equal(t[2][2], 0);
      assert.equal(new Set(t.flat().filter((n) => n > 0)).size, 24);
    }
    assert.equal(isValidTicket(null), false);
    const bad = generateTicket(seededRng(3));
    bad[0][0] = 99;
    assert.equal(isValidTicket(bad), false);
  });

  it('tire 35 boules distinctes et détecte les paliers', () => {
    const rng = seededRng(77);
    const ticket = generateTicket(rng);
    const drawn = drawBalls(rng, BINGO_BALLS);
    assert.equal(drawn.length, BINGO_BALLS);
    assert.equal(new Set(drawn).size, BINGO_BALLS);
    for (const n of drawn) assert.ok(n >= 1 && n <= 75);
    assert.equal(drawBalls(seededRng(1), 500).length, 75);

    const all = ticket.flat().filter((n) => n > 0);
    assert.deepEqual(evaluateBingo(ticket, all), { line: true, doubleLine: true, fullCard: true });
    assert.equal(bingoMultiplier(evaluateBingo(ticket, all)), BINGO_PAYOUT.fullCard);
    assert.equal(completedLines(ticket, ticket.map((col) => col[0])), 1);
    assert.equal(bingoMultiplier(evaluateBingo(ticket, [])), 0);

    assert.equal(bingoLetter(1), 'B');
    assert.equal(bingoLetter(16), 'I');
    assert.equal(bingoLetter(31), 'N');
    assert.equal(bingoLetter(46), 'G');
    assert.equal(bingoLetter(75), 'O');
  });

  it('refuse les mises invalides et paie exactement selon le palier', () => {
    const bad = playBingo(15, seededRng(1));
    assert.equal(bad.ok, false);
    for (const bet of BINGO_BETS) {
      const res = playBingo(bet, seededRng(bet + 5));
      assert.equal(res.ok, true);
      assert.equal(isValidTicket(res.ticket), true);
      assert.equal(res.drawn.length, 35);
      assert.equal(res.win, bet * res.multiplier);
      assert.ok([0, 4, 15, 150].includes(res.multiplier));
      assert.deepEqual(evaluateBingo(res.ticket, res.drawn), res.result);
    }
    // Déterminisme : même graine, même carton, mêmes boules.
    const a = playBingo(10, seededRng(999));
    const b = playBingo(10, seededRng(999));
    assert.deepEqual(a, b);
  });
});

describe('bonus serveur — tournoi de machines', () => {
  it('classe les scores et verse les bonnes récompenses', () => {
    assert.equal(TOURNAMENT_ENTRY_FEE, 100);
    assert.equal(TOURNAMENT_SPINS, 10);
    const bots = [
      { name: 'A', score: 120 },
      { name: 'B', score: 40 },
      { name: 'C', score: 300 },
    ];
    const first = settleTournament('Moi', 900, bots);
    assert.equal(first.rank, 1);
    assert.equal(first.reward, TOURNAMENT_REWARDS[0]);
    const tie = settleTournament('Moi', 300, bots);
    assert.equal(tie.rank, 1);
    assert.equal(tie.standings[0].isPlayer, true);
    const last = settleTournament('Moi', 0, bots);
    assert.equal(last.rank, 4);
    assert.equal(last.reward, TOURNAMENT_REWARDS[3]);
  });

  it('joue 10 tours autoritaires et renvoie classement, score et récompense', () => {
    const rng = seededRng(2026);
    const res = playTournament({ slotId: 'lucky-seven', playerName: 'Alessia', rng });
    assert.equal(res.ok, true);
    assert.equal(res.spins.length, TOURNAMENT_SPINS);
    assert.equal(res.score, res.spins.reduce((s, x) => s + x.win, 0));
    assert.equal(res.outcome.standings.length, 6);
    assert.equal(res.outcome.standings.find((s) => s.isPlayer).score, res.score);
    assert.equal(res.outcome.reward, TOURNAMENT_REWARDS[res.outcome.rank - 1]);
    assert.ok(res.outcome.rank >= 1 && res.outcome.rank <= 6);
    const again = playTournament({ slotId: 'lucky-seven', playerName: 'Alessia', rng: seededRng(2026) });
    assert.deepEqual(again, res);
    assert.equal(playTournament({ slotId: 42, playerName: 'X', rng }).ok, false);
    const bots = makeBotScores(seededRng(5));
    assert.equal(bots.length, 5);
    assert.equal(new Set(bots.map((b) => b.name)).size, 5);
  });
});

describe('bonus serveur — roue quotidienne', () => {
  it('tire un segment pondéré et calcule la clé de jour', () => {
    const counts = new Map();
    for (let seed = 1; seed <= 600; seed += 1) {
      const { index, prize } = spinDailyWheel(seededRng(seed * 17));
      assert.ok(index >= 0 && index < 8);
      assert.ok(['rc', 'key'].includes(prize.kind));
      assert.ok(prize.amount > 0);
      assert.ok(typeof prize.label === 'string' && prize.label.length > 0);
      counts.set(index, (counts.get(index) ?? 0) + 1);
    }
    assert.equal(counts.size, 8);
    assert.equal(pickWheelIndex(seededRng(3)), pickWheelIndex(seededRng(3)));
    assert.equal(dayKey(new Date(2026, 11, 19, 23, 30)), '2026-12-19');
  });
});
