// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HostEngine, POKER_HANDOVER_MS } from '../p2p/hostEngine';
import { GuestSession, HostSession } from '../p2p/session';
import type { DataLink } from '../p2p/transport';
import { createRng } from '../../slots/rng';

function src(path: string): string {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
}

const HOST = { id: 'host-player-21', name: 'Alessio', avatar: 'wolf' };
const GUEST = { id: 'guest-player-21', name: 'Lucas', avatar: 'panda' };

const flush = async (n = 12) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0));
};

class PairLink {
  open = true;
  peer: PairLink | null = null;
  onMessage: ((raw: string) => void) | null = null;
  onClose: (() => void) | null = null;
  onOpen: (() => void) | null = null;
  send(raw: string): void {
    if (!this.open) return;
    const target = this.peer;
    queueMicrotask(() => {
      if (target?.open) target.onMessage?.(raw);
    });
  }
  close(): void {
    if (!this.open) return;
    this.open = false;
    this.peer = null;
    this.onClose?.();
  }
}

function pair(): [DataLink, DataLink] {
  const a = new PairLink();
  const b = new PairLink();
  a.peer = b;
  b.peer = a;
  return [a as unknown as DataLink, b as unknown as DataLink];
}

function playCheckDown(engine: HostEngine, now: { value: number }): void {
  let guard = 0;
  while (engine.tablePhase === 'hand' && guard++ < 160) {
    const st = engine.stateFor(HOST.id).poker!;
    if (st.phase === 'complete') {
      engine.tick(now.value);
      break;
    }
    const actor = st.actor;
    if (actor === null || actor === undefined) {
      engine.tick(now.value);
      break;
    }
    const seat = st.seats[actor]!;
    const hostYou = engine.stateFor(HOST.id).you;
    const token = seat.id === hostYou ? HOST.id : seat.isBot ? null : GUEST.id;
    if (!token) {
      engine.tick(now.value);
      break;
    }
    now.value += 10;
    const toCall = Math.max(0, st.currentBet - seat.bet);
    if (!engine.handleIntent(token, toCall > 0 ? 'poker:call' : 'poker:check').ok) {
      if (!engine.handleIntent(token, 'poker:allin').ok) break;
    }
  }
}

function nextHand(engine: HostEngine, now: { value: number }): void {
  now.value += POKER_HANDOVER_MS + 1000;
  engine.tick(now.value);
}

