// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HostEngine, ROULETTE_SPIN_MS, ROULETTE_RESULT_MS } from '../p2p/hostEngine';
import { isTableState } from '../p2p/protocol';
import { DEFAULT_TABLE_OPTIONS, sanitizeTableOptions } from '../p2p/tableOptions';
import { evaluateRoulette, rouletteBetNumbers } from '../../games/roulette';
import { createRng } from '../../slots/rng';

function src(path: string): string {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
}

const HOST = { id: 'host-player-25', name: 'Alessio', avatar: 'wolf' };
const GUEST = { id: 'guest-player-25', name: 'Lucas', avatar: 'panda' };
const WATCH = { id: 'watcher-player-25', name: 'Zoé', avatar: 'fox' };

function setup(opts: { timer?: number; announce?: boolean; seed?: number } = {}) {
  const clock = { now: 1_000_000 };
  const engine = new HostEngine({
    roomCode: 'RLT25A',
    game: 'roulette',
    host: HOST,
    rng: createRng(opts.seed ?? 25),
    clock: () => clock.now,
    startingStack: 1000,
    rouletteTimer: opts.timer ?? 30,
    announceBets: opts.announce ?? false,
  });
  engine.joinOrReconnect(GUEST);
  return { engine, clock };
}

describe('Lot 25 — roulette entre amis : moteur, mises, bille et gains', () => {
  it('la roulette est un jeu de table valide et les options sont mémorisées', () => {
    expect(isTableState({ game: 'roulette', seats: [], phase: 'lobby', code: 'ABC234' })).toBe(true);
    expect(DEFAULT_TABLE_OPTIONS.rouletteTimer).toBe(30);
    expect(DEFAULT_TABLE_OPTIONS.announceBets).toBe(false);
    expect(sanitizeTableOptions({ rouletteTimer: 15, announceBets: true }).rouletteTimer).toBe(15);
    expect(sanitizeTableOptions({ rouletteTimer: 15, announceBets: true }).announceBets).toBe(true);
    expect(sanitizeTableOptions({ rouletteTimer: 45 }).rouletteTimer).toBe(30);
  });

  it('lance un tour de mise réglable 15/30/60 s et tire un numéro entre 0 et 36', () => {
    for (const timer of [15, 30, 60] as const) {
      const { engine, clock } = setup({ timer });
      const started = engine.start(HOST.id, { fillBots: false, rouletteTimer: timer });
      expect(started.ok).toBe(true);
      const st = engine.stateFor(HOST.id);
      expect(st.game).toBe('roulette');
      expect(st.roulette?.phase).toBe('betting');
      expect(st.roulette?.countdownSec).toBe(timer);
      expect(st.deadline).toBe(clock.now + timer * 1000);
      expect(st.roulette?.roundNo).toBe(1);
      // Fin du compte à rebours : la bille tourne, le numéro est tiré.
      clock.now += timer * 1000;
      expect(engine.tick(clock.now)).toBe(true);
      const spin = engine.stateFor(GUEST.id).roulette!;
      expect(spin.phase).toBe('spinning');
      expect(Number.isInteger(spin.result)).toBe(true);
      expect(spin.result).toBeGreaterThanOrEqual(0);
      expect(spin.result).toBeLessThanOrEqual(36);
      expect(engine.stateFor(GUEST.id).deadline).toBe(clock.now + ROULETTE_SPIN_MS);
      // Fin du lancer : résultat publié et historique mis à jour pour tous.
      clock.now += ROULETTE_SPIN_MS;
      expect(engine.tick(clock.now)).toBe(true);
      const res = engine.stateFor(GUEST.id).roulette!;
      expect(res.phase).toBe('result');
      expect(res.lastResult?.result).toBe(spin.result);
      expect(res.history).toHaveLength(1);
      expect(res.history[0]!.roundNo).toBe(1);
      expect(res.history[0]!.result).toBe(spin.result);
      // Relance automatique du tour de mise suivant après l'affichage du résultat.
      clock.now += ROULETTE_RESULT_MS;
      expect(engine.tick(clock.now)).toBe(true);
      const next = engine.stateFor(HOST.id).roulette!;
      expect(next.phase).toBe('betting');
      expect(next.roundNo).toBe(2);
      expect(next.bets).toEqual({});
      expect(next.result).toBeNull();
      expect(next.history).toHaveLength(1);
    }
  });

  it('synchronise les mises de chaque joueur et débite ses jetons d’entraînement', () => {
    const { engine, clock } = setup();
    engine.start(HOST.id, { fillBots: false });
    expect(engine.handleIntent(HOST.id, 'roulette:bet', { type: 'straight', numbers: [7], amount: 10 }).ok).toBe(true);
    expect(engine.handleIntent(GUEST.id, 'roulette:bet', { type: 'dozen', numbers: rouletteBetNumbers('dozen', 2), amount: 25 }).ok).toBe(true);
    const hostId = engine.hostId;
    const guestId = engine.stateFor(GUEST.id).you!;
    // Tout le monde (hôte, invité, spectateur) voit les mises des deux joueurs et les totaux.
    const r = engine.stateFor(GUEST.id).roulette!;
    expect(r.bets[hostId]).toHaveLength(1);
    expect(r.bets[hostId]![0]).toMatchObject({ type: 'straight', numbers: [7], amount: 10 });
    expect(r.bets[guestId]![0]).toMatchObject({ type: 'dozen', amount: 25 });
    expect(r.totals[hostId]).toBe(10);
    expect(r.totals[guestId]).toBe(25);
    expect(r.totalByPlayer.map((p) => p.total).sort((a, b) => a - b)).toEqual([10, 25]);
    expect(r.totalByPlayer.find((p) => p.id === guestId)?.name).toBe('Lucas');
    expect(engine.stateFor(HOST.id).seats.find((s) => s?.id === hostId)?.stack).toBe(990);
    expect(engine.stateFor(GUEST.id).seats.find((s) => s?.id === guestId)?.stack).toBe(975);
    expect(engine.stateFor(WATCH.id).roulette!.totals[hostId]).toBe(10);
    // Annuler rend la dernière mise, effacer rend tout le tapis.
    expect(engine.handleIntent(GUEST.id, 'roulette:undo').ok).toBe(true);
    expect(engine.stateFor(GUEST.id).roulette!.totals[guestId]).toBeUndefined();
    expect(engine.stateFor(GUEST.id).seats.find((s) => s?.id === guestId)?.stack).toBe(1000);
    // Mise invalide, montant absurde ou jetons insuffisants refusés.
    expect(engine.handleIntent(GUEST.id, 'roulette:bet', { type: 'straight', numbers: [37], amount: 10 }).ok).toBe(false);
    expect(engine.handleIntent(GUEST.id, 'roulette:bet', { type: 'straight', numbers: [5], amount: 0 }).ok).toBe(false);
    expect(engine.handleIntent(GUEST.id, 'roulette:bet', { type: 'red', numbers: rouletteBetNumbers('red'), amount: 5000 }).ok).toBe(false);
    // Mises fermées dès que la bille tourne.
    clock.now += 30_000;
    engine.tick(clock.now);
    expect(engine.handleIntent(GUEST.id, 'roulette:bet', { type: 'red', numbers: rouletteBetNumbers('red'), amount: 10 }).ok).toBe(false);
  });

  it('paie les gains selon les règles européennes (37 cases, 0 inclus), crédite les jetons et garde l’historique', () => {
    const { engine, clock } = setup({ seed: 7 });
    engine.start(HOST.id, { fillBots: false });
    const hostId = engine.hostId;
    // Plein sur les 37 numéros à 1 JT : un seul gagne (35:1 + mise rendue = 36), net −1.
    for (let n = 0; n <= 36; n++) {
      expect(engine.handleIntent(HOST.id, 'roulette:bet', { type: 'straight', numbers: [n], amount: 1 }).ok).toBe(true);
    }
    // Chances simples à 10 JT chacune : rouge, noir, pair, impair.
    for (const type of ['red', 'black', 'even', 'odd'] as const) {
      expect(engine.handleIntent(HOST.id, 'roulette:bet', { type, numbers: rouletteBetNumbers(type), amount: 10 }).ok).toBe(true);
    }
    expect(engine.stateFor(HOST.id).roulette!.totals[hostId]).toBe(77);
    expect(engine.stateFor(HOST.id).seats.find((s) => s?.id === hostId)?.stack).toBe(1000 - 77);

    clock.now += 30_000;
    engine.tick(clock.now);
    const result = engine.stateFor(HOST.id).roulette!.result!;
    clock.now += ROULETTE_SPIN_MS;
    engine.tick(clock.now);

    const after = engine.stateFor(HOST.id);
    const r = after.roulette!;
    const returned = r.lastResult!.returned[hostId]!;
    // Plein : 36 rendus (le numéro sorti est couvert par le plein).
    // Chances simples : si 0 sort, tout perd (règle de la perte simple) ; sinon une couleur (20) + une parité (20) = 40.
    const expectedSimple = result === 0 ? 0 : 40;
    expect(returned).toBe(36 + expectedSimple);
    expect(after.seats.find((s) => s?.id === hostId)?.stack).toBe(1000 - 77 + returned);
    expect(r.lastResult!.result).toBe(result);
    expect(r.lastResult!.lines[hostId]).toHaveLength(41);
    const wonLine = r.lastResult!.lines[hostId]!.find((l) => l.type === 'straight' && l.won)!;
    expect(wonLine.multiplier).toBe(35);
    expect(wonLine.returned).toBe(36);
    // Historique : résultat et gains nets par joueur.
    const entry = r.history[0]!;
    expect(entry.result).toBe(result);
    expect(entry.players[0]).toMatchObject({ id: hostId, name: 'Alessio', bet: 77, returned, net: returned - 77 });
    // L'invité sans mise voit le même historique.
    expect(engine.stateFor(GUEST.id).roulette!.history).toEqual(r.history);
  });

  it('le zéro fait perdre les chances simples et les douzaines/colonnes', () => {
    // Numéro 0 forcé en cherchant une graine dont le premier tirage vaut 0.
    let seed = 0;
    let engine: HostEngine | null = null;
    let clock = { now: 0 };
    for (let s = 1; s < 5000; s++) {
      const t = { now: 1_000_000 };
      const e = new HostEngine({ roomCode: 'ZERO25', game: 'roulette', host: HOST, rng: createRng(s), clock: () => t.now, startingStack: 1000, rouletteTimer: 15 });
      e.joinOrReconnect(GUEST);
      e.start(HOST.id, { fillBots: false, rouletteTimer: 15 });
      t.now += 15_000;
      e.tick(t.now);
      if (e.stateFor(HOST.id).roulette?.result === 0) {
        seed = s;
        engine = e;
        clock = t;
        break;
      }
    }
    expect(engine).not.toBeNull();
    expect(seed).toBeGreaterThan(0);
    const e = engine!;
    // Nouvelle manche : miser rouge, douzaine 1 et colonne 1.
    clock.now += ROULETTE_SPIN_MS;
    e.tick(clock.now);
    clock.now += ROULETTE_RESULT_MS;
    e.tick(clock.now);
    // On replace des mises sur une manche où le tirage n'est pas 0 : on vérifie la règle directement.
    void seed;
    const res = evaluateRoulette(
      [
        { key: 'red', type: 'red', numbers: rouletteBetNumbers('red'), amount: 10, label: 'Rouge' },
        { key: 'dozen:1', type: 'dozen', numbers: rouletteBetNumbers('dozen', 1), amount: 10, label: '1re douzaine' },
        { key: 'column:1', type: 'column', numbers: rouletteBetNumbers('column', 1), amount: 10, label: 'Colonne 1' },
      ],
      0,
    );
    expect(res.totalReturned).toBe(0);
    expect(res.net).toBe(-30);
    const winRed = evaluateRoulette([{ key: 'red', type: 'red', numbers: rouletteBetNumbers('red'), amount: 10, label: 'Rouge' }], 1);
    expect(winRed.totalReturned).toBe(20);
  });

  it('le spectateur ?watch=CODE voit la bille, les mises et l’historique sans siège ni jeton', () => {
    const { engine, clock } = setup();
    engine.start(HOST.id, { fillBots: false });
    const watch = engine.joinOrReconnect(WATCH, true);
    expect(watch.ok).toBe(true);
    expect(watch.spectator).toBe(true);
    engine.handleIntent(HOST.id, 'roulette:bet', { type: 'straight', numbers: [17], amount: 20 });
    const st = engine.stateFor(WATCH.id);
    expect(st.watching).toBe(true);
    expect(st.you).toBeNull();
    expect(st.spectatorCount).toBe(1);
    expect(st.roulette?.totals[engine.hostId]).toBe(20);
    expect(st.roulette?.bets[engine.hostId]?.[0]?.numbers).toEqual([17]);
    clock.now += 30_000;
    engine.tick(clock.now);
    expect(engine.stateFor(WATCH.id).roulette?.phase).toBe('spinning');
    expect(engine.stateFor(WATCH.id).roulette?.result).not.toBeNull();
    clock.now += ROULETTE_SPIN_MS;
    engine.tick(clock.now);
    expect(engine.stateFor(WATCH.id).roulette?.history).toHaveLength(1);
    // Un spectateur ne peut ni miser ni lancer la bille.
    expect(engine.handleIntent(WATCH.id, 'roulette:bet', { type: 'red', numbers: rouletteBetNumbers('red'), amount: 10 }).ok).toBe(false);
    expect(engine.handleIntent(WATCH.id, 'roulette:spin').ok).toBe(false);
    // Le chat reste ouvert aux spectateurs.
    expect(engine.player(WATCH.id)?.name).toBe('Zoé');
  });

  it('options : le croupier annonce les mises, Rejouer relance, chaque tour de mise se suit', () => {
    const { engine, clock } = setup({ announce: true });
    engine.start(HOST.id, { fillBots: false, announceBets: true, rouletteTimer: 15 });
    expect(engine.stateFor(GUEST.id).roulette?.announceBets).toBe(true);
    expect(engine.stateFor(GUEST.id).roulette?.countdownSec).toBe(15);
    engine.handleIntent(HOST.id, 'roulette:bet', { type: 'red', numbers: rouletteBetNumbers('red'), amount: 10 });
    // L'hôte (croupier) peut lancer la bille avant la fin du compte à rebours.
    expect(engine.handleIntent(GUEST.id, 'roulette:spin').ok).toBe(false);
    expect(engine.handleIntent(HOST.id, 'roulette:spin').ok).toBe(true);
    expect(engine.stateFor(HOST.id).roulette?.phase).toBe('spinning');
    clock.now += ROULETTE_SPIN_MS;
    engine.tick(clock.now);
    expect(engine.stateFor(HOST.id).roulette?.phase).toBe('result');
    // Réglage de l'hôte appliqué au tour suivant.
    expect(engine.handleIntent(HOST.id, 'table:updateSettings', { rouletteTimer: 60, announceBets: false }).ok).toBe(true);
    // « Rejouer » relance immédiatement un tour de mise avec les nouveaux réglages.
    expect(engine.handleIntent(HOST.id, 'table:replay').ok).toBe(true);
    const next = engine.stateFor(GUEST.id);
    expect(next.roulette?.phase).toBe('betting');
    expect(next.roulette?.roundNo).toBe(2);
    expect(next.roulette?.countdownSec).toBe(60);
    expect(next.roulette?.announceBets).toBe(false);
    expect(next.deadline).toBe(clock.now + 60_000);
  });

  it('les bots complètent la table et misent seuls leurs jetons d’entraînement', () => {
    const { engine, clock } = setup();
    const started = engine.start(HOST.id, { fillBots: true, maxBots: 2 });
    expect(started.ok).toBe(true);
    expect(started.bots).toBe(2);
    const st = engine.stateFor(HOST.id);
    const bots = st.seats.filter((s) => s?.isBot);
    expect(bots).toHaveLength(2);
    // Au moins un bot a posé une mise d'entraînement sur le tapis.
    const botTotals = st.roulette!.totalByPlayer.filter((p) => bots.some((b) => b?.id === p.id));
    expect(botTotals.length).toBeGreaterThan(0);
    expect(botTotals[0]!.total).toBeGreaterThan(0);
    // La manche se déroule et se règle sans erreur.
    clock.now += 30_000;
    engine.tick(clock.now);
    clock.now += ROULETTE_SPIN_MS;
    expect(engine.tick(clock.now)).toBe(true);
    const res = engine.stateFor(HOST.id).roulette!;
    expect(res.phase).toBe('result');
    expect(res.history[0]!.players.length).toBe(botTotals.length);
  });
});

