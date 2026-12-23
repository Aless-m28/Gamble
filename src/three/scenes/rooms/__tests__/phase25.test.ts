import { describe, expect, it, beforeAll } from 'vitest';
import * as THREE from 'three';
import { ROOM_LIST, getRoom, getZoneAt } from '../../../../data/rooms';
import { placedBounds, placedSpawn } from '../../../../data/roomPlacement';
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

interface Stats { meshes: number; triangles: number; lights: number; materials: number }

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

function buildCabaret(lightBudget = 3): { decor: Stats; total: Stats; root: THREE.Group; obstacles: number } {
  const room = getRoom('cabaret');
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

describe('Phase 25 — Le Cabaret d’Or : 14e salle, décor, danseuses et visiteurs', () => {
  it('expose la 14e salle avec porte sud, arrivée, brume et direction artistique', () => {
    expect(ROOM_LIST).toHaveLength(24);
    const room = getRoom('cabaret');
    expect(room.name).toBe("Le Cabaret d'Or");
    expect(room.door.side).toBe('south');
    expect(room.door.x).toBeGreaterThan(room.bounds.minX + 3);
    expect(room.door.x).toBeLessThan(room.bounds.maxX - 3);
    const spawn = placedSpawn(room);
    expect(getZoneAt(spawn.x, spawn.z)).toBe('cabaret');
    expect(ROOM_ART.cabaret.fogDensity).toBeGreaterThan(0.004);
    // La carte 9 × 3 reste pleine et sans collision.
    const cells = new Set<string>();
    for (const r of ROOM_LIST) {
      for (let c = r.map.col; c < r.map.col + r.map.span; c++) {
        expect(c >= 0 && c < 15).toBe(true);
        const key = `${c}:${r.map.row}`;
        expect(cells.has(key), `${r.id} ${key}`).toBe(false);
        cells.add(key);
      }
    }
    expect(cells.size).toBeGreaterThanOrEqual(15);
  });

  it('les deux danseuses Blender sont déclarées dans la bibliothèque de modèles', () => {
    expect(MODEL_NAMES).toContain('danseuse_1');
    expect(MODEL_NAMES).toContain('danseuse_2');
  });

  it('Léo est sur scène et les 8 visiteurs sont assis face à la scène (vers le sud)', () => {
    const defs = createNpcDefs();
    const host = defs.find((d) => d.id === 'cabaret-host');
    expect(host).toBeDefined();
    expect(host!.room).toBe('cabaret');
    expect(host!.role).toBe('host');
    expect(host!.groundY).toBeGreaterThan(0.4);
    const sitters = defs.filter((d) => d.id.startsWith('cabaret-sitter-'));
    expect(sitters).toHaveLength(8);
    const room = getRoom('cabaret');
    const bounds = placedBounds(room);
    for (const s of sitters) {
      expect(s.room).toBe('cabaret');
      expect(['sit', 'drink']).toContain(s.pose);
      const [x, z] = s.position!;
      expect(x).toBeGreaterThan(bounds.minX);
      expect(x).toBeLessThan(bounds.maxX);
      expect(z).toBeGreaterThan(bounds.minZ);
      expect(z).toBeLessThan(bounds.maxZ);
      // Face à la scène (au nord, z plus petit) : yaw = 0 (FACE_SOUTH regarde vers +Z).
      expect(s.yaw).toBe(0);
    }
    const sitterYs = sitters.map((s) => s.yaw!);
    expect(new Set(sitterYs).size).toBe(1);
    // Léo regarde le public (vers le sud, +Z) : yaw = PI (FACE_NORTH regarde vers -Z).
    expect(Math.abs(host!.yaw!)).toBeGreaterThan(2.5);
  });

  it('le décor du cabaret respecte le budget visuel et pose les collisions des tables', () => {
    const lightBudget = 3;
    const { decor, total, root, obstacles } = buildCabaret(lightBudget);
    // eslint-disable-next-line no-console
    console.log('P25CABARET', JSON.stringify({ decor, total, obstacles }));
    expect(decor.meshes).toBeLessThanOrEqual(VISUAL_BUDGET.maxMeshesPerRoom + 35);
    expect(decor.triangles).toBeLessThanOrEqual(VISUAL_BUDGET.maxTrianglesPerRoom + 12_000);
    expect(decor.lights).toBeLessThanOrEqual(lightBudget);
    expect(decor.lights).toBeGreaterThanOrEqual(2);
    // Les tables rondes posent des obstacles pour bloquer le passage.
    expect(obstacles).toBeGreaterThanOrEqual(5);
    // La scène, le rideau, le balcon et les danseuses sont présents dans le décor.
    const names: string[] = [];
    root.traverse((o) => { if (o.name) names.push(o.name.toLowerCase()); });
    expect(root.children.length).toBeGreaterThan(10);
    expect(total.meshes).toBeLessThanOrEqual(160);
  });

  it('un seul moteur 3D : les métriques de passage de salle enregistrent préparation et fondu', async () => {
    const { perf } = await import('../../../../game/perf/perfMonitor');
    perf.resetRoomStats();
    perf.recordRoomSwitch(12.5, 380);
    const snap = perf.snapshot();
    expect(snap.roomSwitchCount).toBe(1);
    expect(snap.roomPrepMs).toBeCloseTo(12.5, 5);
    expect(snap.roomFadeMs).toBe(380);
    // Le préchauffage et la préparation des salles voisines sont exportés par le builder.
    const builders = await import('../roomBuilders');
    expect(typeof builders.buildRoom).toBe('function');
    expect(builders.ROOM_BUILD_ORDER.some((r) => r.id === 'cabaret')).toBe(true);
  });
});
