import { describe, expect, it, beforeAll } from 'vitest';
import * as THREE from 'three';
import { BUILDING, ROOM_LIST, getRoom, type RoomId } from '../../../../data/rooms';
import { tablesInRoom } from '../../../../data/tables';
import { MaterialLibrary } from '../../../materials/MaterialLibrary';
import { SceneKit } from '../kit';
import { buildRoom } from '../roomBuilders';
import { mergeStaticMeshes } from '../../staticMerge';
import { ROOM_ART } from '../artDirection';
import { ROOM_SIGN } from '../shell';
import { createNpcDefs } from '../npcDefs';
import { ambienceTheme, stepSurfaceFor } from '../../../../audio/settings';
import { createCardTexture, createDiceFaceTexture } from '../../../materials/roomTextures';
import { buildBoutiqueAvatar, buildBoutiqueHallItem } from '../p39Decor';
import { refreshBoutiqueFelt } from '../propsTables';
import { useShop39Store } from '../../../../games/phase39/shop39Store';
import { buildShell } from '../shell';
import { CollisionSystem } from '../../../../game/systems/CollisionSystem';
import { SHOP39_ITEMS } from '../../../../games/phase39/shop39';

/** Stub DOM canvas minimal pour générer les textures procédurales en Node. */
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

const NEW_ROOMS: RoomId[] = ['neon80', 'vista', 'highroller'];

function buildScene(roomId: RoomId) {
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
  let shaders = 0;
  root.traverse((o) => {
    if ((o as THREE.Light).isLight) lights += 1;
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    meshes += 1;
    const geo = m.geometry as THREE.BufferGeometry;
    triangles += Math.floor((geo.index ? geo.index.count : (geo.getAttribute('position')?.count ?? 0)) / 3);
    const mat = m.material;
    const list = Array.isArray(mat) ? mat : [mat];
    for (const x of list) {
      mats.add(x);
      if ((x as THREE.ShaderMaterial).isShaderMaterial) shaders += 1;
    }
  });
  return { root, obstacles, interactables, animations: kit.animations.length, stats: { meshes, triangles, lights, materials: mats.size }, shaders };
}

describe('Phase 39 — trois nouvelles salles thématiques (données)', () => {
  it('ajoute Néon 80, La Terrasse Vista et Le Club High-Roller aux 21 salles du bâtiment', () => {
    expect(ROOM_LIST).toHaveLength(24);
    for (const id of NEW_ROOMS) {
      const room = ROOM_LIST.find((r) => r.id === id);
      expect(room, id).toBeDefined();
      expect(room!.bounds.minX).toBeGreaterThanOrEqual(BUILDING.minX);
      expect(room!.bounds.maxX).toBeLessThanOrEqual(BUILDING.maxX);
      expect(room!.bounds.minZ).toBeGreaterThanOrEqual(BUILDING.minZ);
      expect(room!.bounds.maxZ).toBeLessThanOrEqual(BUILDING.maxZ);
      expect(ROOM_SIGN[id], id).toBeDefined();
      expect(ROOM_ART[id], id).toBeDefined();
      expect(ROOM_ART[id]!.accent, id).toBe(room!.accent);
      // Ambiance sonore et revêtement propres, distincts des 18 anciennes salles.
      expect(ambienceTheme(id)).not.toEqual(ambienceTheme('hall'));
      for (const old of ROOM_LIST.filter((r) => !NEW_ROOMS.includes(r.id) && r.id !== 'neon80' && r.id !== 'vista' && r.id !== 'highroller')) {
        if (old.id === 'hall') continue;
        expect(ambienceTheme(id).pad.join(','), `${id}/${old.id}`).not.toBe(ambienceTheme(old.id).pad.join(','));
      }
      expect(stepSurfaceFor(id)).toBe(id === 'vista' ? 'wood' : 'carpet');
    }
    // Les trois ambiances sont distinctes entre elles.
    const sigs = NEW_ROOMS.map((id) => `${ambienceTheme(id).pad.join(',')}|${ambienceTheme(id).airHz}|${ambienceTheme(id).gain}`);
    expect(new Set(sigs).size).toBe(3);
  });

  it('chaque nouvelle salle a ses tables jouables et ses PNJ', () => {
    const kinds = (id: RoomId) => tablesInRoom(id).map((t) => t.kind);
    expect(kinds('neon80')).toEqual(expect.arrayContaining(['roulette', 'highcard']));
    expect(kinds('vista')).toEqual(expect.arrayContaining(['blackjack', 'roulette']));
    expect(kinds('highroller')).toEqual(expect.arrayContaining(['baccarat', 'roulette']));
    const defs = createNpcDefs();
    for (const id of NEW_ROOMS) {
      const npcs = defs.filter((d) => d.room === id);
      expect(npcs.length, id).toBeGreaterThanOrEqual(4);
      const b = getRoom(id).bounds;
      for (const n of npcs) {
        if (n.position) {
          expect(n.position[0], n.id).toBeGreaterThan(b.minX + 0.5);
          expect(n.position[0], n.id).toBeLessThan(b.maxX - 0.5);
          expect(n.position[1], n.id).toBeGreaterThan(b.minZ + 0.5);
          expect(n.position[1], n.id).toBeLessThan(b.maxZ - 0.5);
        }
        if (n.path) {
          for (const [x, z] of n.path) {
            expect(x, n.id).toBeLessThan(b.maxX - 0.8);
            expect(x, n.id).toBeGreaterThan(b.minX + 0.8);
            expect(z, n.id).toBeGreaterThan(b.minZ + 0.8);
            expect(z, n.id).toBeLessThan(b.maxZ - 0.8);
          }
        }
      }
    }
  });
});

