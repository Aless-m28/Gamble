import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.cwd(), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('Phase 35 — Les Enchères : 18e salle, 3 tables, 10 succès, 60 décorations dont 6 exclusives', () => {
  const rooms = read('src/data/rooms.ts');
  assert.ok(rooms.includes("id: 'encheres'"));
  assert.ok(rooms.includes("name: 'Les Enchères'"));

  const tables = read('src/data/tables.ts');
  for (const id of ['auction-1', 'baccarat-royal-1', 'cascades-1']) {
    assert.ok(tables.includes(`id: '${id}'`), `table ${id}`);
  }
  for (const kind of ["kind: 'auction'", "kind: 'baccarat-royal'", "kind: 'cascades'"]) {
    assert.ok(tables.includes(kind), kind);
  }

  const career = read('src/games/phase20/career.ts');
  assert.ok(career.includes('ENCHERES_CHAPTERS_REQUIRED = 70'));
  assert.ok(career.includes('isEncheresUnlocked'));
  for (const id of ['ch71-portes-encheres', 'ch76-piece-unique', 'ch77-baccarat-royal', 'ch79-premieres-cascades', 'ch80-roi-des-encheres']) {
    assert.ok(career.includes(`id: '${id}'`), `chapitre ${id}`);
  }
  assert.ok(career.includes("role: 'commissaire'"));

  const catalog = read('src/progression/catalog.ts');
  assert.equal((catalog.match(/id: 'ach-p35-/g) ?? []).length, 10, '10 succès Phase 35');
  const progression = read('server/src/progression.js');
  assert.equal((progression.match(/'ach-p35-/g) ?? []).length, 10, '10 succès Phase 35 côté serveur');

  const decor = read('src/games/phase26/decorations.ts');
  assert.equal((decor.match(/id: 'decor-/g) ?? []).length, 60, '60 décorations');
  assert.equal((decor.match(/auctionOnly: true/g) ?? []).length, 6, '6 lots exclusifs');

  const lots = read('src/games/auction/lots.ts');
  assert.equal((lots.match(/^    id: 'lot-/gm) ?? []).length, 18, '18 lots');
  assert.equal((lots.match(/exclusive: true/g) ?? []).length, 6, '6 lots exclusifs');

  const challenges = read('src/games/challenges.ts');
  for (const id of ['auction-bid', 'auction-win', 'cascade-play']) {
    assert.ok(challenges.includes(`id: '${id}'`), `quête ${id}`);
  }

  assert.ok(read('src/games/auction/auction.ts').includes('AUCTION_AI_BIDDERS'));
  assert.ok(read('src/games/baccaratRoyal.ts').includes('BACCARAT_ROYAL_RTP'));
  assert.ok(read('src/games/cascade/cascadeSlot.ts').includes('simulateCascadeRtp'));
  assert.ok(read('tools/blender/p35.py').includes('def build_estrade'));
  assert.ok(read('tools/blender/p35.py').includes('def build_vitrine'));
  const models = read('src/three/assets/ModelLibrary.ts');
  for (const m of ['p35_estrade', 'p35_marteau', 'p35_ecran', 'p35_pupitre', 'p35_vitrine']) {
    assert.ok(models.includes(`'${m}'`), `modèle ${m}`);
  }
});
