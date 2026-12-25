import { describe, expect, it, beforeAll } from 'vitest';
import * as THREE from 'three';
import { BUILDING, CERCLE_MIN_BALANCE, CORRIDOR, ROOM_LIST, ROOM_MAP, getRoom, getZoneAt } from '../../../../data/rooms';
import { placedBounds } from '../../../../data/roomPlacement';
import { TABLE_LIST, getTable, tablePromptLabel, tablesInRoom } from '../../../../data/tables';
import { MaterialLibrary } from '../../../materials/MaterialLibrary';
import { SceneKit } from '../kit';
import { buildRoom } from '../roomBuilders';
import { mergeStaticMeshes } from '../../staticMerge';
import { ROOM_ART } from '../artDirection';
import { ROOM_SIGN } from '../shell';
import { createNpcDefs } from '../npcDefs';
import { ambienceTheme, stepSurfaceFor } from '../../../../audio/settings';
import { isTopCameraKind, tableCameraKindFor } from '../../../../game/camera/tableCamera';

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
            const height = _y === undefined ? h : h;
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

interface MeshStats {
  meshes: number;
  triangles: number;
  lights: number;
  materials: number;
}

function countVisible(root: THREE.Object3D): { drawCalls: number; triangles: number } {
  let drawCalls = 0;
  let triangles = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    drawCalls += 1;
    const geo = m.geometry as THREE.BufferGeometry;
    triangles += Math.floor((geo.index ? geo.index.count : (geo.getAttribute('position')?.count ?? 0)) / 3);
  });
  return { drawCalls, triangles };
}

function buildScene() {
  const room = getRoom('cercle');
  const root = new THREE.Group();
  const obstacles: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
  const interactables: import('../types').Interactable[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const extras: Array<{ dispose(): void }> = [];
  const kit = new SceneKit({
    root,
    mats: new MaterialLibrary(),
    preset: {
      label: 'test', pixelRatio: 1, antialias: true, shadows: true, shadowMapSize: 512, bloom: false,
      bloomStrength: 0.1, bloomScale: 0.4, floorReflection: false, reflectionSize: 256, reflectionInterval: 4,
      envIntensity: 0.6, maxTouchLookSpeed: 1,
    },
    obstacles,
    interactables,
    geos,
    extras,
    lightBudget: 2,
  });
  buildRoom(kit, room);
  kit.animations.forEach((fn) => fn(0.016, 1.5));
  mergeStaticMeshes(root, geos);
  root.updateMatrixWorld(true);
  const stats: MeshStats = { meshes: 0, triangles: 0, lights: 0, materials: 0 };
  const mats = new Set<THREE.Material>();
  root.traverse((o) => {
    if ((o as THREE.Light).isLight) stats.lights += 1;
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    stats.meshes += 1;
    const geo = m.geometry as THREE.BufferGeometry;
    stats.triangles += Math.floor((geo.index ? geo.index.count : (geo.getAttribute('position')?.count ?? 0)) / 3);
    const mat = m.material;
    const list = Array.isArray(mat) ? mat : [mat];
    for (const x of list) mats.add(x);
  });
  stats.materials = mats.size;
  const high = countVisible(root);
  // Qualité faible : HallScene masque les maillages dont le matériau porte p32LowHide.
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.Material | undefined;
    if (mat && !Array.isArray(mat) && mat.userData && mat.userData.p32LowHide) m.visible = false;
  });
  const low = countVisible(root);
  return { root, obstacles, interactables, animations: kit.animations.length, stats, high, low };
}

