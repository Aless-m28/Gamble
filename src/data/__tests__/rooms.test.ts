import { describe, expect, it } from 'vitest';
import { SLOT_MACHINE_LIST, getSlotConfig } from '../machines';
import { ALL_SLOT_ROOM_PLACEMENTS } from '../machines/placements';
import { SLOT_ROOM_PLACEMENTS } from '../machines/placements';
import {
  BUILDING,
  CORRIDOR,
  ROOM_LIST,
  ROOM_MAP,
  getRoom,
  getZoneAt,
  zoneName,
  type RoomDef,
} from '../rooms';
import { isArcadeTableKind, isPlayableTable, playableKind, TABLE_LIST, tablePromptLabel, tablesInRoom } from '../tables';
import { doorOutwardNormal, placedSpawn, placementFor, transformDoor } from '../roomPlacement';

const ROOM_IDS: RoomDef['id'][] = [
  'hall',
  'slots',
  'blackjack',
  'poker',
  'roulette',
  'craps',
  'tournaments',
  'vip',
  'bar',
  'social',
  'astral',
  'taverne',
  'prestige',
  'cabaret',
  'belvedere',
  'lagoon',
  'studio',
  'encheres',
  'neon80',
  'vista',
  'highroller',
  'stud',
  'turf',
  'cercle',
];

const inside = (room: RoomDef, x: number, z: number, margin = 0): boolean =>
  x >= room.bounds.minX + margin &&
  x <= room.bounds.maxX - margin &&
  z >= room.bounds.minZ + margin &&
  z <= room.bounds.maxZ - margin;

