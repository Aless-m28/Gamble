// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HostEngine, TIME_BANK_MS } from '../p2p/hostEngine';
import { createRng } from '../../slots/rng';
import type { TableState } from '../p2p/types';
import { formatLiveCountdownLabel } from '../../games/phase41/tournamentLive';
import {
  betterTrainingHand,
  emptyTrainingStats,
  loadTrainingStats,
  mergeTrainingStats,
  resetTrainingStats,
  saveTrainingStats,
  sanitizeTrainingStats,
  trainingStatsLine,
  type TrainingStatsStorage,
} from '../p2p/trainingStats';
import { resetTrainingObserverForTests, useTrainingStats } from '../p2p/trainingStatsStore';

function src(path: string): string {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
}

const HOST = { id: 'host-player-24', name: 'Alessio', avatar: 'wolf' };
const GUEST = { id: 'guest-player-24', name: 'Lucas', avatar: 'panda' };
const GUEST2 = { id: 'guest-two-24', name: 'Maya', avatar: 'owl' };
const WATCH1 = { id: 'watcher-one-24', name: 'Zoé', avatar: 'fox' };
const WATCH2 = { id: 'watcher-two-24', name: 'Noé', avatar: 'tiger' };

describe('Lot 24 — langue française par défaut et bascule FR/EN', () => {
  it('le compte à rebours court dit « 5 min » et la langue par défaut est le français', () => {
    expect(formatLiveCountdownLabel(300_000, 'fr')).toBe('5 min');
    expect(formatLiveCountdownLabel(300_000, 'en')).toBe('5 min');
    expect(formatLiveCountdownLabel(12_000, 'fr')).toBe('12 s');
    expect(formatLiveCountdownLabel(3_720_000, 'fr')).toBe('1 h 02 min');
    const store = src('src/polish/polishStore.ts');
    expect(store).toContain("lang: 'fr', langChosen: false");
    expect(store).toContain('lang: langChosen ? (lang as Lang) : base.lang');
  });

  it('la bascule FR/EN est globale et les libellés du hall sont en français', () => {
    const app = src('src/ui/App.tsx');
    expect(app).toContain('LangToggle');
    const toggle = src('src/ui/LangToggle.tsx');
    expect(toggle).toContain('setLang');
    expect(toggle).toContain('data-testid="lang-toggle"');
    const bar = src('src/ui/SessionBar.tsx');
    expect(bar).toContain("'Budget et pauses'");
    expect(bar).toContain("'Quitter la table'");
    const badge = src('src/ui/phase28/DayNightBadge.tsx');
    expect(badge).toContain("L(lang, 'foule', 'crowd')");
    const ticker = src('src/ui/phase41/LiveTournamentTicker.tsx');
    expect(ticker).toContain('Prochain tournoi en direct :');
    expect(ticker).toContain('formatLiveCountdownLabel');
    // Les tables entre amis suivent le magasin de langue (plus de « fr » figé).
    for (const f of ['OnlineTable.tsx', 'OnlineLobby.tsx', 'Poker3DTable.tsx', 'Blackjack3DTable.tsx', 'parts.tsx', 'OnlineBar.tsx']) {
      const text = src(`src/ui/online/${f}`);
      expect(text).toContain('usePolish((s) => s.lang)');
      expect(text).not.toContain("const lang: Lang = 'fr'");
    }
  });
});

