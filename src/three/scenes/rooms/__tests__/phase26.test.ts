import { describe, expect, it, beforeAll } from 'vitest';
import * as THREE from 'three';
import { ROOM_LIST, getRoom, getZoneAt } from '../../../../data/rooms';
import { placedBounds, placedSpawn } from '../../../../data/roomPlacement';
import { TABLE_LIST } from '../../../../data/tables';
import { TABLE_LIMITS_BELVEDERE } from '../../../../games/tableStore';
import { MODEL_NAMES } from '../../../assets/ModelLibrary';
import { createNpcDefs } from '../npcDefs';
import { ROOM_ART, VISUAL_BUDGET } from '../artDirection';
import { MaterialLibrary } from '../../../materials/MaterialLibrary';
import { SceneKit } from '../kit';
import { buildRoom } from '../roomBuilders';
import { mergeStaticMeshes } from '../../staticMerge';

/** Stub DOM canvas minimal pour les textures procédurales. */
beforeAll(() => {
  const ctx = new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === 'measureText') return () => ({ width: 40 });
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop() {} });
        if (prop === 'getImageData' || prop === 'createImageData') {
          return (_x: number, _y?: number, w = 1, h = 1) => {
            const width = _y === undefined ? _x : w;
            const height = _y === undefined ? _y === undefined ? _x : h : h;
            return { data: new Uint8ClampedArray(width * height * 4), width, height };
          };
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

interface Stats { meshes: number; triangles: number; lights: number; materials: number; drawCalls: number }

function statsFor(obj: THREE.Object3D): Stats {
  let meshes = 0;
  let triangles = 0;
  let lights = 0;
  let drawCalls = 0;
  const mats = new Set<THREE.Material>();
  obj.traverse((o) => {
    if ((o as THREE.Light).isLight) lights += 1;
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    meshes += 1;
    const mat = m.material;
    if (Array.isArray(mat)) {
      drawCalls += mat.length;
      for (const x of mat) mats.add(x);
    } else if (mat) {
      drawCalls += 1;
      mats.add(mat);
    }
    const geo = m.geometry as THREE.BufferGeometry | undefined;
    if (geo) triangles += Math.floor((geo.index ? geo.index.count : (geo.getAttribute('position')?.count ?? 0)) / 3);
  });
  return { meshes, triangles, lights, materials: mats.size, drawCalls };
}

function buildBelvedere(lightBudget = 2): { decor: Stats; total: Stats; root: THREE.Group; obstacles: number } {
  const room = getRoom('belvedere');
  const mats = new MaterialLibrary();
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const extras: Array<{ dispose(): void }> = [];
  const obstacles: Array<{ x: number; z: number; hx: number; hz: number }> = [];
  const kit = new SceneKit({
    root,
    mats,
    preset: {
      label: 'test', pixelRatio: 1, antialias: true, shadows: true, shadowMapSize: 512,
      bloom: false, bloomStrength: 0.1, bloomScale: 0.4, floorReflection: false,
      reflectionSize: 256, reflectionInterval: 4, envIntensity: 0.6, maxTouchLookSpeed: 1,
    },
    obstacles: obstacles as never,
    interactables: [],
    geos,
    extras,
    lightBudget,
  });
  buildRoom(kit, room);
  for (const machine of kit.machines) root.remove(machine.group);
  mergeStaticMeshes(root, geos);
  const decor = statsFor(root);
  for (const machine of kit.machines) {
    mergeStaticMeshes(machine.group, geos);
    root.add(machine.group);
  }
  return { decor, total: statsFor(root), root, obstacles: obstacles.length };
}

describe('Phase 26 — Le Belvédère : 15e salle haute limite, vitrée sur la ville de nuit', () => {
  it('expose la 15e salle à l’est du bâtiment, arrivée, carte 10 × 3 et direction artistique', () => {
    expect(ROOM_LIST).toHaveLength(24);
    const room = getRoom('belvedere');
    expect(room.name).toBe('Le Belvédère');
    expect(room.bounds).toEqual({ minX: 68, maxX: 84, minZ: -27, maxZ: -3 });
    expect(room.door).toEqual({ x: 76, width: 4, side: 'north' });
    const spawn = placedSpawn(room);
    expect(getZoneAt(spawn.x, spawn.z)).toBe('belvedere');
    expect(getZoneAt(-15, -55)).toBe('belvedere');
    expect(ROOM_ART.belvedere).toBeDefined();
    expect(ROOM_ART.belvedere.fogDensity).toBeGreaterThan(0.006);
    expect(room.map.col + room.map.span).toBeLessThanOrEqual(10);
  });

  it('4 tables neuves : deux blackjacks haute limite, une roulette européenne, un baccara', () => {
    const tables = TABLE_LIST.filter((t) => t.room === 'belvedere');
    expect(tables).toHaveLength(4);
    expect(tables.filter((t) => t.kind === 'blackjack')).toHaveLength(2);
    expect(tables.filter((t) => t.kind === 'roulette')).toHaveLength(1);
    expect(tables.filter((t) => t.kind === 'baccarat')).toHaveLength(1);
    expect(new Set(tables.map((t) => t.id))).toEqual(new Set(['belvedere-blackjack-1', 'belvedere-blackjack-2', 'belvedere-roulette', 'belvedere-baccarat']));
    for (const t of tables) {
      const limits = TABLE_LIMITS_BELVEDERE[t.kind as keyof typeof TABLE_LIMITS_BELVEDERE];
      expect(limits).toBeDefined();
      expect(limits!.min).toBeGreaterThanOrEqual(35);
      expect(limits!.max).toBeGreaterThanOrEqual(5000);
      const [x, z] = t.position;
      expect(x).toBeGreaterThan(roomBounds().minX);
      expect(x).toBeLessThan(roomBounds().maxX);
      expect(z).toBeGreaterThan(roomBounds().minZ);
      expect(z).toBeLessThan(roomBounds().maxZ);
    }
    expect(TABLE_LIMITS_BELVEDERE.roulette!.max).toBe(10_000);
    expect(TABLE_LIMITS_BELVEDERE.blackjack!.min).toBeGreaterThanOrEqual(100);
  });

  it('croupiers dédiés (un par table), joueurs et invités dans la salle', () => {
    const defs = createNpcDefs().filter((d) => d.room === 'belvedere');
    const dealers = defs.filter((d) => d.role === 'dealer');
    expect(dealers).toHaveLength(4);
    expect(new Set(dealers.map((d) => d.id))).toEqual(new Set(['belvedere-dealer-bj1', 'belvedere-dealer-bj2', 'belvedere-dealer-roulette', 'belvedere-dealer-baccarat']));
    const pb = placedBounds(getRoom('belvedere'));
    for (const d of dealers) {
      expect(d.pose).toBe('stand');
      const [x, z] = d.position!;
      expect(x).toBeGreaterThan(pb.minX);
      expect(x).toBeLessThan(pb.maxX);
      expect(z).toBeGreaterThan(pb.minZ);
      expect(z).toBeLessThan(pb.maxZ);
    }
    expect(defs.some((d) => d.id.startsWith('belvedere-player-'))).toBe(true);
    expect(defs.some((d) => d.id.startsWith('belvedere-guest-'))).toBe(true);
  });

  it('moquette et tapis Blender déclarés dans la bibliothèque de modèles (GLB + repli)', () => {
    expect(MODEL_NAMES).toContain('belvedere_carpet');
    expect(MODEL_NAMES).toContain('belvedere_rug');
  });

  it('budget de rendu : moins de 200 draw calls pour la salle et ses 4 tables, 2 lumières max', () => {
    const lightBudget = 2;
    const { decor, total, root, obstacles } = buildBelvedere(lightBudget);
    // eslint-disable-next-line no-console
    console.log('P26BELVEDERE', JSON.stringify({ decor, total, obstacles }));
    expect(total.drawCalls).toBeLessThan(200);
    expect(decor.meshes).toBeLessThanOrEqual(VISUAL_BUDGET.maxMeshesPerRoom + 80);
    expect(total.meshes).toBeLessThanOrEqual(200);
    expect(total.lights).toBeLessThanOrEqual(lightBudget);
    expect(total.triangles).toBeLessThanOrEqual(VISUAL_BUDGET.maxTrianglesPerRoom + 60_000);
    // Les colonnes et les tables posent des collisions : le joueur ne traverse rien.
    expect(obstacles).toBeGreaterThanOrEqual(8);
    expect(root.children.length).toBeGreaterThan(10);
  });
});

function roomBounds() {
  return getRoom('belvedere').bounds;
}