describe('Lot 21 — registre des joueurs et choix de siège', () => {
  it('le choix de siège ne perd pas l’invité : hôte et invité voient 2 humains + 3 bots', async () => {
    const now = { value: 20_000 };
    const engine = new HostEngine({
      roomCode: 'LOT21A',
      game: 'poker',
      host: HOST,
      rng: createRng(21),
      clock: () => now.value,
      startingStack: 2000,
      smallBlind: 25,
      bigBlind: 50,
    });
    const hostStates: Array<ReturnType<HostEngine['stateFor']>> = [];
    const guestStates: Array<ReturnType<HostEngine['stateFor']>> = [];
    const notices: string[] = [];
    const hostSession = new HostSession({ engine, onStateChange: () => hostStates.push(engine.stateFor(HOST.id)) });
    const guestSession = new GuestSession({
      me: GUEST,
      onState: (s) => guestStates.push(s),
      onHostLeft: () => undefined,
      onNotice: (t) => notices.push(t),
    });
    const [hostLink, guestLink] = pair();
    hostSession.attach(hostLink);
    guestSession.attach(guestLink);
    await flush();
    expect(guestSession.connected).toBe(true);
    expect(notices).toEqual([]);
    expect(guestStates.at(-1)?.you).toBeTruthy();
    expect(engine.stateFor(HOST.id).seats.filter(Boolean)).toHaveLength(2);
    expect(engine.stateFor(GUEST.id).seats.filter(Boolean)).toHaveLength(2);

    // L'invité choisit le siège 4 (index 3).
    const sent = guestSession.sendAction('table:chooseSeat', { seat: 3 });
    expect(sent.ok).toBe(true);
    await flush();
    const guestAfter = guestStates.at(-1)!;
    const guestSeatIndex = guestAfter.seats.findIndex((s) => s?.id === guestAfter.you);
    expect(guestSeatIndex).toBe(3);
    expect(guestAfter.seats.filter(Boolean)).toHaveLength(2);
    const hostAfterChoice = engine.stateFor(HOST.id);
    expect(hostAfterChoice.seats.filter(Boolean)).toHaveLength(2);
    expect(hostAfterChoice.seats.filter((s) => s && !s.isBot)).toHaveLength(2);
    expect(hostStates.at(-1)?.seats.filter(Boolean)).toHaveLength(2);

    // L'hôte lance avec 3 bots : les deux côtés voient 5 joueurs et les mêmes sièges.
    now.value += 1000;
    const started = engine.start(HOST.id, {
      fillBots: true,
      maxBots: 3,
      startingStack: 2000,
      smallBlind: 25,
      bigBlind: 50,
      tournament: false,
      cardBack: 'cb-classique',
      felt: 'felt-classique',
    });
    expect(started.ok).toBe(true);
    expect(started.bots).toBe(3);
    hostSession.broadcastState();
    await flush();
    const hostFinal = engine.stateFor(HOST.id);
    const guestFinal = guestStates.at(-1)!;
    expect(hostFinal.seats.filter(Boolean)).toHaveLength(5);
    expect(guestFinal.seats.filter(Boolean)).toHaveLength(5);
    expect(hostFinal.seats.filter((s) => s && !s.isBot)).toHaveLength(2);
    expect(guestFinal.seats.filter((s) => s && !s.isBot)).toHaveLength(2);
    expect(hostFinal.seats.filter((s) => s?.isBot)).toHaveLength(3);
    expect(guestFinal.seats.filter((s) => s?.isBot)).toHaveLength(3);
    expect(hostFinal.seats[3]?.name).toBe('Lucas');
    expect(guestFinal.seats.findIndex((s) => s?.id === guestFinal.you)).toBe(3);
    expect(engine.connectedHumans()).toBe(2);
    expect(engine.stateFor(HOST.id).poker?.seats).toHaveLength(5);
    expect(guestFinal.poker?.seats).toHaveLength(5);
  });

  it('une reconnexion du même invité remplace son ancien lien sans perdre son siège', async () => {
    const engine = new HostEngine({ roomCode: 'LOT21X', game: 'poker', host: HOST, rng: createRng(22), clock: () => 10_000 });
    const hostSession = new HostSession({ engine });
    const guestStates: Array<ReturnType<HostEngine['stateFor']>> = [];
    const notices: string[] = [];
    const makeGuest = () => new GuestSession({ me: GUEST, onState: (s) => guestStates.push(s), onHostLeft: () => undefined, onNotice: (t) => notices.push(t) });
    const [h1, g1] = pair();
    hostSession.attach(h1);
    makeGuest().attach(g1);
    await flush();
    expect(engine.connectedHumans()).toBe(2);
    const seatBefore = engine.stateFor(GUEST.id).seats.findIndex((s) => s?.id === engine.stateFor(GUEST.id).you);
    // Deuxième lien du même invité (reconnexion après lien mort).
    const [h2, g2] = pair();
    hostSession.attach(h2);
    makeGuest().attach(g2);
    await flush();
    expect(notices).toEqual([]);
    expect(engine.connectedHumans()).toBe(2);
    const after = engine.stateFor(GUEST.id);
    expect(after.seats.filter(Boolean)).toHaveLength(2);
    expect(after.seats.findIndex((s) => s?.id === after.you)).toBe(seatBefore);
    expect(hostSession.guestCount).toBe(1);
  });

  it('la fenêtre de choix passe à 45 s et le lancement auto attend un choix ou « laisser faire »', () => {
    const store = src('src/net/onlineStore.ts');
    expect(store).toContain('AUTO_START_GRACE_MS = 45000');
    expect(store).toContain('hostEngine.allGuestsReady()');
    expect(store).toContain('if (now < autoStartAt) return false;');
    expect(store).toContain("hostEngine.tablePhase === 'lobby'");
    const lobby = src('src/ui/online/OnlineLobby.tsx');
    expect(lobby).toContain('data-testid="p2p-seat-ready"');
    expect(lobby).toContain("tableAction('table:ready')");
    expect(lobby).toContain('data-testid="p2p-wait-seat-choice"');
    expect(lobby).toContain('La partie ne démarre pas toute seule avant ta réponse.');
    const engine = new HostEngine({ roomCode: 'LOT21R', game: 'poker', host: HOST });
    engine.joinOrReconnect(GUEST);
    expect(engine.allGuestsReady()).toBe(false);
    expect(engine.handleIntent(GUEST.id, 'table:ready').ok).toBe(true);
    expect(engine.allGuestsReady()).toBe(true);
    expect(engine.stateFor(GUEST.id).seats.find((s) => s?.id === engine.stateFor(GUEST.id).you)?.ready).toBe(true);
    // L'hôte peut toujours lancer tout de suite, même sans accord de l'invité.
    const engine2 = new HostEngine({ roomCode: 'LOT21S', game: 'poker', host: HOST });
    engine2.joinOrReconnect(GUEST);
    expect(engine2.start(HOST.id, { fillBots: false }).ok).toBe(true);
  });

  it('un lien perdu côté invité affiche un bandeau clair avec bouton de reprise', () => {
    const table = src('src/ui/online/OnlineTable.tsx');
    expect(table).toContain('data-testid="p2p-link-lost-banner"');
    expect(table).toContain('data-testid="p2p-link-reconnect"');
    expect(table).toContain("L(lang, 'Lien avec l’hôte perdu. La table peut avancer sans toi.'");
    expect(table).toContain("L(lang, 'Se reconnecter', 'Reconnect')");
    expect(table).toContain('reconnectGuest()');
    expect(table).toContain("url.searchParams.set('join', roomCode)");
    expect(table).toContain('window.location.assign(url.toString())');
    const store = src('src/net/onlineStore.ts');
    expect(store).toContain('hostSession?.broadcastState()');
    expect(store).toContain('lastStateBroadcastAt');
    expect(store).toContain('GUEST_LINK_TIMEOUT_MS = 5000');
    expect(store).toContain('lastHostStateAt = Date.now()');
    expect(store).toContain('set({ linkLost: true })');
    expect(store).toContain('window.setInterval(checkGuestLink, 1000)');
    expect(store).toContain('reconnectGuest:');
  });
});

