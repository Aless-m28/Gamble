import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { existsSync, readFileSync } from 'node:fs';
import {
  DEFAULT_AVATAR,
  decodeInvite,
  encodeInvite,
  generateRoomCode,
  isTableState,
  isValidRoomCode,
  normalizeRoomCode,
  parseMessage,
  peerIdForRoom,
  sanitizeAvatar,
  sanitizeChatText,
  sanitizePlayerName,
  serializeMessage,
} from '../p2p/protocol';
import { HostEngine, POKER_HANDOVER_MS, BJ_RESULT_MS } from '../p2p/hostEngine';
import { GuestSession, HostSession } from '../p2p/session';
import { connectPeerGuest, createManualHost, joinManualOffer, startPeerHost, type DataLink } from '../p2p/transport';
import type { P2PIdentity, TableState } from '../p2p/types';
import { createRng } from '../../slots/rng';

const src = (path: string) => readFileSync(path, 'utf8');
const flush = async (n = 6, ms = 0) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, ms));
};

// ------------------------------------------------------------------ FAUX PEERJS
const hub = vi.hoisted(() => {
  type Fn = (...args: unknown[]) => void;
  class Emitter {
    private listeners = new Map<string, Fn[]>();
    on(ev: string, fn: Fn) {
      const arr = this.listeners.get(ev) ?? [];
      arr.push(fn);
      this.listeners.set(ev, arr);
      return this;
    }
    emit(ev: string, ...args: unknown[]) {
      for (const fn of [...(this.listeners.get(ev) ?? [])]) fn(...args);
    }
  }
  class FakeConn extends Emitter {
    open = false;
    closed = false;
    peerConn: FakeConn | null = null;
    send(data: unknown) {
      if (!this.open) throw new Error('connexion fermée');
      const payload = typeof data === 'string' ? data : JSON.stringify(data);
      queueMicrotask(() => {
        if (this.peerConn && !this.peerConn.closed) this.peerConn.emit('data', payload);
      });
    }
    close() {
      if (this.closed) return;
      this.closed = true;
      this.open = false;
      this.emit('close');
      const p = this.peerConn;
      if (p && !p.closed) {
        p.closed = true;
        p.open = false;
        p.emit('close');
      }
    }
    openNow() {
      if (this.closed || this.open) return;
      this.open = true;
      this.emit('open');
    }
  }
  const state = { peers: new Map<string, InstanceType<typeof FakePeer>>(), seq: 0 };
  class FakePeer extends Emitter {
    id: string;
    destroyed = false;
    constructor(idOrOpts?: unknown, _opts?: unknown) {
      super();
      const id = typeof idOrOpts === 'string' ? idOrOpts : `peer-${++state.seq}`;
      this.id = id;
      if (state.peers.has(id)) {
        queueMicrotask(() => {
          if (!this.destroyed) this.emit('error', { type: 'unavailable-id' });
        });
        return;
      }
      state.peers.set(id, this);
      queueMicrotask(() => {
        if (!this.destroyed) this.emit('open', id);
      });
    }
    connect(targetId: string) {
      const host = state.peers.get(targetId);
      const guestConn = new FakeConn();
      if (!host) {
        guestConn.closed = true;
        queueMicrotask(() => {
          if (!this.destroyed) this.emit('error', { type: 'peer-unavailable' });
        });
        return guestConn;
      }
      const hostConn = new FakeConn();
      guestConn.peerConn = hostConn;
      hostConn.peerConn = guestConn;
      host.emit('connection', hostConn);
      queueMicrotask(() =>
        queueMicrotask(() => {
          guestConn.openNow();
          hostConn.openNow();
        }),
      );
      return guestConn;
    }
    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      if (state.peers.get(this.id) === this) state.peers.delete(this.id);
      this.emit('close');
    }
  }
  return {
    state,
    Emitter,
    FakeConn,
    FakePeer,
    reset: () => {
      state.peers.clear();
      state.seq = 0;
    },
  };
});

vi.mock('peerjs', () => ({ Peer: hub.FakePeer }));

// ------------------------------------------------------------------ FAUX WEBRTC (repli manuel)
class FakeDC {
  readyState = 'connecting';
  peer: FakeDC | null = null;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  fireOpen() {
    if (this.readyState === 'open') return;
    this.readyState = 'open';
    this.onopen?.();
  }
  fireClose() {
    if (this.readyState === 'closed') return;
    this.readyState = 'closed';
    this.onclose?.();
  }
  send(data: string) {
    if (this.readyState !== 'open') throw new Error('canal fermé');
    const peer = this.peer;
    queueMicrotask(() => {
      if (peer && peer.readyState === 'open') peer.onmessage?.({ data });
    });
  }
  close() {
    const wasClosed = this.readyState === 'closed';
    this.fireClose();
    const p = this.peer;
    if (!wasClosed && p && p.readyState !== 'closed') p.fireClose();
  }
}

class FakePC {
  constructor(_config?: unknown) {}
  iceGatheringState = 'complete';
  onicegatheringstatechange: (() => void) | null = null;
  ondatachannel: ((ev: { channel: RTCDataChannel }) => void) | null = null;
  localDescription: { type: string; sdp: string } | null = null;
  paired: FakePC | null = null;
  private hostChannel: FakeDC | null = null;
  private answerReady = false;
  private answerReceived = false;
  private connected = false;
  closed = false;
  async createOffer() {
    return { type: 'offer' as const, sdp: 'v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\ns=fake-offer\r\n' };
  }
  async createAnswer() {
    return { type: 'answer' as const, sdp: 'v=0\r\no=- 2 2 IN IP4 127.0.0.1\r\ns=fake-answer\r\n' };
  }
  createDataChannel() {
    const ch = new FakeDC();
    this.hostChannel = ch;
    return ch as unknown as RTCDataChannel;
  }
  async setLocalDescription(desc: { type?: string; sdp?: string }) {
    this.localDescription = { type: String(desc.type ?? ''), sdp: String(desc.sdp ?? '') };
    if (desc.type === 'answer') {
      this.answerReady = true;
      this.tryConnect();
    }
  }
  async setRemoteDescription(desc: { type?: string; sdp?: string }) {
    if (desc.type === 'answer' && this.paired) {
      this.paired.answerReceived = true;
      this.paired.tryConnect();
    }
  }
  private tryConnect() {
    if (this.connected || this.closed || !this.answerReady || !this.answerReceived) return;
    const host = this.paired;
    if (!host || !host.hostChannel) return;
    this.connected = true;
    const guestCh = new FakeDC();
    guestCh.peer = host.hostChannel;
    host.hostChannel.peer = guestCh;
    this.ondatachannel?.({ channel: guestCh as unknown as RTCDataChannel });
    queueMicrotask(() => {
      host.hostChannel?.fireOpen();
      guestCh.fireOpen();
    });
  }
  close() {
    this.closed = true;
    this.hostChannel?.close();
  }
}

