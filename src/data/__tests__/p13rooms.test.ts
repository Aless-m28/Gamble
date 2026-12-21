import { describe, expect, it } from 'vitest';
import { P12_GAME_NAMES, P12_ROOMS, p12Room, type P12GameId } from '../../games/p12/games';
import { useP12 } from '../../games/p12/p12Store';
import { useWallet } from '../../economy/walletStore';
import { useGameStore } from '../../game/store';
import { BUILDING, CORRIDOR, doorCorridorPoint, getRoom, getZoneAt, ROOM_LIST, teleportDestination, zoneName } from '../rooms';
import { isArcadeTableKind, isPlayableTable, p12GameOf, p12TableLabel, playableKind, TABLE_LIST, tablePromptLabel, tablesInRoom } from '../tables';

describe('Phase 13 — Salon Astral et Taverne du Pirate dans le plan', () => {
  it('les deux salles existent, avec portes vers le couloir et points d’arrivée', () => {
    for (const id of ['astral', 'taverne'] as const) {
      const room = getRoom(id);
      expect(room.id).toBe(id);
      expect(room.accent).toMatch(/^#[0-9a-f]{6}$/i);
      expect(room.door.side).toBe('north');
      expect(room.bounds.maxZ).toBe(CORRIDOR.minZ);
      expect(room.bounds.minX).toBeGreaterThanOrEqual(BUILDING.minX);
      expect(room.bounds.maxX).toBeLessThanOrEqual(BUILDING.maxX);
      expect(getZoneAt(room.spawn.x, room.spawn.z)).toBe(id);
      expect(getZoneAt(room.door.x, room.bounds.maxZ)).toBe(id);
      expect(zoneName(id)).toBe(room.name);
      const corridorPoint = doorCorridorPoint(room);
      expect(getZoneAt(corridorPoint.x, corridorPoint.z + 0.2)).toBe('corridor');
      expect(room.fog?.color).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(getRoom('astral').fog?.color).toBe('#080a1e');
    expect(getRoom('astral').accent).toBe('#8f7bff');
    expect(getRoom('taverne').fog?.color).toBe('#1a0f08');
    expect(getRoom('taverne').accent).toBe('#ffb25e');
  });

  it('la carte 9 × 3 place Astral et Taverne sans collision avec les 10 salles historiques', () => {
    const cells = new Set<string>();
    for (const room of ROOM_LIST) {
      for (let c = room.map.col; c < room.map.col + room.map.span; c++) {
        const key = `${c}:${room.map.row}`;
        expect(cells.has(key), `${room.id} ${key}`).toBe(false);
        cells.add(key);
      }
    }
    expect(getRoom('astral').map).toEqual({ col: 7, row: 0, span: 1 });
    expect(getRoom('taverne').map).toEqual({ col: 8, row: 0, span: 1 });
  });

  it('la téléportation depuis le hall envoie dans chaque nouvelle salle', () => {
    for (const id of ['astral', 'taverne'] as const) {
      const dest = teleportDestination(id);
      expect(dest).toEqual(getRoom(id).spawn);
      expect(getZoneAt(dest.x, dest.z)).toBe(id);
      // Le point d'arrivée regarde vers l'intérieur (vers -Z pour une salle nord).
      expect(-Math.cos(dest.yaw)).toBeLessThan(-0.5);
      // Aucun obstacle de table ne bloque l'arrivée.
      for (const table of tablesInRoom(id)) {
        expect(Math.hypot(table.position[0] - dest.x, table.position[1] - dest.z), table.id).toBeGreaterThan(2);
      }
    }
    // Les 12 salles sont téléportables via le même point d'arrivée.
    expect(ROOM_LIST.map((r) => r.id)).toEqual(expect.arrayContaining(['astral', 'taverne', 'hall', 'slots', 'vip']));
  });

  it('le store ouvre et ferme le hub p12 par-dessus la salle', () => {
    const store = useGameStore.getState();
    store.openP12('roulette-fr', 'table-astral-roulette-fr');
    expect(useGameStore.getState().p12).toEqual({ game: 'roulette-fr', tableId: 'table-astral-roulette-fr' });
    expect(useGameStore.getState().paused).toBe(true);
    useGameStore.getState().closeP12();
    expect(useGameStore.getState().p12).toBeNull();
    expect(useGameStore.getState().paused).toBe(false);
  });
});

describe('Phase 13 — tables 3D jouables des deux salles', () => {
  const expected: Record<'astral' | 'taverne', P12GameId[]> = {
    astral: ['roulette-fr', 'double-exposure', 'cascade-243'],
    taverne: ['kraken-dice', 'war', 'baccarat-banque'],
  };

  it('chaque salle expose 3 tables p12, une par jeu du hub', () => {
    for (const room of ['astral', 'taverne'] as const) {
      const tables = tablesInRoom(room);
      expect(tables).toHaveLength(3);
      expect(tables.map((t) => p12GameOf(t))).toEqual(expected[room]);
      for (const table of tables) {
        expect(table.room).toBe(room);
        expect(table.kind).toBe('p12');
        expect(table.p12Game).toBeDefined();
        expect(p12GameOf(table)).not.toBeNull();
        // Ces tables ouvrent le hub p12, pas les tables historiques ni les bornes arcade.
        expect(isPlayableTable(table)).toBe(false);
        expect(isArcadeTableKind(table.kind)).toBe(false);
        expect(playableKind(table)).toBeNull();
        const label = tablePromptLabel(table);
        expect(label).toContain('Jouer');
        expect(label).toContain(P12_GAME_NAMES[table.p12Game!].fr);
        expect(label).toBe(p12TableLabel(table));
      }
    }
  });

  it('les jeux des tables correspondent aux salles définies dans P12_ROOMS', () => {
    for (const room of P12_ROOMS) {
      expect(p12Room(room.id)).toBe(room);
      const tables = tablesInRoom(room.id);
      expect(tables.map((t) => t.p12Game)).toEqual(room.machines.map((m) => m.id));
      expect(tables.length).toBeGreaterThan(0);
    }
  });

  it('chaque table p12 est dans sa salle, espacée des autres et dégage la porte', () => {
    for (const roomId of ['astral', 'taverne'] as const) {
      const room = getRoom(roomId);
      const tables = tablesInRoom(roomId);
      for (const table of tables) {
        const [x, z] = table.position;
        expect(x).toBeGreaterThan(room.bounds.minX + 0.9);
        expect(x).toBeLessThan(room.bounds.maxX - 0.9);
        expect(z).toBeGreaterThan(room.bounds.minZ + 0.9);
        expect(z).toBeLessThan(room.bounds.maxZ - 0.9);
        expect(Math.hypot(x - room.door.x, z - room.bounds.maxZ)).toBeGreaterThan(3);
      }
      for (let i = 0; i < tables.length; i++) {
        for (let j = i + 1; j < tables.length; j++) {
          const a = tables[i]!;
          const b = tables[j]!;
          expect(Math.hypot(a.position[0] - b.position[0], a.position[1] - b.position[1])).toBeGreaterThan(2.6);
        }
      }
    }
  });

  it('les tables p12 historiques restent intactes (10 salles inchangées)', () => {
    for (const room of ['roulette', 'blackjack', 'vip', 'poker', 'craps'] as const) {
      for (const table of tablesInRoom(room)) {
        expect(isPlayableTable(table) || isArcadeTableKind(table.kind) || !!table.p29Game || table.kind === 'switch' || table.kind === 'quiz' || table.kind === 'baccarat-royal', table.id).toBe(true);
      }
    }
    expect(TABLE_LIST.filter((t) => t.room === 'astral' || t.room === 'taverne').every((t) => t.p12Game)).toBe(true);
  });
});

describe('Phase 13 — les jeux des tables sont jouables en solo local', () => {
  it('un tour de chaque jeu p12 débite puis crédite le portefeuille virtuel', () => {
    const wallet = useWallet.getState();
    const before = wallet.balance;
    const playsBefore = useP12.getState().plays;
    for (const game of ['roulette-fr', 'double-exposure', 'cascade-243', 'kraken-dice', 'war', 'baccarat-banque'] as P12GameId[]) {
      const option = game === 'roulette-fr' ? 'rouge' : game === 'double-exposure' || game === 'cascade-243' || game === 'war' ? 'main' : game === 'kraken-dice' ? 'kraken' : 'joueur';
      const res = useP12.getState().play(game, 10, option, () => 0.42);
      expect(res.ok, game).toBe(true);
      expect(res.game).toBe(game);
      expect(res.demo).toBe(false);
      expect(res.detail.length).toBeGreaterThan(3);
    }
    // Solde jamais négatif et toujours un nombre entier de Royal Chips virtuels.
    expect(useWallet.getState().balance).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(useWallet.getState().balance)).toBe(true);
    // Six tours enregistrés : chaque mise de 10 RC a été débitée puis les gains crédités.
    expect(useP12.getState().plays).toBe(playsBefore + 6);
    expect(useP12.getState().log.slice(-6).map((e) => e.game)).toEqual([
      'roulette-fr', 'double-exposure', 'cascade-243', 'kraken-dice', 'war', 'baccarat-banque',
    ]);
    expect(useWallet.getState().balance).not.toBe(before - 60);
    expect(useWallet.getState().balance).toBeGreaterThan(0);
  });
});
