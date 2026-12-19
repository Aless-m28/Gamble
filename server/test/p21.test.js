import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENTS, SHOP_ITEMS, TITLES, shopItem, titleDef } from '../src/progression.js';

test('Phase 21 serveur — miroir des 9 nouveaux succès, titre et cosmétiques Saison 2', () => {
  const ids = ACHIEVEMENTS.map((a) => a.id);
  const newIds = [
    'ach-baccarat-punto',
    'ach-baccarat-banquier',
    'ach-baccarat-naturel',
    'ach-craps-point',
    'ach-craps-gagnant',
    'ach-career-legende',
    'ach-league-first',
    'ach-league-300',
    'ach-league-palier',
  ];
  for (const id of newIds) {
    assert.ok(ids.includes(id), `succès miroir manquant : ${id}`);
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    assert.ok(a.name.length > 3, `${id} nom`);
    assert.ok(a.icon.length > 0, `${id} icône`);
    assert.ok(a.xp > 0, `${id} xp`);
    assert.ok(a.reward > 0, `${id} récompense`);
    assert.ok(a.target > 0, `${id} cible`);
  }
  assert.equal(newIds.filter((id) => id.startsWith('ach-league-')).length, 3);
  assert.equal(new Set(ids).size, ids.length, 'identifiants de succès uniques');
  assert.equal(titleDef('title-legende').label, 'Légende du Royale');
  assert.deepEqual(titleDef('title-legende').unlock, { kind: 'achievement', id: 'ach-career-legende' });
  assert.ok(TITLES.some((t) => t.id === 'title-legende'));
  for (const id of ['frame-legende', 'emote-legende']) {
    const item = shopItem(id);
    assert.ok(item, `cosmétique manquant : ${id}`);
    assert.equal(item.seasonOnly, true);
    assert.ok(SHOP_ITEMS.some((i) => i.id === id));
  }
  // Les cosmétiques de carrière ne sont pas offerts au départ.
  assert.ok(!ACHIEVEMENTS.some((a) => a.id === 'title-legende'));
});
