import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { getRoom, ROOM_LIST, type RoomId } from '../../../data/rooms';
import { MaterialLibrary } from '../../../three/materials/MaterialLibrary';
import { SceneKit } from '../../../three/scenes/rooms/kit';
import { buildRoom } from '../../../three/scenes/rooms/roomBuilders';
import { buildShell } from '../../../three/scenes/rooms/shell';
import { collectModelRequests, MODEL_NAMES } from '../../../three/assets/ModelLibrary';
import { ALL_ROOM_MODEL_NAMES, CORE_MODEL_NAMES, ROOM_MODEL_MANIFEST } from '../../../three/assets/roomModels';
import { RoomBuildCache } from '../../../three/scenes/roomCache';
import { mergeStaticMeshes } from '../../../three/scenes/staticMerge';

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

function kit() {
  const root = new THREE.Group();
  return new SceneKit({
    root,
    mats: new MaterialLibrary(),
    preset: {
      label: 'test', pixelRatio: 1, antialias: true, shadows: true, shadowMapSize: 512, bloom: false,
      bloomStrength: 0.1, bloomScale: 0.4, floorReflection: false, reflectionSize: 256, reflectionInterval: 4,
      envIntensity: 0.6, maxTouchLookSpeed: 1,
    },
    obstacles: [], interactables: [], geos: [], extras: [], lightBudget: 2,
  });
}

describe('Phase 42 — chargement paresseux des GLB', () => {
  it('le manifeste par salle correspond exactement aux modèles demandés par les constructeurs', () => {
    for (const room of ROOM_LIST) {
      const requested = collectModelRequests(() => buildRoom(kit(), room));
      expect(ROOM_MODEL_MANIFEST[room.id], `salle ${room.id}`).toEqual(requested);
    }
    const shell = collectModelRequests(() => buildShell(kit(), {} as never));
    expect(ROOM_MODEL_MANIFEST._shell).toEqual(shell);
  });

  it('le noyau de démarrage couvre le hall, la coque et les PNJ, et rien d’inutile', () => {
    const core = new Set<string>(CORE_MODEL_NAMES);
    for (const m of ROOM_MODEL_MANIFEST.hall!) expect(core.has(m)).toBe(true);
    for (const m of ROOM_MODEL_MANIFEST._shell!) expect(core.has(m)).toBe(true);
    for (const npc of ['patron', 'croupier', 'visiteur_1', 'visiteur_2', 'visiteur_3', 'visiteur_4', 'visiteur_5', 'visiteur_6']) {
      expect(core.has(npc)).toBe(true);
    }
    // Les modèles propres aux autres salles ne sont pas téléchargés au démarrage.
    expect(core.has('poker_table')).toBe(false);
    expect(core.has('p35_ecran')).toBe(false);
    expect(core.has('prestige_poker_table')).toBe(false);
    expect(CORE_MODEL_NAMES.length).toBeLessThan(ALL_ROOM_MODEL_NAMES.length);
  });

  it('dix changements de salle : salles et géométries réutilisées, aucune reconstruction ni fuite', () => {
    type Built = { id: string; root: THREE.Group; geos: Set<string>; mats: Set<string> };
    const cache = new RoomBuildCache<Built>();
    let builds = 0;
    const build = (id: string): Built => {
      builds += 1;
      const k = kit();
      buildRoom(k, getRoom(id as RoomId));
      const geos = new Set<string>();
      const mats = new Set<string>();
      k.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        geos.add(m.geometry.uuid);
        const list = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of list) mats.add(mat.uuid);
      });
      return { id, root: k.root, geos, mats };
    };
    const order = ['hall', 'slots', 'poker', 'tournaments', 'hall', 'slots', 'poker', 'tournaments', 'hall', 'slots'];
    const seen = new Map<string, Built>();
    const geoCounts: number[] = [];
    for (const id of order) {
      const entry = cache.getOrBuild(id, () => build(id));
      if (seen.has(id)) expect(entry).toBe(seen.get(id));
      else seen.set(id, entry);
      geoCounts.push(entry.geos.size);
    }
    // 4 salles visitées, 4 constructions, 10 changements : géométries strictement stables.
    expect(builds).toBe(4);
    expect(cache.size).toBe(4);
    for (const id of seen.keys()) expect(cache.buildCount(id)).toBe(1);
    for (const id of ['hall', 'slots', 'poker', 'tournaments']) {
      const entries = order.map((rid, i) => (rid === id ? geoCounts[i] : null)).filter((n): n is number => n !== null);
      expect(new Set(entries).size, id).toBe(1);
    }
  });

  it('la table de Trente & Quarante est interactive dans la Salle des Tournois et reste dans le budget', () => {
    const k = kit();
    buildRoom(k, getRoom('tournaments'));
    mergeStaticMeshes(k.root, k.geos);
    const trente = k.interactables.find((i) => i.id === 'trente-1');
    expect(trente).toBeDefined();
    expect(trente?.p42Game).toBe('trente');
    let meshes = 0;
    let triangles = 0;
    k.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      meshes += 1;
      const geo = m.geometry as THREE.BufferGeometry;
      triangles += Math.floor((geo.index ? geo.index.count : (geo.getAttribute('position')?.count ?? 0)) / 3);
    });
    expect(meshes).toBeLessThanOrEqual(150);
    expect(triangles).toBeLessThanOrEqual(150_000);
  });

  it('tous les modèles référencés sont des GLB connus et chaque salle a une entrée', () => {
    const valid = new Set<string>(MODEL_NAMES);
    for (const room of ROOM_LIST) expect(ROOM_MODEL_MANIFEST[room.id], `entrée ${room.id}`).toBeDefined();
    for (const name of ALL_ROOM_MODEL_NAMES) expect(valid.has(name), name).toBe(true);
    // La majorité des GLB (salles thématiques) restent hors du noyau : chargés seulement à l'ouverture.
    const lazy = ALL_ROOM_MODEL_NAMES.length - CORE_MODEL_NAMES.length;
    expect(lazy).toBeGreaterThanOrEqual(20);
  });
});
