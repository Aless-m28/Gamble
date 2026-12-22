import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ACHIEVEMENTS, DAILY_MISSIONS, WEEKLY_MISSIONS, recordGame, missionProgress, claimMission, emptyProg } from '../src/progression.js';

const root = path.resolve(process.cwd(), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('Phase 41 — tournoi en direct, événements, zoom, mobile : fichiers et contrats', () => {
  const live = read('src/games/phase41/tournamentLive.ts');
  for (const token of ['LIVE_ENTRANTS = 12', 'LIVE_ENTRY_FEE', 'LIVE_TABLES', 'openNextHand', 'liveBlinds', 'livePrizes', 'nextLiveSlot', 'liveSlotLabel', 'formatLiveCountdown', 'simulateRemaining']) {
    assert.ok(live.includes(token), `tournamentLive: ${token}`);
  }
  const events = read('src/games/phase41/events41.ts');
  for (const token of ["id: 'newyear'", "id: 'high-roller'", "id: 'slots-weekend'", 'schedule', 'bonusRc', 'EVENT_MAX_MULTIPLIER', 'eventThemeAt', 'eventFogFor']) {
    assert.ok(events.includes(token), `events41: ${token}`);
  }
  assert.ok(!/const EVENTS_41 = \[\s*\{\s*id: 'newyear'/.test(events) || events.includes('defineEvent') || events.includes('EventDef'), 'événements pilotés par les données');
  const hub = read('src/ui/phase41/Phase41Hub.tsx');
  for (const token of ['LiveTournamentView', 'EventsView', 'TrackingView']) assert.ok(hub.includes(token), token);
  const css = read('src/styles/phase41.css');
  for (const token of ['var(--safe-top)', 'var(--safe-bottom)', 'orientation: landscape', 'max-width: 720px', 'touch-action: manipulation', 'p41-ambiance--newyear', 'p41-ambiance--highroller', 'p41-ambiance--slots']) {
    assert.ok(css.includes(token), `phase41.css: ${token}`);
  }
  const app = read('src/ui/App.tsx');
  assert.ok(app.includes("phase41.css"));
  assert.ok(app.includes('LiveTournamentTicker'));
  assert.ok(app.includes('EventAmbiance'));
  assert.ok(read('src/styles/phase22.css').length > 1000, 'correctif voile CSS conservé');
  const sw = read('public/sw.js');
  assert.ok(sw.includes('royale-casino-'));
  const room = read('src/three/scenes/rooms/roomBuilders.ts');
  assert.ok(room.includes('tournoi-direct-borne'));
  assert.ok(read('src/game/input/zoom.ts').includes('pinchZoomDelta'));
});

test('Phase 41 — 9 succès, 3 missions quotidiennes et 3 missions hebdomadaires', () => {
  const ach = ACHIEVEMENTS.filter((a) => a.id.startsWith('ach-p41-'));
  assert.equal(ach.length, 9);
  for (const a of ach) {
    assert.ok(a.reward > 0 && a.xp > 0, a.id);
    assert.ok(['liveTournamentsPlayed', 'liveTournamentsWon', 'liveTournamentsTop3', 'liveTournamentHands', 'liveTournamentWinnings', 'eventBonusesClaimed', 'eventExclusivesClaimed'].includes(a.metric), a.metric);
  }
  const daily = DAILY_MISSIONS.filter((m) => m.id.startsWith('d-p41-'));
  const weekly = WEEKLY_MISSIONS.filter((m) => m.id.startsWith('w-p41-'));
  assert.equal(daily.length, 3);
  assert.equal(weekly.length, 3);
  for (const m of [...daily, ...weekly]) assert.ok(m.reward > 0, m.id);
  const catalog = read('src/progression/catalog.ts');
  for (const m of [...ach, ...daily, ...weekly]) assert.ok(catalog.includes(`'${m.id}'`), `catalog: ${m.id}`);
});

test('Phase 41 — le miroir serveur enregistre les métriques tournoi/événement et débloque les succès', () => {
  const now = new Date(2026, 11, 30, 12, 0, 0).getTime();
  const user = { balance: 10000, prog: emptyProg(now) };
  const res = recordGame(user, {
    game: 'poker',
    bet: 0,
    win: 0,
    p41: {
      liveTournamentsPlayed: 3,
      liveTournamentsWon: 1,
      liveTournamentsTop3: 2,
      liveTournamentHands: 30,
      liveTournamentWinnings: 2000,
      eventBonusesClaimed: 3,
      eventExclusivesClaimed: 1,
    },
  }, now);
  const p41Ids = res.unlocked.map((a) => a.id).filter((id) => id.startsWith('ach-p41-'));
  assert.equal(p41Ids.length, 9);
  assert.equal(missionProgress(user.prog, DAILY_MISSIONS.find((m) => m.id === 'd-p41-tournoi-1')), 3);
  assert.equal(missionProgress(user.prog, WEEKLY_MISSIONS.find((m) => m.id === 'w-p41-mains-30')), 30);
  assert.equal(missionProgress(user.prog, WEEKLY_MISSIONS.find((m) => m.id === 'w-p41-event-exclusive')), 1);
  const claimed = claimMission(user, 'd-p41-tournoi-1', now);
  assert.equal(claimed.ok, true);
  assert.ok(claimed.rc >= 250);
  assert.equal(claimMission(user, 'd-p41-tournoi-1', now).ok, false);
});
