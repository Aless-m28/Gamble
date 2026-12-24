import { describe, expect, it } from 'vitest';
import { HostEngine } from '../p2p/hostEngine';
import { GuestSession, HostSession } from '../p2p/session';
import type { DataLink } from '../p2p/transport';
import { blindTags, joinShareLink } from '../onlineLogic';
import { DEFAULT_AVATAR } from '../p2p/protocol';

const HOST = { id: 'host-1', name: 'Alessio', avatar: DEFAULT_AVATAR };
const GUEST = { id: 'guest-1', name: 'Lucas', avatar: 'fox' };
const GUEST2 = { id: 'guest-2', name: 'Maya', avatar: 'wolf' };
const flush = async (n = 8) => {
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
    const p = this.peer;
    if (p && p.open) {
      p.open = false;
      p.onClose?.();
    }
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

describe('étape 5 — table entre amis : places libres, partage, refus clair', () => {
  it('démarre avec des places libres quand l’hôte limite les bots', () => {
    const engine = new HostEngine({ roomCode: 'ETAPE5', game: 'poker', host: HOST });
    expect(engine.joinOrReconnect(GUEST).ok).toBe(true);
    expect(engine.connectedHumans()).toBe(2);
    expect(engine.tablePhase).toBe('lobby');
    const res = engine.start(HOST.id, { fillBots: true, maxBots: 2 });
    expect(res.ok).toBe(true);
    expect(res.bots).toBe(2);
    const seats = engine.stateFor(HOST.id).seats.filter(Boolean);
    expect(seats).toHaveLength(4);
    // Deux places restent libres pour les amis qui arrivent en cours de partie.
    expect(engine.joinOrReconnect(GUEST2).ok).toBe(true);
    expect(engine.stateFor(HOST.id).seats.some((s) => s?.name === 'Maya')).toBe(true);
  });

  it('remplit toute la table sans plafond (comportement historique conservé)', () => {
    const engine = new HostEngine({ roomCode: 'ETAPE6', game: 'blackjack', host: HOST });
    engine.joinOrReconnect(GUEST);
    const res = engine.start(HOST.id, { fillBots: true });
    expect(res.ok).toBe(true);
    expect(res.bots).toBe(4);
    expect(engine.stateFor(HOST.id).seats.filter(Boolean)).toHaveLength(6);
  });

  it('accepte un spectateur quand la salle est pleine (étape 7)', () => {
    const engine = new HostEngine({ roomCode: 'ETAPE7', game: 'poker', host: HOST });
    for (let i = 0; i < 5; i++) engine.joinOrReconnect({ id: `guest-00${i}`, name: `J${i}`, avatar: 'fox' });
    const full = engine.joinOrReconnect({ id: 'guest-extra', name: 'Extra', avatar: 'fox' });
    expect(full.ok).toBe(true);
    expect(full.spectator).toBe(true);
    expect(full.seat).toBeUndefined();
    const state = engine.stateFor('guest-extra');
    expect(state.you).toBeNull();
    expect(state.seats.filter(Boolean)).toHaveLength(6);
  });

  it('transmet l’état de la table au spectateur quand la salle est pleine', async () => {
    const engine = new HostEngine({ roomCode: 'ETAPE8', game: 'poker', host: HOST });
    for (let i = 0; i < 5; i++) engine.joinOrReconnect({ id: `guest-10${i}`, name: `J${i}`, avatar: 'fox' });
    const hostSession = new HostSession({ engine });
    let failed = '';
    let notice = '';
    const states: Array<ReturnType<HostEngine['stateFor']>> = [];
    const guestSession = new GuestSession({
      me: GUEST,
      onState: (s) => { states.push(s); },
      onHostLeft: () => undefined,
      onConnectFailed: (e) => { failed = e; },
      onNotice: (t) => { notice = t; },
    });
    const [hostLink, guestLink] = pair();
    hostSession.attach(hostLink);
    guestSession.attach(guestLink);
    await flush();
    await new Promise((r) => setTimeout(r, 160));
    expect(notice).toBe('');
    expect(failed).toBe('');
    expect(guestSession.connected).toBe(true);
    const lastState = states.at(-1);
    expect(lastState?.you).toBeNull();
    expect(lastState?.seats.filter(Boolean)).toHaveLength(6);
  });

  it('tague les blindes BTN / SB / BB selon le bouton et le heads-up', () => {
    expect(blindTags(2, 0)).toEqual(['BTN', 'BB']);
    expect(blindTags(2, 1)).toEqual(['BB', 'BTN']);
    expect(blindTags(3, 0)).toEqual(['BTN', 'SB', 'BB']);
    expect(blindTags(4, 3)).toEqual(['SB', 'BB', null, 'BTN']);
    expect(blindTags(6, -1)).toEqual(['SB', 'BB', null, null, null, 'BTN']);
    expect(blindTags(0, 0)).toEqual([]);
  });

  it('construit un lien de partage qui préremplit le code', () => {
    expect(joinShareLink('https://exemple.fr', '/Gamble/', 'ab12cd')).toBe('https://exemple.fr/Gamble/?join=AB12CD');
    expect(joinShareLink('https://exemple.fr', '/Gamble/', '  ')).toBe('https://exemple.fr/Gamble/');
  });
});
