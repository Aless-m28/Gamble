// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HostEngine } from '../p2p/hostEngine';
import { createRng } from '../../slots/rng';

function src(path: string): string {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
}

const HOST = { id: 'host-player-20', name: 'Alessio', avatar: 'wolf' };
const GUEST = { id: 'guest-player-20', name: 'Lucas', avatar: 'panda' };

describe('Lot 20 — Replay, Revanche et Nouvelle table', () => {
  it('les deux boutons Replay et Watch replay ouvrent le replay de la dernière main', () => {
    const ui = src('src/ui/online/Poker3DTable.tsx');
    const replayBtn = ui.match(/data-testid="p2p-poker-replay" onClick=\{([^}]+)\}/)?.[1] ?? '';
    expect(replayBtn).toContain('openReplay');
    const watchIdx = ui.indexOf('data-testid="p2p-poker-watch-replay"');
    expect(watchIdx).toBeGreaterThan(0);
    expect(ui.slice(watchIdx, watchIdx + 160)).toContain('openReplay');
    expect(ui).toContain('setReplayIndex(0)');
    expect(ui).toContain('setReplayPlaying(true)');
  });

  it('le podium propose Revanche (mêmes joueurs, nouveaux stacks) et Nouvelle table', () => {
    const table = src('src/ui/online/OnlineTable.tsx');
    expect(table).toContain('data-testid="p2p-tournament-replay"');
    expect(table).toContain("L(lang, 'Revanche', 'Rematch')");
    expect(table).toContain('data-testid="p2p-new-table"');
    expect(table).toContain("L(lang, 'Nouvelle table', 'New table')");
    expect(table).toContain("openPanel('online')");

    const now = { value: 20_000 };
    const engine = new HostEngine({
      roomCode: 'LOT20R',
      game: 'poker',
      host: HOST,
      rng: createRng(7),
      clock: () => now.value,
      startingStack: 1000,
      smallBlind: 25,
      bigBlind: 50,
      tournament: true,
    });
    engine.joinOrReconnect(GUEST);
    engine.start(HOST.id, { fillBots: true, maxBots: 3, startingStack: 1000, smallBlind: 25, bigBlind: 50, tournament: true });
    // Joue jusqu'à la fin du tournoi (tout le monde à tapis).
    let guard = 0;
    while (engine.tablePhase !== 'finished' && guard++ < 2000) {
      const st = engine.stateFor(HOST.id).poker;
      if (!st) break;
      now.value += 500;
      if (engine.tablePhase !== 'hand' || st.phase === 'complete') {
        engine.tick(now.value);
        continue;
      }
      const actor = st.actor;
      if (actor === null || actor === undefined) {
        engine.tick(now.value);
        continue;
      }
      const seat = st.seats[actor]!;
      const token = seat.id === engine.stateFor(HOST.id).you ? HOST.id : seat.isBot ? null : GUEST.id;
      if (token) {
        if (!engine.handleIntent(token, 'poker:allin').ok && !engine.handleIntent(token, 'poker:call').ok) engine.handleIntent(token, 'poker:fold');
      } else {
        engine.tick(now.value);
      }
    }
    expect(engine.tablePhase).toBe('finished');
    now.value += 10;
    expect(engine.handleIntent(HOST.id, 'table:replay').ok).toBe(true);
    const after = engine.stateFor(HOST.id);
    expect(after.phase).not.toBe('finished');
    expect(after.seats.filter(Boolean)).toHaveLength(5);
    expect(after.seats.filter(Boolean).every((s) => s!.stack === 1000)).toBe(true);
  });
});

