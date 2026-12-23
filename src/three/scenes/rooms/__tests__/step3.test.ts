import { describe, expect, it, beforeAll } from 'vitest';
import * as THREE from 'three';
import {
  BUILDING,
  ROOM_LIST,
  ELEVATOR_SHAFT,
  MEZZANINE,
  STAIR,
  UPPER_Y,
  floorHeightAt,
  getZoneAt,
  getRoom,
  type RoomId,
} from '../../../../data/rooms';
import {
  doorOutwardNormal,
  isUpperRoom,
  placedBounds,
  placedSpawn,
  placementFor,
  transformDoor,
  transformObstacles,
} from '../../../../data/roomPlacement';
import { MaterialLibrary } from '../../../materials/MaterialLibrary';
import { SceneKit } from '../kit';
import { buildRoom } from '../roomBuilders';
import { buildShell } from '../shell';
import { CollisionSystem, type AABB } from '../../../../game/systems/CollisionSystem';
import { PLAYER } from '../../../../config/settings';

/** Stub DOM canvas minimal pour générer les textures procédurales en Node. */
beforeAll(() => {
  const ctx = new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === 'measureText') return () => ({ width: 40 });
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop() {} });
        if (prop === 'getImageData' || prop === 'createImageData') {
          return (_x: number, _y?: number, w = 1, h = 1) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
        }
        return () => {};
      },
      set() {
        return true;
      },
    },
  );
  (globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx }),
  };
});

function preset() {
  return {
    label: 'test', pixelRatio: 1, antialias: true, shadows: false, shadowMapSize: 512, bloom: false,
    bloomStrength: 0.1, bloomScale: 0.4, floorReflection: false, reflectionSize: 256, reflectionInterval: 4,
    envIntensity: 0.6, maxTouchLookSpeed: 1,
  };
}

/** Construit tous les obstacles du bâtiment (coque + salles) sans WebGL. */
function buildWorld() {
  const root = new THREE.Group();
  const obstacles: AABB[] = [];
  const interactables: import('../types').Interactable[] = [];
  const kit = new SceneKit({
    root,
    mats: new MaterialLibrary(),
    preset: preset(),
    obstacles,
    interactables,
    geos: [],
    extras: [],
    lightBudget: 4,
  });
  buildShell(kit, {} as THREE.WebGLRenderer);
  const shellCount = obstacles.length;
  for (const room of ROOM_LIST) {
    if (room.id === 'hall') continue;
    const roomRoot = new THREE.Group();
    const roomObs: AABB[] = [];
    const roomKit = new SceneKit({
      root: roomRoot,
      mats: new MaterialLibrary(),
      preset: preset(),
      obstacles: roomObs,
      interactables: [],
      geos: [],
      extras: [],
      lightBudget: 1,
    });
    buildRoom(roomKit, room);
    const placed = transformObstacles(roomObs, room.bounds, placementFor(room.id));
    const level = isUpperRoom(room.id) ? 1 : 0;
    for (const o of placed) obstacles.push({ ...o, level });
  }
  return { obstacles, interactables, kit, shellCount };
}

/** Passe le joueur en cercle contre les obstacles d'un niveau. */
function passable(col: CollisionSystem, x: number, z: number): boolean {
  const p = col.resolveCircle({ x, z }, PLAYER.radius);
  return Math.abs(p.x - x) < 1e-4 && Math.abs(p.z - z) < 1e-4;
}

/** Parcours en largeur sur une grille fine : renvoie les cellules atteintes depuis le départ. */
function flood(col: CollisionSystem, start: { x: number; z: number }, step = 0.5): { x: number; z: number }[] {
  const key = (ix: number, iz: number) => `${ix},${iz}`;
  const minX = BUILDING.minX - 2;
  const minZ = BUILDING.minZ - 2;
  const ix0 = Math.round((start.x - minX) / step);
  const iz0 = Math.round((start.z - minZ) / step);
  const startPos = { x: minX + ix0 * step, z: minZ + iz0 * step };
  const out: { x: number; z: number }[] = [];
  if (!passable(col, startPos.x, startPos.z)) {
    // Point de départ trop proche d'un meuble : on tente le point exact.
    if (!passable(col, start.x, start.z)) return out;
    out.push(start);
  }
  const seen = new Set<string>();
  const queue: Array<[number, number]> = [[ix0, iz0]];
  seen.add(key(ix0, iz0));
  while (queue.length) {
    const [ix, iz] = queue.shift()!;
    const x = minX + ix * step;
    const z = minZ + iz * step;
    if (passable(col, x, z)) out.push({ x, z });
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = ix + dx;
      const nz = iz + dz;
      const k = key(nx, nz);
      if (seen.has(k)) continue;
      const px = minX + nx * step;
      const pz = minZ + nz * step;
      if (px < BUILDING.minX - 1 || px > BUILDING.maxX + 1 || pz < BUILDING.minZ - 1 || pz > BUILDING.maxZ + 1) continue;
      seen.add(k);
      if (passable(col, px, pz)) queue.push([nx, nz]);
    }
  }
  return out;
}

