// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HostEngine } from '../p2p/hostEngine';
import { GuestSession } from '../p2p/session';
import { DEFAULT_TABLE_OPTIONS, sanitizeTableOptions, tournamentBlinds, TOURNAMENT_LEVEL_MS } from '../p2p/tableOptions';
import { onlineCameraPose } from '../../three/online/pokerTableLayout';
import { createRng } from '../../slots/rng';

function src(path: string): string {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
}

const HOST = { id: 'host-player-18', name: 'Alessio', avatar: 'wolf' };
const GUEST = { id: 'guest-player-18', name: 'Lucas', avatar: 'panda' };

function seatToken(seatId: string, hostId: string, guestId: string): string | null {
  return seatId === hostId ? HOST.id : seatId === guestId ? GUEST.id : null;
}

/** Joue une main en check/call jusqu'à l'abattage (les deux humains poursuivent). */
function playCheckDown(engine: HostEngine, now: { value: number }): void {
  const hostId = engine.stateFor(HOST.id).you!;
  const guestId = engine.stateFor(GUEST.id).you!;
  let guard = 0;
  while (engine.tablePhase === 'hand' && guard++ < 160) {
    const st = engine.stateFor(HOST.id).poker!;
    if (st.phase === 'complete') {
      engine.tick(now.value);
      break;
    }
    const actor = st.actor;
    if (actor === null || actor === undefined) break;
    const seat = st.seats[actor]!;
    const token = seatToken(seat.id, hostId, guestId);
    if (!token) break;
    now.value += 10;
    const toCall = Math.max(0, st.currentBet - seat.bet);
    const act = toCall > 0 ? 'poker:call' : 'poker:check';
    if (!engine.handleIntent(token, act).ok) {
      if (!engine.handleIntent(token, 'poker:allin').ok) break;
    }
  }
}

/** Joue une main en faisant se coucher le premier joueur qui doit parler. */
function foldCurrentHand(engine: HostEngine, now: { value: number }): void {
  const hostId = engine.stateFor(HOST.id).you!;
  const guestId = engine.stateFor(GUEST.id).you!;
  let guard = 0;
  while (engine.tablePhase === 'hand' && guard++ < 80) {
    const st = engine.stateFor(HOST.id).poker!;
    if (st.phase === 'complete') {
      engine.tick(now.value);
      break;
    }
    const actor = st.actor;
    if (actor === null || actor === undefined) break;
    const seat = st.seats[actor]!;
    const token = seatToken(seat.id, hostId, guestId);
    if (!token) break;
    now.value += 10;
    if (!engine.handleIntent(token, 'poker:fold').ok) break;
  }
}

describe('Lot 18 — correctifs table entre amis', () => {
  it('la pastille du bandeau affiche le compte réel dès la manche, des deux côtés', () => {
    const bar = src('src/ui/online/OnlineBar.tsx');
    expect(bar).toContain('showCount');
    expect(bar).toContain("table.phase !== 'lobby'");
    expect(bar).toContain('waiting = active && !showCount');
    expect(bar).toContain('countSeatedPlayers(table)');
  });

  it('le panneau de copie s’ancre sous le bouton, a une croix et se ferme seul', () => {
    const parts = src('src/ui/online/parts.tsx');
    expect(parts).toContain('export function copyAnchor');
    expect(parts).toContain('copyAnchor(el)');
    expect(src('src/ui/online/OnlineLobby.tsx')).toContain('copyAnchor(e.currentTarget)');
    expect(parts).toContain('online-copy-feedback__close');
    expect(parts).toContain('8000');
    expect(parts).toContain("e.key === 'Escape'");
    expect(parts).toContain("addEventListener('pointerdown'");
    const table = src('src/ui/online/OnlineTable.tsx');
    expect(table).toContain('copyAnchor(el)');
    expect(table).toContain('onClose={copyFeedback.dismiss}');
    const css = src('src/styles/poker3d.css');
    expect(css).toContain('.online-copy-feedback--anchored');
    expect(css).toMatch(/\.online-copy-feedback--anchored\s*\{[^}]*width:\s*min\(380px/);
  });

  it('en 844×390 la caméra élargit la table sans rogner le bord proche ni le croupier', () => {
    const aspect = 832 / 233;
    const pose = onlineCameraPose('top', aspect, 'poker');
    expect(pose.stretchX).toBeGreaterThan(1.3);
    const cam = new THREE.PerspectiveCamera(pose.fov, aspect / (pose.stretchX ?? 1), 0.1, 120);
    cam.up.set(pose.up.x, pose.up.y, pose.up.z);
    cam.position.set(pose.position.x, pose.position.y, pose.position.z);
    cam.lookAt(pose.look.x, pose.look.y, pose.look.z);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    const proj = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).project(cam);
    const railRight = proj(2.16, 1.0, 0);
    const near = proj(0, 1.0, 1.52);
    const dealer = proj(0, 1.85, -2.12);
    // La table occupe plus de 60 % de la largeur (rail à ±0,6 en NDC).
    expect(railRight.x).toBeGreaterThan(0.6);
    expect(Math.abs(near.y)).toBeLessThan(0.98);
    expect(Math.abs(dealer.y)).toBeLessThan(0.98);
  });

  it('la bande Dernières mains tient sur une seule ligne avec défilement horizontal', () => {
    const css = src('src/styles/poker3d.css');
    expect(css).toMatch(/\.online-recent-hands__list\s*\{[^}]*flex-direction:\s*row/);
    expect(css).toMatch(/\.online-recent-hands__list\s*\{[^}]*overflow-x:\s*auto/);
    expect(css).toMatch(/\.online-recent-hands\s*\{[^}]*height:\s*34px/);
    expect(css).not.toMatch(/\.online-recent-hands\s*\{[^}]*flex-direction:\s*column/);
  });
});

