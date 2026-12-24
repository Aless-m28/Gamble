// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HostEngine } from '../p2p/hostEngine';
import { playTableSoundTest } from '../p2p/sfx';
import { createRng } from '../../slots/rng';
import {
  blindStructureLabel,
  buildHandHistoryText,
  buildHandText,
  buildSessionSummaryText,
  countTournamentSpectators,
  prizeStructure,
  type PrizeStructure,
} from '../onlineLogic';

function src(path: string): string {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
}

const HOST = { id: 'host-player-23', name: 'Alessio', avatar: 'wolf' };
const GUEST = { id: 'guest-player-23', name: 'Lucas', avatar: 'panda' };

describe('Lot 23 — structure de dotation', () => {
  it('2 joueurs : le gagnant rafle tout ; 4 joueurs : 60/25/15 sur la dotation', () => {
    const two = prizeStructure(2000, 2);
    expect(two).not.toBeNull();
    expect(two!.pool).toBe(4000);
    expect(two!.winnerTakesAll).toBe(true);
    expect(two!.slices).toEqual([{ place: 1, percent: 100, amount: 4000 }]);

    const four = prizeStructure(2000, 4);
    expect(four!.pool).toBe(8000);
    expect(four!.winnerTakesAll).toBe(false);
    expect(four!.slices.map((s) => [s.place, s.percent, s.amount])).toEqual([
      [1, 60, 4800],
      [2, 25, 2000],
      [3, 15, 1200],
    ]);
    expect(four!.slices.reduce((sum, s) => sum + s.amount, 0)).toBe(8000);
    expect(prizeStructure(2000, 1)).toBeNull();
  });

  it('le moteur expose la cave, la dotation et les blindes de depart', () => {
    const now = { value: 20_000 };
    const engine = new HostEngine({
      roomCode: 'LOT23A',
      game: 'poker',
      host: HOST,
      rng: createRng(3),
      clock: () => now.value,
      startingStack: 2000,
      smallBlind: 25,
      bigBlind: 50,
      tournament: true,
    });
    engine.joinOrReconnect(GUEST);
    engine.start(HOST.id, { fillBots: true, maxBots: 3, tournament: true, tournamentSpeed: 'turbo' });
    const table = engine.stateFor(HOST.id);
    expect(table.buyIn).toBe(2000);
    expect(table.tournament?.entrants).toBe(5);
    expect(table.prizePool).toBe(10_000);
    expect(table.baseSmallBlind).toBe(25);
    expect(table.baseBigBlind).toBe(50);
    const structure: PrizeStructure | null = prizeStructure(table.buyIn ?? 0, table.tournament?.entrants ?? 0);
    expect(structure?.pool).toBe(10_000);
    expect(blindStructureLabel(table)).toContain('25/50');
    expect(blindStructureLabel(table)).toContain('Turbo');
  });
});

describe('Lot 23 — resumes et historique des mains', () => {
  it('le resume de session rappelle la cave et la structure de blindes', () => {
    const text = buildSessionSummaryText({
      code: 'ABC234',
      tableName: 'Table du soir',
      buyIn: 2000,
      baseSmallBlind: 25,
      baseBigBlind: 50,
      tournament: { enabled: true, speed: 'turbo', intervalMs: 30_000, standings: [{ place: 1, name: 'Alessio', stack: 10_000 }] },
      sessionSummary: { handsPlayed: 4, biggestPot: 1200, bestHand: 'Couleur', finalChips: 10_000 },
    });
    expect(text).toContain('Cave : 2\u202f000 JT');
    expect(text).toContain('Blindes : 25/50 · Turbo (×2 toutes les 30 s)');
  });

  it('exporte toutes les mains en texte clair (numero, cartes, gagnant, pot)', () => {
    const hand1 = {
      handNo: 1,
      board: [{ r: 'A', s: '♠' }, { r: 'K', s: '♥' }, { r: '7', s: '♦' }],
      pot: 580,
      winners: [{ name: 'Marco', amount: 580 }],
    };
    const hand2 = { handNo: 2, board: [], pot: 150, winners: [] };
    const one = buildHandText(hand1);
    expect(one).toContain('Main #1');
    expect(one).toContain('A♠ K♥ 7♦');
    expect(one).toContain('Marco +580 JT');
    expect(one).toContain('Pot : 580 JT');

    const text = buildHandHistoryText({
      tableName: 'Table du soir',
      code: 'ABC234',
      poker: { handHistory: [{ summary: hand2 }, { summary: hand1 }] },
    });
    expect(text).toContain('historique des mains (2)');
    expect(text).toContain('#1 · Cartes : A♠ K♥ 7♦ · Gagnant : Marco +580 JT · Pot : 580 JT');
    expect(text).toContain('#2 · Cartes : — · Gagnant : Sans gagnant · Pot : 150 JT');
    expect(text.indexOf('#1')).toBeLessThan(text.indexOf('#2'));
  });
});

