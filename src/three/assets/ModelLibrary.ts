import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

/**
 * Bibliothèque des modèles 3D fabriqués avec Blender (dossier public/models,
 * scripts dans tools/blender). Les GLB sont comprimés en Draco et chargés une
 * seule fois au démarrage ; chaque utilisation en prend un clone léger qui
 * partage géométries et matériaux (fusion statique ensuite).
 *
 * Si un fichier manque ou échoue, la fonction renvoie null : les
 * constructeurs du jeu reprennent alors leur version procédurale.
 */

export const MODEL_NAMES = [
  // Machines à sous (10)
  'slot_ancient-egypt',
  'slot_classic-slots',
  'slot_cosmic-jackpot',
  'slot_dragon-treasure',
  'slot_golden-fortune',
  'slot_lucky-seven',
  'slot_mythic-legends',
  'slot_neon-nights',
  'slot_pirate-gold',
  'slot_royal-diamonds',
  // Machines exclusives et modèles bonus (Phase bonus 8, placés en 3D en Phase bonus 9)
  'slot_las-vegas-retro',
  'slot_wild-west',
  'slot_atlantis',
  'video_poker',
  'bingo_machine',
  'daily_wheel',
  // Tables et bar
  'roulette_table',
  'blackjack_table',
  'poker_table',
  'baccarat_table',
  'craps_table',
  'bar_counter',
  'bar_stool',
  'bottle',
  'glass',
  // Objets de jeu
  'chips_red',
  'chips_blue',
  'chips_green',
  'chips_black',
  'chips_gold',
  'card',
  'craps_puck',
  'prize_wheel',
  // Décor
  'chandelier',
  'statue',
  'fountain',
  'vitrine',
  'planter',
  'column',
  'entrance_arch',
  'sofa',
  'armchair',
  'pendant_lamp',
  'reception_desk',
  // Personnages
  'patron',
  'croupier',
  // Phase 13 : Salon Astral et Taverne du Pirate (tools/blender/p12.py)
  'astral_holo_table',
  'astral_pod',
  'astral_lamp',
  'astral_cascade_slot',
  'astral_bonus_wheel',
  'pirate_table',
  'pirate_barrel',
  'pirate_cannon',
] as const;

export type ModelName = (typeof MODEL_NAMES)[number];

const templates = new Map<string, THREE.Group>();
/** Matériaux partagés par nom entre tous les modèles (or, marbre, bois…). */
const sharedMaterials = new Map<string, THREE.Material>();
let loadPromise: Promise<void> | null = null;

function assetUrl(path: string): string {
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
  return `${base.endsWith('/') ? base : `${base}/`}${path}`;
}

/** Charge tous les GLB (une fois). Les fichiers absents sont simplement ignorés. */
export function preloadModels(onProgress?: (loaded: number, total: number) => void): Promise<void> {
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const draco = new DRACOLoader();
    draco.setDecoderPath(assetUrl('draco/'));
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);
    let loaded = 0;
    const total = MODEL_NAMES.length;
    await Promise.all(
      MODEL_NAMES.map(async (name) => {
        try {
          const gltf = await loader.loadAsync(assetUrl(`models/${name}.glb`));
          const root = gltf.scene;
          root.name = name;
          root.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const mat = mesh.material as THREE.Material;
            if (mat && mat.name && !mat.userData?.noDedupe) {
              const key = mat.name;
              const existing = sharedMaterials.get(key);
              if (existing) mesh.material = existing;
              else sharedMaterials.set(key, mat);
            }
          });
          templates.set(name, root);
        } catch (err) {
          console.warn(`[models] ${name}.glb indisponible, repli procédural`, err);
        } finally {
          loaded += 1;
          onProgress?.(loaded, total);
        }
      }),
    );
    draco.dispose();
  })();
  return loadPromise;
}

/** Vrai si le modèle Blender est chargé. */
export function hasModel(name: ModelName): boolean {
  return templates.has(name);
}

/**
 * Renvoie un clone du modèle (géométries et matériaux partagés) ou null.
 * `shadows` applique ou non la projection d'ombre (les PNJ n'en projettent pas).
 */
export function instantiateModel(name: ModelName, shadows = true): THREE.Group | null {
  const template = templates.get(name);
  if (!template) return null;
  const clone = template.clone(true);
  if (!shadows) {
    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) mesh.castShadow = false;
    });
  }
  return clone;
}

/** Nombre de modèles chargés (diagnostic). */
export function loadedModelCount(): number {
  return templates.size;
}

/**
 * Teinte un clone de personnage : chaque matériau nommé (Suit, Vest, Skin,
 * Hair, Shirt, Shoe, Gold, Hat, Tie) reçoit sa couleur. Les matériaux sont
 * clonés pour ne pas modifier les autres personnages.
 */
export function tintCharacter(
  root: THREE.Object3D,
  colors: Partial<Record<'Suit' | 'Vest' | 'Skin' | 'Hair' | 'Shirt' | 'Shoe' | 'Gold' | 'Hat' | 'Tie', string | number>>,
  cache: Map<string, THREE.Material> = new Map(),
): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const src = mesh.material as THREE.MeshStandardMaterial;
    if (!src || !src.name) return;
    const key = src.name.split('.')[0] as keyof typeof colors;
    const color = colors[key];
    if (color === undefined) return;
    const cacheKey = `${src.uuid}:${String(color)}`;
    let mat = cache.get(cacheKey) as THREE.MeshStandardMaterial | undefined;
    if (!mat) {
      mat = src.clone();
      mat.color.set(color);
      cache.set(cacheKey, mat);
    }
    mesh.material = mat;
  });
}
