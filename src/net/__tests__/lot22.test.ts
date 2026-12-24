// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HostEngine, POKER_HANDOVER_MS } from '../p2p/hostEngine';
import { GuestSession, HostSession } from '../p2p/session';
import type { DataLink } from '../p2p/transport';
import { sanitizeTableOptions } from '../p2p/tableOptions';
import { buildSessionSummaryText } from '../onlineLogic';
import { createRng } from '../../slots/rng';

function src(path: string): string {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
}

const HOST = { id: 'host-player-22', name: 'Alessio', avatar: 'wolf' };
const GUEST = { id: 'guest-player-22', name: 'Lucas', avatar: 'panda' };

const flush = async (n = 16) => {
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

/** Joue une main en couchant l'hôte et en suivant/suivant les autres humains. */
function finishHand(engine: HostEngine, now: { value: number }, tokens: string[]): void {
  let guard = 0;
  while (engine.tablePhase === 'hand' && guard++ < 220) {
    const state = engine.stateFor(HOST.id);
    const poker = state.poker!;
    if (poker.phase === 'complete') {
      engine.tick(now.value);
      break;
    }
    const actor = poker.actor;
    if (actor === null || actor === undefined) {
      engine.tick(now.value);
      break;
    }
    const seat = poker.seats[actor]!;
    const yous = tokens.filter((t) => engine.stateFor(t).you === seat.id);
    if (yous.length === 0) {
      now.value += 900;
      engine.tick(now.value);
      continue;
    }
    const token = yous[0]!;
    now.value += 15;
    const action = token === HOST.id ? 'poker:fold' : Math.max(0, poker.currentBet - seat.bet) > 0 ? 'poker:call' : 'poker:check';
    if (!engine.handleIntent(token, action).ok) engine.handleIntent(token, 'poker:allin');
  }
}

describe('Lot 22 — reconnexion en cours de partie', () => {
  it('l’hôte accepte un hello pendant une main et renvoie l’état courant', async () => {
    const now = { value: 30_000 };
    const engine = new HostEngine({ roomCode: 'LOT22A', game: 'poker', host: HOST, rng: createRng(22), clock: () => now.value, startingStack: 2000 });
    const hostSession = new HostSession({ engine });
    const states: Array<ReturnType<HostEngine['stateFor']>> = [];
    const notices: string[] = [];
    const guestA = new GuestSession({ me: GUEST, onState: (s) => states.push(s), onHostLeft: () => undefined, onNotice: (t) => notices.push(t) });
    const [hl1, gl1] = pair();
    hostSession.attach(hl1);
    guestA.attach(gl1);
    await flush();
    expect(guestA.connected).toBe(true);

    engine.start(HOST.id, { fillBots: true, maxBots: 2 });
    now.value += 1000;
    engine.tick(now.value);
    const handBefore = engine.stateFor(GUEST.id).poker!.handNo;
    expect(handBefore).toBe(1);
    expect(engine.tablePhase).toBe('hand');
    const guestSeatBefore = engine.stateFor(GUEST.id).you;

    // Coupure brutale : le lien de l'invité tombe sans que l'hôte ait forcément fermé la session.
    const statesBefore = states.length;
    engine.disconnectHuman(GUEST.id, now.value);
    const guest2 = new GuestSession({ me: GUEST, onState: (s) => states.push(s), onHostLeft: () => undefined, onNotice: (t) => notices.push(t) });
    const [hl2, gl2] = pair();
    hostSession.attach(hl2);
    guest2.attach(gl2);
    await flush(24);
    expect(notices).toEqual([]);
    expect(guest2.connected).toBe(true);
    const latest = states.at(-1)!;
    expect(states.length).toBeGreaterThan(statesBefore);
    expect(latest.you).toBe(guestSeatBefore);
    expect(latest.poker!.handNo).toBe(handBefore);
    expect(latest.seats.filter(Boolean)).toHaveLength(4);
    expect(latest.seats.some((s) => s?.id === guestSeatBefore && s.connected)).toBe(true);
  });

  it('le transport invité n’utilise plus le canal JSON limité à 16 Ko et réémet le hello', () => {
    const transport = src('src/net/p2p/transport.ts');
    expect(transport).not.toContain("serialization: 'json'");
    expect(transport).toContain('sérialisation binaire');
    const session = src('src/net/p2p/session.ts');
    expect(session).toContain('helloRetryTimer');
    expect(session).toContain('on le réémet');
  });

  it('les nouveaux messages de reconnexion et le rattrapage sont en français dans la table', () => {
    const table = src('src/ui/online/OnlineTable.tsx');
    expect(table).toContain('Rattrapage en cours');
    expect(table).toContain('p2p-catchup-banner');
    expect(table).toContain('Code d’invitation long');
    expect(table).toContain('Se reconnecter');
    expect(table).toContain('usePolish((s) => s.lang)');
  });
});

describe('Lot 22 — changement de siège en partie libre et réglages', () => {
  it('le changement de siège fonctionne aussi en cash game entre deux mains', () => {
    const now = { value: 40_000 };
    const engine = new HostEngine({ roomCode: 'LOT22B', game: 'poker', host: HOST, rng: createRng(23), clock: () => now.value, startingStack: 2000, tournament: false });
    engine.joinOrReconnect(GUEST);
    engine.start(HOST.id, { fillBots: true, maxBots: 3 });
    now.value += 1000;
    engine.tick(now.value);
    finishHand(engine, now, [HOST.id, GUEST.id]);
    expect(engine.tablePhase).toBe('handover');
    const before = engine.stateFor(GUEST.id);
    const oldIndex = before.seats.findIndex((s) => s?.id === before.you);
    const free = before.seats.findIndex((s) => s === null);
    expect(free).toBeGreaterThanOrEqual(0);
    const res = engine.handleIntent(GUEST.id, 'table:changeSeat', { seat: free });
    expect(res.ok).toBe(true);
    expect(engine.stateFor(GUEST.id).pendingSeat).toBe(free);
    now.value += POKER_HANDOVER_MS + 500;
    engine.tick(now.value);
    const after = engine.stateFor(GUEST.id);
    const newIndex = after.seats.findIndex((s) => s?.id === after.you);
    expect(newIndex).toBe(free);
    expect(newIndex).not.toBe(oldIndex);
  });

  it('volume des sons, dernière action et application à la main suivante', () => {
    const now = { value: 50_000 };
    const engine = new HostEngine({ roomCode: 'LOT22C', game: 'poker', host: HOST, rng: createRng(24), clock: () => now.value, startingStack: 2000, soundVolume: 40 });
    engine.joinOrReconnect(GUEST);
    engine.start(HOST.id, { fillBots: true, maxBots: 1 });
    now.value += 1000;
    engine.tick(now.value);
    finishHand(engine, now, [HOST.id, GUEST.id]);
    const updated = engine.handleIntent(HOST.id, 'table:updateSettings', { soundVolume: 15, emotesEnabled: false });
    expect(updated.ok).toBe(true);
    expect(engine.stateFor(HOST.id).soundVolume).toBe(40);
    now.value += POKER_HANDOVER_MS + 500;
    engine.tick(now.value);
    const after = engine.stateFor(HOST.id);
    expect(after.soundVolume).toBe(15);
    expect(after.emotesEnabled).toBe(false);
    expect(after.poker!.lastAction === null || typeof after.poker!.lastAction === 'object').toBe(true);
    const opts = sanitizeTableOptions({ soundVolume: 250 });
    expect(opts.soundVolume).toBe(100);
  });
});

describe('Lot 22 — résumé de session copiable', () => {
  it('construit un résumé propre avec classement, mains, pot, main et jetons', () => {
    const text = buildSessionSummaryText({
      code: 'ABC234',
      tableName: 'Table du soir',
      tournament: { standings: [{ place: 1, name: 'Alessio', stack: 3200 }, { place: 2, name: 'Lucas', stack: 0, isBot: false }] },
      sessionSummary: { handsPlayed: 6, biggestPot: 1200, bestHand: 'Couleur', finalChips: 0 },
    });
    expect(text).toContain('Table du soir');
    expect(text).toContain('🥇 Alessio');
    expect(text).toContain('Mains jouées : 6');
    expect(text).toContain('Plus gros pot gagné : 1\u202f200 JT');
    expect(text).toContain('Meilleure main : Couleur');
    expect(text).toContain('Jetons finaux : 0 JT');
  });
});

describe('Lot 22 — spectateur après élimination en tournoi', () => {
  it('un éliminé garde son siège grisé, reste spectateur et peut se reconnecter', () => {
    const now = { value: 60_000 };
    const engine = new HostEngine({
      roomCode: 'LOT22D',
      game: 'poker',
      host: HOST,
      rng: createRng(25),
      clock: () => now.value,
      startingStack: 100,
      smallBlind: 25,
      bigBlind: 50,
      tournament: true,
      tournamentSpeed: 'long',
    });
    engine.joinOrReconnect(GUEST);
    engine.start(HOST.id, { fillBots: false });
    now.value += 1000;
    engine.tick(now.value);
    // Duel hôte / invité : tapis à chaque tour, un des deux saute à la première main.
    let busted: string | null = null;
    let guard = 0;
    while (guard++ < 120 && !busted) {
      const state = engine.stateFor(HOST.id);
      const poker = state.poker!;
      if (engine.tablePhase === 'hand' && poker.phase !== 'complete') {
        const actor = poker.actor;
        if (actor !== null && actor !== undefined) {
          const seat = poker.seats[actor]!;
          const token = seat.id === state.you ? HOST.id : GUEST.id;
          if (!engine.handleIntent(token, 'poker:allin').ok) engine.handleIntent(token, 'poker:call');
        }
        now.value += 20;
        engine.tick(now.value);
        continue;
      }
      for (const token of [GUEST.id, HOST.id]) {
        const st = engine.stateFor(token);
        const seat = st.seats.find((s) => s?.id === st.you);
        if (seat && (seat.stack ?? 0) <= 0) {
          busted = token;
          expect(st.eliminated).toBe(true);
          expect(seat.eliminated).toBe(true);
          const seatId = seat.id;
          // Déconnexion prolongée : le siège grisé ne disparaît pas, il reste spectateur.
          engine.disconnectHuman(token, now.value);
          now.value += 200_000;
          engine.tick(now.value);
          const still = engine.stateFor(token);
          expect(still.seats.some((s) => s?.id === seatId)).toBe(true);
          expect(still.seats.find((s) => s?.id === seatId)?.stack).toBe(0);
          const back = engine.joinOrReconnect(token === HOST.id ? HOST : GUEST);
          expect(back.ok).toBe(true);
          expect(engine.stateFor(token).eliminated).toBe(true);
          expect(engine.stateFor(token).seats.find((s) => s?.id === seatId)?.stack).toBe(0);
          break;
        }
      }
      if (engine.tablePhase === 'handover') {
        now.value += POKER_HANDOVER_MS + 500;
        engine.tick(now.value);
      } else {
        now.value += 1000;
        engine.tick(now.value);
      }
    }
    expect(busted).not.toBeNull();
  });
});
