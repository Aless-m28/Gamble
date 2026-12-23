import { describe, expect, it, beforeAll } from 'vitest';
import * as THREE from 'three';
import { BUILDING, CORRIDOR, ROOM_LIST, ROOM_MAP, getRoom, getZoneAt } from '../../../../data/rooms';
import { placedBounds } from '../../../../data/roomPlacement';
import { MaterialLibrary } from '../../../materials/MaterialLibrary';
import { SceneKit } from '../kit';
import { buildRoom } from '../roomBuilders';
import { mergeStaticMeshes } from '../../staticMerge';
import { ROOM_ART } from '../artDirection';
import { ROOM_SIGN } from '../shell';
import { createNpcDefs } from '../npcDefs';
import { ambienceTheme, stepSurfaceFor } from '../../../../audio/settings';
import { TURF_TRACK, turfLaneRadius, turfLapLength, turfTrackPoint } from '../turfDecor';
import { useTurfRoomStore } from '../../../../games/turf/turfRoomStore';
import { TURF_RUNNERS } from '../../../../games/turf/turf';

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

function buildScene() {
  const room = getRoom('turf');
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
  mergeStaticMeshes(root, geos);
  const instanced: THREE.InstancedMesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.InstancedMesh).isInstancedMesh) instanced.push(o as THREE.InstancedMesh);
  });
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
  return {
    root,
    obstacles,
    interactables,
    animations: kit.animations,
    instanced,
    stats: { meshes, triangles, lights, materials: mats.size },
  };
}

/** Positions courantes des 8 corps de chevaux (InstancedMesh de corps). */
function horsePositions(field: THREE.InstancedMesh): Array<{ x: number; y: number; z: number; sx: number; sz: number }> {
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const out: Array<{ x: number; y: number; z: number; sx: number; sz: number }> = [];
  for (let i = 0; i < field.count; i++) {
    field.getMatrixAt(i, m);
    m.decompose(pos, quat, scale);
    out.push({ x: pos.x, y: pos.y, z: pos.z, sx: scale.x, sz: scale.z });
  }
  return out;
}

