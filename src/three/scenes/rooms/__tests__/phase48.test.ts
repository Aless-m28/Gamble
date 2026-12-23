import { describe, expect, it, beforeAll } from 'vitest';
import * as THREE from 'three';
import { BUILDING, CORRIDOR, ROOM_LIST, ROOM_MAP, getRoom, getZoneAt } from '../../../../data/rooms';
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
import { tableCameraKindFor, isTopCameraKind } from '../../../../game/camera/tableCamera';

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

function buildScene(roomId: 'stud') {
  const room = getRoom(roomId);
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
  let meshes = 0;
  let triangles = 0;
  let lights = 0;
  const mats = new Set<THREE.Material>();
  root.traverse((o) => {
    if ((o as THREE.Light).isLight) lights += 1;
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    meshes += 1;
    const geo = m.geometry as THREE.BufferGeometry;
    triangles += Math.floor((geo.index ? geo.index.count : (geo.getAttribute('position')?.count ?? 0)) / 3);
    const mat = m.material;
    const list = Array.isArray(mat) ? mat : [mat];
    for (const x of list) mats.add(x);
  });
  return { interactables, stats: { meshes, triangles, lights, materials: mats.size } };
}

describe('Phase 48 — Le Stud, 22e salle Art déco nuit bleue et or', () => {
  it('ajoute Le Stud au bâtiment, au plan et au voyage rapide', () => {
    expect(ROOM_LIST).toHaveLength(24);
    const room = getRoom('stud');
    expect(room.name).toBe('Le Stud');
    expect(room.bounds).toEqual({ minX: 120, maxX: 132, minZ: 3, maxZ: 22 });
    expect(room.door).toEqual({ x: 126, width: 4, side: 'south' });
    expect(room.spawn).toEqual({ x: 126, z: 5.5, yaw: Math.PI });
    expect(room.map).toEqual({ col: 12, row: 2, span: 1 });
    expect(BUILDING.maxX).toBe(144);
    expect(CORRIDOR.maxX).toBe(144);
    expect(getZoneAt(46, 7)).toBe('stud');
    expect(ROOM_MAP.stud).toBe(room);
    expect(ROOM_SIGN.stud.main).toBe('LE STUD');
    expect(ROOM_ART.stud.accent).toBe(room.accent);
    expect(ambienceTheme('stud')).not.toEqual(ambienceTheme('hall'));
    expect(stepSurfaceFor('stud')).toBe('carpet');
  });

  it('deux tables jouables : Three Card Poker et Let It Ride, en caméra de dessus', () => {
    const tables = tablesInRoom('stud');
    expect(tables.map((t) => t.kind)).toEqual(expect.arrayContaining(['threecard', 'letitride']));
    for (const id of ['stud-threecard-1', 'stud-letitride-1']) {
      const def = getTable(id);
      expect(def, id).not.toBeNull();
      expect(tablePromptLabel(def!)).toMatch(/^Jouer /);
      const cam = tableCameraKindFor(def!.kind);
      expect(cam, id).not.toBeNull();
      expect(isTopCameraKind(cam!), id).toBe(true);
      expect(TABLE_LIST.some((t) => t.id === id && t.room === 'stud')).toBe(true);
    }
  });

  it('la salle a ses PNJ (barman, deux croupiers, deux habitués)', () => {
    const defs = createNpcDefs().filter((d) => d.room === 'stud');
    expect(defs.length).toBeGreaterThanOrEqual(5);
    expect(defs.filter((d) => d.role === 'dealer')).toHaveLength(2);
    const b = placedBounds(getRoom('stud'));
    for (const n of defs) {
      expect(n.position, n.id).toBeDefined();
      expect(n.position![0], n.id).toBeGreaterThan(b.minX + 0.5);
      expect(n.position![0], n.id).toBeLessThan(b.maxX - 0.5);
      expect(n.position![1], n.id).toBeGreaterThan(b.minZ + 0.5);
      expect(n.position![1], n.id).toBeLessThan(b.maxZ - 0.5);
    }
  });

  it('budget de la salle : ≤ 2 lumières, ≤ 55 maillages, ≤ 50 000 triangles, ≤ 55 matériaux', () => {
    const s = buildScene('stud');
    const ids = s.interactables.map((it) => it.id);
    expect(ids).toContain('table-stud-threecard-1');
    expect(ids).toContain('table-stud-letitride-1');
    const tc = s.interactables.find((it) => it.studTableId === 'stud-threecard-1');
    const lir = s.interactables.find((it) => it.studTableId === 'stud-letitride-1');
    expect(tc?.studGame).toBe('threecard');
    expect(lir?.studGame).toBe('letitride');
    expect(s.stats.lights).toBeLessThanOrEqual(2);
    expect(s.stats.meshes).toBeLessThanOrEqual(55);
    expect(s.stats.triangles).toBeLessThanOrEqual(50_000);
    expect(s.stats.materials).toBeLessThanOrEqual(55);
  });
});