function fakeRtcPair(): [FakePC, FakePC] {
  const host = new FakePC();
  const guest = new FakePC();
  host.paired = guest;
  guest.paired = host;
  return [host, guest];
}

/** Le test tourne sous Node : on fournit window et RTCPeerConnection factices. */
function setupBrowserGlobals(): void {
  const g = globalThis as unknown as { window?: unknown; RTCPeerConnection?: unknown };
  g.window = globalThis;
  g.RTCPeerConnection = FakePC;
}

// ------------------------------------------------------------------ FAUX LIENS SIMPLES
class TestLink implements DataLink {
  open = true;
  peer: TestLink | null = null;
  onOpen?: () => void;
  onMessage?: (data: string) => void;
  onClose?: () => void;
  send(data: string) {
    if (!this.open || !this.peer) throw new Error('lien fermé');
    const target = this.peer;
    queueMicrotask(() => {
      if (target.open) target.onMessage?.(data);
    });
  }
  close() {
    if (!this.open) return;
    this.open = false;
    this.onClose?.();
    const p = this.peer;
    if (p && p.open) {
      p.open = false;
      p.onClose?.();
    }
  }
}

function linkPair(): [TestLink, TestLink] {
  const a = new TestLink();
  const b = new TestLink();
  a.peer = b;
  b.peer = a;
  return [a, b];
}

const HOST: P2PIdentity = { id: 'host-player-01', name: 'Alessio', avatar: 'wolf' };
const GUEST: P2PIdentity = { id: 'guest-player-02', name: 'Lucas', avatar: 'panda' };

// ================================================================== PROTOCOLE
describe('Phase 45 — protocole pair à pair', () => {
  it('génère et normalise des codes de salle courts sans caractères ambigus', () => {
    for (let i = 0; i < 50; i++) {
      const code = generateRoomCode();
      expect(isValidRoomCode(code)).toBe(true);
      expect(code).toHaveLength(6);
      expect(code).not.toMatch(/[IO01]/);
    }
    expect(generateRoomCode(() => 0)).toBe('AAAAAA');
    expect(normalizeRoomCode(' ab-c2 34 ')).toBe('ABC234');
    expect(normalizeRoomCode('iiOO01')).toBe('');
    expect(isValidRoomCode('ABC23')).toBe(false);
    expect(isValidRoomCode('abc234')).toBe(false);
    expect(isValidRoomCode(null)).toBe(false);
    expect(peerIdForRoom('abc-234')).toBe('royale45-ABC234');
  });

  it('encode et décode les codes d’invitation longs (offre et réponse)', () => {
    const sdp = 'v=0\r\no=- 123 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n';
    const offer = encodeInvite('offer', sdp);
    const answer = encodeInvite('answer', sdp);
    expect(offer.startsWith('ROYALE45-OFFER:')).toBe(true);
    expect(answer.startsWith('ROYALE45-ANSWER:')).toBe(true);
    const d1 = decodeInvite(offer);
    expect(d1).toEqual({ ok: true, kind: 'offer', sdp });
    const d2 = decodeInvite(`  ${answer.slice(0, 20)}\n${answer.slice(20)}  `);
    expect(d2.ok).toBe(true);
    if (d2.ok) {
      expect(d2.kind).toBe('answer');
      expect(d2.sdp).toBe(sdp);
    }
  });

  it('rejette les codes longs invalides, corrompus ou du mauvais type', () => {
    expect(decodeInvite('').ok).toBe(false);
    expect(decodeInvite(null).ok).toBe(false);
    expect(decodeInvite('BONJOUR:abcdef').ok).toBe(false);
    expect(decodeInvite('ROYALE45-OFFER:').ok).toBe(false);
    expect(decodeInvite('ROYALE45-OFFER:%%%corrompu%%%').ok).toBe(false);
    const answer = encodeInvite('answer', 'v=0\r\no=- 1 1 IN IP4 0.0.0.0\r\n');
    expect(decodeInvite(answer).ok).toBe(true);
    expect(decodeInvite(answer.replace('ROYALE45-ANSWER:', 'ROYALE45-OFFER:')).ok).toBe(false);
  });

  it('nettoie les identités, avatars et messages de chat', () => {
    expect(sanitizePlayerName('  <b>Alessio</b>  ')).toBe('bAlessio/b');
    expect(sanitizePlayerName('x')).toBe('Joueur');
    expect(sanitizePlayerName('Ok', 'Fallback')).toBe('Ok');
    expect(sanitizePlayerName('nom beaucoup trop long que 16')).toHaveLength(16);
    expect(sanitizeAvatar('dragon')).toBe('dragon');
    expect(sanitizeAvatar('inconnu')).toBe(DEFAULT_AVATAR);
    expect(sanitizeChatText('  salut\u0000toi  ')).toBe('salut toi');
    expect(sanitizeChatText('a'.repeat(300))).toHaveLength(140);
    expect(sanitizeChatText(42)).toBe('');
  });

  it('sérialise et analyse les messages sans planter sur les entrées invalides', () => {
    const raw = serializeMessage({ t: 'action', action: 'poker:call', payload: { amount: 20 } });
    expect(parseMessage(raw)).toEqual({ t: 'action', action: 'poker:call', payload: { amount: 20 } });
    expect(parseMessage('{oups')).toBeNull();
    expect(parseMessage('42')).toBeNull();
    expect(parseMessage({ t: 3 })).toBeNull();
    expect(parseMessage({ t: 'chat', text: 'coucou' })).toEqual({ t: 'chat', text: 'coucou' });
  });

  it('valide la forme d’un état de table reçu (anti-crash sur message malformé)', () => {
    expect(isTableState(null)).toBe(false);
    expect(isTableState({ game: 'poker' })).toBe(false);
    expect(isTableState({ game: 'craps', seats: [], phase: 'lobby', code: null })).toBe(false);
    // Lot 25 — la roulette est désormais un jeu de table entre amis valide.
    expect(isTableState({ game: 'roulette', seats: [], phase: 'lobby', code: null })).toBe(true);
    expect(isTableState({ game: 'poker', seats: [], phase: 'lobby', code: 'ABC234' })).toBe(true);
  });
});