describe('Lot 20 — retour sur l’onglet invité et resynchronisation', () => {
  it('un invité qui revient redemande l’état à l’hôte et se reçoit à jour', () => {
    const now = { value: 30_000 };
    const engine = new HostEngine({
      roomCode: 'LOT20S',
      game: 'blackjack',
      host: HOST,
      rng: createRng(11),
      clock: () => now.value,
      startingStack: 2000,
      graceMs: 500,
    });
    engine.joinOrReconnect(GUEST);
    engine.start(HOST.id, { fillBots: true, maxBots: 2 });
    const before = engine.stateFor(GUEST.id);
    expect(before.you).toBeTruthy();
    // L'onglet invité est parti : son siège expire puis il revient avec table:sync.
    engine.disconnectHuman(GUEST.id, now.value);
    now.value += 1000;
    engine.tick(now.value);
    expect(engine.stateFor(GUEST.id).you).toBeNull();
    expect(engine.handleIntent(GUEST.id, 'table:sync').ok).toBe(true);
    const after = engine.stateFor(GUEST.id);
    expect(after.you).toBeTruthy();
    expect(after.spectating).toBe(false);

    const store = src('src/net/onlineStore.ts');
    expect(store).toContain("document.visibilityState === 'visible'");
    expect(store).toContain("window.addEventListener('focus', resyncOnReturn)");
    expect(store).toContain("guestSession?.sendAction('table:sync')");
    expect(store).toContain("set({ resync: 'failed' })");
    const table = src('src/ui/online/OnlineTable.tsx');
    expect(table).toContain('data-testid="p2p-resync-banner"');
    expect(table).toContain('data-testid="p2p-resync-button"');
    expect(table).toContain("L(lang, 'La table a avancé, resynchronisation impossible.'");
    expect(table).toContain("L(lang, 'Se remettre à jour', 'Refresh now')");
  });
});

