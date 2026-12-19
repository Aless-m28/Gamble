import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cascadeWays, claimP12Season, claimableSeasonRewards, FR_WHEEL, frColor, frPayout, playKrakenDice, playP12Round, playRouletteFr, seasonTier, SEASON2_REWARDS } from '../src/p12.js';

const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };
const fixed = (v) => () => v;
const mkUser = () => ({ id: 'u1', pseudo: 'Lea', balance: 1000 });

test('roulette française serveur : partage, prison, plein', () => {
  assert.equal(FR_WHEEL.length, 37);
  assert.equal(frColor(0), 'vert');
  assert.equal(frPayout('douzaine2', 20), 3);
  const lose = playRouletteFr({ bet: 100, wager: 'rouge' }, fixed(0));
  assert.equal(lose.spin, 0); assert.equal(lose.outcome, 'partage'); assert.equal(lose.win, 50); assert.equal(lose.net, -50);
  const prison = playRouletteFr({ bet: 100, wager: 'noir', enPrison: true }, fixed(0));
  assert.equal(prison.outcome, 'prison'); assert.equal(prison.net, 0);
  const relance = playRouletteFr({ bet: 100, wager: 'noir', prison: true }, fixed(0));
  assert.equal(relance.outcome, 'perdu'); assert.equal(relance.net, -100);
  const win = playRouletteFr({ bet: 100, wager: 'rouge' }, fixed(23 / 37));
  assert.equal(win.outcome, 'gagne'); assert.equal(win.win, 200);
  assert.equal(playRouletteFr({ bet: 10, wager: 'inconnu' }).ok, false);
  assert.equal(playRouletteFr({ bet: 10, wager: 'plein', number: 17 }, fixed(0)).win, 360);
});

test('dé du Kraken serveur', () => {
  const r = playKrakenDice(10, 'kraken', fixed(0.99));
  assert.equal(r.sum, 18); assert.equal(r.multiplier, 12); assert.equal(r.win, 120);
  const t = playKrakenDice(10, 'tempete', seq([0.9, 0.9, 0.7]));
  assert.equal(t.sum, 17); assert.equal(t.kind, 'tempete'); assert.equal(t.win, 20);
  assert.equal(playKrakenDice(10, 'kraken', seq([0.05, 0.2, 0.4])).win, 0);
});

test('cascade 243 serveur', () => {
  const grid = Array.from({ length: 5 }, () => ['ankh', 'ankh', 'planete']);
  const res = cascadeWays(grid, 1);
  assert.equal(res.hits.find((h) => h.symbol === 'ankh').ways, 32);
  assert.equal(res.win, 32 * 300 + 50);
  const partial = [['etoile', 'x', 'x'], ['etoile', 'x', 'x'], ['etoile', 'x', 'x'], ['x', 'x', 'x'], ['x', 'x', 'x']];
  assert.equal(cascadeWays(partial, 1).win, 12);
});

test('saison 2 serveur : paliers, réclamations, solde autoritaire', () => {
  assert.equal(SEASON2_REWARDS.length, 6);
  assert.equal(seasonTier(0), 1); assert.equal(seasonTier(600), 2); assert.equal(seasonTier(8000), 6);
  assert.deepEqual(claimableSeasonRewards(600, []).map((r) => r.tier), [1, 2]);
  const u = mkUser();
  assert.equal(claimP12Season(u, 5).ok, false);
  const c1 = claimP12Season(u, 1);
  assert.equal(c1.ok, true); assert.equal(c1.chips, 300); assert.equal(u.balance, 1300);
  assert.equal(claimP12Season(u, 1).ok, false);
  const play = playP12Round(u, { game: 'roulette-fr', bet: 100, wager: 'rouge', rng: fixed(23 / 37) });
  assert.equal(play.ok, true); assert.equal(play.win, 200); assert.equal(u.balance, 1400);
  assert.equal(playP12Round(u, { game: 'roulette-fr', bet: 999999 }, fixed(0)).ok, false);
  assert.equal(playP12Round(u, { game: 'war', bet: 10 }, fixed(0)).ok, false);
  const k = playP12Round(u, { game: 'kraken-dice', bet: 10, wager: 'kraken', rng: fixed(0.99) });
  assert.equal(k.win, 120); assert.equal(k.seasonTier >= 1, true);
  const loss = playP12Round(u, { game: 'roulette-fr', bet: 10, wager: 'rouge', rng: fixed(0) });
  assert.equal(loss.net, -5, 'partage sur le 0');
});
