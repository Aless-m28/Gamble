import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ACHIEVEMENTS, emptyProg, ensureProg, recordGame } from '../src/progression.js';

const NEW_IDS = [
  'ach-p24-wheel-first',
  'ach-p24-wheel-10',
  'ach-p24-wheel-50',
  'ach-p24-wheel-wins-5',
  'ach-p24-wheel-x5',
  'ach-p24-wheel-net-500',
  'ach-p24-casino-100',
  'ach-p24-rooms-8',
];

const mkUser = (now = Date.now()) => ({ id: 'u_p24', pseudo: 'Roue', avatar: 'fox', balance: 10000, lastSeen: now });

test('Phase 24 — miroir serveur : les 8 nouveaux succès existent et sont uniques', () => {
  const ids = ACHIEVEMENTS.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length, 'identifiants de succès uniques');
  for (const id of NEW_IDS) {
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    assert.ok(a, `succès ${id} présent`);
    assert.ok(a.xp > 0 && a.reward > 0 && a.target > 0);
    assert.ok(['gamePlayed', 'gameWins', 'wheelBestMultiplier', 'wheelNetWon', 'casinoVisits', 'distinctRooms'].includes(a.metric));
  }
  // Les succès de la roue portent bien sur le jeu fortune-wheel.
  assert.equal(ACHIEVEMENTS.find((a) => a.id === 'ach-p24-wheel-first').game, 'fortune-wheel');
  assert.equal(ACHIEVEMENTS.find((a) => a.id === 'ach-p24-wheel-wins-5').game, 'fortune-wheel');
  assert.equal(ACHIEVEMENTS.find((a) => a.id === 'ach-p24-wheel-x5').target, 5);
  assert.equal(ACHIEVEMENTS.find((a) => a.id === 'ach-p24-rooms-8').target, 8);
});

test('Phase 24 — modèles Blender : 6 variantes de visiteur, vêtements, mains et visage', () => {
  const src = fs.readFileSync(path.resolve(process.cwd(), '../tools/blender/p24.py'), 'utf8');
  for (let i = 1; i <= 6; i++) assert.ok(src.includes(`"visiteur_${i}"`), `variante visiteur_${i}`);
  assert.ok(src.includes('c.export(variant["name"], "public/models"'), 'export GLB dans public/models');
  for (const token of ['Suit', 'Vest', 'Shirt', 'Shoe', 'paume', 'doigt', 'Head', 'yeux', 'nez', 'bouche', 'coiffure']) {
    assert.ok(src.toLowerCase().includes(token.toLowerCase()), `pièce ${token}`);
  }
  for (const part of ['Torso', 'Head', 'ArmL', 'ArmR', 'LegL', 'LegR']) {
    assert.ok(src.includes(`"${part}"`), `partie animable ${part}`);
  }
});

test('Phase 24 — miroir serveur : la roue et la fréquentation alimentent stats et succès', () => {
  const now = new Date(2026, 11, 19, 12, 0, 0).getTime();
  const user = mkUser(now);
  ensureProg(user, now);
  const res = recordGame(user, { game: 'fortune-wheel', label: 'Roue de la Fortune', bet: 100, win: 500, detail: '×5', multiplier: 5 }, now);
  assert.equal(res.unlocked.some((a) => a.id === 'ach-p24-wheel-first'), true);
  assert.equal(res.unlocked.some((a) => a.id === 'ach-p24-wheel-x5'), true);
  assert.equal(user.prog.stats.games['fortune-wheel'].played, 1);
  assert.equal(user.prog.stats.wheelBestMultiplier, 5);
  assert.equal(user.prog.stats.wheelNetWon, 400);

  for (const room of ['hall', 'slots', 'roulette', 'vip', 'bar', 'craps', 'poker', 'prestige']) {
    recordGame(user, { game: 'fortune-wheel', bet: 10, win: 0, room }, now);
  }
  assert.equal(user.prog.stats.casinoVisits, 8);
  assert.equal(user.prog.roomsSeen.length, 8);
  assert.ok(user.prog.stats.wheelNetWon >= 400);
});

test('Phase 24 — miroir serveur : anciens profils sans champs Phase 24 migrés sans perte', () => {
  const now = new Date(2026, 11, 19, 12, 0, 0).getTime();
  const legacy = mkUser(now);
  legacy.prog = { ...emptyProg(now), xp: 250, achievements: {}, stats: { played: 5, wins: 2, losses: 3, staked: 50, won: 80, bestWin: 40, jackpots: 0, streak: 0, bestStreak: 1, sngWins: 0, missionsClaimed: 0, purchases: 0, maxBet: 10, games: {} } };
  delete legacy.prog.roomsSeen;
  const prog = ensureProg(legacy, now);
  assert.equal(prog.xp, 250);
  assert.equal(prog.stats.played, 5);
  assert.equal(prog.stats.wheelBestMultiplier, 0);
  assert.equal(prog.stats.casinoVisits, 0);
  assert.deepEqual(prog.roomsSeen, []);
});
