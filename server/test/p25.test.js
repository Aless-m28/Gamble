import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ACHIEVEMENTS, emptyProg, ensureProg, recordGame } from '../src/progression.js';

const NEW_IDS = [
  'ach-p25-cabaret-first',
  'ach-p25-cabaret-5',
  'ach-p25-keno-first',
  'ach-p25-keno-10',
  'ach-p25-keno-hits-5',
  'ach-p25-sicbo-first',
  'ach-p25-sicbo-10',
  'ach-p25-sicbo-wins-5',
];

const mkUser = (now = Date.now()) => ({ id: 'u_p25', pseudo: 'Cabaret', avatar: 'fox', balance: 10000, lastSeen: now });

test('Phase 25 — miroir serveur : les 8 nouveaux succès existent et sont uniques', () => {
  const ids = ACHIEVEMENTS.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length, 'identifiants de succès uniques');
  for (const id of NEW_IDS) {
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    assert.ok(a, `succès ${id} présent`);
    assert.ok(a.xp > 0 && a.reward > 0 && a.target > 0);
    assert.ok(['gamePlayed', 'gameWins', 'cabaretShows', 'kenoBestHits'].includes(a.metric));
  }
  assert.equal(ACHIEVEMENTS.find((a) => a.id === 'ach-p25-keno-first').game, 'keno');
  assert.equal(ACHIEVEMENTS.find((a) => a.id === 'ach-p25-sicbo-10').target, 10);
  assert.equal(ACHIEVEMENTS.find((a) => a.id === 'ach-p25-cabaret-5').target, 5);
});

test('Phase 25 — modèles Blender : deux danseuses stylisées exportées en GLB', () => {
  const src = fs.readFileSync(path.resolve(process.cwd(), '../tools/blender/p25.py'), 'utf8');
  for (const name of ['danseuse_1', 'danseuse_2']) assert.ok(src.includes(`"${name}"`), `modèle ${name}`);
  assert.ok(src.includes('p24.build'), 'réutilise le gabarit visiteur p24');
  for (const token of ['evening', 'dress', 'bun', 'long', 'suit', 'vest', 'hair']) {
    assert.ok(src.toLowerCase().includes(token.toLowerCase()), `attribut ${token}`);
  }
  const all = fs.readFileSync(path.resolve(process.cwd(), '../tools/blender/build_all.py'), 'utf8');
  assert.ok(all.includes('p25'), 'build_all inclut p25');
});

test('Phase 25 — miroir serveur : Keno, Sic Bo et spectacles du cabaret alimentent stats et succès', () => {
  const now = new Date(2026, 11, 19, 12, 0, 0).getTime();
  const user = mkUser(now);
  ensureProg(user, now);

  assert.equal(emptyProg(now).stats.cabaretShows, 0);
  assert.equal(emptyProg(now).stats.kenoBestHits, 0);

  const resKeno1 = recordGame(user, { game: 'keno', label: 'Keno', bet: 10, win: 0, hits: 3, detail: '3 numéros' }, now);
  const resKeno2 = recordGame(user, { game: 'keno', label: 'Keno', bet: 10, win: 20, hits: 5, detail: '5 numéros' }, now);
  assert.equal(user.prog.stats.games.keno.played, 2);
  assert.equal(user.prog.stats.kenoBestHits, 5);
  assert.equal(resKeno1.unlocked.some((a) => a.id === 'ach-p25-keno-first'), true);
  assert.equal(resKeno2.unlocked.some((a) => a.id === 'ach-p25-keno-hits-5'), true);

  for (let i = 0; i < 10; i++) recordGame(user, { game: 'sicbo', label: 'Sic Bo', bet: 10, win: i < 5 ? 20 : 0, detail: 'Petit' }, now);
  assert.equal(user.prog.stats.games.sicbo.played, 10);
  assert.equal(user.prog.stats.games.sicbo.wins, 5);
  const p25 = ACHIEVEMENTS.filter((a) => NEW_IDS.includes(a.id));
  assert.ok(p25.length === 8);

  // Spectacles du cabaret : 5 shows débloquent les deux succès cabaret.
  const cabaretUnlocked = [];
  for (let i = 0; i < 5; i++) {
    const res = recordGame(user, { game: 'cabaret', label: "Cabaret d'Or", bet: 0, win: 0, cabaretShow: true }, now);
    cabaretUnlocked.push(...res.unlocked.map((a) => a.id));
  }
  assert.equal(user.prog.stats.cabaretShows, 5);
  assert.equal(cabaretUnlocked.includes('ach-p25-cabaret-first'), true);
  assert.equal(cabaretUnlocked.includes('ach-p25-cabaret-5'), true);

  // Le rendez-vous du jour au cabaret et les chapitres 31 à 40 existent côté client.
  const career = fs.readFileSync(path.resolve(process.cwd(), '../src/games/phase20/career.ts'), 'utf8');
  for (const id of ['ch31-rideau-se-leve', 'ch32-spectacle-de-leo', 'ch39-habitué-cabaret', 'ch40-legende-cabaret']) {
    assert.ok(career.includes(id), `chapitre ${id}`);
  }
  const challenges = fs.readFileSync(path.resolve(process.cwd(), '../src/games/challenges.ts'), 'utf8');
  assert.ok(challenges.includes("id: 'cabaret-show'"));
});

test('Phase 25 — miroir serveur : anciens profils sans champs Phase 25 migrés sans perte', () => {
  const now = new Date(2026, 11, 19, 12, 0, 0).getTime();
  const legacy = mkUser(now);
  legacy.prog = { ...emptyProg(now), xp: 320, achievements: {}, stats: { played: 7, wins: 3, losses: 4, staked: 70, won: 90, bestWin: 50, jackpots: 0, streak: 0, bestStreak: 2, sngWins: 0, missionsClaimed: 0, purchases: 0, maxBet: 10, games: {} } };
  delete legacy.prog.stats.cabaretShows;
  delete legacy.prog.stats.kenoBestHits;
  const prog = ensureProg(legacy, now);
  assert.equal(prog.xp, 320);
  assert.equal(prog.stats.played, 7);
  assert.equal(prog.stats.cabaretShows, 0);
  assert.equal(prog.stats.kenoBestHits, 0);
});