describe('Phase 39 — contenu 3D des nouvelles salles (shaders, interactions, budgets)', () => {
  it('Néon 80 : shader de piste animé, jukebox interactif, tables roulette et High Card', () => {
    const s = buildScene('neon80');
    expect(s.animations).toBeGreaterThanOrEqual(1);
    expect(s.shaders).toBeGreaterThanOrEqual(1);
    const actions = s.interactables.filter((it) => it.p39Action === 'juke');
    expect(actions).toHaveLength(1);
    expect(actions[0]!.label).toMatch(/jukebox/i);
    const ids = s.interactables.map((it) => it.id);
    expect(ids).toContain('table-neon80-roulette');
    expect(ids).toContain('table-neon80-highcard');
    expect(s.stats.lights).toBeLessThanOrEqual(2);
    expect(s.stats.meshes).toBeLessThanOrEqual(55);
    expect(s.stats.triangles).toBeLessThanOrEqual(50_000);
    expect(s.stats.materials).toBeLessThanOrEqual(55);
  });

  it('Terrasse Vista : shader de ciel étoilé, télescope interactif, blackjack et roulette', () => {
    const s = buildScene('vista');
    expect(s.animations).toBeGreaterThanOrEqual(1);
    expect(s.shaders).toBeGreaterThanOrEqual(1);
    const scopes = s.interactables.filter((it) => it.p39Action === 'telescope');
    expect(scopes).toHaveLength(1);
    expect(scopes[0]!.label).toMatch(/télescope/i);
    const ids = s.interactables.map((it) => it.id);
    expect(ids).toContain('table-vista-blackjack');
    expect(ids).toContain('table-vista-roulette');
    expect(s.stats.lights).toBeLessThanOrEqual(2);
    expect(s.stats.meshes).toBeLessThanOrEqual(55);
    expect(s.stats.triangles).toBeLessThanOrEqual(50_000);
    expect(s.stats.materials).toBeLessThanOrEqual(55);
  });

  it('Club High-Roller : panneau d’or shader, concierge interactif, baccara et roulette', () => {
    const s = buildScene('highroller');
    expect(s.animations).toBeGreaterThanOrEqual(1);
    expect(s.shaders).toBeGreaterThanOrEqual(1);
    const desks = s.interactables.filter((it) => it.p39Action === 'concierge');
    expect(desks).toHaveLength(1);
    expect(desks[0]!.label).toMatch(/concierge/i);
    const ids = s.interactables.map((it) => it.id);
    expect(ids).toContain('table-highroller-baccara');
    expect(ids).toContain('table-highroller-roulette');
    expect(s.stats.lights).toBeLessThanOrEqual(2);
    expect(s.stats.meshes).toBeLessThanOrEqual(55);
    expect(s.stats.triangles).toBeLessThanOrEqual(50_000);
    expect(s.stats.materials).toBeLessThanOrEqual(55);
  });
});

