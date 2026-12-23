import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ACHIEVEMENTS } from '../src/progression.js';

const NEW_IDS = [
  'ach-p52-soirees-happy-hour',
  'ach-p52-soirees-jackpot-hour',
  'ach-p52-soirees-daily-challenge',
  'ach-p52-soirees-night-owl',
];

const EXPECTED = {
  'ach-p52-soirees-happy-hour': { name: 'Rendez-vous au bar', icon: '🍸', xp: 60, reward: 120, metric: 'soireesHappyDrinks', target: 1 },
  'ach-p52-soirees-jackpot-hour': { name: 'Jackpot à l’heure pile', icon: '🎰', xp: 120, reward: 250, metric: 'soireesJackpotHourWins', target: 1 },
  'ach-p52-soirees-daily-challenge': { name: 'Défi relevé', icon: '⚡', xp: 100, reward: 200, metric: 'soireesFlashDone', target: 1 },
  'ach-p52-soirees-night-owl': { name: 'Oiseau de nuit', icon: '🌙', xp: 80, reward: 150, metric: 'soireesNightOwlPlays', target: 1 },
};

test('Étape 3 — miroir serveur : les 4 succès des Soirées du Cercle sont présents, uniques et identiques au front', () => {
  const ids = ACHIEVEMENTS.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length, 'identifiants de succès uniques');
  for (const id of NEW_IDS) {
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    assert.ok(a, `succès ${id} présent`);
    assert.deepEqual(
      { name: a.name, icon: a.icon, xp: a.xp, reward: a.reward, metric: a.metric, target: a.target },
      EXPECTED[id],
      `miroir serveur ${id}`,
    );
  }
  // Le front déclare les mêmes identifiants, noms, icônes, XP, récompenses et métriques.
  const front = fs.readFileSync(path.resolve(process.cwd(), '../src/events/soireesAchievements.ts'), 'utf8');
  for (const id of NEW_IDS) {
    const e = EXPECTED[id];
    assert.ok(front.includes(`id: '${id}'`), `id front ${id}`);
    assert.ok(front.includes(`name: '${e.name}'`), `nom front ${id}`);
    assert.ok(front.includes(`icon: '${e.icon}'`), `icône front ${id}`);
    assert.ok(front.includes(`xp: ${e.xp},`), `xp front ${id}`);
    assert.ok(front.includes(`reward: ${e.reward},`), `rc front ${id}`);
  }
  // Les compteurs carrière suivent les mêmes noms que les métriques serveur.
  const snapshot = fs.readFileSync(path.resolve(process.cwd(), '../src/games/phase20/careerSnapshot.ts'), 'utf8');
  for (const id of NEW_IDS) {
    const metric = EXPECTED[id].metric;
    const field = `soirees${metric.slice('soirees'.length)}`;
    assert.ok(snapshot.includes(`${field}: number;`), `snapshot ${field}`);
    assert.ok(front.includes(`soirees${metric.slice('soirees'.length)} ?? 0`), `contexte succès ${field}`);
  }
});
