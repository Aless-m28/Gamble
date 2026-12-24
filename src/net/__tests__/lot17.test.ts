// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HostEngine } from '../p2p/hostEngine';
import { countSeatedPlayers } from '../onlineLogic';
import { onlineCameraPose } from '../../three/online/pokerTableLayout';
import { createRng } from '../../slots/rng';

function src(path: string): string {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
}

const HOST = { id: 'host-player-17', name: 'Alessio', avatar: 'wolf' };
const GUEST = { id: 'guest-player-17', name: 'Lucas', avatar: 'panda' };

function project(pose: ReturnType<typeof onlineCameraPose>, aspect: number, x: number, y: number, z: number) {
  const cam = new THREE.PerspectiveCamera(pose.fov, aspect, 0.1, 120);
  cam.up.set(pose.up.x, pose.up.y, pose.up.z);
  cam.position.set(pose.position.x, pose.position.y, pose.position.z);
  cam.lookAt(pose.look.x, pose.look.y, pose.look.z);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  const v = new THREE.Vector3(x, y, z).project(cam);
  return { x: v.x, y: v.y };
}

function foldCurrentHand(engine: HostEngine, now: { value: number }) {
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
    const token = seat.id === hostId ? HOST.id : seat.id === guestId ? GUEST.id : null;
    if (!token) break;
    now.value += 10;
    expect(engine.handleIntent(token, 'poker:fold').ok).toBe(true);
  }
  expect(engine.tablePhase).toBe('handover');
}

