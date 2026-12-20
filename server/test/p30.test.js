import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.cwd(), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('Phase 30 — tables 3D Pai Gow et Chemin de fer, soir d’exhibition, Roue du Grand Soir, succès et quête', () => {
  const tables = read('src/data/tables.ts');
  assert.ok(tables.includes("id: 'lagoon-paigow'"));
  assert.ok(tables.includes("id: 'vip-chemin-fer'"));
  assert.ok(tables.includes("p29Game: 'paigow'"));
  assert.ok(tables.includes("p29Game: 'chemin'"));
  assert.ok(read('src/three/scenes/rooms/propsDecor.ts').includes("case 'paigow'"));
  assert.ok(read('src/three/scenes/rooms/propsDecor.ts').includes("case 'cheminfer'"));
  assert.ok(read('src/three/scenes/rooms/npcDefs.ts').includes('lagoon-paigow-dealer'));
  assert.ok(read('src/three/scenes/rooms/npcDefs.ts').includes('chemin-de-fer-dealer'));
  assert.ok(read('src/game/Game.ts').includes('target.p29Game'));
  assert.ok(read('src/ui/phase29/P29TablesGame.tsx').includes('P29TableOverlay'));
  assert.ok(read('src/ui/phase29/P29TablesGame.tsx').includes('recordTable3d'));
  const holdem = read('src/games/phase19/holdemStore.ts');
  assert.ok(holdem.includes('HOLDEM_EXHIBITION_CAP'));
  assert.ok(holdem.includes('HOLDEM_EXHIBITION_SEATS'));
  assert.ok(holdem.includes('isGrandSoir()'));
  assert.ok(read('src/games/pokerBots.ts').includes('exhibition'));
  const roue = read('src/games/phase29/roueSoir.ts');
  assert.ok(roue.includes('ROUE_SOIR_SECTORS'));
  assert.ok(read('src/ui/phase29/RoueSoirGame.tsx').includes('spinRoueSoir'));
  const catalog = read('src/progression/catalog.ts');
  assert.equal((catalog.match(/id: 'ach-p30-/g) ?? []).length, 6, '6 succès Phase 30');
  assert.ok(catalog.includes("id: 'd-grand-soir-1'"));
  assert.ok(catalog.includes("grandSoirPlays"));
  assert.ok(read('src/progression/engine.ts').includes("game === 'roue-soir'"));
});
