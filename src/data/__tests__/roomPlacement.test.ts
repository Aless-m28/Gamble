import { describe, expect, it } from 'vitest';
import { ROOM_LIST, ROOM_MAP, getRoom, getZoneAt, teleportDestination, type RoomId } from '../rooms';
import {
  IDENTITY_PLACEMENT,
  ROOM_PLACEMENT,
  localToWorld,
  placementFor,
  rotateVector,
  transformBounds,
  transformDoor,
  placedBounds,
  placedSpawn,
  transformNpcDef,
  transformObstacle,
  transformSpawn,
  worldRoomState,
  worldToLocal,
  type RoomPlacement,
} from '../roomPlacement';
import { createNpcDefs } from '../../three/scenes/rooms/npcDefs';

const inside = (b: { minX: number; maxX: number; minZ: number; maxZ: number }, x: number, z: number, eps = 1e-6): boolean =>
  x >= b.minX - eps && x <= b.maxX + eps && z >= b.minZ - eps && z <= b.maxZ + eps;

/** Placement de test : rotation autour du centre de la salle + translation. */
function testPlacements(): Array<{ name: string; placement: RoomPlacement }> {
  return [
    { name: 'identity', placement: IDENTITY_PLACEMENT },
    { name: '90° + translation', placement: { x: 120, z: -45, rotation: 90 } },
    { name: '180° + translation', placement: { x: -60, z: 80, rotation: 180 } },
    { name: '270° + translation', placement: { x: 33, z: 17, rotation: 270 } },
  ];
}