describe('Lot 21 — changement de siège en cours de partie', () => {
  it('refuse pendant une main, réserve entre deux mains et déplace au début de la main suivante', () => {
    const now = { value: 30_000 };
    const engine = new HostEngine({
      roomCode: 'LOT21C',
      game: 'poker',
      host: HOST,
      rng: createRng(31),
      clock: () => now.value,
      startingStack: 2000,
      smallBlind: 25,
      bigBlind: 50,
    });
    engine.joinOrReconnect(GUEST);
    engine.start(HOST.id, { fillBots: false, startingStack: 2000, smallBlind: 25, bigBlind: 50 });
    expect(engine.tablePhase).toBe('hand');
    expect(engine.handleIntent(GUEST.id, 'table:changeSeat', { seat: 5 }).ok).toBe(false);
    // Joue la main jusqu'à la pause entre deux mains.
    let guard = 0;
    while (engine.tablePhase === 'hand' && guard++ < 100) {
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
      if (!engine.handleIntent(token, toCall > 0 ? 'poker:call' : 'poker:check').ok) break;
    }
    expect(engine.tablePhase).toBe('handover');
    const guestBefore = engine.stateFor(GUEST.id);
    expect(guestBefore.seats.findIndex((s) => s?.id === guestBefore.you)).toBe(1);
    expect(engine.handleIntent(GUEST.id, 'table:changeSeat', { seat: 5 }).ok).toBe(true);
    expect(engine.stateFor(GUEST.id).pendingSeat).toBe(5);
    expect(engine.stateFor(HOST.id).seats.find((s) => s?.id === guestBefore.you)?.index).toBe(1);
    // Effectif seulement au début de la main suivante.
    nextHand(engine, now);
    expect(engine.tablePhase).toBe('hand');
    const guestAfter = engine.stateFor(GUEST.id);
    expect(guestAfter.seats.findIndex((s) => s?.id === guestAfter.you)).toBe(5);
    expect(guestAfter.pendingSeat).toBeNull();
    const hostView = engine.stateFor(HOST.id);
    expect(hostView.seats.filter((s) => s && !s.isBot)).toHaveLength(2);
    expect(hostView.seats[5]?.name).toBe('Lucas');
    expect(hostView.poker?.seats.find((s) => s.id === guestBefore.you)?.seat).toBeDefined();
    const ui = src('src/ui/online/Poker3DTable.tsx');
    expect(ui).toContain('data-testid="p2p-change-seat"');
    expect(ui).toContain('data-testid="p2p-change-seat-confirm"');
    expect(ui).toContain("send('table:changeSeat'");
    expect(ui).toContain('data-testid="p2p-pending-seat"');
    expect(ui).toContain("L(lang, 'Changer de siège', 'Change seat')");
  });
});