// ================================================================== NÉGOCIATION
describe('Phase 45 — négociation pair à pair', () => {
  it('repli par code long : offre → réponse → canal ouvert, hôte et invité jouent', async () => {
    const [hostPc, guestPc] = fakeRtcPair();
    const rtc = (pc: FakePC) => () => pc as unknown as RTCPeerConnection;
    let now = 10_000;
    const engine = new HostEngine({ roomCode: 'ABC234', game: 'poker', host: HOST, rng: createRng(777), clock: () => now });
    const hostSession = new HostSession({ engine });
    const states: TableState[] = [];
    let leftReason = '';
    const guestSession = new GuestSession({
      me: GUEST,
      onState: (s) => states.push(s),
      onHostLeft: (r) => {
        leftReason = r;
      },
    });

    const hostHandle = await createManualHost(rtc(hostPc));
    expect(hostHandle.offerCode.startsWith('ROYALE45-OFFER:')).toBe(true);
    const guestHandle = await joinManualOffer(hostHandle.offerCode, rtc(guestPc));
    expect(guestHandle.answerCode.startsWith('ROYALE45-ANSWER:')).toBe(true);

    // Mauvais code : l'hôte refuse une offre ou un code corrompu.
    await expect(hostHandle.acceptAnswer(hostHandle.offerCode)).rejects.toThrow(/code de réponse/i);
    await expect(hostHandle.acceptAnswer('ROYALE45-ANSWER:corrompu')).rejects.toThrow();

    const hostLink = await hostHandle.acceptAnswer(guestHandle.answerCode);
    const guestLink = await guestHandle.link;
    hostSession.attach(hostLink);
    guestSession.attach(guestLink);
    await flush();

    expect(guestSession.connected).toBe(true);
    expect(hostSession.guestCount).toBe(1);
    expect(states.at(-1)?.code).toBe('ABC234');
    expect(states.at(-1)?.training).toBe(true);
    expect(states.at(-1)?.phase).toBe('lobby');
    expect(states.at(-1)?.seats[1]?.name).toBe('Lucas');

    // L'hôte lance avec bots : l'invité reçoit l'état filtré de la main.
    const started = engine.start(HOST.id, { fillBots: true });
    expect(started.ok).toBe(true);
    hostSession.broadcastState();
    await flush();
    const live = states.at(-1)!;
    expect(live.phase).toBe('hand');
    expect(live.seats.filter((s) => s?.isBot).length).toBe(4);
    const guestView = live.poker!;
    const guestSeat = guestView.seats.find((s) => s?.id === live.you)!;
    const hostSeat = guestView.seats.find((s) => s?.id === live.hostId)!;
    expect(guestSeat.hole).toHaveLength(2);
    expect(hostSeat.hole).toHaveLength(0);
    expect(guestView.seats.filter((s) => s.isBot).every((s) => s.hole.length === 0)).toBe(true);

    // L'hôte part : l'invité reçoit host-left puis la fermeture.
    hostSession.closeAll('L’hôte ferme la table.');
    await flush(8, 25);
    expect(leftReason).toContain('L’hôte');
    expect(guestSession.connected).toBe(false); // la session ne se reconnecte pas toute seule
    guestSession.leave();
    expect(hostSession.guestCount).toBe(0);
  });

  it('repli par code long : deux invités successifs rejoignent la même salle avec deux offres', async () => {
    let now = 12_000;
    const engine = new HostEngine({ roomCode: 'DEF567', game: 'poker', host: HOST, rng: createRng(77), clock: () => now });
    const hostSession = new HostSession({ engine });
    const guest2: P2PIdentity = { id: 'guest-player-03', name: 'Marco', avatar: 'owl' };

    const [hpc1, gpc1] = fakeRtcPair();
    const handle1 = await createManualHost(() => hpc1 as unknown as RTCPeerConnection);
    const join1 = await joinManualOffer(handle1.offerCode, () => gpc1 as unknown as RTCPeerConnection);
    const hostLink1 = await handle1.acceptAnswer(join1.answerCode);
    const guestLink1 = await join1.link;
    hostSession.attach(hostLink1);
    const gs1 = new GuestSession({ me: GUEST, onState: () => {}, onHostLeft: () => {} });
    gs1.attach(guestLink1);
    await flush();
    expect(hostSession.guestCount).toBe(1);

    // Deuxième invité : nouvelle offre longue, même session hôte (les liens précédents restent ouverts).
    const [hpc2, gpc2] = fakeRtcPair();
    const handle2 = await createManualHost(() => hpc2 as unknown as RTCPeerConnection);
    const join2 = await joinManualOffer(handle2.offerCode, () => gpc2 as unknown as RTCPeerConnection);
    const hostLink2 = await handle2.acceptAnswer(join2.answerCode);
    const guestLink2 = await join2.link;
    hostSession.attach(hostLink2);
    const gs2 = new GuestSession({ me: guest2, onState: () => {}, onHostLeft: () => {} });
    gs2.attach(guestLink2);
    await flush();
    expect(hostSession.guestCount).toBe(2);
    const humans = engine.stateFor(HOST.id).seats.filter((s): s is NonNullable<typeof s> => !!s && !s.isBot);
    expect(humans).toHaveLength(3);
    expect(humans.map((h) => h.name)).toEqual(expect.arrayContaining(['Alessio', 'Lucas', 'Marco']));
    gs1.leave();
    gs2.leave();
  });

  it('code court PeerJS : l’hôte ouvre la salle, l’invité la rejoint, un code inconnu échoue proprement', async () => {
    setupBrowserGlobals();
    hub.reset();
    let now = 20_000;
    const engine = new HostEngine({ roomCode: 'XYZ789', game: 'blackjack', host: HOST, rng: createRng(99), clock: () => now });
    const hostSession = new HostSession({ engine });
    let ready = false;
    let fatal = '';
    const hostHandle = startPeerHost('XYZ789', {
      onLink: (link) => hostSession.attach(link),
      onReady: () => {
        ready = true;
      },
      onFatal: (e) => {
        fatal = e;
      },
    });
    await flush();
    expect(ready).toBe(true);
    expect(fatal).toBe('');

    const states: TableState[] = [];
    let leftReason = '';
    const guestSession = new GuestSession({ me: GUEST, onState: (s) => states.push(s), onHostLeft: (r) => (leftReason = r) });
    let guestFatal = '';
    const guestHandle = connectPeerGuest('XYZ789', {
      onLink: (link) => guestSession.attach(link),
      onFatal: (e) => {
        guestFatal = e;
      },
    });
    await flush(10);
    expect(guestFatal).toBe('');
    expect(guestSession.connected).toBe(true);
    expect(states.at(-1)?.game).toBe('blackjack');
    expect(states.at(-1)?.seats.filter((s): s is NonNullable<typeof s> => !!s && !s.isBot).map((s) => s?.name)).toEqual(['Alessio', 'Lucas']);

    // Code inconnu : message clair, pas de blocage.
    let unknownFatal = '';
    const unknown = connectPeerGuest('ZZZZZZ', { onLink: () => {}, onFatal: (e) => (unknownFatal = e) });
    await flush(10);
    expect(unknownFatal).toMatch(/Aucune salle trouvée/);

    // Hôte parti : l'invité est prévenu.
    hostSession.closeAll('L’hôte a quitté la table.');
    await flush(8, 25);
    expect(leftReason).toContain('L’hôte');
    guestHandle.close();
    unknown.close();
    hostHandle.close();
    guestSession.leave();
  });

  it('un code déjà pris par un autre hôte échoue proprement (unavailable-id)', async () => {
    setupBrowserGlobals();
    hub.reset();
    let ready1 = false;
    const h1 = startPeerHost('TAKEN2', { onLink: () => {}, onReady: () => (ready1 = true), onFatal: () => {} });
    await flush();
    expect(ready1).toBe(true);
    let fatal2 = '';
    const h2 = startPeerHost('TAKEN2', { onLink: () => {}, onFatal: (e) => (fatal2 = e) });
    await flush(10);
    expect(fatal2).toMatch(/déjà utilisé/);
    h1.close();
    h2.close();
  });
});