describe('Lot 17 — compteur, copie, cadrage mobile, cartes montrées et dernières mains', () => {
  it('le compteur de joueurs assis inclut les bots et suit les arrivées et départs', () => {
    let now = 1000;
    const engine = new HostEngine({ roomCode: 'LOT17A', game: 'poker', host: HOST, rng: createRng(21), clock: () => now });
    engine.joinOrReconnect(GUEST);
    expect(engine.start(HOST.id, { fillBots: true, maxBots: 3 }).ok).toBe(true);
    const table = engine.stateFor(HOST.id);
    expect(table.seats.filter(Boolean)).toHaveLength(5);
    expect(table.seats.filter((s) => s && !s.isBot)).toHaveLength(2);
    expect(countSeatedPlayers(table)).toBe(5);
    // En lobby, un invité qui part libère sa place et le compteur redescend.
    let lobbyNow = 1000;
    const lobby = new HostEngine({ roomCode: 'LOT17E', game: 'poker', host: HOST, rng: createRng(22), clock: () => lobbyNow });
    lobby.joinOrReconnect(GUEST);
    expect(countSeatedPlayers(lobby.stateFor(HOST.id))).toBe(2);
    lobby.disconnectHuman(GUEST.id, lobbyNow);
    lobbyNow += 61_000;
    lobby.tick(lobbyNow);
    expect(countSeatedPlayers(lobby.stateFor(HOST.id))).toBe(1);
    expect(countSeatedPlayers({ seats: [null, null] })).toBe(0);
    expect(countSeatedPlayers(null)).toBe(0);

    const tableUi = src('src/ui/online/OnlineTable.tsx');
    const barUi = src('src/ui/online/OnlineBar.tsx');
    expect(tableUi).toContain('countSeatedPlayers(table)');
    expect(tableUi).not.toContain('!s.isBot).length');
    expect(barUi).toContain('countSeatedPlayers(table)');
  });

  it('la copie garde un retour visible au moins 3 s et flotte au-dessus de la table', () => {
    const parts = src('src/ui/online/parts.tsx');
    expect(parts).toContain('3500');
    expect(parts).toContain('online-copy-feedback--floating');
    expect(parts).toContain('clipboard-timeout');
    const tableUi = src('src/ui/online/OnlineTable.tsx');
    expect(tableUi).toMatch(/testId="p2p-copy-fallback-top"\s+floating/);
    const css = src('src/styles/poker3d.css');
    expect(css).toMatch(/\.online-copy-feedback\s*\{[^}]*flex:\s*0 0 auto/);
    expect(css).toMatch(/\.online-copy-feedback--floating\s*\{[^}]*position:\s*fixed/);
    expect(css).toMatch(/\.online-copy-feedback--floating\s*\{[^}]*z-index:\s*80/);
  });

  it('le cadrage portrait agrandit et recentre le tapis ; le paysage mobile montre toute la table', () => {
    const portraitAspect = 378 / 683;
    const landscapeAspect = 832 / 254;
    const pTop = onlineCameraPose('top', portraitAspect, 'poker');
    const lTop = onlineCameraPose('top', landscapeAspect, 'poker');
    // Portrait : la caméra est rapprochée et le centre de visée est décalé vers le nord,
    // ce qui descend le tapis dans la scène et supprime la bande de sol sous la table.
    expect(pTop.position.y - 0.94).toBeLessThan(9.2);
    expect(pTop.look.z).toBeLessThan(-0.5);
    const pNear = project(pTop, portraitAspect, 0, 1.0, 1.52);
    expect(pNear.y).toBeLessThan(-0.4);
    expect(pNear.y).toBeGreaterThan(-0.98);
    // Paysage 844×390 : le bord proche et la tête du croupier restent dans la scène.
    const lNear = project(lTop, landscapeAspect, 0, 1.0, 1.52);
    const lFarRail = project(lTop, landscapeAspect, 0, 1.0, -1.52);
    const lDealer = project(lTop, landscapeAspect, 0, 1.85, -2.12);
    expect(Math.abs(lNear.y)).toBeLessThan(0.98);
    expect(Math.abs(lFarRail.y)).toBeLessThan(0.98);
    expect(Math.abs(lDealer.y)).toBeLessThan(0.98);
    expect(Math.abs(lDealer.x)).toBeLessThan(0.98);
    // La vue au siège reste celle de la table solo.
    expect(onlineCameraPose('seat', portraitAspect, 'poker').position.z).toBeCloseTo(2.75, 5);
  });

  it('« Montrer mes cartes » est optionnel, refuse avant la fin de main et indique les cartes montrées', () => {
    const now = { value: 5000 };
    const engine = new HostEngine({ roomCode: 'LOT17B', game: 'poker', host: HOST, rng: createRng(31), clock: () => now.value });
    engine.joinOrReconnect(GUEST);
    expect(engine.start(HOST.id, { fillBots: false, startingStack: 2000, smallBlind: 10, bigBlind: 20 }).ok).toBe(true);
    expect(engine.handleIntent(HOST.id, 'poker:show').ok).toBe(false); // main encore en cours
    foldCurrentHand(engine, now);
    const hostId = engine.stateFor(HOST.id).you!;
    const guestId = engine.stateFor(GUEST.id).you!;
    const after = engine.stateFor(GUEST.id).poker!;
    const folded = after.seats.find((s) => s.folded && (s.id === hostId || s.id === guestId));
    expect(folded).toBeTruthy();
    expect(folded!.shown).toBe(false);
    // Les cartes du joueur couché restent cachées pour l'autre onglet tant qu'il n'a pas cliqué.
    const viewerBefore = engine.stateFor(GUEST.id).poker!.seats.find((s) => s.id === folded!.id)!;
    if (folded!.id === guestId) {
      expect(viewerBefore.hole.length).toBeGreaterThanOrEqual(0);
    } else {
      expect(viewerBefore.hole).toHaveLength(0);
    }
    const token = folded!.id === hostId ? HOST.id : GUEST.id;
    expect(engine.handleIntent(token, 'poker:show').ok).toBe(true);
    const viewerAfter = engine.stateFor(GUEST.id).poker!.seats.find((s) => s.id === folded!.id)!;
    expect(viewerAfter.hole).toHaveLength(2);
    expect(viewerAfter.shown).toBe(true);
    const mineAfter = engine.stateFor(token).poker!.seats.find((s) => s.id === folded!.id)!;
    expect(mineAfter.shown).toBe(true);

    const ui = src('src/ui/online/Poker3DTable.tsx');
    expect(ui).toContain('data-testid="p2p-poker-show"');
    expect(ui).toContain('Montrer mes cartes');
    expect(ui).toContain('cartes montrées');
  });

  it('la bande « Dernières mains » garde les 3 dernières mains avec tableau, gagnant et pot', () => {
    const now = { value: 9000 };
    const engine = new HostEngine({ roomCode: 'LOT17C', game: 'poker', host: HOST, rng: createRng(41), clock: () => now.value });
    engine.joinOrReconnect(GUEST);
    expect(engine.start(HOST.id, { fillBots: false, startingStack: 2000, smallBlind: 10, bigBlind: 20 }).ok).toBe(true);
    const seen: number[] = [];
    for (let i = 0; i < 4; i++) {
      foldCurrentHand(engine, now);
      const poker = engine.stateFor(HOST.id).poker!;
      seen.push(poker.handNo);
      expect(poker.recentHands.length).toBe(Math.min(3, i + 1));
      const last = poker.recentHands[0]!;
      expect(last.handNo).toBe(poker.handNo);
      expect(last.pot).toBeGreaterThan(0);
      expect(last.winners.length).toBeGreaterThan(0);
      expect(last.winners[0]!.name.length).toBeGreaterThan(0);
      expect(Array.isArray(last.board)).toBe(true);
      expect(poker.recentHands.map((h) => h.handNo)).toEqual([...seen].reverse().slice(0, 3));
      expect(engine.handleIntent(HOST.id, 'table:replay').ok).toBe(true);
    }
    expect(engine.stateFor(HOST.id).poker!.recentHands).toHaveLength(3);
    // Une nouvelle salle (ou quitter la salle) repart avec un historique vide.
    const fresh = new HostEngine({ roomCode: 'LOT17D', game: 'poker', host: HOST, rng: createRng(42), clock: () => now.value });
    expect(fresh.stateFor(HOST.id).poker!.recentHands).toEqual([]);
    const ui = src('src/ui/online/Poker3DTable.tsx');
    expect(ui).toContain('data-testid="p2p-recent-hands"');
    expect(ui).toContain('Dernières mains');
    expect(src('src/styles/poker3d.css')).toContain('.online-recent-hands');
  });
});