describe('Lot 21 — historique complet des mains', () => {
  it('conserve toutes les mains avec leur replay et un clic lance le replay choisi', () => {
    const now = { value: 40_000 };
    const engine = new HostEngine({
      roomCode: 'LOT21H',
      game: 'poker',
      host: HOST,
      rng: createRng(41),
      clock: () => now.value,
      startingStack: 2000,
      smallBlind: 25,
      bigBlind: 50,
    });
    engine.joinOrReconnect(GUEST);
    engine.start(HOST.id, { fillBots: false, startingStack: 2000, smallBlind: 25, bigBlind: 50 });
    playCheckDown(engine, now);
    nextHand(engine, now);
    playCheckDown(engine, now);
    nextHand(engine, now);
    playCheckDown(engine, now);
    const poker = engine.stateFor(HOST.id).poker!;
    expect(poker.recentHands).toHaveLength(3);
    expect(poker.handHistory?.length).toBeGreaterThanOrEqual(3);
    expect(poker.handHistory?.map((e) => e.summary.handNo)).toContain(1);
    for (const entry of poker.handHistory ?? []) {
      expect(entry.summary.pot).toBeGreaterThan(0);
      expect(entry.summary.board.length).toBeGreaterThan(0);
      expect(entry.replay?.frames.length).toBeGreaterThan(1);
    }
    const guestPoker = engine.stateFor(GUEST.id).poker!;
    expect(guestPoker.handHistory?.length).toBe(poker.handHistory?.length);
    const ui = src('src/ui/online/Poker3DTable.tsx');
    expect(ui).toContain('data-testid="p2p-all-hands-open"');
    expect(ui).toContain('data-testid="p2p-all-hands"');
    expect(ui).toContain('data-testid={`p2p-all-hand-${h.handNo}`}');
    expect(ui).toContain('data-testid="p2p-all-hands-list"');
    expect(ui).toContain('openHandReplay(entry)');
    expect(ui).toContain('setSelectedReplay(entry.replay)');
    expect(ui).toContain("L(lang, 'Toutes les mains', 'All hands')");
    expect(src('src/styles/poker3d.css')).toContain('.p2p-all-hands-list');
    expect(src('src/styles/poker3d.css')).toContain('overflow-y: auto');
  });
});