describe('Lot 18 — tournoi, cosmétiques, messages et résumé', () => {
  it('le tournoi fait monter les blindes, élimine les joueurs à 0 jeton et affiche le podium', () => {
    const now = { value: 5000 };
    const engine = new HostEngine({
      roomCode: 'LOT18T',
      game: 'poker',
      host: HOST,
      rng: createRng(51),
      clock: () => now.value,
      tournament: true,
      startingStack: 200,
      smallBlind: 10,
      bigBlind: 20,
    });
    engine.joinOrReconnect(GUEST);
    expect(engine.start(HOST.id, { fillBots: false, startingStack: 200, smallBlind: 10, bigBlind: 20, tournament: true }).ok).toBe(true);
    let table = engine.stateFor(HOST.id);
    expect(table.tournament?.enabled).toBe(true);
    expect(table.tournament?.level).toBe(0);
    expect(table.tournament?.bigBlind).toBe(20);
    expect(table.poker?.currentBet).toBe(20);
    // Les blindes doublent après une minute de tournoi.
    now.value += TOURNAMENT_LEVEL_MS + 10;
    expect(engine.tick(now.value)).toBe(true);
    table = engine.stateFor(HOST.id);
    expect(table.tournament?.level).toBe(1);
    expect(table.tournament?.bigBlind).toBe(40);
    expect(table.tournament?.smallBlind).toBe(20);
    expect(table.tournament?.nextLevelAt).toBeGreaterThan(now.value);
    expect(tournamentBlinds(10, 20, 2)).toEqual({ smallBlind: 40, bigBlind: 80 });

    // Les joueurs perdent des jetons main après main ; à 0 jeton ils sont éliminés.
    let guard = 0;
    while (engine.tablePhase !== 'finished' && guard++ < 80) {
      if (engine.tablePhase === 'handover') {
        expect(engine.handleIntent(HOST.id, 'table:replay').ok).toBe(true);
        continue;
      }
      foldCurrentHand(engine, now);
      now.value += 65_000;
    }
    expect(engine.tablePhase).toBe('finished');
    table = engine.stateFor(HOST.id);
    expect(table.tournament?.finished).toBe(true);
    expect(table.tournament?.standings).toHaveLength(2);
    expect(table.tournament?.podium).toHaveLength(2);
    expect(table.tournament?.podium[0]!.place).toBe(1);
    expect(table.tournament?.podium[0]!.stack).toBeGreaterThan(0);
    expect(table.tournament?.podium[1]!.place).toBe(2);
    expect(table.tournament?.podium[1]!.stack).toBe(0);
    expect(engine.handleIntent(GUEST.id, 'table:replay').ok).toBe(true);
    const restarted = engine.stateFor(HOST.id);
    expect(restarted.phase).toBe('hand');
    expect(restarted.tournament?.finished).toBe(false);
    expect(restarted.seats.filter(Boolean).every((s) => (s?.stack ?? 0) === 200)).toBe(true);

    const ui = src('src/ui/online/OnlineTable.tsx');
    expect(ui).toContain("'p2p-tournament-end'");
    expect(ui).toContain('data-testid="p2p-tournament-podium"');
    expect(ui).toContain('data-testid="p2p-tournament-replay"');
    expect(src('src/ui/online/Poker3DTable.tsx')).toContain('data-testid="p2p-tournament-info"');
    expect(src('src/ui/online/OnlineLobby.tsx')).toContain('data-testid="p2p-opt-tournament"');
  });

  it('les cosmétiques de table (dos de cartes et tapis) sont validés, diffusés et rendus en 3D', () => {
    const bad = sanitizeTableOptions({ cardBack: 'inconnu', felt: 'inconnu' });
    expect(bad.cardBack).toBe(DEFAULT_TABLE_OPTIONS.cardBack);
    expect(bad.felt).toBe(DEFAULT_TABLE_OPTIONS.felt);
    const good = sanitizeTableOptions({ cardBack: 'cb-dragon', felt: 'felt-bordeaux', tournament: true });
    expect(good.cardBack).toBe('cb-dragon');
    expect(good.felt).toBe('felt-bordeaux');
    expect(good.tournament).toBe(true);
    const engine = new HostEngine({
      roomCode: 'LOT18C',
      game: 'poker',
      host: HOST,
      rng: createRng(52),
      cardBack: 'cb-neon',
      felt: 'felt-nuit',
    });
    engine.joinOrReconnect(GUEST);
    expect(engine.start(HOST.id, { fillBots: false, cardBack: 'cb-dragon', felt: 'felt-bordeaux' }).ok).toBe(true);
    const hostView = engine.stateFor(HOST.id);
    const guestView = engine.stateFor(GUEST.id);
    expect(hostView.cosmetics).toEqual({ cardBack: 'cb-dragon', felt: 'felt-bordeaux' });
    expect(guestView.cosmetics).toEqual({ cardBack: 'cb-dragon', felt: 'felt-bordeaux' });
    const scene = src('src/three/online/OnlinePokerScene.ts');
    expect(scene).toContain('opts.cardBack');
    expect(src('src/three/online/pokerSceneStage.ts')).toContain('h.feltColor');
    const lobby = src('src/ui/online/OnlineLobby.tsx');
    expect(lobby).toContain('p2p-opt-cardback-');
    expect(lobby).toContain('p2p-opt-felt-');
    expect(lobby).toContain('shop39Item');
  });

  it('les messages rapides et émotes partent avec leur type jusqu’à l’hôte', () => {
    const sent: string[] = [];
    const link = {
      open: true,
      send: (raw: string) => {
        sent.push(raw);
      },
      close: () => {},
      onMessage: undefined as ((raw: string) => void) | undefined,
      onClose: undefined as (() => void) | undefined,
      onOpen: undefined as (() => void) | undefined,
    };
    const guest = new GuestSession({ me: GUEST, onState: () => {}, onHostLeft: () => {} });
    guest.attach(link as never);
    guest.sendChat('Bien joué !', 'text');
    guest.sendChat('🔥', 'emote');
    const msgs = sent.map((r) => JSON.parse(r) as { t?: string; kind?: string; text?: string });
    expect(msgs.some((m) => m.t === 'guest-chat' && m.kind === 'text' && m.text === 'Bien joué !')).toBe(true);
    expect(msgs.some((m) => m.t === 'guest-chat' && m.kind === 'emote' && m.text === '🔥')).toBe(true);
    const session = src('src/net/p2p/session.ts');
    expect(session).toContain("kind: msg.kind === 'emote' ? 'emote' : 'text'");
    const store = src('src/net/onlineStore.ts');
    expect(store).toContain("guestSession.sendChat(text, payload.emote ? 'emote' : 'text')");
    const parts = src('src/ui/online/parts.tsx');
    const quicks = parts.match(/export const QUICK_MESSAGES = \[(.*?)\];/)?.[1] ?? '';
    expect(quicks.split(',').length).toBeGreaterThanOrEqual(6);
    const emotes = parts.match(/export const EMOTES = \[(.*?)\];/)?.[1] ?? '';
    expect(emotes.split(',').length).toBeGreaterThanOrEqual(4);
    expect(parts).toContain('p2p-quick-');
    expect(parts).toContain('p2p-emote-');
    const ui = src('src/ui/online/Poker3DTable.tsx');
    expect(ui).toContain('p3d__seat-bubble');
    expect(ui).toContain('data-testid={`p2p-seat-bubble-${seat.seat}`}');
    expect(src('src/styles/poker3d.css')).toContain('.p3d__seat-bubble');
  });

  it('le résumé de session donne mains jouées, plus gros pot, meilleure main et jetons finaux', () => {
    const now = { value: 20_000 };
    const engine = new HostEngine({
      roomCode: 'LOT18S',
      game: 'poker',
      host: HOST,
      rng: createRng(53),
      clock: () => now.value,
      startingStack: 2000,
    });
    engine.joinOrReconnect(GUEST);
    expect(engine.start(HOST.id, { fillBots: false, startingStack: 2000, smallBlind: 10, bigBlind: 20 }).ok).toBe(true);
    playCheckDown(engine, now);
    expect(engine.tablePhase).toBe('handover');
    const host = engine.stateFor(HOST.id);
    const guest = engine.stateFor(GUEST.id);
    expect(host.sessionSummary?.handsPlayed).toBe(1);
    expect(guest.sessionSummary?.handsPlayed).toBe(1);
    expect(host.sessionSummary?.finalChips).toBe(host.seats.find((s) => s?.id === host.you)!.stack);
    // À l'abattage, au moins un joueur a gagné le pot et les deux ont une meilleure main évaluée.
    expect((host.sessionSummary?.biggestPot ?? 0) + (guest.sessionSummary?.biggestPot ?? 0)).toBeGreaterThan(0);
    expect(host.sessionSummary?.bestHand.length).toBeGreaterThan(0);
    expect(guest.sessionSummary?.bestHand.length).toBeGreaterThan(0);
    const ui = src('src/ui/online/OnlineTable.tsx');
    expect(ui).toContain('data-testid="p2p-leave-overlay"');
    expect(ui).toContain('data-testid="p2p-summary-hands"');
    expect(ui).toContain('data-testid="p2p-summary-pot"');
    expect(ui).toContain('data-testid="p2p-summary-hand"');
    expect(ui).toContain('data-testid="p2p-summary-chips"');
    expect(ui).toContain('data-testid="p2p-tournament-replay"');
  });
});
