import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { replayFromRound, loadReplayByCode, isReplayCode } from '../src/social.js';

const NOW = new Date(2026, 11, 19, 12, 0, 0).getTime();
const mkUser = (pseudo = 'LeaRoyale') => ({ id: `u_${pseudo}`, pseudo, balance: 1000, lastSeen: NOW });

test('capture automatique des replays : roulette, blackjack, poker, craps', () => {
  for (const game of ['roulette', 'blackjack', 'poker', 'craps']) {
    const u = mkUser();
    const res = replayFromRound(u, { game, label: `Table ${game}`, bet: 50, win: 100, detail: 'Rouge 17' }, NOW);
    assert.equal(res.ok, true, game);
    assert.equal(res.replay.game, game);
    assert.equal(res.replay.player, 'LeaRoyale');
    assert.equal(res.replay.steps.length, 4);
    assert.equal(res.replay.steps[0].label, 'Mise placée : 50 RC');
    assert.equal(res.replay.steps[2].detail, 'Rouge 17');
    assert.equal(res.replay.steps[3].win, 100);
    assert.equal(isReplayCode(res.code), true);
    const loaded = loadReplayByCode(u, res.code);
    assert.equal(loaded.ok, true);
    assert.equal(loaded.replay.game, game);
  }
});

test('capture automatique : jeux non replayables, perte sans détail, cumul', () => {
  const u = mkUser();
  assert.equal(replayFromRound(u, { game: 'slots', bet: 10, win: 0 }, NOW).ok, false);
  assert.equal(replayFromRound(u, null, NOW).ok, false);
  assert.equal(replayFromRound(u, { game: 'baccarat', bet: 10, win: 20 }, NOW).ok, false);
  const loss = replayFromRound(u, { game: 'roulette', bet: 80, win: 0, at: NOW + 1000 }, NOW + 1000);
  assert.equal(loss.ok, true);
  assert.equal(loss.replay.steps[2].detail, 'Aucun gain sur ce coup');
  assert.equal(loss.replay.steps[3].detail, '0 RC');
  const w = replayFromRound(u, { game: 'craps', bet: 20, win: 0, at: NOW + 2000 }, NOW + 2000);
  assert.ok(w.replay.steps.some((s) => s.label.includes('dés')));
  const r2 = replayFromRound(u, { game: 'poker', bet: 30, win: 90, at: NOW + 3000 }, NOW + 3000);
  assert.ok(r2.replay.steps.some((s) => s.label.includes('rivière')));
  assert.equal(r2.ok, true);
});

test('PWA : manifest installable et service worker avec les GLB (dont les 8 modèles p12)', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../public/manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.name, 'Royale Casino');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.theme_color, '#07070b');
  assert.equal(manifest.start_url, './');
  const sizes = manifest.icons.map((i) => i.sizes);
  assert.ok(sizes.includes('192x192'));
  assert.ok(sizes.includes('512x512'));
  const sw = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
  assert.ok(sw.includes('royale-casino-v15'));
  assert.ok((sw.match(/\.\/models\/[a-z0-9_-]+\.glb/g) ?? []).length >= 48);
  assert.ok(sw.includes("req.mode === 'navigate'"));
  assert.ok(sw.includes('./draco/draco_decoder.wasm'));
  // Phase 40 : navigation réseau d'abord sans cache HTTP, version.json jamais intercepté.
  assert.ok(sw.includes("cache: 'no-store'"));
  assert.ok(sw.includes("endsWith('/version.json')"));
  assert.ok(sw.includes('SKIP_WAITING'));
});