describe('Lot 21 — réglages de table par l’hôte en cours de partie', () => {
  it('applique nom, vitesse des blindes et émotes à la main suivante, visibles chez l’invité', () => {
    const now = { value: 50_000 };
    const engine = new HostEngine({
      roomCode: 'LOT21G',
      game: 'poker',
      host: HOST,
      rng: createRng(51),
      clock: () => now.value,
      startingStack: 2000,
      smallBlind: 25,
      bigBlind: 50,
      tournament: true,
      tournamentSpeed: 'normal',
      tableName: 'Ancienne table',
    });
    engine.joinOrReconnect(GUEST);
    engine.start(HOST.id, {
      fillBots: false,
      startingStack: 2000,
      smallBlind: 25,
      bigBlind: 50,
      tournament: true,
      tournamentSpeed: 'normal',
      tableName: 'Ancienne table',
    });
    expect(engine.stateFor(GUEST.id).tableName).toBe('Ancienne table');
    expect(engine.stateFor(GUEST.id).emotesEnabled).toBe(true);
    // Seul l'hôte peut modifier les réglages.
    expect(engine.handleIntent(GUEST.id, 'table:updateSettings', { tableName: 'Triche' }).ok).toBe(false);
    expect(
      engine.handleIntent(HOST.id, 'table:updateSettings', {
        tableName: 'Table du soir',
        tournamentSpeed: 'turbo',
        emotesEnabled: false,
      }).ok,
    ).toBe(true);
    // Pas encore appliqué pendant la main en cours.
    expect(engine.stateFor(GUEST.id).tableName).toBe('Ancienne table');
    expect(engine.stateFor(GUEST.id).tournament?.speed).toBe('normal');
    expect(engine.stateFor(GUEST.id).emotesEnabled).toBe(true);
    playCheckDown(engine, now);
    nextHand(engine, now);
    const guestAfter = engine.stateFor(GUEST.id);
    const hostAfter = engine.stateFor(HOST.id);
    for (const view of [guestAfter, hostAfter]) {
      expect(view.tableName).toBe('Table du soir');
      expect(view.tournament?.speed).toBe('turbo');
      expect(view.tournament?.intervalMs).toBe(30_000);
      expect(view.emotesEnabled).toBe(false);
    }
    expect(engine.acceptsEmotes()).toBe(false);
    const ui = src('src/ui/online/OnlineTable.tsx');
    expect(ui).toContain('data-testid="p2p-table-settings-open"');
    expect(ui).toContain('data-testid="p2p-table-settings-name"');
    expect(ui).toContain('data-testid="p2p-table-settings-speed"');
    expect(ui).toContain('data-testid="p2p-table-settings-emotes"');
    expect(ui).toContain('data-testid="p2p-table-settings-save"');
    expect(ui).toContain("tableAction('table:updateSettings'");
    expect(ui).toContain('emotesEnabled={table.emotesEnabled !== false}');
    expect(src('src/net/p2p/session.ts')).toContain('msg.kind === \'emote\' && !this.engine.acceptsEmotes()');
    expect(src('src/ui/online/parts.tsx')).toContain('data-testid="p2p-emotes-off"');
  });
});

describe('Lot 21 — fichier manquant lisible', () => {
  it('affiche le panneau de secours et le filet React au lieu d’un écran noir', () => {
    const html = src('index.html');
    expect(html).toContain("box.id = 'boot-error'");
    expect(html).toContain("Le fichier JavaScript du casino n’a pas pu être chargé");
    expect(html).toContain('Recharger la page');
    expect(html).toContain('window.__royaleBootFail = show');
    const boundary = src('src/ui/BootBoundary.tsx');
    expect(boundary).toContain('data-testid="boot-boundary-error"');
    expect(boundary).toContain('The casino could not be displayed');
    expect(boundary).toContain('An application file could not be loaded');
    const main = src('src/main.tsx');
    expect(main).toContain("window.addEventListener('unhandledrejection'");
    expect(main).toContain('Failed to fetch dynamically imported module');
    expect(main).toContain('__royaleBootFail');
  });
});
