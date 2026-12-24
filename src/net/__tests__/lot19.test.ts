// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HostEngine } from '../p2p/hostEngine';
import {
  DEFAULT_TABLE_OPTIONS,
  TOURNAMENT_SPEED_MS,
  sanitizeTableName,
  sanitizeTableOptions,
  tournamentIntervalMs,
  tournamentSpeedLabel,
} from '../p2p/tableOptions';
import { createRng } from '../../slots/rng';

function src(path: string): string {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
}

const HOST = { id: 'host-player-19', name: 'Alessio', avatar: 'wolf' };
const GUEST = { id: 'guest-player-19', name: 'Lucas', avatar: 'panda' };

function seatToken(seatId: string, hostId: string, guestId: string): string | null {
  return seatId === hostId ? HOST.id : seatId === guestId ? GUEST.id : null;
}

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

describe('Lot 19 — affichage HUD et puce tournoi', () => {
  it('le HUD passe sur deux lignes et la puce tournoi affiche structure, niveau et blindes en entier', () => {
    const ui = src('src/ui/online/Poker3DTable.tsx');
    expect(ui).toContain('p3d__hud-row p3d__hud-row--top');
    expect(ui).toContain('p3d__hud-row p3d__hud-row--info');
    expect(ui).toContain('T · ${tournamentSpeedLabel');
    expect(ui).toContain('${tourney.smallBlind}/${tourney.bigBlind}');
    expect(ui).not.toContain('Tournoi · Niv.');
    const css = src('src/styles/poker3d.css');
    expect(css).toMatch(/\.p3d__hud\s*\{[^}]*flex-direction:\s*column/);
    expect(css).toMatch(/\.p3d__hud\s+\.p3d__tourney\s*\{[^}]*overflow:\s*visible/);
    expect(css).toMatch(/\.p3d__hud\s+\.p3d__tourney\s*\{[^}]*text-overflow:\s*clip/);
    // En 844×390 la puce reste visible (plus de display:none).
    // La règle ajoutée en fin de feuille réaffiche la puce en paysage mobile.
    expect(css).toMatch(/@media \(max-width: 900px\) and \(max-height: 520px\)\s*\{\s*\.p3d__tourney\s*\{\s*display:\s*inline-block/);
    expect(tournamentSpeedLabel('turbo')).toBe('Turbo');
    expect(tournamentSpeedLabel('normal')).toBe('Normale');
    expect(tournamentSpeedLabel('long')).toBe('Longue');
  });
});

describe('Lot 19 — nom de table et structures de blindes', () => {
  it('nettoie le nom de table et garde des valeurs par défaut stables', () => {
    expect(DEFAULT_TABLE_OPTIONS.tableName).toBe('');
    expect(DEFAULT_TABLE_OPTIONS.tournamentSpeed).toBe('normal');
    expect(sanitizeTableName('  <b>Salle du vendredi</b>  ')).toBe('bSalle du vendredi/b');
    expect(sanitizeTableName('x'.repeat(80))).toHaveLength(28);
    expect(sanitizeTableName(42)).toBe('');
    const opt = sanitizeTableOptions({ tableName: '  Les As  ', tournamentSpeed: 'turbo' });
    expect(opt.tableName).toBe('Les As');
    expect(opt.tournamentSpeed).toBe('turbo');
    expect(sanitizeTableOptions({ tournamentSpeed: 'impossible' }).tournamentSpeed).toBe('normal');
    expect(tournamentIntervalMs('turbo')).toBe(30_000);
    expect(tournamentIntervalMs('normal')).toBe(60_000);
    expect(tournamentIntervalMs('long')).toBe(120_000);
    expect(TOURNAMENT_SPEED_MS.turbo).toBe(30_000);
    const lobby = src('src/ui/online/OnlineLobby.tsx');
    expect(lobby).toContain('data-testid="p2p-opt-name"');
    expect(lobby).toContain('data-testid={`p2p-opt-speed-${speed}`}');
    expect(lobby).toContain('data-testid="p2p-table-name-lobby"');
    expect(src('src/ui/online/OnlineTable.tsx')).toContain('data-testid="p2p-table-name"');
  });

  it('le nom est diffusé dans l’état et la structure change l’intervalle du tournoi', () => {
    const now = { value: 10_000 };
    const turbo = new HostEngine({
      roomCode: 'LOT19T',
      game: 'poker',
      host: HOST,
      rng: createRng(71),
      clock: () => now.value,
      tournament: true,
      tournamentSpeed: 'turbo',
      tableName: '  Salle turbo  ',
      startingStack: 1000,
    });
    turbo.joinOrReconnect(GUEST);
    expect(turbo.start(HOST.id, { fillBots: false, tournament: true, tournamentSpeed: 'turbo', tableName: 'Salle turbo' }).ok).toBe(true);
    let table = turbo.stateFor(HOST.id);
    expect(table.tableName).toBe('Salle turbo');
    expect(turbo.stateFor(GUEST.id).tableName).toBe('Salle turbo');
    expect(table.tournament?.speed).toBe('turbo');
    expect(table.tournament?.intervalMs).toBe(30_000);
    now.value += 30_000 - 10;
    expect(table.tournament?.level).toBe(0);
    now.value += 20;
    turbo.tick(now.value);
    table = turbo.stateFor(HOST.id);
    expect(table.tournament?.level).toBe(1);
    expect(table.tournament?.bigBlind).toBe(40);
    expect(table.tournament?.intervalMs).toBe(30_000);

    const now2 = { value: 10_000 };
    const long = new HostEngine({
      roomCode: 'LOT19L',
      game: 'poker',
      host: HOST,
      rng: createRng(72),
      clock: () => now2.value,
      tournament: true,
      tournamentSpeed: 'long',
      startingStack: 1000,
    });
    long.joinOrReconnect(GUEST);
    long.start(HOST.id, { fillBots: false, tournament: true, tournamentSpeed: 'long' });
    now2.value += 60_000 + 10;
    long.tick(now2.value);
    expect(long.stateFor(HOST.id).tournament?.level).toBe(0);
    expect(long.stateFor(HOST.id).tournament?.intervalMs).toBe(120_000);
    now2.value += 60_000;
    expect(long.tick(now2.value)).toBe(true);
    expect(long.stateFor(HOST.id).tournament?.level).toBe(1);
  });
});

describe('Lot 19 — Sit out / Je reviens', () => {
  it('passe le tour du joueur sans quitter la table, sans blinde, avec away, et il revient', () => {
    const now = { value: 30_000 };
    const engine = new HostEngine({
      roomCode: 'LOT19S',
      game: 'poker',
      host: HOST,
      rng: createRng(73),
      clock: () => now.value,
      startingStack: 1000,
    });
    engine.joinOrReconnect(GUEST);
    expect(engine.start(HOST.id, { fillBots: true, maxBots: 1, startingStack: 1000, smallBlind: 10, bigBlind: 20 }).ok).toBe(true);
    const hostPublic = engine.stateFor(HOST.id).you!;
    const before = engine.stateFor(HOST.id).seats.find((s) => s?.id === hostPublic)!.stack!;
    expect(engine.handleIntent(HOST.id, 'poker:sitout').ok).toBe(true);
    let table = engine.stateFor(HOST.id);
    expect(table.seats.find((s) => s?.id === hostPublic)?.sitOut).toBe(true);
    expect(table.poker?.seats.find((s) => s.id === hostPublic)?.sitOut).toBe(true);
    // La main en cours se termine (coucher auto si nécessaire), puis la suivante
    // se joue sans le joueur en pause : aucune blinde ne lui est prise.
    let guard = 0;
    while (engine.tablePhase !== 'handover' && guard++ < 120) {
      const st = engine.stateFor(HOST.id).poker!;
      const actor = st.actor;
      if (actor === null || actor === undefined) break;
      const seat = st.seats[actor]!;
      now.value += 10;
      if (seat.id === hostPublic) {
        engine.tick(now.value + 500);
        continue;
      }
      const guestId = engine.stateFor(GUEST.id).you!;
      const token = seatToken(seat.id, hostPublic, guestId);
      if (!token) {
        now.value += 500;
        engine.tick(now.value);
        continue;
      }
      const toCall = Math.max(0, st.currentBet - seat.bet);
      if (!engine.handleIntent(token, toCall > 0 ? 'poker:call' : 'poker:check').ok) break;
    }
    table = engine.stateFor(HOST.id);
    expect(engine.tablePhase).toBe('handover');
    const afterFirst = table.seats.find((s) => s?.id === hostPublic)!.stack!;
    expect(afterFirst).toBeLessThanOrEqual(before);
    now.value += 30_000;
    expect(engine.tick(now.value)).toBe(true);
    table = engine.stateFor(HOST.id);
    expect(table.poker?.seats.some((s) => s.id === hostPublic)).toBe(false);
    expect(table.seats.find((s) => s?.id === hostPublic)?.sitOut).toBe(true);
    expect(table.poker?.pot).toBeGreaterThan(0);
    // Tant qu'il n'est pas revenu, sa cave ne bouge plus (aucune blinde).
    const stackWhileAway = table.seats.find((s) => s?.id === hostPublic)!.stack!;
    playCheckDown(engine, now);
    expect(engine.stateFor(HOST.id).seats.find((s) => s?.id === hostPublic)!.stack).toBe(stackWhileAway);
    // Retour : « Je reviens » réintègre le siège à la main suivante.
    expect(engine.handleIntent(HOST.id, 'poker:return').ok).toBe(true);
    table = engine.stateFor(HOST.id);
    expect(table.seats.find((s) => s?.id === hostPublic)?.sitOut).toBe(false);
    // Il revient en cours de main : il est réintégré à la main suivante.
    let finishGuard = 0;
    while (engine.tablePhase === 'hand' && finishGuard++ < 200) {
      now.value += 5000;
      engine.tick(now.value);
    }
    if (engine.tablePhase === 'handover') {
      now.value += 30_000;
      engine.tick(now.value);
    }
    expect(engine.stateFor(HOST.id).poker?.seats.some((s) => s.id === hostPublic)).toBe(true);
    const ui = src('src/ui/online/Poker3DTable.tsx');
    expect(ui).toContain('data-testid="p2p-poker-sitout"');
    expect(ui).toContain('data-testid="p2p-poker-return"');
    expect(ui).toContain('p3d__seat-away');
    expect(ui).toContain('data-testid={`p2p-seat-away-${seat.seat}`}');
    expect(src('src/styles/poker3d.css')).toContain('.p3d__seat-away');
    expect(src('src/ui/online/OnlineTable.tsx')).toContain('p2p-seat-away-tag');
  });
});

describe('Lot 19 — replay, stats en direct et hôte parti', () => {
  it('enregistre la dernière main coup par coup (distribution, mises, abattage) sans les cartes cachées', () => {
    const now = { value: 40_000 };
    const engine = new HostEngine({
      roomCode: 'LOT19R',
      game: 'poker',
      host: HOST,
      rng: createRng(74),
      clock: () => now.value,
      startingStack: 1000,
    });
    engine.joinOrReconnect(GUEST);
    expect(engine.start(HOST.id, { fillBots: false, startingStack: 1000, smallBlind: 10, bigBlind: 20 }).ok).toBe(true);
    playCheckDown(engine, now);
    expect(engine.tablePhase).toBe('handover');
    const table = engine.stateFor(GUEST.id);
    const replay = table.replay!;
    expect(replay).toBeTruthy();
    expect(replay.handNo).toBe(1);
    expect(replay.frames.length).toBeGreaterThan(2);
    expect(replay.frames[0]!.street).toBe('deal');
    expect(replay.frames[0]!.board).toHaveLength(0);
    // Avant l'abattage, les cartes fermées des adversaires ne sont pas exposées.
    const preShow = replay.frames.find((f) => f.street === 'preflop')!;
    expect(preShow).toBeTruthy();
    expect(preShow.seats.every((s) => s.hole.length === 0)).toBe(true);
    expect(replay.frames.some((f) => f.street === 'flop' || f.street === 'turn' || f.street === 'river')).toBe(true);
    expect(replay.frames.some((f) => f.street === 'result')).toBe(true);
    const last = replay.frames[replay.frames.length - 1]!;
    expect(last.street).toBe('result');
    expect(last.seats.filter((s) => !s.folded).every((s) => s.hole.length === 2)).toBe(true);
    const ui = src('src/ui/online/Poker3DTable.tsx');
    expect(ui).toContain('data-testid="p2p-poker-watch-replay"');
    expect(ui).toContain('data-testid="p2p-replay-bar"');
    expect(ui).toContain('data-testid="p2p-replay-prev"');
    expect(ui).toContain('data-testid="p2p-replay-toggle"');
    expect(ui).toContain('data-testid="p2p-replay-next"');
    expect(ui).toContain('data-testid="p2p-replay-exit"');
    expect(ui).toContain('const viewPoker: PokerState = useMemo');
    expect(src('src/styles/poker3d.css')).toContain('.p3d__replay-bar');
  });

  it('le panneau de stats en direct donne mains gagnées, plus gros pot, meilleure main et jetons', () => {
    const now = { value: 50_000 };
    const engine = new HostEngine({
      roomCode: 'LOT19ST',
      game: 'poker',
      host: HOST,
      rng: createRng(75),
      clock: () => now.value,
      startingStack: 1000,
    });
    engine.joinOrReconnect(GUEST);
    expect(engine.start(HOST.id, { fillBots: false, startingStack: 1000, smallBlind: 10, bigBlind: 20 }).ok).toBe(true);
    playCheckDown(engine, now);
    const host = engine.stateFor(HOST.id);
    const guest = engine.stateFor(GUEST.id);
    const hostScore = host.sessionSummary!;
    const guestScore = guest.sessionSummary!;
    expect(hostScore.handsWon + guestScore.handsWon).toBeGreaterThanOrEqual(1);
    expect(hostScore.handsPlayed).toBe(1);
    expect(hostScore.bestHand.length).toBeGreaterThan(0);
    // Hors overlay de sortie, un bouton ouvre les stats pendant la partie.
    const ui = src('src/ui/online/OnlineTable.tsx');
    expect(ui).toContain('data-testid="p2p-session-stats-open"');
    expect(ui).toContain('data-testid="p2p-session-stats"');
    expect(ui).toContain('data-testid="p2p-session-stats-close"');
    expect(ui).toContain('data-testid="p2p-summary-won"');
  });

  it('si l’hôte recharge ou ferme sa page, les invités sont prévenus et peuvent recréer une table', () => {
    const store = src('src/net/onlineStore.ts');
    expect(store).toContain("addEventListener('pagehide'");
    expect(store).toContain("addEventListener('beforeunload'");
    expect(store).toContain("hostSession.closeAll('L’hôte a quitté la table.')");
    const table = src('src/ui/online/OnlineTable.tsx');
    expect(table).toContain('data-testid="p2p-host-left-recreate"');
    expect(table).toContain('Créer une nouvelle table');
    expect(table).toContain('window.location.origin');
    expect(src('src/ui/online/OnlineLobby.tsx')).toContain('data-testid="p2p-host-left-recreate-lobby"');
    // Le lien recrée une table neuve : il pointe vers la racine sans ?join=CODE.
    const recreate = table.match(/data-testid="p2p-host-left-recreate"[\s\S]*?href=([^\n]+)/)?.[1] ?? '';
    expect(recreate).toContain('window.location.pathname');
    expect(recreate).not.toContain('join');
  });
});