function nearestDist(cells: { x: number; z: number }[], target: { x: number; z: number }): number {
  let best = Infinity;
  for (const c of cells) {
    const d = Math.hypot(c.x - target.x, c.z - target.z);
    if (d < best) best = d;
  }
  return best;
}

describe('Étape 3 — étage praticable', () => {
  it('construit les obstacles du bâtiment', () => {
    const { obstacles, shellCount, kit } = buildWorld();
    expect(shellCount).toBeGreaterThan(50);
    expect(obstacles.length).toBeGreaterThan(200);
    expect(kit.elevator).not.toBeNull();
  });

  it('parcours à pied : le hall atteint chaque porte du rez-de-chaussée sans traverser de géométrie', () => {
    const { obstacles } = buildWorld();
    const col = new CollisionSystem(obstacles);
    col.setLevel(0);
    const start = placedSpawn(getRoom('hall'));
    const reached = flood(col, start);
    expect(reached.length).toBeGreaterThan(1000);
    // Chaque porte de salle du rez-de-chaussée doit être approchable (à moins d'1 m du battant).
    for (const room of ROOM_LIST) {
      if (room.id === 'hall' || isUpperRoom(room.id)) continue;
      const door = transformDoor(room, placementFor(room.id));
      const d = nearestDist(reached, door);
      expect(d, `porte ${room.id}`).toBeLessThanOrEqual(1.6);
      // Et la salle elle-même est atteignable depuis l'intérieur (spawn de la salle).
      const spawn = placedSpawn(room);
      expect(nearestDist(reached, spawn), `intérieur ${room.id}`).toBeLessThanOrEqual(1.6);
    }
  });

  it("parcours à pied : l'étage dessert les 5 salles du haut par le couloir et la mezzanine", () => {
    const { obstacles } = buildWorld();
    const col = new CollisionSystem(obstacles);
    col.setLevel(1);
    // Départ en haut de l'escalier, sur la mezzanine.
    const top = { x: (STAIR.minX + STAIR.maxX) / 2, z: STAIR.topZ - 0.6 };
    expect(floorHeightAt(top.x, top.z, UPPER_Y)).toBe(UPPER_Y);
    const reached = flood(col, top);
    expect(reached.length).toBeGreaterThan(500);
    for (const room of ROOM_LIST.filter((r) => isUpperRoom(r.id))) {
      const door = transformDoor(room, placementFor(room.id));
      expect(nearestDist(reached, door), `porte étage ${room.id}`).toBeLessThanOrEqual(1.6);
      const spawn = placedSpawn(room);
      expect(nearestDist(reached, spawn), `intérieur étage ${room.id}`).toBeLessThanOrEqual(1.6);
    }
    // Ascenseur : palier d'étage accessible depuis la mezzanine et depuis le couloir.
    const callUpper = { x: ELEVATOR_SHAFT.maxX + 0.5, z: (ELEVATOR_SHAFT.minZ + ELEVATOR_SHAFT.maxZ) / 2 };
    expect(nearestDist(reached, callUpper)).toBeLessThanOrEqual(1.2);
  });

  it('collisions verticales : sol de la mezzanine, garde-corps et ouverture de l’escalier', () => {
    const { obstacles } = buildWorld();
    const col = new CollisionSystem(obstacles);
    const { minX, maxX, minZ, maxZ } = MEZZANINE;
    // Sur la mezzanine, le sol est à UPPER_Y ; depuis le rez, impossible d'y monter d'un coup.
    expect(floorHeightAt((minX + maxX) / 2, (minZ + maxZ) / 2, UPPER_Y)).toBe(UPPER_Y);
    expect(floorHeightAt((minX + maxX) / 2, (minZ + maxZ) / 2, 0)).toBe(0);
    // Le garde-corps sud bloque le passage vers le hall (sauf ouverture de l'escalier).
    col.setLevel(1);
    let p = { x: -2, z: maxZ - 0.5 };
    for (let i = 0; i < 80; i++) p = col.move(p, { x: 0, z: 0.06 }, PLAYER.radius);
    expect(p.z).toBeLessThanOrEqual(maxZ - PLAYER.radius + 0.01);
    // L'ouverture de l'escalier laisse passer.
    const sx = (STAIR.minX + STAIR.maxX) / 2;
    p = { x: sx, z: STAIR.topZ - 0.3 };
    for (let i = 0; i < 20; i++) p = col.move(p, { x: 0, z: 0.06 }, PLAYER.radius);
    expect(p.z).toBeGreaterThan(STAIR.topZ + 0.2);
    // Escalier : hauteur croissante du nord (haut) au sud (bas).
    const hTop = floorHeightAt(sx, STAIR.topZ + 0.1, 4);
    const hMid = floorHeightAt(sx, (STAIR.topZ + STAIR.bottomZ) / 2, 4);
    const hBot = floorHeightAt(sx, STAIR.bottomZ - 0.1, 4);
    expect(hTop).toBeGreaterThan(3.5);
    expect(hMid).toBeGreaterThan(1);
    expect(hMid).toBeLessThan(3);
    expect(hBot).toBeLessThan(0.5);
    // Les balustrades bloquent sur les côtés de l'escalier.
    col.setLevel(0);
    p = { x: sx, z: STAIR.topZ + 2 };
    for (let i = 0; i < 60; i++) p = col.move(p, { x: 0.06, z: 0 }, PLAYER.radius);
    expect(p.x).toBeLessThanOrEqual(STAIR.maxX);
    // Zones : l'étage est séparé du rez.
    expect(getZoneAt(-14.5, 8.4, 1)).toBe('corridor');
    expect(getZoneAt(-14.5, 8.4, 0)).toBe('hall');
  });

  it('ascenseur : appel, portes, montée, portes ouvertes à l’étage puis descente', () => {
    const { kit } = buildWorld();
    const ev = kit.elevator!;
    const cx = (ELEVATOR_SHAFT.minX + ELEVATOR_SHAFT.maxX) / 2;
    const cz = (ELEVATOR_SHAFT.minZ + ELEVATOR_SHAFT.maxZ) / 2;
    const outside = { x: ELEVATOR_SHAFT.maxX + 0.45, z: cz };
    // Appel depuis le palier du rez-de-chaussée.
    ev.interact(outside.x, outside.z, 0);
    for (let i = 0; i < 240; i++) ev.update(1 / 60);
    expect(ev.doorOpenFraction()).toBeGreaterThan(0.85);
    expect(ev.cabinY()).toBe(0);
    expect(ev.floor()).toBe(0);
    // On entre et on lance la montée.
    expect(ev.isInside(cx, cz)).toBe(true);
    ev.interact(cx, cz, 0);
    for (let i = 0; i < 360; i++) ev.update(1 / 60);
    expect(ev.cabinY()).toBe(UPPER_Y);
    expect(ev.floor()).toBe(1);
    expect(ev.doorOpenFraction()).toBeGreaterThan(0.85);
    // Appel depuis le palier de l'étage : les portes restent ouvertes, la cabine est là.
    ev.interact(outside.x, outside.z, UPPER_Y);
    for (let i = 0; i < 120; i++) ev.update(1 / 60);
    expect(ev.doorOpenFraction()).toBeGreaterThan(0.85);
    expect(ev.cabinY()).toBe(UPPER_Y);
    // Descente.
    ev.interact(cx, cz, UPPER_Y);
    for (let i = 0; i < 360; i++) ev.update(1 / 60);
    expect(ev.cabinY()).toBe(0);
    expect(ev.floor()).toBe(0);
    expect(ev.doorOpenFraction()).toBeGreaterThan(0.85);
  });

  it('PNJ des salles du haut et plan à deux niveaux', () => {
    const { obstacles } = buildWorld();
    // Les bornes des salles du haut restent dans le bâtiment.
    for (const room of ROOM_LIST.filter((r) => isUpperRoom(r.id))) {
      const b = placedBounds(room);
      expect(b.minX).toBeGreaterThanOrEqual(BUILDING.minX);
      expect(b.maxX).toBeLessThanOrEqual(BUILDING.maxX);
      const n = doorOutwardNormal(room.door.side, placementFor(room.id).rotation);
      expect(Math.hypot(n[0], n[1])).toBeCloseTo(1, 5);
      expect(obstacles.filter((o) => o.level === 1).length).toBeGreaterThan(50);
    }
    const ids: RoomId[] = ['astral', 'vista', 'belvedere', 'highroller', 'turf'];
    expect(ids.every((id) => isUpperRoom(id))).toBe(true);
  });
});
