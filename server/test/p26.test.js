import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ACHIEVEMENTS, emptyProg, ensureProg, recordGame } from '../src/progression.js';

const NEW_IDS = [
  'ach-p26-tournoi-first',
  'ach-p26-tournoi-podium',
  'ach-p26-tournoi-win',
  'ach-p26-rank-5',
  'ach-p26-rank-10',
  'ach-p26-belvedere-first',
  'ach-p26-decor-buy',
  'ach-p26-decor-apply',
];

const mkUser = (now = Date.now()) => ({ id: 'u_p26', pseudo: 'Belvedere', avatar: 'fox', balance: 10000, lastSeen: now });

test('Phase 26 — miroir serveur : les 8 nouveaux succès existent, sont uniques et ont un palier valide', () => {
  const ids = ACHIEVEMENTS.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length, 'identifiants de succès uniques');
  for (const id of NEW_IDS) {
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    assert.ok(a, `succès ${id} présent`);
    assert.ok(a.name.length > 3 && a.icon, `nom et icône ${id}`);
    assert.ok(a.xp > 0 && a.reward > 0 && a.target > 0);
  }
  assert.equal(ACHIEVEMENTS.find((a) => a.id === 'ach-p26-rank-5').target, 5);
  assert.equal(ACHIEVEMENTS.find((a) => a.id === 'ach-p26-rank-10').target, 10);
  const catalog = fs.readFileSync(path.resolve(process.cwd(), '../src/progression/catalog.ts'), 'utf8');
  for (const id of NEW_IDS) assert.ok(catalog.includes(`'${id}'`), `miroir catalogue client ${id}`);
});

test('Phase 26 — modèles Blender : moquette et tapis du Belvédère exportés en GLB par la CI', () => {
  const src = fs.readFileSync(path.resolve(process.cwd(), '../tools/blender/p26.py'), 'utf8');
  for (const name of ['belvedere_carpet', 'belvedere_rug']) assert.ok(src.includes(`"${name}"`), `modèle ${name}`);
  assert.ok(src.includes('c.reset()') && src.includes('c.export('), 'utilise les helpers communs');
  const all = fs.readFileSync(path.resolve(process.cwd(), '../tools/blender/build_all.py'), 'utf8');
  assert.ok(all.includes('p26'), 'build_all inclut p26');
});

test('Phase 26 — carrière 41 à 50, défis du tournoi et 15e salle présents côté client', () => {
  const career = fs.readFileSync(path.resolve(process.cwd(), '../src/games/phase20/career.ts'), 'utf8');
  for (const id of ['ch41-grand-tournoi', 'ch50-legende-belvedere']) {
    assert.ok(career.includes(id), `chapitre ${id}`);
  }
  assert.equal((career.match(/number: (4[1-9]|50),/g) ?? []).length, 10, 'chapitres 41 à 50');
  const challenges = fs.readFileSync(path.resolve(process.cwd(), '../src/games/challenges.ts'), 'utf8');
  for (const id of ['grand-tournoi-play', 'grand-tournoi-top5']) assert.ok(challenges.includes(`id: '${id}'`), `défi ${id}`);
  const rooms = fs.readFileSync(path.resolve(process.cwd(), '../src/data/rooms.ts'), 'utf8');
  assert.ok(rooms.includes("id: 'belvedere'"));
  assert.ok(rooms.includes('maxX: 84'));
  const tables = fs.readFileSync(path.resolve(process.cwd(), '../src/data/tables.ts'), 'utf8');
  for (const id of ['belvedere-blackjack-1', 'belvedere-blackjack-2', 'belvedere-roulette', 'belvedere-baccarat']) {
    assert.ok(tables.includes(`id: '${id}'`), `table ${id}`);
  }
  const rank = fs.readFileSync(path.resolve(process.cwd(), '../src/games/phase26/rank.ts'), 'utf8');
  assert.ok(rank.includes('RANK_COUNT = 33'));
  assert.ok(rank.includes('BELVEDERE_RANK_REQUIRED = 3'));
  const decor = fs.readFileSync(path.resolve(process.cwd(), '../src/games/phase26/decorations.ts'), 'utf8');
  assert.equal((decor.match(/id: 'decor-/g) ?? []).length, 16, '16 décorations');
});

test('Phase 26 — miroir serveur : anciens profils sans champs Phase 26 migrés sans perte', () => {
  const now = new Date(2026, 11, 19, 12, 0, 0).getTime();
  const legacy = mkUser(now);
  legacy.prog = { ...emptyProg(now), xp: 640, achievements: {}, stats: { played: 12, wins: 6, losses: 5, staked: 120, won: 180, bestWin: 90, jackpots: 0, streak: 1, bestStreak: 3, sngWins: 1, missionsClaimed: 1, purchases: 2, maxBet: 20, games: {} } };
  delete legacy.prog.stats.grandTournoisPlayed;
  delete legacy.prog.stats.cabaretShows;
  const prog = ensureProg(legacy, now);
  assert.equal(prog.xp, 640);
  assert.equal(prog.stats.played, 12);
  assert.equal(prog.stats.bestWin, 90);
  const res = recordGame(legacy, { game: 'grand-tournoi', label: 'Grand Tournoi', bet: 0, win: 1200, detail: 'Rang 1/16' }, now);
  assert.equal(legacy.prog.stats.games['grand-tournoi'].played, 1);
  assert.equal(res.unlocked.some((a) => a.id === 'ach-p25-keno-first'), false);
});