// ================================================================== MOTEUR HÔTE
describe('Phase 45 — moteur hôte autoritaire (entraînement)', () => {
  it('joue une main de poker complète à 2 humains + 4 bots sans divulguer les cartes fermées', () => {
    let now = 1000;
    const engine = new HostEngine({
      roomCode: 'ABC234',
      game: 'poker',
      host: HOST,
      rng: createRng(4242),
      clock: () => now,
      graceMs: 1000,
    });
    expect(engine.joinOrReconnect(GUEST).ok).toBe(true);
    const started = engine.start(HOST.id, { fillBots: true });
    expect(started.ok).toBe(true);
    expect(started.bots).toBe(4);

    const hostView = engine.stateFor(HOST.id).poker!;
    const hostId = engine.stateFor(HOST.id).you!;
    const guestId = engine.stateFor(GUEST.id).you!;
    expect(hostId).not.toBe(HOST.id);
    expect(guestId).not.toBe(GUEST.id);
    expect(hostView.seats).toHaveLength(6);
    expect(hostView.seats.find((s) => s?.id === hostId)!.hole).toHaveLength(2);
    expect(hostView.seats.find((s) => s?.id === guestId)!.hole).toHaveLength(0);
    expect(engine.stateFor(GUEST.id).poker!.seats.find((s) => s?.id === hostId)!.hole).toHaveLength(0);

    // Action hors tour refusée (jeton privé du joueur qui n'est pas de tour).
    const actor0 = hostView.actor!;
    const wrongToken = hostView.seats[actor0]!.id === hostId ? GUEST.id : HOST.id;
    expect(engine.handleIntent(wrongToken, 'poker:fold').ok).toBe(false);
    expect(engine.handleIntent(hostId, 'poker:fold').ok).toBe(false); // un id public n'est pas un jeton
    expect(engine.handleIntent(HOST.id, 'inconnue').ok).toBe(false);

    let guard = 0;
    while (engine.tablePhase !== 'handover' && guard++ < 400) {
      const st = engine.stateFor(HOST.id).poker!;
      if (st.phase === 'complete') {
        engine.tick(now);
        break;
      }
      const idx = st.actor;
      if (idx === null || idx === undefined) break;
      const seat = st.seats[idx]!;
      if (seat.isBot) {
        now += 1000;
        engine.tick(now);
        continue;
      }
      const target = seat.id === hostId ? HOST : GUEST;
      now += 5;
      expect(engine.handleIntent(target.id, 'poker:fold').ok).toBe(true);
    }
    expect(engine.tablePhase).toBe('handover');
    const over = engine.stateFor(HOST.id).poker!;
    expect(over.lastResult).not.toBeNull();
    expect(over.lastResult!.winners.length).toBeGreaterThan(0);
    expect(over.lastResult!.pot).toBeGreaterThan(0);
    // Tant que la main n'est pas terminée, l'adversaire humain ne voit jamais nos cartes.
    expect(over.seats.find((s) => s?.id === hostId)!.hole).toHaveLength(2);

    // Main suivante : le numéro de main change et les cartes sont redistribuées.
    const prevHand = over.handNo;
    now += POKER_HANDOVER_MS + 1;
    engine.tick(now);
    const next = engine.stateFor(HOST.id).poker!;
    expect(next.handNo).toBe(prevHand + 1);
    expect(next.phase).not.toBe('handover');
    expect(engine.handleIntent(GUEST.id, 'action-bidon').ok).toBe(false);
  });

  it('gère la déconnexion (fold/check auto), le siège conservé et la reconnexion', () => {
    let now = 5000;
    const engine = new HostEngine({ roomCode: 'ABC234', game: 'poker', host: HOST, rng: createRng(8), clock: () => now, graceMs: 2000 });
    engine.joinOrReconnect(GUEST);
    engine.start(HOST.id, { fillBots: false });
    expect(engine.tablePhase).toBe('hand');

    // Déconnexion de l'invité en pleine main : siège conservé, action auto à son tour.
    const guestId = engine.stateFor(GUEST.id).you!;
    engine.disconnectHuman(GUEST.id, now);
    const afterDrop = engine.stateFor(HOST.id);
    expect(afterDrop.seats.find((s) => s?.id === guestId)?.connected).toBe(false);
    now += 3000; // au-delà du délai de grâce : le siège reste tant que la main court
    engine.tick(now);
    expect(engine.stateFor(HOST.id).seats.find((s) => s?.id === guestId)).not.toBeNull();

    const res = engine.joinOrReconnect({ ...GUEST, name: 'Lucas R.' });
    expect(res.ok).toBe(true);
    expect(res.reconnected).toBe(true);
    expect(res.seat).toBe(1);
    const seat = engine.stateFor(HOST.id).seats.find((s) => s?.id === guestId)!;
    expect(seat.connected).toBe(true);
    expect(seat.name).toBe('Lucas R.');

    // En lobby, un joueur déconnecté au-delà du délai libère sa place.
    let now2 = 1000;
    const lobby = new HostEngine({ roomCode: 'ABC234', game: 'poker', host: HOST, clock: () => now2, graceMs: 2000 });
    lobby.joinOrReconnect(GUEST);
    lobby.disconnectHuman(GUEST.id, now2);
    lobby.tick(now2 + 2001);
    expect(lobby.stateFor(HOST.id).seats[1]).toBeNull();
    const again = lobby.joinOrReconnect(GUEST);
    expect(again.reconnected).toBe(false);
    expect(again.seat).toBe(1);
  });

  it('protège les sièges : l’id public ne permet ni usurpation ni reprise d’un siège connecté', () => {
    const engine = new HostEngine({ roomCode: 'SEC234', game: 'poker', host: HOST, rng: createRng(3), clock: () => 1000 });
    expect(engine.joinOrReconnect(GUEST).ok).toBe(true);
    const hostPublic = engine.stateFor(HOST.id).you!;
    const guestPublic = engine.stateFor(GUEST.id).you!;
    expect(hostPublic).not.toBe(HOST.id);
    expect(guestPublic).not.toBe(GUEST.id);
    // Aucun jeton privé ne fuit dans l'état diffusé.
    const guestView = JSON.stringify(engine.stateFor(GUEST.id));
    expect(guestView).not.toContain(HOST.id);
    expect(guestView).not.toContain(GUEST.id);
    // Reprendre un siège encore connecté est refusé (même avec le bon jeton).
    const dup = engine.joinOrReconnect({ ...GUEST, name: 'Pirate' });
    expect(dup.ok).toBe(false);
    expect(dup.error).toMatch(/déjà connecté/i);
    expect(engine.stateFor(HOST.id).seats.find((s) => s?.name === 'Pirate')).toBeUndefined();
    // L'id public de l'hôte n'ouvre aucun droit : ni lancement, ni siège d'hôte.
    expect(engine.start(hostPublic, { fillBots: false }).ok).toBe(false);
    expect(engine.handleIntent(hostPublic, 'poker:fold').ok).toBe(false);
    // Un inconnu qui connaît l'id public de l'invité ne reprend pas son siège après déconnexion.
    engine.disconnectHuman(GUEST.id, 1000);
    const spoof = engine.joinOrReconnect({ id: guestPublic, name: 'Spoof', avatar: 'fox' });
    expect(spoof.reconnected).toBe(false);
    expect(engine.stateFor(HOST.id).seats.find((s) => s?.name === 'Lucas')?.connected).toBe(false);
    // Le vrai invité, lui, retrouve son siège avec son jeton privé.
    const back = engine.joinOrReconnect(GUEST);
    expect(back.ok).toBe(true);
    expect(back.reconnected).toBe(true);
    expect(engine.stateFor(HOST.id).seats.find((s) => s?.id === guestPublic)?.connected).toBe(true);
  });

  it('joue une manche de blackjack entre deux humains et équilibre les jetons d’entraînement', () => {
    let now = 1000;
    const engine = new HostEngine({ roomCode: 'BJ2345', game: 'blackjack', host: HOST, rng: createRng(31337), clock: () => now });
    engine.joinOrReconnect(GUEST);
    // Sans bots, il faut au moins 2 humains connectés.
    const solo = new HostEngine({ roomCode: 'BJ2346', game: 'blackjack', host: HOST, clock: () => now });
    expect(solo.start(HOST.id, { fillBots: false }).ok).toBe(false);
    expect(solo.start(HOST.id, { fillBots: true }).ok).toBe(true);

    const started = engine.start(HOST.id, { fillBots: false });
    expect(started.ok).toBe(true);
    expect(engine.tablePhase).toBe('betting');

    expect(engine.handleIntent(HOST.id, 'bj:bet', { amount: 5 }).ok).toBe(false);
    expect(engine.handleIntent(HOST.id, 'bj:bet', { amount: 501 }).ok).toBe(false);
    expect(engine.handleIntent(GUEST.id, 'bj:stand').ok).toBe(false);
    expect(engine.handleIntent(HOST.id, 'bj:bet', { amount: 50 }).ok).toBe(true);
    expect(engine.handleIntent(HOST.id, 'bj:bet', { amount: 20 }).ok).toBe(false);
    expect(engine.handleIntent(GUEST.id, 'bj:bet', { amount: 100 }).ok).toBe(true);
    expect(engine.tablePhase).toBe('player');

    const hostId = engine.stateFor(HOST.id).you!;
    const guestId = engine.stateFor(GUEST.id).you!;
    const dealt = engine.stateFor(HOST.id).blackjack!;
    expect(dealt.hands[hostId]!.cards).toHaveLength(2);
    expect(dealt.hands[guestId]!.cards).toHaveLength(2);
    expect(dealt.dealer).toHaveLength(1);
    const stBefore = engine.stateFor(HOST.id);
    expect(stBefore.seats.find((s) => s?.id === hostId)!.stack).toBe(950);
    expect(stBefore.seats.find((s) => s?.id === guestId)!.stack).toBe(900);

    let guard = 0;
    while (engine.tablePhase === 'player' && guard++ < 20) {
      const st = engine.stateFor(HOST.id);
      const actor = st.blackjack!.actor!;
      const hand = st.blackjack!.hands[actor]!;
      now += 10;
      if (actor === hostId) {
        expect(engine.handleIntent(HOST.id, 'bj:stand').ok).toBe(true);
      } else if (hand.cards.length === 2 && handTotalFor(hand.cards) < 12) {
        expect(engine.handleIntent(GUEST.id, 'bj:hit').ok).toBe(true);
      } else {
        expect(engine.handleIntent(GUEST.id, 'bj:stand').ok).toBe(true);
      }
    }
    expect(engine.tablePhase).toBe('dealer');
    now += 2000;
    engine.tick(now);
    expect(engine.tablePhase).toBe('result');
    const result = engine.stateFor(HOST.id).blackjack!;
    expect(result.dealer.length).toBeGreaterThanOrEqual(2);
    for (const id of [hostId, guestId]) {
      expect(['blackjack', 'win', 'push', 'lose']).toContain(result.hands[id]!.outcome);
      expect(result.hands[id]!.done).toBe(true);
    }
    const seats = engine.stateFor(HOST.id).seats;
    const total = seats.reduce((sum, s) => sum + (s?.stack ?? 0), 0);
    const returnedSum = result.hands[hostId]!.returned + result.hands[guestId]!.returned;
    // Les jetons d'entraînement ne sont pas à somme nulle : la banque paie les gains (blackjack 3:2…).
    expect(total).toBe(2000 - 150 + returnedSum);
    expect(total).toBeGreaterThanOrEqual(1850);

    now += BJ_RESULT_MS + 1;
    engine.tick(now);
    expect(engine.tablePhase).toBe('betting');
    expect(engine.stateFor(HOST.id).blackjack!.hands).toEqual({});
    expect(engine.stateFor(HOST.id).seats.reduce((sum, s) => sum + (s?.stack ?? 0), 0)).toBe(total);
  });

  it('complète le blackjack avec des bots quand l’hôte le demande', () => {
    let now = 1000;
    const engine = new HostEngine({ roomCode: 'BJ2345', game: 'blackjack', host: HOST, rng: createRng(5), clock: () => now });
    const res = engine.start(HOST.id, { fillBots: true });
    expect(res.ok).toBe(true);
    expect(res.bots).toBe(5);
    expect(engine.handleIntent(HOST.id, 'bj:bet', { amount: 50 }).ok).toBe(true);
    const bj = engine.stateFor(HOST.id).blackjack!;
    expect(Object.keys(bj.hands)).toHaveLength(6);
    expect(engine.tablePhase).toBe('player');
    let guard = 0;
    while (engine.tablePhase === 'player' && guard++ < 120) {
      now += 1000;
      engine.tick(now);
    }
    expect(['dealer', 'result']).toContain(engine.tablePhase);
    now += 2000;
    engine.tick(now);
    expect(engine.tablePhase).toBe('result');
    const resState = engine.stateFor(HOST.id);
    const total = resState.seats.reduce((sum, s) => sum + (s?.stack ?? 0), 0);
    const hands = Object.values(resState.blackjack!.hands);
    const bets = hands.reduce((sum, h) => sum + h.bet, 0);
    const returned = hands.reduce((sum, h) => sum + h.returned, 0);
    expect(total).toBe(6000 - bets + returned);
  });

  it('accepte un 7e invité comme spectateur et n’accepte que l’hôte pour lancer', () => {
    const engine = new HostEngine({ roomCode: 'ABC234', game: 'poker', host: HOST });
    for (let i = 0; i < 5; i++) {
      expect(engine.joinOrReconnect({ id: `guest-000${i}`, name: `J${i}`, avatar: 'fox' }).ok).toBe(true);
    }
    const full = engine.joinOrReconnect({ id: 'guest-extra', name: 'Extra', avatar: 'fox' });
    // Étape 7 : la table est pleine, l'invité devient spectateur (aucun siège, aucune action).
    expect(full.ok).toBe(true);
    expect(full.spectator).toBe(true);
    expect(full.seat).toBeUndefined();
    expect(engine.stateFor('guest-extra').you).toBeNull();
    expect(engine.stateFor('guest-extra').seats.filter(Boolean)).toHaveLength(6);
    expect(engine.handleIntent('guest-extra', 'poker:call').ok).toBe(false);
    expect(engine.start(GUEST.id, { fillBots: true }).ok).toBe(false);
    expect(engine.start(HOST.id, { fillBots: false }).ok).toBe(true);
    expect(engine.start(HOST.id, { fillBots: false }).ok).toBe(false);
  });

  it('sessions : chat, sortie volontaire de l’invité et départ de l’hôte', async () => {
    let now = 1000;
    const engine = new HostEngine({ roomCode: 'ABC234', game: 'poker', host: HOST, rng: createRng(1), clock: () => now });
    const hostChats: string[] = [];
    const guestChats: string[] = [];
    const hostSession = new HostSession({ engine, onChat: (m) => hostChats.push(m.text) });
    const [ha, gb] = linkPair();
    hostSession.attach(ha);
    const states: TableState[] = [];
    let left = 0;
    let lastReason = '';
    const guestSession = new GuestSession({
      me: GUEST,
      onState: (s) => states.push(s),
      onHostLeft: (r) => {
        left++;
        lastReason = r;
      },
      onChat: (m) => guestChats.push(m.text),
    });
    guestSession.attach(gb);
    await flush();
    expect(states.at(-1)?.seats.filter((s): s is NonNullable<typeof s> => !!s && !s.isBot)).toHaveLength(2);
    const guestPublicId = engine.stateFor(GUEST.id).you!;

    guestSession.sendChat('  Bonne chance !  ');
    hostSession.broadcastChat({ id: 'h1', from: { id: HOST.id, pseudo: HOST.name, avatar: HOST.avatar }, text: 'À toi de miser', kind: 'text', at: 1 });
    await flush();
    // L'hôte reçoit le message de l'invité ; l'invité reçoit celui de l'hôte + l'écho du sien.
    expect(hostChats).toEqual(['Bonne chance !']);
    expect([...guestChats].sort()).toEqual(['Bonne chance !', 'À toi de miser'].sort());
    expect(engine.stateFor(HOST.id).phase).toBe('lobby');

    // L'invité part volontairement : pas d'alerte « hôte parti », siège déconnecté.
    guestSession.leave();
    await flush();
    expect(left).toBe(0);
    expect(engine.stateFor(HOST.id).seats.find((s) => s?.id === guestPublicId)?.connected).toBe(false);
    expect(hostSession.guestCount).toBe(0);

    // Reconnexion du même invité : même siège.
    const [ha2, gb2] = linkPair();
    hostSession.attach(ha2);
    const states2: TableState[] = [];
    const guestSession2 = new GuestSession({
      me: GUEST,
      onState: (s) => states2.push(s),
      onHostLeft: (r) => {
        left++;
        lastReason = r;
      },
    });
    guestSession2.attach(gb2);
    await flush();
    expect(states2.at(-1)?.seats.find((s) => s?.id === guestPublicId)?.connected).toBe(true);
    expect(states2.at(-1)?.seats.filter((s): s is NonNullable<typeof s> => !!s && !s.isBot)).toHaveLength(2);

    // L'hôte part : l'invité est prévenu avec la raison.
    hostSession.closeAll('L’hôte a quitté la table.');
    await flush(8, 25);
    expect(left).toBe(1);
    expect(lastReason).toBe('L’hôte a quitté la table.');
  });

  it('magasin P2P : hôte + invité via code court, lancement, puis départ de l’hôte', async () => {
    setupBrowserGlobals();
    hub.reset();
    const { useOnlineStore } = await import('../onlineStore');
    const store = useOnlineStore.getState();
    store.leaveTable();
    store.init();
    store.setIdentity('Alessio', 'wolf');
    const created = await useOnlineStore.getState().hostGame('poker');
    expect(created.ok).toBe(true);
    await flush();
    const h = useOnlineStore.getState();
    expect(h.mode).toBe('host');
    expect(isValidRoomCode(h.roomCode)).toBe(true);
    expect(h.table?.seats[0]?.name).toBe('Alessio');
    expect(h.p2pStatus).toBe('waiting');

    const guestStates: TableState[] = [];
    let guestLeft = '';
    const guest = new GuestSession({ me: GUEST, onState: (s) => guestStates.push(s), onHostLeft: (r) => (guestLeft = r) });
    const handle = connectPeerGuest(h.roomCode, { onLink: (link) => guest.attach(link), onFatal: () => {} });
    await flush(10);
    expect(guest.connected).toBe(true);
    expect(guestStates.at(-1)?.phase).toBe('lobby');
    expect(useOnlineStore.getState().table?.seats.filter((s): s is NonNullable<typeof s> => !!s && !s.isBot)).toHaveLength(2);
    expect(useOnlineStore.getState().table?.seats[1]?.name).toBe('Lucas');

    // L'hôte lance : la table passe en main, les deux côtés reçoivent l'état.
    useOnlineStore.getState().setFillBots(true);
    const launched = await useOnlineStore.getState().startTable();
    expect(launched.ok).toBe(true);
    // Lot 13 : 2 bots par défaut (réglage mémorisé), donc 4 sièges humains + bots = 4 joueurs.
    expect(launched.bots).toBe(2);
    await flush();
    expect(useOnlineStore.getState().table?.phase).toBe('hand');
    expect(guestStates.at(-1)?.phase).toBe('hand');
    expect(useOnlineStore.getState().table?.training).toBe(true);

    // Chat et action de l'hôte.
    const chatRes = await useOnlineStore.getState().action('poker:fold');
    // Ce n'est peut-être pas son tour : dans tous les cas la connexion répond (pas d'erreur réseau).
    expect(typeof chatRes.ok).toBe('boolean');
    useOnlineStore.getState().sendTableChat({ text: 'Salut la table' });
    await flush();
    expect(useOnlineStore.getState().tableChat.some((m) => m.text === 'Salut la table')).toBe(true);

    // L'hôte quitte la table : l'invité reçoit « hôte parti ».
    useOnlineStore.getState().leaveTable();
    await flush(8, 25);
    expect(guestLeft).toContain('Session fermée');
    expect(useOnlineStore.getState().mode).toBe('idle');
    expect(useOnlineStore.getState().table).toBeNull();
    handle.close();
    guest.leave();
  });
});