describe('Lot 20 — sièges, spectateur, courbe et messages', () => {
  it('choisit un siège libre en salle d’attente', () => {
    const engine = new HostEngine({ roomCode: 'LOT20C', game: 'poker', host: HOST, rng: createRng(3), clock: () => 10_000 });
    engine.joinOrReconnect(GUEST);
    const gSeat = engine.stateFor(GUEST.id).you!;
    const beforeIndex = engine.stateFor(GUEST.id).seats.findIndex((s) => s?.id === gSeat);
    expect(beforeIndex).toBe(1);
    expect(engine.handleIntent(GUEST.id, 'table:chooseSeat', { seat: 4 }).ok).toBe(true);
    const after = engine.stateFor(GUEST.id);
    expect(after.seats.findIndex((s) => s?.id === gSeat)).toBe(4);
    expect(after.seats[1]).toBeNull();
    // Siège hôte occupé : refusé.
    expect(engine.handleIntent(GUEST.id, 'table:chooseSeat', { seat: 0 }).ok).toBe(false);
    expect(engine.handleIntent(GUEST.id, 'table:chooseSeat', { seat: 99 }).ok).toBe(false);
    const lobby = src('src/ui/online/OnlineLobby.tsx');
    expect(lobby).toContain('data-testid="p2p-choose-seat"');
    expect(lobby).toContain('data-testid="p2p-seat-picker"');
    expect(lobby).toContain("'table:chooseSeat'");
    // Lot 20 — délai de 10 s en salle pour que l'invité puisse choisir son siège avant le lancement auto.
    expect(src('src/net/onlineStore.ts')).toContain('AUTO_START_GRACE_MS = 45000');
    expect(lobby).toContain("L(lang, 'Choisis ton siège (45 s max) ou laisse faire l’hôte. La partie ne démarre pas toute seule avant ta réponse.'");
  });

  it('table pleine : arrivant spectateur puis assis automatiquement quand un siège se libère', () => {
    const now = { value: 40_000 };
    const engine = new HostEngine({ roomCode: 'LOT20F', game: 'poker', host: HOST, rng: createRng(5), clock: () => now.value, graceMs: 500 });
    const guests = Array.from({ length: 5 }, (_, i) => ({ id: `guest-full-${i + 20}`, name: `Invité ${i + 1}`, avatar: 'panda' }));
    for (const g of guests) expect(engine.joinOrReconnect(g).ok).toBe(true);
    expect(engine.stateFor(HOST.id).seats.filter(Boolean)).toHaveLength(6);
    const late = { id: 'guest-late-20', name: 'Tardif', avatar: 'fox' };
    const res = engine.joinOrReconnect(late);
    expect(res.ok).toBe(true);
    expect(res.spectator).toBe(true);
    const spect = engine.stateFor(late.id);
    expect(spect.you).toBeNull();
    expect(spect.spectating).toBe(true);
    // Un joueur se déconnecte : après le délai de grâce, le spectateur prend sa place.
    const leaving = guests[2]!;
    const freedSeat = engine.stateFor(leaving.id).seats.find((s) => s?.id === engine.stateFor(leaving.id).you)?.index ?? -1;
    engine.disconnectHuman(leaving.id, now.value);
    now.value += 1000;
    engine.tick(now.value);
    const seated = engine.stateFor(late.id);
    expect(seated.you).toBeTruthy();
    expect(seated.spectating).toBe(false);
    expect(seated.seats[seated.seats.findIndex((s) => s?.id === seated.you)]?.index).toBe(freedSeat);

    const table = src('src/ui/online/OnlineTable.tsx');
    expect(table).toContain('data-testid="p2p-spectating-banner"');
    expect(table).toContain("'Spectating · you will sit in when a seat frees up.'");
  });

  it('trace la courbe des jetons main par main dans le résumé', () => {
    const now = { value: 50_000 };
    const engine = new HostEngine({
      roomCode: 'LOT20G',
      game: 'poker',
      host: HOST,
      rng: createRng(13),
      clock: () => now.value,
      startingStack: 2000,
      smallBlind: 25,
      bigBlind: 50,
    });
    engine.joinOrReconnect(GUEST);
    engine.start(HOST.id, { fillBots: false });
    let guard = 0;
    while (engine.tablePhase === 'hand' && guard++ < 120) {
      const st = engine.stateFor(HOST.id).poker!;
      if (st.phase === 'complete') {
        engine.tick(now.value);
        break;
      }
      const actor = st.actor;
      if (actor === null || actor === undefined) break;
      const seat = st.seats[actor]!;
      const hostYou = engine.stateFor(HOST.id).you;
      const token = seat.id === hostYou ? HOST.id : GUEST.id;
      now.value += 10;
      const toCall = Math.max(0, st.currentBet - seat.bet);
      if (!engine.handleIntent(token, toCall > 0 ? 'poker:call' : 'poker:check').ok) engine.handleIntent(token, 'poker:allin');
    }
    const summary = engine.stateFor(HOST.id).sessionSummary!;
    expect(summary.handsPlayed).toBe(1);
    expect(summary.stackHistory?.length).toBe(2);
    expect(summary.stackHistory?.[0]).toBe(2000);
    expect(summary.stackHistory?.[1]).toBe(engine.stateFor(HOST.id).seats.find((s) => s?.id === engine.stateFor(HOST.id).you)?.stack);
    const table = src('src/ui/online/OnlineTable.tsx');
    expect(table).toContain('data-testid="p2p-stack-curve"');
    expect(table).toContain('<polyline');
    expect(table).toContain("L(lang, 'Courbe de jetons', 'Chip curve')");
  });

  it('douze messages rapides en français et dernier message dans la bande du chat', () => {
    const parts = src('src/ui/online/parts.tsx');
    const quicks = parts.match(/export const QUICK_MESSAGES = \[(.*?)\];/)?.[1] ?? '';
    const list = [...quicks.matchAll(/'([^']*)'/g)].map((m) => m[1]);
    expect(list).toHaveLength(12);
    expect(list).toContain('Bien reçu.');
    expect(list).toContain('Une dernière main ?');
    expect(parts).toContain('data-testid="p2p-chat-latest"');
    expect(parts).toContain('online-chat__latest');
    expect(src('src/styles/poker3d.css')).toContain('.online-chat__latest');
  });
});