describe('Étape 2 — Le Cercle, 24e salle (club privé années 20)', () => {
  it('ajoute Le Cercle au bâtiment, au plan et au voyage rapide', () => {
    expect(ROOM_LIST).toHaveLength(24);
    const room = getRoom('cercle');
    expect(room.name).toBe('Le Cercle');
    expect(room.bounds).toEqual({ minX: 132, maxX: 144, minZ: -27, maxZ: -3 });
    expect(room.door).toEqual({ x: 138, width: 4, side: 'north' });
    expect(room.spawn).toEqual({ x: 138, z: -5.5, yaw: 0 });
    expect(room.map).toEqual({ col: 14, row: 0, span: 1 });
    expect(BUILDING.maxX).toBe(144);
    expect(CORRIDOR.maxX).toBe(144);
    expect(CERCLE_MIN_BALANCE).toBe(20_000);
    expect(getZoneAt(58, 10)).toBe('cercle');
    expect(ROOM_MAP.cercle).toBe(room);
    expect(ROOM_SIGN.cercle.main).toBe('LE CERCLE');
    expect(ROOM_ART.cercle.accent).toBe(room.accent);
    expect(ambienceTheme('cercle')).not.toEqual(ambienceTheme('hall'));
    expect(stepSurfaceFor('cercle')).toBe('carpet');
  });

  it('deux tables jouables : Caribbean Stud et Casino War, en caméra de dessus', () => {
    const tables = tablesInRoom('cercle');
    expect(tables).toHaveLength(2);
    expect(tables.map((t) => t.kind).sort()).toEqual(['caribbeanstud', 'casinowar']);
    for (const id of ['cercle-caribbeanstud-1', 'cercle-casinowar-1']) {
      const def = getTable(id);
      expect(def, id).not.toBeNull();
      expect(def!.room).toBe('cercle');
      expect(tablePromptLabel(def!)).toMatch(/^Jouer /);
      const cam = tableCameraKindFor(def!.kind);
      expect(cam, id).not.toBeNull();
      expect(isTopCameraKind(cam!), id).toBe(true);
      expect(TABLE_LIST.some((t) => t.id === id && t.room === 'cercle')).toBe(true);
    }
  });

  it('les PNJ de la salle (hôte, deux croupiers, un membre) sont dans la salle hors obstacles', () => {
    const defs = createNpcDefs().filter((d) => d.room === 'cercle');
    expect(defs.length).toBeGreaterThanOrEqual(4);
    expect(defs.filter((d) => d.role === 'dealer')).toHaveLength(2);
    expect(defs.some((d) => d.role === 'host')).toBe(true);
    const b = placedBounds(getRoom('cercle'));
    const scene = buildScene();
    for (const n of defs) {
      expect(n.position, n.id).toBeDefined();
      const [x, z] = n.position!;
      expect(x, n.id).toBeGreaterThan(b.minX + 0.5);
      expect(x, n.id).toBeLessThan(b.maxX - 0.5);
      expect(z, n.id).toBeGreaterThan(b.minZ + 0.5);
      expect(z, n.id).toBeLessThan(b.maxZ - 0.5);
      for (const o of scene.obstacles) {
        const inside = x > o.minX && x < o.maxX && z > o.minZ && z < o.maxZ;
        expect(inside, `${n.id} dans un obstacle`).toBe(false);
      }
    }
  });

  it('interactables des deux tables, budgets visuels et qualité faible', () => {
    const s = buildScene();
    expect(s.interactables.map((it) => it.id)).toEqual(
      expect.arrayContaining(['table-cercle-caribbeanstud-1', 'table-cercle-casinowar-1']),
    );
    const cs = s.interactables.find((it) => it.cercleTableId === 'cercle-caribbeanstud-1');
    const war = s.interactables.find((it) => it.cercleTableId === 'cercle-casinowar-1');
    expect(cs?.cercleGame).toBe('caribbeanstud');
    expect(war?.cercleGame).toBe('casinowar');
    // Budgets des salles : 2 lumières, 55 maillages, 50 000 triangles, 55 matériaux.
    expect(s.stats.lights).toBeLessThanOrEqual(2);
    expect(s.stats.meshes).toBeLessThanOrEqual(55);
    expect(s.stats.triangles).toBeLessThanOrEqual(50_000);
    expect(s.stats.materials).toBeLessThanOrEqual(55);
    // Budgets demandés pour Le Cercle : 150 appels / 150 000 triangles en élevée, < 60 appels en faible.
    expect(s.high.drawCalls).toBeLessThanOrEqual(150);
    expect(s.high.triangles).toBeLessThanOrEqual(150_000);
    expect(s.low.drawCalls).toBeLessThan(60);
    expect(s.low.drawCalls).toBeLessThan(s.high.drawCalls);
    // eslint-disable-next-line no-console
    console.info('CERCLE_PERF ' + JSON.stringify({ high: s.high, low: s.low, stats: s.stats }));
  });
});