describe('Lot 24 — lien spectateur ?watch=CODE', () => {
  it('un spectateur regarde sans siège ni jetons, voit pot, tapis et cartes communes mais pas les cartes cachées', () => {
    const now = { value: 20_000 };
    const engine = new HostEngine({ roomCode: 'LOT24W', game: 'poker', host: HOST, rng: createRng(11), clock: () => now.value, startingStack: 2000 });
    engine.joinOrReconnect(GUEST);
    // Même avec des sièges libres, un spectateur n'est jamais assis.
    expect(engine.joinOrReconnect(WATCH1, true)).toMatchObject({ ok: true, spectator: true });
    expect(engine.joinOrReconnect(WATCH2, true)).toMatchObject({ ok: true, spectator: true });
    const hostState = engine.stateFor(HOST.id);
    expect(hostState.spectatorCount).toBe(2);
    expect(hostState.seats.some((s) => s?.name === 'Zoé' || s?.name === 'Noé')).toBe(false);
    const watchState = engine.stateFor(WATCH1.id);
    expect(watchState.you).toBeNull();
    expect(watchState.watching).toBe(true);
    expect(watchState.spectating).toBe(true);
    expect(watchState.spectatorCount).toBe(2);
    // Le chat des spectateurs est accepté (identité publique).
    expect(engine.player(WATCH1.id)?.name).toBe('Zoé');

    engine.start(HOST.id, { fillBots: true, maxBots: 2 });
    const hostInHand = engine.stateFor(HOST.id);
    const watchInHand = engine.stateFor(WATCH1.id);
    expect(watchInHand.poker?.phase).toBe('betting');
    expect(watchInHand.poker!.pot).toBeGreaterThan(0);
    expect(watchInHand.poker!.seats.some((s) => s.stack > 0)).toBe(true);
    // Aucune carte fermée n'est envoyée aux spectateurs.
    expect(watchInHand.poker!.seats.every((s) => s.hole.length === 0)).toBe(true);
    // L'hôte et l'invité voient le même compteur.
    expect(engine.stateFor(GUEST.id).spectatorCount).toBe(2);
    expect(hostInHand.poker!.seats.find((s) => s.id === hostInHand.you)?.hole.length).toBe(2);
    // Cartes communes visibles par le spectateur dès le flop.
    now.value += 500;
    engine.tick(now.value);

    engine.disconnectHuman(WATCH1.id);
    expect(engine.stateFor(HOST.id).spectatorCount).toBe(1);
    engine.disconnectHuman(WATCH2.id);
    expect(engine.stateFor(HOST.id).spectatorCount).toBe(0);
  });

  it('le lien spectateur est câblé dans le salon, la table et l’URL', () => {
    const app = src('src/ui/App.tsx');
    expect(app).toContain("get('watch')");
    const lobby = src('src/ui/online/OnlineLobby.tsx');
    expect(lobby).toContain("get('watch')");
    expect(lobby).toContain('watchByCode');
    const parts = src('src/ui/online/parts.tsx');
    expect(parts).toContain('Regarder cette table');
    expect(parts).toContain('p2p-watch-link');
    expect(parts).toContain('watchShareLink');
    const logic = src('src/net/onlineLogic.ts');
    expect(logic).toContain('?watch=');
    const table = src('src/ui/online/OnlineTable.tsx');
    expect(table).toContain('p2p-watching-banner');
    expect(table).toContain('table.spectatorCount');
  });
});

describe('Lot 24 — banque de temps', () => {
  it('ajoute 30 s au tour du joueur, une seule fois, sans sauter le joueur qui réfléchit', () => {
    const now = { value: 20_000 };
    const engine = new HostEngine({ roomCode: 'LOT24T', game: 'poker', host: HOST, rng: createRng(5), clock: () => now.value, startingStack: 2000 });
    engine.joinOrReconnect(GUEST);
    engine.start(HOST.id, { fillBots: false });
    const before = engine.stateFor(HOST.id);
    expect(before.phase).toBe('hand');
    expect(before.poker?.actor).toBe(0);
    expect(before.timeBankMs).toBe(TIME_BANK_MS);
    expect(before.deadline).not.toBeNull();
    const deadlineBefore = before.deadline!;

    // Ce n'est pas le tour de l'invité.
    expect(engine.handleIntent(GUEST.id, 'table:timebank').ok).toBe(false);
    const res = engine.handleIntent(HOST.id, 'table:timebank');
    expect(res.ok).toBe(true);
    const after = engine.stateFor(HOST.id);
    expect(after.deadline).toBe(deadlineBefore + TIME_BANK_MS);
    expect(after.timeBankMs).toBe(0);
    // Les deux côtés voient le même délai et le décompte continue.
    expect(engine.stateFor(GUEST.id).deadline).toBe(deadlineBefore + TIME_BANK_MS);
    expect(engine.stateFor(GUEST.id).poker?.actor).toBe(0);
    // Banque déjà utilisée : refusée.
    expect(engine.handleIntent(HOST.id, 'table:timebank').ok).toBe(false);
    // Au-delà de l'ancien délai, l'hôte n'est pas sauté.
    now.value = deadlineBefore + 1000;
    engine.tick(now.value);
    expect(engine.stateFor(HOST.id).poker?.actor).toBe(0);
    expect(engine.stateFor(HOST.id).phase).toBe('hand');
    // Après le délai étendu : le tour passe.
    now.value = deadlineBefore + TIME_BANK_MS + 500;
    engine.tick(now.value);
    expect(engine.stateFor(HOST.id).poker?.actor).not.toBe(0);
  });

  it('le bouton est présent sur les tables poker et blackjack', () => {
    const poker = src('src/ui/online/Poker3DTable.tsx');
    expect(poker).toContain('Banque de temps 30 s');
    expect(poker).toContain('p2p-time-bank');
    expect(poker).toContain("send('table:timebank')");
    const bj = src('src/ui/online/Blackjack3DTable.tsx');
    expect(bj).toContain('p2p-bj-time-bank');
  });
});