describe('Moteur de plan — table de placement des 24 salles', () => {
  it('la table couvre exactement les 24 salles, sans salle manquante ni en trop', () => {
    expect(Object.keys(ROOM_PLACEMENT).sort()).toEqual(ROOM_LIST.map((r) => r.id).sort());
    for (const room of ROOM_LIST) {
      const p = placementFor(room.id);
      expect(p).toBeDefined();
      expect([0, 90, 180, 270]).toContain(p.rotation);
    }
    // Étape 2 : chaque salle est placée dans le bâtiment (une seule est l'identité : le hall).
    expect(placementFor('hall')).toEqual(IDENTITY_PLACEMENT);
    expect(new Set(ROOM_LIST.map((r) => `${placementFor(r.id).x}:${placementFor(r.id).z}:${placementFor(r.id).rotation}`)).size).toBeGreaterThanOrEqual(12);
  });

  it('chaque salle reste dans ses bornes : aire conservée, coins transformés dans le rectangle englobant', () => {
    for (const room of ROOM_LIST) {
      for (const { placement, name } of testPlacements()) {
        const local = room.bounds;
        const world = transformBounds(local, placement);
        const areaLocal = (local.maxX - local.minX) * (local.maxZ - local.minZ);
        const areaWorld = (world.maxX - world.minX) * (world.maxZ - world.minZ);
        expect(areaWorld, `${room.id} ${name}`).toBeCloseTo(areaLocal, 6);
        for (const [lx, lz] of [
          [local.minX, local.minZ],
          [local.minX, local.maxZ],
          [local.maxX, local.minZ],
          [local.maxX, local.maxZ],
        ] as Array<[number, number]>) {
          const w = localToWorld(room, lx, lz, placement);
          expect(inside(world, w.x, w.z), `${room.id} ${name} coin`).toBe(true);
          const back = worldToLocal(room, w.x, w.z, placement);
          expect(back.x).toBeCloseTo(lx, 6);
          expect(back.z).toBeCloseTo(lz, 6);
        }
      }
    }
  });

  it('chaque porte, chaque spawn et chaque état monde suit le placement', () => {
    for (const room of ROOM_LIST) {
      for (const { placement, name } of testPlacements()) {
        const bounds = transformBounds(room.bounds, placement);
        const door = transformDoor(room, placement);
        // La porte reste sur le bord de la salle (dans son rectangle).
        expect(inside(bounds, door.x, door.z, 1e-6), `${room.id} ${name} porte`).toBe(true);
        // Largeur conservée et côté tourné par quart de tour.
        expect(door.width).toBe(room.door.width);
        const sideIndex = ['north', 'west', 'south', 'east'].indexOf(room.door.side);
        const expectedSide = ['north', 'west', 'south', 'east'][(sideIndex + placement.rotation / 90) % 4];
        expect(door.side, `${room.id} ${name} côté`).toBe(expectedSide);
        // Spawn : point dans la salle transformée, orientation tournée.
        const spawn = transformSpawn(room.spawn, room.bounds, placement);
        expect(inside(bounds, spawn.x, spawn.z), `${room.id} ${name} spawn`).toBe(true);
        expect(spawn.yaw).toBeCloseTo(room.spawn.yaw + (placement.rotation * Math.PI) / 180, 6);
        // État monde cohérent avec les helpers unitaires.
        const state = worldRoomState(room);
        expect(state.bounds).toEqual(transformBounds(room.bounds, placementFor(room.id)));
        expect(state.spawn).toEqual(transformSpawn(room.spawn, room.bounds, placementFor(room.id)));
      }
    }
  });

  it('identité : bornes, porte et spawn sont inchangés', () => {
    for (const room of ROOM_LIST) {
      expect(transformBounds(room.bounds, IDENTITY_PLACEMENT)).toEqual(room.bounds);
      const door = transformDoor(room, IDENTITY_PLACEMENT);
      const wallZ = room.door.side === 'north' ? room.bounds.maxZ : room.bounds.minZ;
      expect(door.x).toBe(room.door.x);
      expect(door.z).toBe(wallZ);
      expect(door.side).toBe(room.door.side);
      expect(transformSpawn(room.spawn, room.bounds, IDENTITY_PLACEMENT)).toEqual(room.spawn);
    }
    // Chaque salle placée : spawn et porte sont dans sa zone monde.
    for (const room of ROOM_LIST) {
      const dest = teleportDestination(room.id);
      expect({ x: dest.x, z: dest.z, yaw: dest.yaw }).toEqual(placedSpawn(room));
      expect(getZoneAt(dest.x, dest.z)).toBe(room.id);
    }
    expect(getRoom('poker')).toBe(ROOM_MAP.poker);
  });

  it('la rotation d’un quart de tour est cohérente (vecteurs, yaw, aller-retour)', () => {
    expect(rotateVector(1, 0, 90)).toEqual({ x: 0, z: -1 });
    expect(rotateVector(1, 0, 180).x).toBeCloseTo(-1, 6);
    expect(rotateVector(1, 0, 270).z).toBeCloseTo(1, 6);
    expect(rotateVector(3, 4, 0)).toEqual({ x: 3, z: 4 });
  });

  it('les obstacles et les objets interactifs suivent le placement', () => {
    for (const room of ROOM_LIST) {
      const b = room.bounds;
      const offset = 1;
      const obstacle = { minX: b.minX + offset, maxX: b.minX + offset + 1.5, minZ: b.minZ + offset, maxZ: b.minZ + offset + 1.5 };
      for (const { placement, name } of testPlacements()) {
        const moved = transformObstacle(obstacle, room.bounds, placement);
        const bounds = transformBounds(room.bounds, placement);
        expect(inside(bounds, moved.minX, moved.minZ, 1e-6), `${room.id} ${name} obstacle`).toBe(true);
        expect(inside(bounds, moved.maxX, moved.maxZ, 1e-6), `${room.id} ${name} obstacle`).toBe(true);
        expect(moved.maxX - moved.minX).toBeCloseTo(1.5, 6);
        expect(moved.maxZ - moved.minZ).toBeCloseTo(1.5, 6);
      }
      // Identité : les bornes de collision ne changent pas.
      expect(transformObstacle(obstacle, room.bounds, IDENTITY_PLACEMENT)).toEqual(obstacle);
    }
  });

  it('les PNJ suivent la rotation de leur salle (chemins, positions, orientation)', () => {
    const defs = createNpcDefs();
    expect(defs.length).toBeGreaterThan(50);
    // Les PNJ réels (createNpcDefs) sont dans les bornes monde de leur salle placée.
    for (const def of defs) {
      if (def.room === 'corridor') continue;
      const room = getRoom(def.room);
      const b = placedBounds(room);
      for (const [x, z] of def.path ?? []) expect(inside(b, x, z), `${def.id} chemin`).toBe(true);
      if (def.position) expect(inside(b, def.position[0], def.position[1]), `${def.id} position`).toBe(true);
    }
    // La transformation d'une définition tourne chemin, position et yaw autour du centre de la salle.
    let roomsWithNpcs = 0;
    for (const room of ROOM_LIST) {
      const roomDefs = defs.filter((d) => d.room === room.id);
      if (roomDefs.length === 0) continue;
      roomsWithNpcs += 1;
      const sampled = roomDefs[0]!;
      const px = (room.bounds.minX + room.bounds.maxX) / 2 + 1;
      const pz = (room.bounds.minZ + room.bounds.maxZ) / 2 + 1;
      const local: typeof sampled = {
        ...sampled,
        path: sampled.path ? [[px, pz]] : undefined,
        position: sampled.position ? [px, pz] : undefined,
        yaw: 0.4,
      };
      for (const { placement, name } of testPlacements()) {
        const bounds = transformBounds(room.bounds, placement);
        const moved = transformNpcDef(local, room.bounds, placement);
        const points = [...(moved.path ?? []), ...(moved.position ? [moved.position] : [])];
        expect(points.length, `${sampled.id} points`).toBeGreaterThan(0);
        for (const [x, z] of points) expect(inside(bounds, x, z, 1e-6), `${sampled.id} ${name}`).toBe(true);
        expect(moved.yaw).toBeCloseTo(0.4 + (placement.rotation * Math.PI) / 180, 6);
        expect(local.position ?? local.path).toEqual(local.position ? [px, pz] : [[px, pz]]);
      }
    }
    expect(roomsWithNpcs).toBeGreaterThanOrEqual(12);
  });

  it('chaque identifiant de salle reste unique et les clés de sauvegarde ne changent pas', () => {
    const ids = ROOM_LIST.map((r) => r.id) as RoomId[];
    expect(new Set(ids).size).toBe(24);
    // Les identifiants existants de sauvegarde sont les mêmes qu'avant (aucun renommage).
    expect(ids).toEqual(expect.arrayContaining(['hall', 'slots', 'poker', 'bar', 'lagoon', 'cercle'] as RoomId[]));
  });
});
