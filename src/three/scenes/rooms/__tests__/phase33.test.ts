import { describe, expect, it, beforeAll } from 'vitest';
// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { ROOM_LIST } from '../../../../data/rooms';
import { MaterialLibrary } from '../../../materials/MaterialLibrary';
import { MODEL_NAMES } from '../../../assets/ModelLibrary';
import { SceneKit } from '../kit';
import { buildRoom } from '../roomBuilders';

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

const P33_MODELS = [
  'p33_lustre',
  'p33_colonne',
  'p33_fauteuil',
  'p33_banquette',
  'p33_chaise',
  'p33_applique',
  'p33_cadre',
  'p33_palmier',
  'p33_lanterne',
] as const;

const P33_ROOMS = [
  'astral',
  'taverne',
  'prestige',
  'cabaret',
  'belvedere',
  'lagoon',
  'tournaments',
  'vip',
  'social',
  'roulette',
  'craps',
] as const;

function buildRoomScene(roomId: string): { decorMeshes: number; lowDetailMeshes: number; lowDetailMaterials: number } {
  const room = ROOM_LIST.find((r) => r.id === roomId)!;
  const mats = new MaterialLibrary();
  const root = new THREE.Group();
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
    geos: [],
    extras: [],
    lightBudget: roomId === 'slots' ? 3 : 2,
  });
  buildRoom(kit, room);
  for (const machine of kit.machines) root.remove(machine.group);

  let decorMeshes = 0;
  let lowDetailMeshes = 0;
  const lowDetailMats = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    decorMeshes += 1;
    const mat = mesh.material as THREE.Material | THREE.Material[];
    const list = Array.isArray(mat) ? mat : [mat];
    if (list.some((m) => m?.userData?.p32LowHide === true)) lowDetailMeshes += 1;
    for (const m of list) if (m?.userData?.p32LowHide === true) lowDetailMats.add(m);
  });
  return { decorMeshes, lowDetailMeshes, lowDetailMaterials: lowDetailMats.size };
}

describe('Phase 33 — refonte des 11 salles restantes et allègement du premier écran', () => {
  it('déclare les neuf modèles Blender p33 dans le catalogue', () => {
    for (const name of P33_MODELS) {
      expect(MODEL_NAMES, name).toContain(name);
    }
  });

  it('marque des ornements « détail » masqués en qualité faible dans chacune des 11 salles', () => {
    const rows: Array<{ id: string; meshes: number; lowMeshes: number; lowMats: number }> = [];
    for (const id of P33_ROOMS) {
      const { decorMeshes, lowDetailMeshes, lowDetailMaterials } = buildRoomScene(id);
      rows.push({ id, meshes: decorMeshes, lowMeshes: lowDetailMeshes, lowMats: lowDetailMaterials });
      expect(lowDetailMeshes, `${id} maillages détail`).toBeGreaterThan(0);
      expect(lowDetailMaterials, `${id} matériaux détail`).toBeGreaterThan(0);
    }
    // eslint-disable-next-line no-console
    console.info('P33LOW ' + JSON.stringify(rows));
    expect(rows).toHaveLength(P33_ROOMS.length);
  });

  it('garde Three.js, le moteur et les jeux hors du bundle initial (imports dynamiques)', () => {
    const app = readFileSync(new URL('../../../../ui/App.tsx', import.meta.url), 'utf8');
    // Aucun import statique du moteur ni des jeux lourds.
    expect(app).not.toMatch(/^import\s+(?!type\s)[^;]*from\s+['"]\.\.\/game\/Game['"]/m);
    expect(app).not.toMatch(/from\s+['"]\.\/slot\/SlotGame['"]/);
    expect(app).not.toMatch(/from\s+['"]\.\/table\/TableGame['"]/);
    expect(app).not.toMatch(/from\s+['"]\.\/bank\/BankPanel['"]/);
    expect(app).not.toMatch(/from\s+['"]three['"]/);
    // Le moteur et les jeux sont bien chargés à la demande.
    expect(app).toMatch(/lazy\(\(\)\s*=>\s*import\(['"]\.\/slot\/SlotGame['"]\)\)/);
    expect(app).toMatch(/lazy\(\(\)\s*=>\s*import\(['"]\.\/table\/TableGame['"]\)\)/);
    expect(app).toMatch(/lazy\(\(\)\s*=>\s*import\(['"]\.\/bank\/BankPanel['"]\)/);
    expect(app).toMatch(/import\(['"]\.\.\/game\/Game['"]\)/);
  });
});