describe('Étape 2 — Le Turf, 23e salle : hippodrome couvert Art déco', () => {
  it('ajoute Le Turf au bâtiment, au plan et au voyage rapide', () => {
    expect(ROOM_LIST).toHaveLength(24);
    const room = getRoom('turf');
    expect(room.name).toBe('Le Turf');
    expect(room.bounds).toEqual({ minX: 120, maxX: 132, minZ: -27, maxZ: -3 });
    expect(room.door).toEqual({ x: 126, width: 4, side: 'north' });
    expect(room.spawn).toEqual({ x: 126, z: -5.5, yaw: 0 });
    expect(room.map).toEqual({ col: 13, row: 0, span: 1 });
    // Le bâtiment et le couloir n'ont pas besoin d'être agrandis : la salle occupe l'espace libre au nord.
    expect(BUILDING.maxX).toBe(144);
    expect(CORRIDOR.maxX).toBe(144);
    expect(getZoneAt(15, -64)).toBe('turf');
    expect(ROOM_MAP.turf).toBe(room);
    expect(ROOM_SIGN.turf.main).toBe('LE TURF');
    expect(ROOM_ART.turf.accent).toBe(room.accent);
    expect(ambienceTheme('turf')).not.toEqual(ambienceTheme('hall'));
    expect(ambienceTheme('turf').pad.join(',')).not.toBe(ambienceTheme('stud').pad.join(','));
    expect(stepSurfaceFor('turf')).toBe('carpet');
  });

  it('la salle a ses PNJ (hôte, turfistes) dans les allées, hors obstacles', () => {
    const defs = createNpcDefs().filter((d) => d.room === 'turf');
    expect(defs.length).toBeGreaterThanOrEqual(4);
    expect(defs.some((d) => d.role === 'host')).toBe(true);
    const b = placedBounds(getRoom('turf'));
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

  it('budget de la salle : ≤ 2 lumières, ≤ 55 maillages, ≤ 50 000 triangles, ≤ 55 matériaux', () => {
    const s = buildScene();
    expect(s.stats.lights).toBeLessThanOrEqual(2);
    expect(s.stats.meshes).toBeLessThanOrEqual(55);
    expect(s.stats.triangles).toBeLessThanOrEqual(50_000);
    expect(s.stats.materials).toBeLessThanOrEqual(55);
    // Un guichet interactif (ouvre la fiche de pari à l'étape 3) et des obstacles (piste, tribunes, guichet).
    const guichet = s.interactables.find((it) => it.id === 'turf-guichet');
    expect(guichet?.turfAction).toBe('guichet');
    expect(s.obstacles.length).toBeGreaterThanOrEqual(4);
    // Peloton : 3 InstancedMesh seulement (8 corps, 8 selles, 32 jambes).
    expect(s.instanced).toHaveLength(3);
    expect(s.instanced.map((m) => m.count).sort((a, b) => a - b)).toEqual([8, 8, 32]);
    // Cycle de course branché sur l'animation de la salle.
    expect(s.animations.length).toBeGreaterThanOrEqual(1);
  });

  it('le cycle de la salle ne tourne pas sans animation (hors salle) et avance dans la salle', () => {
    const s = buildScene();
    const store = useTurfRoomStore.getState();
    const cycle0 = store.cycle;
    const seed0 = store.seed;
    // Aucun appel d'animation : l'état publié ne change pas.
    expect(useTurfRoomStore.getState().cycle).toBe(cycle0);
    expect(useTurfRoomStore.getState().seed).toBe(seed0);
    expect(useTurfRoomStore.getState().standings).toHaveLength(TURF_RUNNERS);

    // Animation de la salle : 30,1 s → départ, chevaux en course.
    let elapsed = 0;
    const tick = (seconds: number, dt = 0.05) => {
      for (let t = 0; t < seconds - 1e-9; t += dt) {
        elapsed += dt;
        for (const fn of s.animations) fn(dt, elapsed);
      }
    };
    tick(30.4);
    let live = useTurfRoomStore.getState();
    expect(live.phase).toBe('racing');
    expect(live.running).toBe(true);
    expect(live.leader).not.toBeNull();
    expect(live.standings).toHaveLength(TURF_RUNNERS);
    expect(live.standings[0]!.distance).toBeGreaterThan(0);

    // Les corps des chevaux sont sur la piste (dans la salle) et ont des positions distinctes.
    const coats = s.instanced.find((m) => m.count === TURF_RUNNERS)!;
    const pos = horsePositions(coats);
    const b = getRoom('turf').bounds;
    for (const p of pos) {
      expect(p.x).toBeGreaterThan(b.minX);
      expect(p.x).toBeLessThan(b.maxX);
      expect(p.z).toBeGreaterThan(b.minZ);
      expect(p.z).toBeLessThanOrEqual(b.maxZ);
      expect(p.sx).toBeGreaterThan(0.5);
    }
    expect(new Set(pos.map((p) => `${p.x.toFixed(2)}:${p.z.toFixed(2)}`)).size).toBe(TURF_RUNNERS);
    expect(live.leader!.x).toBeGreaterThan(TURF_TRACK.cx - TURF_TRACK.outerR - 0.01);
    expect(live.leader!.x).toBeLessThan(TURF_TRACK.cx + TURF_TRACK.outerR + 0.01);
    expect(Math.hypot(live.leader!.fx, live.leader!.fz)).toBeCloseTo(1, 5);

    // 22,1 s de plus → arrivée : classement complet affiché.
    tick(22.1);
    live = useTurfRoomStore.getState();
    expect(live.phase).toBe('result');
    expect(live.results).toHaveLength(TURF_RUNNERS);
    expect(live.results[0]!.rank).toBe(1);
    for (let i = 1; i < live.results.length; i++) {
      expect(live.results[i]!.time).toBeGreaterThanOrEqual(live.results[i - 1]!.time);
    }
    // 8,1 s de plus → course suivante (nouvelle graine).
    tick(8.1);
    live = useTurfRoomStore.getState();
    expect(live.phase).toBe('betting');
    expect(live.cycle).toBe(cycle0 + 1);
    expect(live.seed).not.toBe(seed0);
    expect(live.results).toHaveLength(0);
    expect(live.standings.every((x) => x.distance === 0)).toBe(true);
  });

  it('piste : 8 couloirs dans le stade, départ et arrivée sur la même ligne après 2 tours', () => {
    const { cx, cz, outerR, innerR, straightHalf, startZ } = TURF_TRACK;
    const radii: number[] = [];
    for (let lane = 0; lane < TURF_RUNNERS; lane++) {
      const r = turfLaneRadius(lane);
      radii.push(r);
      expect(r).toBeGreaterThan(innerR);
      expect(r).toBeLessThan(outerR);
      const start = turfTrackPoint(lane, 0);
      const finish = turfTrackPoint(lane, 1000);
      expect(start.x).toBeCloseTo(cx + r, 5);
      expect(start.z).toBeCloseTo(startZ, 5);
      expect(start.fx).toBeCloseTo(0, 5);
      expect(start.fz).toBeCloseTo(-1, 5);
      expect(finish.x).toBeCloseTo(start.x, 4);
      expect(finish.z).toBeCloseTo(start.z, 4);
      expect((finish.x - start.x) ** 2 + (finish.z - start.z) ** 2).toBeLessThan(1e-6);
      // Un tour de piste = 2 lignes droites + 2 demi-cercles.
      expect(turfLapLength(lane)).toBeCloseTo(4 * straightHalf + 2 * Math.PI * r, 6);
      // Tous les points de la course restent sur la piste.
      for (let d = 0; d <= 1000; d += 7) {
        const p = turfTrackPoint(lane, d);
        expect(p.x).toBeGreaterThanOrEqual(cx - outerR - 1e-6);
        expect(p.x).toBeLessThanOrEqual(cx + outerR + 1e-6);
        expect(p.z).toBeGreaterThanOrEqual(cz - straightHalf - outerR - 1e-6);
        expect(p.z).toBeLessThanOrEqual(cz + straightHalf + outerR + 1e-6);
        expect(Math.hypot(p.fx, p.fz)).toBeCloseTo(1, 6);
      }
    }
    for (let i = 1; i < radii.length; i++) expect(radii[i]!).toBeGreaterThan(radii[i - 1]!);
  });
});