function handTotalFor(cards: { r: string }[]): number {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.r === 'A') {
      aces++;
      total += 11;
    } else if (['K', 'Q', 'J', '10'].includes(c.r)) total += 10;
    else total += Number(c.r) || 0;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return total;
}

// ================================================================== INTERFACE & DOCS
describe('Phase 45 — interface publique sans serveur ni compte, solo isolé', () => {
  it('aucun champ d’URL serveur, aucun compte, aucun Socket.IO dans l’interface publique', () => {
    const lobby = src('src/ui/online/OnlineLobby.tsx');
    const table = src('src/ui/online/OnlineTable.tsx');
    const bar = src('src/ui/online/OnlineBar.tsx');
    const store = src('src/net/onlineStore.ts');
    const logic = src('src/net/onlineLogic.ts');
    const vite = src('vite.config.ts');
    for (const [name, code] of Object.entries({ lobby, table, bar, store, logic, vite })) {
      // Aucun import ni URL Socket.IO (les commentaires historiques sont sans effet).
      expect(code, name).not.toMatch(/from\s+['"]socket\.io-client['"]|io\(['"]https?:|socket\.io\/socket\.io/);
      expect(code, name).not.toContain('http://127.0.0.1:8787');
    }
    expect(vite).not.toContain("'/socket.io'");
    expect(vite).not.toContain("'/health'");
    expect(lobby).not.toMatch(/Connect the multiplayer server/i);
    expect(lobby).not.toMatch(/type=["']password["']/i);
    expect(lobby).not.toContain('serverUrl');
    expect(lobby).not.toMatch(/Mot de passe/);
    expect(lobby).not.toMatch(/S’inscrire|Se connecter/);
    expect(logic).not.toContain('normalizeServerUrl');
    expect(logic).not.toContain('serverUrlFromEnv');
    expect(table).not.toContain('rc(profile.balance)');
    expect(table).not.toContain('profile.balance');
    // L'interface montre clairement le repli par code long et les jetons d'entraînement.
    expect(lobby).toMatch(/code d’invitation long/i);
    expect(lobby).toMatch(/discord/i);
    expect(lobby).toMatch(/copie ce code dans discord/i);
    expect(lobby).toMatch(/jetons d’entraînement/i);
    expect(table).toMatch(/jetons d’entraînement/i);
    expect(table).toContain('jt(');
    expect(bar).toMatch(/entraînement/i);
    expect(lobby).toContain('data-testid="p2p-create-poker"');
    expect(lobby).toContain('data-testid="p2p-create-blackjack"');
    expect(lobby).toContain('data-testid="p2p-join-code"');
    // Le menu Pause donne accès au multi (y compris sur mobile) et la barre en jeu n'est plus masquée par la barre de session.
    const pause = src('src/ui/PauseMenu.tsx');
    expect(pause).toMatch(/Multi entre amis/i);
    expect(pause).not.toContain('joueurs en ligne');
    expect(src('src/styles/online.css')).toContain('.app--playing .online-bar');
    expect(src('src/styles/online.css')).toContain('body:has(.online-table) .session-bar');
    // Accès au multi depuis l'accueil (y compris mobile) et repli long réutilisable / état connecté.
    expect(src('src/ui/MainMenu.tsx')).toContain('menu-p45-online');
    expect(src('src/ui/MainMenu.tsx')).toContain("openPanel('online')");
    expect(src('src/ui/online/OnlineLobby.tsx')).toContain('p2p-manual-connected');
    expect(src('src/ui/online/OnlineLobby.tsx')).toContain('Générer un nouveau code long');
    expect(src('src/net/onlineStore.ts')).toContain('waitLinkOpen');
    expect(src('src/net/onlineStore.ts')).toContain('MANUAL_GUEST_TIMEOUT_MS');
    expect(src('src/net/onlineStore.ts')).toContain('échec tardif du code court');
    expect(table).toContain('table.you');
    // Phase 53 : les cartes du poker multi sont rendues en 3D et repartent à
    // chaque main (clés préfixées par le numéro de main, purge au changement).
    const online3d = src('src/three/online/OnlinePokerScene.ts');
    expect(table).toContain('<Poker3DTable');
    expect(online3d).toContain('`h-${holeHandNo}-${seat.id}-${j}`');
    expect(online3d).toContain('`b-${poker.handNo}-${i}`');
    expect(online3d).toContain('this.clearCards();');
  });

  it('le multi est isolé du solo : aucun import du portefeuille, du profil ou de la boutique', () => {
    const files = [
      'src/net/onlineStore.ts',
      'src/net/onlineLogic.ts',
      'src/net/p2p/types.ts',
      'src/net/p2p/protocol.ts',
      'src/net/p2p/transport.ts',
      'src/net/p2p/hostEngine.ts',
      'src/net/p2p/session.ts',
      'src/ui/online/OnlineLobby.tsx',
      'src/ui/online/OnlineTable.tsx',
      'src/ui/online/OnlineBar.tsx',
      'src/ui/online/parts.tsx',
    ];
    for (const file of files) {
      const code = src(file);
      // Le catalogue d'avatars (progression/catalog) est une simple table de constantes visuelles.
      expect(code, file).not.toMatch(/from ['"][^'"]*(economy\/|useWallet|walletStore|profileStore|progression\/(?!catalog)|bonusStore|shopStore|inventory)/);
      expect(code, file).not.toMatch(/useWallet|bank\(\)\.|applyServerBalance|addRC|spendRC|useProfile/);
    }
    const store = src('src/net/onlineStore.ts');
    expect(store).toContain("status: 'solo'");
    expect(src('src/net/p2p/hostEngine.ts')).toContain('training: true');
    expect(src('src/net/p2p/types.ts')).toContain('training: true');
  });

  it('dépendances et dépôt : PeerJS présent, Socket.IO retiré du client, dossier server/ conservé inactif', () => {
    const pkg = JSON.parse(src('package.json')) as { dependencies: Record<string, string>; devDependencies: Record<string, string> };
    expect(pkg.dependencies.peerjs).toBeTruthy();
    expect(pkg.dependencies['socket.io-client']).toBeUndefined();
    expect(pkg.devDependencies['socket.io-client']).toBeUndefined();
    expect(existsSync('server/src/table.js') || existsSync('server/src/index.js') || existsSync('server/package.json')).toBe(true);
    const readme = src('server/README.md');
    expect(readme).toMatch(/inactif|n’est plus|n'est plus|plus utilisé|Phase 45/i);
  });

  it('documente l’architecture, les deux façons de se rejoindre et les limites connues', () => {
    expect(existsSync('docs/PHASE45.md')).toBe(true);
    const doc = src('docs/PHASE45.md');
    for (const needle of [
      'WebRTC', 'PeerJS', 'STUN', 'code d’invitation long', 'offre', 'réponse', 'Discord',
      'jetons d’entraînement', 'navigateur de l’hôte', 'doit rester ouvert', 'pas de partie', 'server/', 'inactif',
    ]) {
      expect(doc.toLowerCase(), needle).toContain(needle.toLowerCase());
    }
  });
});