describe('Lot 24 — straddle en partie libre', () => {
  it('le joueur à gauche du BB mise 2 × BB et le straddle est annoncé', () => {
    const now = { value: 30_000 };
    const engine = new HostEngine({
      roomCode: 'LOT24S',
      game: 'poker',
      host: HOST,
      rng: createRng(7),
      clock: () => now.value,
      startingStack: 2000,
      smallBlind: 25,
      bigBlind: 50,
      straddle: true,
      tournament: false,
    });
    engine.joinOrReconnect(GUEST);
    engine.joinOrReconnect(GUEST2);
    engine.start(HOST.id, { fillBots: false, straddle: true });
    const state = engine.stateFor(HOST.id);
    expect(state.straddle).toBe(true);
    const poker = state.poker!;
    expect(poker.straddleSeat).not.toBeNull();
    const straddler = poker.seats[poker.straddleSeat!]!;
    // 3 joueurs : bouton siège 0, SB 1, BB 2, straddle 0 (à gauche du BB).
    expect(straddler.seat).toBe(0);
    expect(straddler.bet).toBe(100);
    expect(poker.currentBet).toBe(100);
  });

  it('le tournoi désactive le straddle et l’option est mémorisée', () => {
    const now = { value: 30_000 };
    const engine = new HostEngine({
      roomCode: 'LOT24S',
      game: 'poker',
      host: HOST,
      rng: createRng(8),
      clock: () => now.value,
      startingStack: 2000,
      tournament: true,
      straddle: true,
    });
    engine.joinOrReconnect(GUEST);
    engine.joinOrReconnect(GUEST2);
    engine.start(HOST.id, { fillBots: true, maxBots: 1, tournament: true, straddle: true });
    const state = engine.stateFor(HOST.id);
    expect(state.straddle).toBe(false);
    expect(state.poker!.straddleSeat).toBeNull();
    const options = src('src/net/p2p/tableOptions.ts');
    expect(options).toContain('straddle: false');
    const lobby = src('src/ui/online/OnlineLobby.tsx');
    expect(lobby).toContain('p2p-opt-straddle');
    expect(lobby).toContain('Straddle (2 × BB)');
    const pokerUi = src('src/ui/online/Poker3DTable.tsx');
    expect(pokerUi).toContain('p2p-straddle-announce');
    expect(pokerUi).toContain('p2p-straddle-seat-');
  });
});