describe('Lot 23 — spectateurs en tournoi', () => {
  it('compte les joueurs humains elimines qui restent spectateurs', () => {
    const table = {
      tournament: { enabled: true },
      seats: [
        { isBot: false, eliminated: true, stack: 0 },
        { isBot: false, stack: 0 },
        { isBot: false, stack: 2500 },
        { isBot: true, eliminated: true, stack: 0 },
        null,
      ],
    };
    expect(countTournamentSpectators(table)).toBe(2);
    expect(countTournamentSpectators({ tournament: { enabled: false }, seats: table.seats })).toBe(0);
    expect(countTournamentSpectators({ tournament: { enabled: true }, seats: [{ isBot: false, stack: 100 }] })).toBe(0);
  });
});

describe('Lot 23 — son de test et textes francais', () => {
  it('signale un audio bloque quand aucun AudioContext n est disponible', async () => {
    await expect(playTableSoundTest(50)).resolves.toBe('blocked');
  });

  it('le panneau Tester le son, l export des mains et le compteur de spectateurs sont cables', () => {
    const table = src('src/ui/online/OnlineTable.tsx');
    expect(table).toContain('data-testid="p2p-table-settings-sound-test"');
    expect(table).toContain("L(lang, 'Tester le son', 'Test sound')");
    expect(table).toContain('playTableSoundTest(settingsVolume)');
    expect(table).toContain('data-testid="p2p-table-settings-sound-test-result"');
    expect(table).toContain('data-testid="p2p-table-settings-sound-test-blocked"');
    expect(table).toContain('data-testid="p2p-copy-hands-history"');
    expect(table).toContain("L(lang, 'Exporter l’historique des mains (texte)', 'Export hand history (text)')");
    expect(table).toContain('data-testid="p2p-spectator-count"');
    expect(table).toContain('<PrizeStructure');
    const lobby = src('src/ui/online/OnlineLobby.tsx');
    expect(lobby).toContain('<PrizeStructure buyIn={tableOptions.startingStack}');
    const parts = src('src/ui/online/parts.tsx');
    expect(parts).toContain('export function PrizeStructure');
    expect(parts).toContain('data-testid="p2p-prize-winner-takes"');
    const app = src('src/ui/App.tsx');
    expect(app).toContain("screen === 'playing' && !onlineTable && <SessionBar />");
  });

  it('plus de libelles anglais dans la table entre amis', () => {
    const poker = src('src/ui/online/Poker3DTable.tsx');
    expect(poker).not.toContain("L(lang, 'Sit out', 'Sit out')");
    expect(poker).not.toContain("L(lang, 'away', 'away')");
    expect(poker).not.toContain('Replay main #');
    expect(poker).not.toContain('Lv ${tourney.level');
    expect(poker).toContain("L(lang, 'Me mettre en pause', 'Sit out')");
    expect(poker).toContain("L(lang, 'en pause', 'away')");
    expect(poker).toContain('Relecture main #');
    expect(poker).toContain('data-testid={`p2p-copy-hand-${h.handNo}`}');
    expect(poker).toContain("L(lang, 'Copier cette main', 'Copy this hand')");
    const table = src('src/ui/online/OnlineTable.tsx');
    expect(table).not.toContain("L(lang, 'away', 'away')");
    expect(table).toContain("L(lang, 'en pause', 'away')");
  });
});
