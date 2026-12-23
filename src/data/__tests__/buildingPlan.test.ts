import { describe, expect, it } from 'vitest';
import {
  CORRIDOR_RECTS,
  HALL_NORTH_OPENING,
  HUB,
  ROOM_LIST,
  SECOND_ROTUNDA,
  WING_CORRIDORS,
  getRoom,
  getZoneAt,
} from '../rooms';
import { doorOutwardNormal, placedBounds, placedSpawn, placementFor, transformDoor } from '../roomPlacement';
import { roomsOfWing } from '../casinoPlan';

const overlap = (a: { minX: number; maxX: number; minZ: number; maxZ: number }, b: typeof a) =>
  Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > 0.001 && Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ) > 0.001;

describe('Étape 2 — nouvelle coque : rotonde, trois ailes, salles placées', () => {
  it('une rotonde d’accueil centrale au nord du hall, prolongée par une rotonde secondaire', () => {
    expect(HUB).toMatchObject({ id: 'hub', minX: -7, maxX: 7, minZ: -13, maxZ: 3 });
    expect(SECOND_ROTUNDA).toMatchObject({ id: 'rotunda', minX: -7, maxX: 7, minZ: -102, maxZ: -88 });
    // Le hall (identité) garde la façade sud, le parvis et son ouverture vers la rotonde.
    expect(getRoom('hall').bounds).toEqual({ minX: -16, maxX: 16, minZ: 3, maxZ: 22 });
    expect(placementFor('hall')).toEqual({ x: 0, z: 0, rotation: 0 });
    expect(HALL_NORTH_OPENING).toEqual({ minX: -3, maxX: 3 });
    expect(getZoneAt(0, 12)).toBe('hall');
    expect(getZoneAt(0, 30)).toBeNull();
  });

  it('trois ailes courtes perpendiculaires (ouest, est, nord), aucune ne traverse le bâtiment', () => {
    expect(WING_CORRIDORS.map((c) => c.id)).toEqual(['west', 'east', 'north']);
    const [west, east, north] = WING_CORRIDORS as [typeof HUB, typeof HUB, typeof HUB];
    expect(west.maxX).toBeLessThanOrEqual(HUB.minX);
    expect(east.minX).toBeGreaterThanOrEqual(HUB.maxX);
    expect(north.maxZ).toBeLessThanOrEqual(HUB.minZ);
    // Aucun couloir ne relie les deux bords du bâtiment.
    for (const c of WING_CORRIDORS) {
      expect(c.maxX - c.minX).toBeLessThan(100);
      expect(c.maxZ - c.minZ).toBeLessThan(100);
    }
  });

  it('les 24 salles sont réparties par thème sur les trois ailes, chacune une seule fois', () => {
    const wings = ['machines', 'tables', 'prestige'] as const;
    const all = wings.flatMap((w) => roomsOfWing(w));
    expect(all).toHaveLength(23);
    expect(new Set(all).size).toBe(23);
    expect(roomsOfWing('entree')).toEqual(['hall']);
    expect(roomsOfWing('machines').length).toBeGreaterThanOrEqual(6);
    expect(roomsOfWing('tables').length).toBeGreaterThanOrEqual(6);
    expect(roomsOfWing('prestige').length).toBeGreaterThanOrEqual(6);
    for (const room of ROOM_LIST) {
      if (room.id === 'hall') continue;
      expect(getZoneAt(placedSpawn(room).x, placedSpawn(room).z)).toBe(room.id);
    }
  });

  it('aucune salle ne chevauche une autre salle, un couloir, la rotonde ou le hall', () => {
    const rooms = ROOM_LIST.map((r) => ({ id: r.id, b: placedBounds(r) }));
    for (let i = 0; i < rooms.length; i++) {
      for (let j = i + 1; j < rooms.length; j++) {
        expect(overlap(rooms[i]!.b, rooms[j]!.b), `${rooms[i]!.id} / ${rooms[j]!.id}`).toBe(false);
      }
      for (const c of CORRIDOR_RECTS) expect(overlap(rooms[i]!.b, c), `${rooms[i]!.id} / ${c.id}`).toBe(false);
    }
  });

  it('chaque porte donne dans un couloir ou une rotonde, jamais dans un mur', () => {
    for (const room of ROOM_LIST) {
      if (room.id === 'hall') continue;
      const placement = placementFor(room.id);
      const door = transformDoor(room, placement);
      const n = doorOutwardNormal(room.door.side, placement.rotation);
      // La porte est sur le bord de la salle.
      const b = placedBounds(room);
      const onEdge = Math.abs(door.x - b.minX) < 0.01 || Math.abs(door.x - b.maxX) < 0.01 || Math.abs(door.z - b.minZ) < 0.01 || Math.abs(door.z - b.maxZ) < 0.01;
      expect(onEdge, room.id).toBe(true);
      expect(getZoneAt(door.x - n[0] * 0.05, door.z - n[1] * 0.05), `${room.id} mur`).toBe(room.id);
      // Le pas suivant est dans le couloir (ou la rotonde).
      expect(getZoneAt(door.x + n[0] * 0.7, door.z + n[1] * 0.7), `${room.id} couloir`).toBe('corridor');
      // Le centre de la porte n'est pas sur un autre mur que celui de la salle.
      const inCorridor = CORRIDOR_RECTS.find((c) => {
        const px = door.x + n[0] * 0.7;
        const pz = door.z + n[1] * 0.7;
        return px >= c.minX && px <= c.maxX && pz >= c.minZ && pz <= c.maxZ;
      });
      expect(inCorridor, room.id).toBeDefined();
    }
  });

  it('les couloirs et rotondes forment un réseau continu relié au hall', () => {
    const rects = CORRIDOR_RECTS.map((r) => ({ ...r }));
    const hall = placedBounds(getRoom('hall'));
    interface Node { id: string; minX: number; maxX: number; minZ: number; maxZ: number }
    const nodes: Node[] = [{ id: 'hall', ...hall }, ...rects];
    const touch = (a: Node, b: Node) => {
      const xOverlap = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
      const zOverlap = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
      const xTouch = Math.abs(a.maxX - b.minX) < 0.01 || Math.abs(b.maxX - a.minX) < 0.01;
      const zTouch = Math.abs(a.maxZ - b.minZ) < 0.01 || Math.abs(b.maxZ - a.minZ) < 0.01;
      return (xTouch && zOverlap > 0.5) || (zTouch && xOverlap > 0.5) || (xOverlap > 0.5 && zOverlap > 0.5);
    };
    const seen = new Set<string>(['hall']);
    const queue = ['hall'];
    while (queue.length) {
      const id = queue.shift()!;
      const cur = nodes.find((n) => n.id === id)!;
      for (const n of nodes) if (!seen.has(n.id) && touch(cur, n)) { seen.add(n.id); queue.push(n.id); }
    }
    expect([...seen].sort()).toEqual(['east', 'hall', 'hub', 'north', 'rotunda', 'west']);
  });

  it('les salles des ailes perpendiculaires sont tournées d’un quart de tour', () => {
    const rotations = new Set(ROOM_LIST.map((r) => placementFor(r.id).rotation));
    for (const r of [0, 90, 180, 270] as const) expect(rotations.has(r), `rotation ${r}`).toBe(true);
    // L'aile ouest est horizontale, l'aile nord verticale : leurs salles ont des orientations différentes.
    const westRoom = getRoom('slots');
    const northRoom = getRoom('prestige');
    expect(placementFor(westRoom.id).rotation).not.toBe(placementFor(northRoom.id).rotation);
  });
});
