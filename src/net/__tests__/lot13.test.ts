import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';
import { HostEngine } from '../p2p/hostEngine';
import {
  DEFAULT_TABLE_OPTIONS,
  blindsFor,
  loadTableOptions,
  sanitizeTableOptions,
  saveTableOptions,
  TABLE_BLINDS,
  TABLE_BOT_COUNTS,
  TABLE_STARTING_STACKS,
} from '../p2p/tableOptions';
import { createRng } from '../../slots/rng';

const src = (path: string) => readFileSync(path, 'utf8');
const HOST = { id: 'host-player-01', name: 'Alessio', avatar: 'wolf' };
const GUEST = { id: 'guest-player-02', name: 'Lucas', avatar: 'panda' };

describe('Lot 13 — options de table mémorisées', () => {
  it('propose les choix demandés (tapis 500/1000/2000/5000 JT, blindes 10/20 ou 25/50, bots 1 à 5)', () => {
    expect([...TABLE_STARTING_STACKS]).toEqual([500, 1000, 2000, 5000]);
    expect(TABLE_BLINDS.map((b) => b.id)).toEqual(['10/20', '25/50']);
    expect(blindsFor('10/20')).toEqual({ smallBlind: 10, bigBlind: 20 });
    expect(blindsFor('25/50')).toEqual({ smallBlind: 25, bigBlind: 50 });
    expect([...TABLE_BOT_COUNTS]).toEqual([1, 2, 3, 4, 5]);
  });

  it('nettoie les valeurs invalides et garde les valeurs valides', () => {
    expect(sanitizeTableOptions(null)).toEqual(DEFAULT_TABLE_OPTIONS);
    expect(sanitizeTableOptions({ startingStack: 999, blinds: 'x', bots: 9 })).toEqual(DEFAULT_TABLE_OPTIONS);
    expect(sanitizeTableOptions({ startingStack: 5000, blinds: '25/50', bots: 5 })).toEqual({
      startingStack: 5000,
      blinds: '25/50',
      bots: 5,
      tournament: false,
      tournamentSpeed: 'normal',
      tableName: '',
      cardBack: 'cb-classique',
      felt: 'felt-classique',
      soundVolume: 70,
      straddle: false,
      rouletteTimer: 30,
      announceBets: false,
    });
    expect(sanitizeTableOptions({ startingStack: 500, blinds: '10/20', bots: 1 })).toEqual({
      startingStack: 500,
      blinds: '10/20',
      bots: 1,
      tournament: false,
      tournamentSpeed: 'normal',
      tableName: '',
      cardBack: 'cb-classique',
      felt: 'felt-classique',
      soundVolume: 70,
      straddle: false,
      rouletteTimer: 30,
      announceBets: false,
    });
  });

  it('persiste les options dans localStorage et les relit à la session suivante', () => {
    const mem = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    });
    try {
      saveTableOptions({ startingStack: 2000, blinds: '25/50', bots: 4 });
      expect(mem.has('royale_p2p_table_options_v1')).toBe(true);
      expect(loadTableOptions()).toEqual({ startingStack: 2000, blinds: '25/50', bots: 4, tournament: false, tournamentSpeed: 'normal', tableName: '', cardBack: 'cb-classique', felt: 'felt-classique', soundVolume: 70, straddle: false, rouletteTimer: 30, announceBets: false });
      mem.set('royale_p2p_table_options_v1', '{corrompu');
      expect(loadTableOptions()).toEqual(DEFAULT_TABLE_OPTIONS);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('le magasin enregistre les options et l’interface propose les réglages et la copie du lien', () => {
    const store = src('src/net/onlineStore.ts');
    expect(store).toContain('tableOptions: loadTableOptions()');
    expect(store).toContain('saveTableOptions(next)');
    expect(store).toContain('startingStack: options.startingStack');
    expect(store).toContain('maxBots: opt.bots');
    const lobby = src('src/ui/online/OnlineLobby.tsx');
    expect(lobby).toContain('data-testid="p2p-table-options"');
    expect(lobby).toContain('p2p-opt-stack-');
    expect(lobby).toContain('p2p-opt-blinds-');
    expect(lobby).toContain('p2p-opt-bots');
    // Lot 25 — les options de table acceptent aussi la roulette (troisième jeu du salon).
    expect(lobby).toContain('<TableOptionsFields showBlinds={game === \'poker\'} showRoulette={game === \'roulette\'} />');
    expect(lobby).toContain('<TableOptionsFields showBlinds={table.game === \'poker\'} showRoulette={table.game === \'roulette\'} />');
    // Le lien ?join=CODE est traité dès l'ouverture, sans clic.
    expect(src('src/ui/App.tsx')).toContain("new URLSearchParams(window.location.search).get('join')");
    expect(src('src/ui/App.tsx')).toContain("openPanel('online')");
    expect(lobby).toContain("new URLSearchParams(window.location.search).get('join')");
    expect(lobby).toContain('joinByCode(clean)');
    expect(lobby).toContain('data-testid="p2p-connect-error"');
    expect(src('src/net/p2p/transport.ts')).toContain('salle introuvable, vérifie le code');
    expect(store).toContain('Salle introuvable, vérifie le code');
    // Copie du lien : bouton direct dans l'en-tête + repli presse-papiers mobile.
    const table = src('src/ui/online/OnlineTable.tsx');
    expect(table).toContain('data-testid="p2p-copy-link-top"');
    // Lot 16 : copie centralisée avec retour visuel et champ de repli.
    expect(table).toContain('copyFeedback.copy(inviteLink');
    expect(table).toContain('CopyFeedback');
    const parts = src('src/ui/online/parts.tsx');
    expect(parts).toContain('export async function copyToClipboard');
    expect(parts).toContain("document.execCommand('copy')");
  });
});

describe('Lot 13 — moteur hôte : options et bouton Rejouer', () => {
  it('applique le tapis de départ et les blindes choisis', () => {
    let now = 1000;
    const engine = new HostEngine({
      roomCode: 'OPT234',
      game: 'poker',
      host: HOST,
      rng: createRng(7),
      clock: () => now,
      startingStack: 5000,
      smallBlind: 25,
      bigBlind: 50,
    });
    engine.joinOrReconnect(GUEST);
    const started = engine.start(HOST.id, {
      fillBots: true,
      maxBots: 3,
      startingStack: 5000,
      smallBlind: 25,
      bigBlind: 50,
    });
    expect(started.ok).toBe(true);
    expect(started.bots).toBe(3);
    const table = engine.stateFor(HOST.id);
    expect(table.bigBlind).toBe(50);
    expect(table.smallBlind).toBe(25);
    expect(table.seats.filter(Boolean).every((s) => s!.stack === 5000)).toBe(true);
    const poker = table.poker!;
    expect(poker.currentBet).toBe(50);
    // Deux joueurs ont déjà payé les blindes : le pot initial vaut petite + grosse blinde.
    expect(poker.pot).toBe(75);
  });

  it('« Rejouer » relance aussitôt une main de poker puis une manche de blackjack avec les mêmes réglages', () => {
    let now = 10_000;
    const poker = new HostEngine({
      roomCode: 'REP234',
      game: 'poker',
      host: HOST,
      rng: createRng(11),
      clock: () => now,
      startingStack: 2000,
      smallBlind: 10,
      bigBlind: 20,
    });
    poker.joinOrReconnect(GUEST);
    expect(poker.start(HOST.id, { fillBots: false, startingStack: 2000, smallBlind: 10, bigBlind: 20 }).ok).toBe(true);
    const hostId = poker.stateFor(HOST.id).you!;
    const guestId = poker.stateFor(GUEST.id).you!;
    expect(poker.handleIntent(HOST.id, 'table:replay').ok).toBe(false); // pas tant que la main court
    let guard = 0;
    while (poker.tablePhase !== 'handover' && guard++ < 50) {
      const st = poker.stateFor(HOST.id).poker!;
      if (st.phase === 'complete') {
        poker.tick(now);
        break;
      }
      const actor = st.actor;
      if (actor === null || actor === undefined) break;
      const seat = st.seats[actor]!;
      now += 10;
      const token = seat.id === hostId ? HOST.id : seat.id === guestId ? GUEST.id : null;
      if (!token) break;
      expect(poker.handleIntent(token, 'poker:fold').ok).toBe(true);
    }
    expect(poker.tablePhase).toBe('handover');
    const before = poker.stateFor(HOST.id).poker!.handNo;
    expect(poker.handleIntent(HOST.id, 'table:replay').ok).toBe(true);
    const after = poker.stateFor(HOST.id);
    expect(after.phase).toBe('hand');
    expect(after.poker!.handNo).toBe(before + 1);
    expect(after.seats.filter(Boolean).every((s) => (s?.stack ?? 0) > 0)).toBe(true);

    // Blackjack : la manche se termine, puis Rejouer rouvre les mises immédiatement.
    now = 20_000;
    const bj = new HostEngine({
      roomCode: 'REP567',
      game: 'blackjack',
      host: HOST,
      rng: createRng(12),
      clock: () => now,
      startingStack: 500,
    });
    bj.joinOrReconnect(GUEST);
    expect(bj.start(HOST.id, { fillBots: false, startingStack: 500 }).ok).toBe(true);
    expect(bj.stateFor(HOST.id).seats.filter(Boolean).every((s) => s!.stack === 500)).toBe(true);
    expect(bj.handleIntent(HOST.id, 'bj:bet', { amount: 50 }).ok).toBe(true);
    expect(bj.handleIntent(GUEST.id, 'bj:bet', { amount: 50 }).ok).toBe(true);
    const bjHostId = bj.stateFor(HOST.id).you!;
    while (bj.tablePhase === 'player') {
      now += 10;
      const st = bj.stateFor(HOST.id).blackjack!;
      const actor = st.actor ?? '';
      const token = actor === bjHostId ? HOST.id : GUEST.id;
      const hand = st.hands[actor]!;
      if (hand.cards.length < 17 && hand.cards.length < 5) bj.handleIntent(token, 'bj:hit');
      else bj.handleIntent(token, 'bj:stand');
    }
    expect(bj.tablePhase).toBe('dealer');
    now += 2000;
    bj.tick(now);
    expect(bj.tablePhase).toBe('result');
    expect(bj.handleIntent(HOST.id, 'table:replay').ok).toBe(true);
    const nextBj = bj.stateFor(HOST.id);
    expect(nextBj.phase).toBe('betting');
    expect(nextBj.blackjack!.hands).toEqual({});
    expect(nextBj.seats.filter(Boolean).every((s) => (s?.stack ?? 0) <= 500)).toBe(true);
  });
});
