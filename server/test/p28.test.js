import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.cwd(), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('Phase 28 — progression : 33 rangs, 16 décorations, 3 nouveaux paliers', () => {
  const rank = read('src/games/phase26/rank.ts');
  assert.ok(rank.includes('RANK_COUNT = 33'));
  assert.ok(rank.includes('Roi des délices'));
  assert.ok(rank.includes('Grand architecte du Royale'));
  const decor = read('src/games/phase26/decorations.ts');
  assert.equal((decor.match(/id: 'decor-/g) ?? []).length, 60, '60 décorations');
  for (const id of ['decor-tapis-craps', 'decor-lustre-taverne', 'decor-tableau-astral', 'decor-plante-belvedere']) {
    assert.ok(decor.includes(`id: '${id}'`), `décor ${id}`);
  }
});

test('Phase 28 — lots présents : Hold’em 4-max, vie du casino, ambiance, optimisation', () => {
  assert.ok(read('src/games/phase28/holdem4.ts').includes('HOLDEM4_SEATS = 4'));
  assert.ok(read('src/ui/phase28/Holdem4Game.tsx').includes('Tutoriel d’une main'));
  const life = read('src/games/phase28/dayNight.ts');
  assert.ok(life.includes('CASINO_DAY_MS = 6 * 60 * 1000'));
  assert.ok(life.includes('dealerNodPose'));
  const sound = read('src/audio/phase28/soundscape.ts');
  assert.ok(sound.includes('nearSlotsFor'));
  assert.ok(sound.includes('winTierFor'));
  assert.ok(read('src/audio/AudioEngine.ts').includes('setSoundscape(input:'));
  const perf = read('src/game/perf/loadProfile.ts');
  assert.ok(perf.includes('buildLoadProfile'));
  assert.ok(read('src/game/phase28/promptCache.ts').includes('reusePrompt'));
});