describe('Phase 39 — aperçus 3D de la boutique et hooks de table', () => {
  it('chaque décor et chaque pièce de luxe du catalogue a un modèle 3D', () => {
    const items = SHOP39_ITEMS.filter((it) => it.category === 'decor' || it.category === 'luxe');
    expect(items.length).toBeGreaterThanOrEqual(18);
    for (const item of items) {
      const built = buildBoutiqueHallItem(item.id);
      expect(built, item.id).not.toBeNull();
      let meshes = 0;
      built!.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes += 1; });
      expect(meshes, item.id).toBeGreaterThanOrEqual(2);
      expect(built!.materials.length, item.id).toBeGreaterThanOrEqual(1);
    }
    expect(buildBoutiqueHallItem('inconnu')).toBeNull();
  });

  it('l’avatar du hall est construit avec sa tenue et ses accessoires', () => {
    const bare = buildBoutiqueAvatar({ tenue: 'tenue-costume' });
    expect(bare).not.toBeNull();
    expect(bare!.merge).toBe(false);
    let bareMeshes = 0;
    bare!.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) bareMeshes += 1; });
    expect(bareMeshes).toBeGreaterThanOrEqual(6);
    const full = buildBoutiqueAvatar({
      tenue: 'tenue-imperiale',
      chapeau: 'chapeau-couronne',
      lunettes: 'lunettes-aviateur',
      montre: 'montre-diamant',
      bijou: 'bijou-chaine',
    });
    let fullMeshes = 0;
    full!.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) fullMeshes += 1; });
    expect(fullMeshes).toBeGreaterThan(bareMeshes);
  });

  it('les accessoires de l’avatar sont attachés à la tête, au poignet et au torse (positions monde)', () => {
    const full = buildBoutiqueAvatar({
      tenue: 'tenue-imperiale',
      chapeau: 'chapeau-couronne',
      lunettes: 'lunettes-aviateur',
      montre: 'montre-diamant',
      bijou: 'bijou-chaine',
    })!;
    full.group.updateMatrixWorld(true);
    const piece = (slot: string) => {
      const g = full.group.getObjectByName(`Boutique_accessoire_${slot}`);
      expect(g, slot).toBeDefined();
      return g!;
    };
    const head = full.group.getObjectByName('neck');
    expect(piece('chapeau').parent).toBe(head);
    expect(piece('lunettes').parent).toBe(head);
    // Lunettes au niveau des yeux (et non sur le torse) : monde y ≈ 1,87 m.
    const glasses = new THREE.Box3().setFromObject(piece('lunettes'));
    expect(glasses.min.y).toBeGreaterThan(1.82);
    expect(glasses.max.y).toBeLessThan(1.95);
    // Couronne au-dessus du crâne (monde y > 1,95 m).
    const crown = new THREE.Box3().setFromObject(piece('chapeau'));
    expect(crown.min.y).toBeGreaterThan(1.95);
    // Montre sur le bras droit segmenté, chaîne sur le torse.
    expect(piece('montre').parent?.name).toBe('shoulderR');
    expect(piece('bijou').parent?.name).toBe('hips');
  });

  it('changer de tapis à la boutique re-texture les feutres des tables déjà construites', () => {
    const scene = buildScene('blackjack');
    const felts: THREE.MeshStandardMaterial[] = [];
    scene.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat?.userData?.p39Felt) felts.push(mat);
    });
    expect(felts.length).toBeGreaterThan(0);
    const mat = felts[0]!;
    const before = mat.map;
    const prev = useShop39Store.getState().equipped;
    try {
      useShop39Store.setState({ equipped: { ...prev, felt: 'felt-bordeaux' } });
      refreshBoutiqueFelt();
      expect(mat.map).not.toBe(before);
      const updated = mat.map;
      refreshBoutiqueFelt();
      expect(mat.map).toBe(updated);
    } finally {
      useShop39Store.setState({ equipped: prev });
      refreshBoutiqueFelt();
    }
  });

  it('les murs séparateurs du côté nord (x = 96 et 108) bloquent le passage entre salles', () => {
    const root = new THREE.Group();
    const obstacles: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
    const kit = new SceneKit({
      root,
      mats: new MaterialLibrary(),
      preset: {
        label: 'test', pixelRatio: 1, antialias: true, shadows: true, shadowMapSize: 512, bloom: false,
        bloomStrength: 0.1, bloomScale: 0.4, floorReflection: false, reflectionSize: 256, reflectionInterval: 4,
        envIntensity: 0.6, maxTouchLookSpeed: 1,
      },
      obstacles,
      interactables: [],
      geos: [],
      extras: [],
      lightBudget: 6,
    });
    buildShell(kit, {} as THREE.WebGLRenderer);
    const col = new CollisionSystem(obstacles);
    // Depuis La Terrasse Vista (114, -15), marcher vers l'ouest ne traverse plus le mur x = 108.
    let p = { x: 114, z: -15 };
    for (let i = 0; i < 120; i++) p = col.move(p, { x: -0.22, z: 0 }, 0.38);
    expect(p.x).toBeGreaterThan(108.2);
    // Depuis Néon 80 (102, -15), marcher vers l'ouest ne traverse plus le mur x = 96.
    let q = { x: 102, z: -15 };
    for (let i = 0; i < 120; i++) q = col.move(q, { x: -0.22, z: 0 }, 0.38);
    expect(q.x).toBeGreaterThan(96.2);
    // La porte de Néon 80 (x = 102) reste franchissable depuis le couloir.
    let d = { x: 102, z: 0 };
    for (let i = 0; i < 40; i++) d = col.move(d, { x: 0, z: -0.22 }, 0.38);
    expect(d.z).toBeLessThan(-4);
    // Un rectangle fourni à l'envers (minZ > maxZ) bloque quand même.
    const inv = new CollisionSystem([{ minX: -1, maxX: 1, minZ: 2, maxZ: 0 }]);
    let r = { x: 0, z: 3 };
    for (let i = 0; i < 30; i++) r = inv.move(r, { x: 0, z: -0.22 }, 0.38);
    expect(r.z).toBeGreaterThan(2);
  });

  it('les palettes de table (dos de cartes et dés) génèrent des textures personnalisées', () => {
    const back = createCardTexture('back', { bg: '#3a0a10', accent: '#ffb347', pattern: 'check' });
    expect(back).toBeTruthy();
    for (const pattern of ['check', 'stripes', 'monogram', 'diamond'] as const) {
      expect(createCardTexture('back', { bg: '#111114', accent: '#d4af37', pattern })).toBeTruthy();
    }
    expect(createDiceFaceTexture(1, { bg: '#d4af37', pip: '#1a1206', edge: '#fff3c4' })).toBeTruthy();
    expect(createDiceFaceTexture(6)).toBeTruthy();
  });
});