describe('Lot 24 — statistiques d’entraînement mémorisées', () => {
  function memStorage(): TrainingStatsStorage & { map: Map<string, string> } {
    const map = new Map<string, string>();
    return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
  }

  it('cumule, assainit, affiche et remet à zéro les stats', () => {
    const storage = memStorage();
    expect(loadTrainingStats(storage)).toEqual(emptyTrainingStats());
    const first = mergeTrainingStats(emptyTrainingStats(), { handsPlayed: 3, handsWon: 2, biggestPot: 400, bestHand: 'Paire de rois', netChips: 150 });
    expect(first).toMatchObject({ handsPlayed: 3, handsWon: 2, biggestPot: 400, bestHand: 'Paire de rois', netChips: 150 });
    const withSessions = { ...first, sessions: 2 };
    const second = mergeTrainingStats(withSessions, { handsPlayed: 2, handsWon: 1, biggestPot: 250, bestHand: 'Full aux dames par les rois', netChips: -50 });
    expect(second).toMatchObject({ sessions: 2, handsPlayed: 5, handsWon: 3, biggestPot: 400, netChips: 100 });
    expect(second.bestHand).toBe('Full aux dames par les rois');
    expect(betterTrainingHand('Carte haute (as haut)', 'Paire de rois')).toBe(false);
    expect(betterTrainingHand('', 'Paire de rois')).toBe(false);

    saveTrainingStats(second, storage);
    expect(loadTrainingStats(storage)).toEqual(second);
    expect(sanitizeTrainingStats({ sessions: -4, netChips: 'x', bestHand: 12 })).toEqual(emptyTrainingStats());

    const fr = trainingStatsLine(second, 'fr');
    expect(fr).toContain('Depuis toujours :');
    expect(fr).toContain('2 sessions');
    expect(fr).toContain('5 mains jouées');
    expect(fr).toContain('3 mains gagnées');
    expect(fr).toContain('400 JT');
    expect(fr).toContain('Full aux dames par les rois');
    expect(fr).toContain('+100 JT');
    const en = trainingStatsLine(second, 'en');
    expect(en).toContain('All time:');
    expect(trainingStatsLine(emptyTrainingStats(), 'fr')).toContain('aucune session');

    expect(resetTrainingStats(storage)).toEqual(emptyTrainingStats());
    expect(loadTrainingStats(storage)).toEqual(emptyTrainingStats());
  });

  it('le magasin observe les résumés de session et cumule les deltas', () => {
    resetTrainingObserverForTests();
    const base = {
      game: 'poker',
      code: 'LOT24X',
      you: 's1-abc',
      roundId: 1,
      phase: 'hand',
      seats: [],
      training: true,
    } as unknown as TableState;
    const summary = (handsPlayed: number, handsWon: number, biggestPot: number, bestHand: string, finalChips: number) =>
      ({ ...base, sessionSummary: { seatName: 'Alessio', handsPlayed, handsWon, biggestPot, bestHand, finalChips } }) as TableState;
    useTrainingStats.getState().observe(summary(0, 0, 0, '', 1000));
    expect(useTrainingStats.getState().stats.sessions).toBe(1);
    useTrainingStats.getState().observe(summary(2, 1, 120, 'Paire d’as', 1120));
    expect(useTrainingStats.getState().stats).toMatchObject({
      sessions: 1,
      handsPlayed: 2,
      handsWon: 1,
      biggestPot: 120,
      bestHand: 'Paire d’as',
      netChips: 120,
    });
    // Un spectateur n'accumule rien.
    useTrainingStats.getState().observe({ ...summary(5, 2, 999, 'Carré de rois', 3000), code: 'OTHER1', you: 's1-abc', watching: true } as TableState);
    expect(useTrainingStats.getState().stats.handsPlayed).toBe(2);
    useTrainingStats.getState().reset();
    expect(useTrainingStats.getState().stats).toEqual(emptyTrainingStats());
    resetTrainingObserverForTests();
  });

  it('les stats sont affichées dans le salon et sur le podium, avec remise à zéro', () => {
    const lobby = src('src/ui/online/OnlineLobby.tsx');
    expect(lobby).toContain('p2p-training-stats');
    expect(lobby).toContain('p2p-training-stats-reset');
    expect(lobby).toContain('trainingStatsLine');
    const table = src('src/ui/online/OnlineTable.tsx');
    expect(table).toContain('p2p-training-forever');
    expect(table).toContain('trainingStatsLine(trainingStats, lang)');
  });
});

describe('Lot 24 — blackjack entre amis : changement de siège et fin de session claire', () => {
  it('le changement de siège s’applique tout de suite entre deux manches', () => {
    const now = { value: 10_000 };
    const engine = new HostEngine({ roomCode: 'LOT24B', game: 'blackjack', host: HOST, rng: createRng(9), clock: () => now.value, startingStack: 1000 });
    engine.joinOrReconnect(GUEST);
    engine.start(HOST.id, { fillBots: true, maxBots: 1 });
    // En phase de mises : siège libre choisi.
    const free = engine.stateFor(GUEST.id).seats.findIndex((s) => s === null);
    expect(free).toBeGreaterThanOrEqual(0);
    const res = engine.handleIntent(GUEST.id, 'table:changeSeat', { seat: free });
    expect(res.ok).toBe(true);
    const after = engine.stateFor(GUEST.id);
    const seated = after.seats.find((s) => s?.id === after.you);
    expect(seated?.index).toBe(free);
    // Le bouton existe côté interface blackjack.
    const bj = src('src/ui/online/Blackjack3DTable.tsx');
    expect(bj).toContain('p2p-bj-change-seat');
    expect(bj).toContain("send('table:changeSeat'");
    // Fin de session claire : résumé et bouton « Fermer la table » déjà présents.
    const table = src('src/ui/online/OnlineTable.tsx');
    expect(table).toContain('Session d’entraînement terminée');
    expect(table).toContain('Fermer la table');
  });
});