describe('Lot 25 — roulette entre amis : salon et interface bilingues', () => {
  it('le salon propose Roulette comme troisième jeu avec ses options', () => {
    const lobby = src('src/ui/online/OnlineLobby.tsx');
    expect(lobby).toContain('data-testid="p2p-create-roulette"');
    expect(lobby).toContain("L(lang, 'Roulette', 'Roulette')");
    expect(lobby).toContain('TABLE_ROULETTE_TIMERS');
    expect(lobby).toContain('p2p-opt-roulette-timer-');
    expect(lobby).toContain('data-testid="p2p-opt-announce"');
    expect(lobby).toContain("L(lang, 'Le croupier annonce les mises', 'Dealer calls the bets')");
    expect(lobby).toContain("L(lang, 'Temps de mise', 'Betting time')");
    expect(lobby).toContain('usePolish((s) => s.lang)');
  });

  it('la table de roulette affiche la bille, les mises avec pseudo, les totaux, l’historique et Rejouer', () => {
    const ui = src('src/ui/online/Roulette3DTable.tsx');
    for (const id of ['p2p-rl-3d', 'p2p-rl-replay', 'p2p-rl-history', 'p2p-rl-announce', 'p2p-rl-totals', 'p2p-rl-bet-panel', 'p2p-rl-result-number', 'p2p-rl-timer']) {
      expect(ui).toContain(id);
    }
    expect(ui).toContain('usePolish((s) => s.lang)');
    expect(ui).toContain("L(lang, 'Rejouer', 'Replay')");
    expect(ui).toContain("L(lang, 'Le croupier annonce les mises', 'The dealer calls the bets')");
    expect(ui).toContain('startTableAmbience(\'roulette\')');
    expect(ui).toContain("send('table:replay')");
    // La table en ligne branche la scène roulette et le résumé de session.
    const table = src('src/ui/online/OnlineTable.tsx');
    expect(table).toContain("import Roulette3DTable from './Roulette3DTable'");
    expect(table).toContain('Roulette entre amis');
    expect(table).toContain('Roulette with friends');
    expect(table).toContain('p2p-table-settings-roulette-timer');
    expect(table).toContain('Le croupier annonce les mises');
  });

  it('la table 3D de roulette existe et utilise le tapis et la roue européens', () => {
    const scene = src('src/three/online/OnlineRouletteScene.ts');
    expect(scene).toContain('createRouletteMatTexture');
    expect(scene).toContain('createRouletteWheelTexture');
    expect(scene).toContain('ROULETTE_WHEEL_ORDER');
    expect(scene).toContain("signText = 'ROYALE ROULETTE'");
    expect(scene).toContain('spin(resultNumber: number');
    expect(scene).toContain('PLAYER_CHIP_COLORS');
    // La feuille de style du lot est importée et couvre les trois tailles.
    const main = src('src/main.tsx');
    expect(main).toContain("import './styles/lot25.css'");
    const css = src('src/styles/lot25.css');
    expect(css).toContain('.online-table--roulette');
    expect(css).toContain('max-height: 520px');
  });
});