describe('données des salles', () => {
  it('contient exactement les 24 salles (18 historiques + Néon 80, Vista, High-Roller, Stud, Le Turf et Le Cercle)', () => {
    expect(ROOM_LIST).toHaveLength(24);
    expect(new Set(ROOM_LIST.map((r) => r.id))).toEqual(new Set(ROOM_IDS));
    expect(new Set(ROOM_LIST.map((r) => r.name)).size).toBe(24);
  });

  it('chaque salle a un nom, une accroche et une couleur d’accent valides', () => {
    for (const room of ROOM_LIST) {
      expect(room.name.length, room.id).toBeGreaterThan(2);
      expect(room.shortName.length, room.id).toBeGreaterThan(1);
      expect(room.tagline.length, room.id).toBeGreaterThan(8);
      expect(room.accent, room.id).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('les salles sont dans le bâtiment, sans chevauchement, hors couloir', () => {
    for (const room of ROOM_LIST) {
      const b = room.bounds;
      expect(b.minX).toBeLessThan(b.maxX);
      expect(b.minZ).toBeLessThan(b.maxZ);
      expect(b.minX).toBeGreaterThanOrEqual(BUILDING.minX);
      expect(b.maxX).toBeLessThanOrEqual(BUILDING.maxX);
      expect(b.minZ).toBeGreaterThanOrEqual(BUILDING.minZ);
      expect(b.maxZ).toBeLessThanOrEqual(BUILDING.maxZ);
    }
    for (let i = 0; i < ROOM_LIST.length; i++) {
      for (let j = i + 1; j < ROOM_LIST.length; j++) {
        const a = ROOM_LIST[i]!.bounds;
        const b = ROOM_LIST[j]!.bounds;
        const overlapX = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
        const overlapZ = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
        expect(overlapX <= 0 || overlapZ <= 0, `${ROOM_LIST[i]!.id} / ${ROOM_LIST[j]!.id}`).toBe(true);
      }
    }
  });

  it('les salles nord sont au nord du couloir et les salles sud au sud', () => {
    for (const room of ROOM_LIST) {
      if (room.door.side === 'north') {
        expect(room.bounds.maxZ, room.id).toBe(CORRIDOR.minZ);
        expect(room.bounds.minZ, room.id).toBeLessThan(CORRIDOR.minZ);
      } else {
        expect(room.bounds.minZ, room.id).toBe(CORRIDOR.maxZ);
        expect(room.bounds.maxZ, room.id).toBeGreaterThan(CORRIDOR.maxZ);
      }
    }
  });

  it('chaque porte est dans le mur de la salle, assez large, et ne touche pas un coin', () => {
    for (const room of ROOM_LIST) {
      const { x, width } = room.door;
      expect(width, room.id).toBeGreaterThanOrEqual(3.2);
      expect(x - width / 2, room.id).toBeGreaterThan(room.bounds.minX + 0.5);
      expect(x + width / 2, room.id).toBeLessThan(room.bounds.maxX - 0.5);
      const placement = placementFor(room.id);
      const door = transformDoor(room, placement);
      const n = doorOutwardNormal(room.door.side, placement.rotation);
      expect(getZoneAt(door.x + n[0] * 0.6, door.z + n[1] * 0.6), room.id).toBe('corridor');
    }
  });

  it('aucune porte ne s’ouvre sur une autre porte du même mur', () => {
    for (const side of ['north', 'south'] as const) {
      const doors = ROOM_LIST.filter((r) => r.door.side === side).sort((a, b) => a.door.x - b.door.x);
      for (let i = 1; i < doors.length; i++) {
        const prev = doors[i - 1]!;
        const cur = doors[i]!;
        const gap = cur.door.x - cur.door.width / 2 - (prev.door.x + prev.door.width / 2);
        expect(gap, `${prev.id} / ${cur.id}`).toBeGreaterThanOrEqual(0.6);
      }
    }
  });

  it('le point d’apparition est dans la salle, près de la porte et regarde vers l’intérieur', () => {
    for (const room of ROOM_LIST) {
      if (room.id === 'hall') continue;
      const { x, z, yaw } = room.spawn;
      expect(inside(room, x, z, 1.0), room.id).toBe(true);
      const distToDoor = Math.hypot(x - room.door.x, z - (room.door.side === 'north' ? room.bounds.maxZ : room.bounds.minZ));
      expect(distToDoor, room.id).toBeLessThanOrEqual(4);
      const dirZ = -Math.cos(yaw);
      const intoRoom = room.door.side === 'north' ? dirZ < -0.5 : dirZ > 0.5;
      expect(intoRoom, room.id).toBe(true);
    }
  });

  it('le hall garde le point d’apparition historique (0, 17.5)', () => {
    expect(getRoom('hall').spawn).toMatchObject({ x: 0, z: 17.5, yaw: 0 });
  });

  it('la carte du menu place chaque salle sur la grille 15 × 3 sans collision', () => {
    const cells = new Set<string>();
    for (const room of ROOM_LIST) {
      const { col, row, span } = room.map;
      expect(col).toBeGreaterThanOrEqual(0);
      expect(row).toBeGreaterThanOrEqual(0);
      expect(row).toBeLessThanOrEqual(2);
      expect(span).toBeGreaterThanOrEqual(1);
      expect(col + span).toBeLessThanOrEqual(15);
      for (let c = col; c < col + span; c++) {
        const key = `${c}:${row}`;
        expect(cells.has(key), `${room.id} ${key}`).toBe(false);
        cells.add(key);
      }
    }
  });

  it('getZoneAt distingue salles, couloir et extérieur', () => {
    for (const room of ROOM_LIST) {
      const ps = placedSpawn(room);
      expect(getZoneAt(ps.x, ps.z)).toBe(room.id);
    }
    expect(getZoneAt(0, -5)).toBe('corridor');
    expect(getZoneAt(-30, -5)).toBe('corridor');
    expect(getZoneAt(30, -5)).toBe('corridor');
    expect(getZoneAt(0, -50)).toBe('corridor');
    expect(getZoneAt(0, -95)).toBe('corridor');
    expect(getZoneAt(46, 7)).toBe('stud');
    expect(getZoneAt(58, 10)).toBe('cercle');
    expect(getZoneAt(146, 0)).toBeNull();
    expect(getZoneAt(0, 30)).toBeNull();
    expect(zoneName('corridor')).toBe('Avenue Royale');
    expect(zoneName('slots')).toBe(ROOM_MAP.slots.name);
  });
});

describe('données des machines dans la salle des machines', () => {
  const slots = getRoom('slots');

  it('expose les 12 machines de la salle (Phase 23), une seule fois chacune', () => {
    expect(SLOT_MACHINE_LIST).toHaveLength(10);
    expect(SLOT_ROOM_PLACEMENTS).toHaveLength(12);
    expect(ALL_SLOT_ROOM_PLACEMENTS).toHaveLength(12);
    const ids = SLOT_ROOM_PLACEMENTS.map((p) => p.id);
    expect(new Set(ids).size).toBe(12);
    for (const id of ids) expect(getSlotConfig(id), id).not.toBeNull();
    expect(ids.filter((id) => !['royal-five', 'double-bonus', 'expanding-crown', 'shared-jackpot'].includes(id))).toHaveLength(8);
    for (const id of ['royal-five', 'double-bonus', 'expanding-crown', 'shared-jackpot']) expect(ids).toContain(id);
  });

  it('chaque machine est dans la salle, espacée des autres et dégage la porte', () => {
    for (const p of SLOT_ROOM_PLACEMENTS) {
      expect(inside(slots, p.position[0], p.position[1], 1.0), p.id).toBe(true);
      const doorZ = slots.bounds.maxZ;
      const distDoor = Math.hypot(p.position[0] - slots.door.x, p.position[1] - doorZ);
      expect(distDoor, p.id).toBeGreaterThan(2.8);
    }
    for (let i = 0; i < SLOT_ROOM_PLACEMENTS.length; i++) {
      for (let j = i + 1; j < SLOT_ROOM_PLACEMENTS.length; j++) {
        const a = SLOT_ROOM_PLACEMENTS[i]!;
        const b = SLOT_ROOM_PLACEMENTS[j]!;
        expect(Math.hypot(a.position[0] - b.position[0], a.position[1] - b.position[1]), `${a.id}/${b.id}`).toBeGreaterThan(2.2);
      }
    }
  });

  it('chaque machine fait face à l’intérieur de la salle', () => {
    for (const p of SLOT_ROOM_PLACEMENTS) {
      const front = { x: Math.sin(p.rotationY), z: Math.cos(p.rotationY) };
      const toCenter = { x: -20 - p.position[0], z: -15 - p.position[1] };
      expect(front.x * toCenter.x + front.z * toCenter.z, p.id).toBeGreaterThan(0);
    }
  });

  it('le point d’apparition de la salle ne touche aucune machine', () => {
    for (const p of SLOT_ROOM_PLACEMENTS) {
      expect(Math.hypot(p.position[0] - slots.spawn.x, p.position[1] - slots.spawn.z), p.id).toBeGreaterThan(1.6);
    }
  });
});

describe('données des tables et objets interactifs', () => {
  it('les identifiants sont uniques et chaque table est dans sa salle', () => {
    expect(new Set(TABLE_LIST.map((t) => t.id)).size).toBe(TABLE_LIST.length);
    for (const table of TABLE_LIST) {
      const room = getRoom(table.room);
      expect(inside(room, table.position[0], table.position[1], 0.9), table.id).toBe(true);
      expect(table.name.length, table.id).toBeGreaterThan(3);
      expect(table.rules.length, table.id).toBeGreaterThan(15);
      expect(table.rules.length, table.id).toBeLessThanOrEqual(110);
    }
  });

  it('couvre blackjack, poker, roulette, craps, baccarat, bar et les objets de salle', () => {
    const kinds = new Set(TABLE_LIST.map((t) => t.kind));
    for (const kind of ['blackjack', 'poker', 'roulette', 'craps', 'baccarat', 'bar', 'fountain', 'stage', 'reception'] as const) {
      expect(kinds.has(kind), kind).toBe(true);
    }
    expect(tablesInRoom('blackjack').length).toBeGreaterThanOrEqual(3);
    expect(tablesInRoom('poker').length).toBeGreaterThanOrEqual(2);
    expect(tablesInRoom('roulette').length).toBeGreaterThanOrEqual(2);
    expect(tablesInRoom('craps').length).toBeGreaterThanOrEqual(1);
  });

  it('aucune table ne bloque l’arrivée ni ne chevauche une autre table', () => {
    for (const table of TABLE_LIST) {
      const room = getRoom(table.room);
      expect(Math.hypot(table.position[0] - room.spawn.x, table.position[1] - room.spawn.z), table.id).toBeGreaterThan(2.0);
    }
    for (let i = 0; i < TABLE_LIST.length; i++) {
      for (let j = i + 1; j < TABLE_LIST.length; j++) {
        const a = TABLE_LIST[i]!;
        const b = TABLE_LIST[j]!;
        if (a.room !== b.room) continue;
        expect(Math.hypot(a.position[0] - b.position[0], a.position[1] - b.position[1]), `${a.id}/${b.id}`).toBeGreaterThan(2.6);
      }
    }
  });

  it('les emplacements décoratifs annoncent le nom et la règle, sans « Phase 4 »', () => {
    const table = tablesInRoom('tournaments')[0]!;
    const label = tablePromptLabel(table);
    expect(label).toContain(table.name);
    expect(label).toContain(table.rules);
    expect(label).not.toContain('Phase 4');
    expect(label).not.toContain('Jouer');
  });

  it('les tables jouables (roulette, blackjack, baccarat, poker, craps) ouvrent le jeu', () => {
    for (const room of ['roulette', 'blackjack', 'vip', 'poker', 'craps'] as const) {
      for (const table of tablesInRoom(room)) {
        const playable = isPlayableTable(table) || isArcadeTableKind(table.kind) || !!table.p29Game || table.kind === 'quiz' || table.kind === 'switch' || table.kind === 'baccarat-royal' || table.kind === 'cascades' || table.kind === 'auction';
        expect(playable, table.id).toBe(true);
        if (isPlayableTable(table)) expect(playableKind(table), table.id).not.toBeNull();
        const label = tablePromptLabel(table);
        expect(label, table.id).toContain('Jouer');
        expect(label, table.id).not.toContain('Phase 4');
      }
    }
    // Salle des tournois : seul l'emplacement décoratif de la scène reste non jouable.
    for (const table of tablesInRoom('tournaments')) {
      expect(isPlayableTable(table), table.id).toBe(false);
      expect(isArcadeTableKind(table.kind), table.id).toBe(false);
      expect(tablePromptLabel(table)).not.toContain('Phase 4');
    }
    // Bar et espace social : les stands Phase 4c sont jouables et annoncent « Jouer ».
    for (const room of ['bar', 'social'] as const) {
      const arcade = tablesInRoom(room).filter((t) => isArcadeTableKind(t.kind));
      expect(arcade.length, room).toBeGreaterThan(0);
      for (const table of tablesInRoom(room)) {
        expect(isPlayableTable(table), table.id).toBe(false);
        const label = tablePromptLabel(table);
        expect(label, table.id).not.toContain('Phase 4');
        if (isArcadeTableKind(table.kind)) expect(label, table.id).toContain('Jouer');
      }
    }
    // Chaque jeu Phase 4c a au moins un emplacement 3D.
    for (const kind of ['wheel', 'highcard', 'sicbo', 'keno', 'lottery', 'challenge', 'barstop', 'target']) {
      expect(TABLE_LIST.some((t) => t.kind === kind), kind).toBe(true);
    }
  });
});
