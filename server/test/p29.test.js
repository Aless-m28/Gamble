import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.cwd(), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('Phase 29 — Lagon, Pai Gow, Chemin de fer, Grand Soir, carrière 51-60, succès et décorations', () => {
  const rooms = read('src/data/rooms.ts');
  assert.ok(rooms.includes("id: 'lagoon'"));
  assert.ok(rooms.includes("name: 'Le Lagon'"));
  assert.ok(read('src/three/scenes/rooms/lagoonDecor.ts').includes("name = 'lagoon-water'"));
  assert.ok(read('src/three/scenes/rooms/npcDefs.ts').includes("room: 'lagoon'"));
  const pg = read('src/games/phase29/paiGow.ts');
  assert.ok(pg.includes('PAI_GOW_COMMISSION = 0.05'));
  assert.ok(pg.includes('measurePaiGowRtp'));
  const cf = read('src/games/phase29/cheminDeFer.ts');
  assert.ok(cf.includes('CHEMIN_SHOE_CARDS = 416'));
  assert.ok(cf.includes('measureCheminRtp'));
  const gs = read('src/games/phase29/grandSoir.ts');
  assert.ok(gs.includes('GRAND_SOIR_START_HOUR = 20'));
  assert.ok(gs.includes('GRAND_SOIR_END_HOUR = 23'));
  assert.ok(gs.includes('setDemoHour'));
  assert.ok(read('src/games/phase19/tournaments.ts').includes('tournamentPrizeMultiplier'));
  assert.ok(read('src/slots/resolveSpin.ts').includes('jackpotSpeed'));
  const career = read('src/games/phase20/career.ts');
  assert.ok(career.includes("id: 'ch60-roi-du-grand-soir'"));
  assert.ok(career.includes("id: 'ch51-bienvenue-lagon'"));
  const catalog = read('src/progression/catalog.ts');
  assert.equal((catalog.match(/id: 'ach-p29-/g) ?? []).length, 10, '10 succès Phase 29');
  const decor = read('src/games/phase26/decorations.ts');
  assert.equal((decor.match(/id: 'decor-/g) ?? []).length, 60, '60 décorations');
  for (const id of ['decor-belvedere-velours', 'decor-belvedere-lustre', 'decor-belvedere-city', 'decor-belvedere-olivier']) assert.ok(decor.includes(`id: '${id}'`));
});
