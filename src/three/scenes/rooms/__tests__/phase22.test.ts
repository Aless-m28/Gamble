import { describe, expect, it, beforeAll } from 'vitest';
import * as THREE from 'three';
import { ROOM_LIST } from '../../../../data/rooms';
import { MaterialLibrary } from '../../../materials/MaterialLibrary';
import { SceneKit } from '../kit';
import { buildRoom } from '../roomBuilders';
import { mergeStaticMeshes } from '../../staticMerge';
import { ROOM_ART, VISUAL_BUDGET, roomFog } from '../artDirection';
import { MAX_PARTICLES, burstCount } from '../../../../vfx/particles';

/** Stub DOM canvas minimal pour générer les textures procédurales en Node. */
beforeAll(() => {
  const ctx = new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === 'measureText') return () => ({ width: 40 });
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
          return () => ({ addColorStop() {} });
        }
        if (prop === 'getImageData' || prop === 'createImageData') {
          return (_x: number, _y?: number, w = 1, h = 1) => {
            const width = _y === undefined ? _x : w;
            const height = _y === undefined ? _x : h;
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

interface Stats {
  meshes: number;
  triangles: number;
  lights: number;
  materials: number;
}

function statsFor(obj: THREE.Object3D): Stats {
  let meshes = 0;
  let triangles = 0;
  let lights = 0;
  const mats = new Set<THREE.Material>();
  obj.traverse((o) => {
    if ((o as THREE.Light).isLight) lights += 1;
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    meshes += 1;
    const geo = m.geometry as THREE.BufferGeometry | undefined;
    if (geo) triangles += Math.floor((geo.index ? geo.index.count : (geo.getAttribute('position')?.count ?? 0)) / 3);
    const mat = m.material;
    if (Array.isArray(mat)) for (const x of mat) mats.add(x);
    else if (mat) mats.add(mat);
  });
  return { meshes, triangles, lights, materials: mats.size };
}

function buildRoomScene(mats: MaterialLibrary, roomId: string): { decor: Stats; total: Stats; machines: number } {
  const room = ROOM_LIST.find((r) => r.id === roomId)!;
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const extras: Array<{ dispose(): void }> = [];
  const kit = new SceneKit({
    root,
    mats,
    preset: {
      label: 'test',
      pixelRatio: 1,
      antialias: true,
      shadows: true,
      shadowMapSize: 512,
      bloom: false,
      bloomStrength: 0.1,
      bloomScale: 0.4,
      floorReflection: false,
      reflectionSize: 256,
      reflectionInterval: 4,
      envIntensity: 0.6,
      maxTouchLookSpeed: 1,
    },
    obstacles: [],
    interactables: [],
    geos,
    extras,
    lightBudget: roomId === 'slots' ? 3 : 2,
  });
  buildRoom(kit, room);
  for (const machine of kit.machines) root.remove(machine.group);
  mergeStaticMeshes(root, geos);
  // Étape 7 : comme HallScene, fusionner les PNJ statiques de table poker par table.
  root.traverse((o) => { if (o.name === 'StaticTableNpcs') mergeStaticMeshes(o, geos); });
  const decor = statsFor(root);
  for (const machine of kit.machines) {
    mergeStaticMeshes(machine.group, geos);
    root.add(machine.group);
  }
  return { decor, total: statsFor(root), machines: kit.machines.length };
}

describe('Phase 22 — direction artistique et budget visuel', () => {
  it('définit une palette unique (noir profond + 2 accents) et une brume légère par salle', () => {
    expect(Object.keys(ROOM_ART).sort()).toEqual(ROOM_LIST.map((r) => r.id).sort());
    for (const room of ROOM_LIST) {
      const art = ROOM_ART[room.id];
      expect(art.fogDensity).toBeGreaterThan(0.004);
      expect(art.fogDensity).toBeLessThanOrEqual(0.015);
      expect(art.accent).not.toBe(art.accent2);
      expect(art.upper).toBeLessThan(0x202020);
      const fog = roomFog(room.id);
      expect(fog.color).toBe(art.fogColor);
    }
  });

  it('respecte le budget visuel par salle : lumières, matériaux, maillages et triangles', () => {
    const mats = new MaterialLibrary();
    const rows: Array<{ id: string; decor: Stats; total: Stats; machines: number }> = [];
    for (const room of ROOM_LIST) {
      const { decor, total, machines } = buildRoomScene(mats, room.id);
      rows.push({ id: room.id, decor, total, machines });
      // Budget absolu : 2 lumières, 55 maillages, 50 000 triangles, 55 matériaux (décor).
      expect(total.lights, `${room.id} lumières`).toBeLessThanOrEqual(VISUAL_BUDGET.maxLightsPerRoom);
      expect(decor.lights, `${room.id} lumières décor`).toBeLessThanOrEqual(VISUAL_BUDGET.maxLightsPerRoom);
      expect(decor.materials, `${room.id} matériaux`).toBeLessThanOrEqual(VISUAL_BUDGET.maxMaterialsPerRoom);
      expect(decor.meshes, `${room.id} maillages`).toBeLessThanOrEqual(VISUAL_BUDGET.maxMeshesPerRoom);
      expect(decor.triangles, `${room.id} triangles`).toBeLessThanOrEqual(VISUAL_BUDGET.maxTrianglesPerRoom);
      // Salle des machines (Phase 23) : 12 machines légères, < 150 draw calls et < 150 000 triangles.
      if (room.id === 'slots') {
        expect(machines).toBe(12);
        expect(total.meshes).toBeLessThanOrEqual(VISUAL_BUDGET.maxSlotsMeshes);
        expect(total.triangles).toBeLessThanOrEqual(VISUAL_BUDGET.maxSlotsTriangles);
      } else {
        expect(machines).toBe(0);
      }
    }
    // Chaque salle existe bien dans le relevé (13 salles).
    expect(rows).toHaveLength(ROOM_LIST.length);
    // eslint-disable-next-line no-console
    console.info('P22STATS ' + JSON.stringify(rows));
    // eslint-disable-next-line no-console
    console.info(JSON.stringify(rows));
  });

  it('réduit le bruit des particules (plafond 24, jackpot compris)', () => {
    expect(MAX_PARTICLES).toBe(24);
    for (const kind of ['win', 'bigwin', 'jackpot', 'achievement', 'level', 'chip'] as const) {
      expect(burstCount(kind, false)).toBeLessThanOrEqual(MAX_PARTICLES);
      expect(burstCount(kind, true)).toBeLessThanOrEqual(burstCount(kind, false));
    }
    expect(burstCount('jackpot', false)).toBe(24);
  });
});
