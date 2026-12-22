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
  // Tables et bar (Phase 17 : variantes `_b` des modèles détaillés)
  'roulette_table',
  'roulette_table_b',
  'blackjack_table',
  'blackjack_table_b',
  'poker_table',
  'poker_table_b',
  'baccarat_table',
  'baccarat_table_b',
  'craps_table',
  'craps_table_b',
  'bar_counter',
  'bar_stool',
  'bar_stool_b',
  'bottle',
  'bottle_b',
  'glass',
  'glass_b',
  // Objets de jeu
  'chips_red',
  'chips_blue',
  'chips_green',
  'chips_black',
  'chips_gold',
  'card',
  'craps_puck',
  'prize_wheel',
  'prize_wheel_b',
  // Décor (Phase 17 : variantes et pièces murales)
  'chandelier',
  'chandelier_b',
  'statue',
  'statue_b',
  'fountain',
  'vitrine',
  'planter',
  'planter_b',
  'column',
  'column_b',
  'entrance_arch',
  'sofa',
  'armchair',
  'pendant_lamp',
  'pendant_lamp_b',
  'reception_desk',
  'wall_panel_a',
  'wall_panel_b',
  'wall_panel_c',
  'wall_poster_a',
  'wall_poster_b',
  'wall_poster_c',
  'molding_crown',
  'baseboard',
  // Personnages
  'patron',
  'croupier',
  // Phase 24 : six variantes de visiteurs (tools/blender/p24.py)
  'visiteur_1',
  'visiteur_2',
  'visiteur_3',
  'visiteur_4',
  'visiteur_5',
  'visiteur_6',
  // Phase 13 : Salon Astral et Taverne du Pirate (tools/blender/p12.py)
  'astral_holo_table',
  'astral_holo_table_b',
  'astral_pod',
  'astral_pod_b',
  'astral_lamp',
  'astral_lamp_b',
  'astral_cascade_slot',
  'astral_cascade_slot_b',
  'astral_bonus_wheel',
  'astral_bonus_wheel_b',
  'pirate_table',
  'pirate_table_b',
  'pirate_barrel',
  'pirate_barrel_b',
  'pirate_cannon',
  'pirate_cannon_b',
  // Phase 20 : Salle Prestige (tools/blender/p20.py)
  'prestige_roulette_table',
  'prestige_blackjack_table',
  'prestige_poker_table',
  'prestige_chandelier',
  'prestige_column',
  'prestige_lounge',
  'prestige_carpet',
  'prestige_wall_ornament',
  // Phase 25 : les deux danseuses du Cabaret d'Or (tools/blender/p25.py)
  'danseuse_1',
  'danseuse_2',
  // Phase 26 : moquette et tapis du Belvédère (tools/blender/p26.py)
  'belvedere_carpet',
  'belvedere_rug',
  // Phase 31 : comptoir et banquier de la Banque Royale (tools/blender/p31.py)
  'banque_comptoir',
  'banquier',
  // Phase 33 : ornements des salles (tools/blender/p33.py)
  'p33_lustre',
  'p33_colonne',
  'p33_fauteuil',
  'p33_banquette',
  'p33_chaise',
  'p33_applique',
  'p33_cadre',
  'p33_palmier',
  'p33_lanterne',
  // Phase 34 : plateau télévisé du Studio (tools/blender/p34.py)
  'p34_gradins',
  'p34_projecteur',
  'p34_camera',
  'p34_ecran',
  'p34_pupitre',
  // Phase 35 : salle des Enchères et machine Cascades (tools/blender/p35.py)
  'p35_estrade',
  'p35_marteau',
  'p35_ecran',
  'p35_pupitre',
  'p35_vitrine',
] as const;

export type ModelName = (typeof MODEL_NAMES)[number];

const templates = new Map<string, THREE.Group>();
/** Matériaux partagés par nom entre tous les modèles (or, marbre, bois…). */
const sharedMaterials = new Map<string, THREE.Material>();
/**
 * Phase 35 — palette resserrée des modèles `p35_*` : 15 matériaux Blender
 * ramenés à 6 matériaux canoniques pour tenir le budget de draw calls de la
 * salle des Enchères (fusion par matériau dans `mergeStaticMeshes`).
 */
const P35_PALETTE: Record<string, string> = {
  P35GoldBright: 'P35Gold',
  P35Brass: 'P35Gold',
  P35Black: 'P35Dark',
  P35Marble: 'P35Dark',
  P35WoodDark: 'P35Dark',
  P35VelvetDark: 'P35Velvet',
  P35Cream: 'P35Screen',
  P35Lens: 'P35Neon',
  P35Red: 'P35Neon',
};
let loadPromise: Promise<void> | null = null;
/** Promesses de chargement par modèle : un GLB n'est jamais téléchargé deux fois. */
const namePromises = new Map<string, Promise<void>>();
/** Collecteur de noms de modèles demandés (génération du manifeste par salle + tests). */
let requestCollector: Set<string> | null = null;

function assetUrl(path: string): string {
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
  return `${base.endsWith('/') ? base : `${base}/`}${path}`;
}

function createLoader(): { loader: GLTFLoader; dispose: () => void } {
  const draco = new DRACOLoader();
  draco.setDecoderPath(assetUrl('draco/'));
  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  return { loader, dispose: () => draco.dispose() };
}

function prepareRoot(name: string, root: THREE.Group): void {
  root.name = name;
  const isP35 = name.startsWith('p35_');
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    let mat = mesh.material as THREE.Material;
    if (isP35 && mat && mat.name && P35_PALETTE[mat.name]) {
      const alias = P35_PALETTE[mat.name]!;
      const existingAlias = sharedMaterials.get(alias);
      if (existingAlias) mat = existingAlias;
      else {
        mat.name = alias;
        sharedMaterials.set(alias, mat);
      }
      mesh.material = mat;
    }
    if (mat && mat.name && !mat.userData?.noDedupe) {
      const key = mat.name;
      const existing = sharedMaterials.get(key);
      if (existing) mesh.material = existing;
      else sharedMaterials.set(key, mat);
    }
  });
}

/** Charge un GLB une seule fois puis le range dans `templates` (échec = repli procédural). */
function loadOne(loader: GLTFLoader, name: string): Promise<void> {
  const existing = namePromises.get(name);
  if (existing) return existing;
  const promise = (async () => {
    try {
      const gltf = await loader.loadAsync(assetUrl(`models/${name}.glb`));
      prepareRoot(name, gltf.scene);
      templates.set(name, gltf.scene);
    } catch (err) {
      console.warn(`[models] ${name}.glb indisponible, repli procédural`, err);
    }
  })();
  namePromises.set(name, promise);
  return promise;
}

/** Charge une liste de modèles (dédupliquée, sans jamais recharger ceux déjà en cache). */
async function loadNames(names: readonly string[], onProgress?: (loaded: number, total: number) => void): Promise<void> {
  const valid = new Set<string>(MODEL_NAMES as readonly string[]);
  const todo = Array.from(new Set(names.filter((n) => valid.has(n) && !namePromises.has(n))));
  if (todo.length === 0) return;
  const { loader, dispose } = createLoader();
  let loaded = 0;
  onProgress?.(0, todo.length);
  try {
    await Promise.all(
      todo.map((name) => loadOne(loader, name).finally(() => {
        loaded += 1;
        onProgress?.(loaded, todo.length);
      })),
    );
  } finally {
    dispose();
  }
}

/** Charge tous les GLB (une fois). Conservé pour les outils/tests ; le jeu charge salle par salle. */
export function preloadModels(onProgress?: (loaded: number, total: number) => void): Promise<void> {
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    let loaded = 0;
    const total = MODEL_NAMES.length;
    onProgress?.(0, total);
    await loadNames(MODEL_NAMES, (n) => {
      loaded = n;
      onProgress?.(loaded, total);
    });
    onProgress?.(total, total);
  })();
  return loadPromise;
}

/**
 * Phase 42 — charge uniquement les GLB nécessaires à une salle (manifeste
 * `ROOM_MODEL_MANIFEST`). Les modèles déjà chargés (hall, PNJ, salle déjà
 * visitée) ne sont jamais rechargés ; un GLB n'est récupéré qu'à l'ouverture
 * de la première salle qui l'utilise.
 */
export async function preloadModelsForRoom(roomId: string, onProgress?: (loaded: number, total: number) => void): Promise<void> {
  const { ROOM_MODEL_MANIFEST } = await import('./roomModels');
  const names = ROOM_MODEL_MANIFEST[roomId] ?? [];
  await loadNames(names, onProgress);
}

/** Phase 42 — charge le noyau : coque, hall et modèles des PNJ (le reste attend l'ouverture de sa salle). */
export async function preloadCoreModels(onProgress?: (loaded: number, total: number) => void): Promise<void> {
  const { CORE_MODEL_NAMES } = await import('./roomModels');
  await loadNames(CORE_MODEL_NAMES, onProgress);
}

/** Vrai si tous les modèles de la salle sont déjà en cache (chargés ou tentés). */
export async function areRoomModelsReady(roomId: string): Promise<boolean> {
  const { ROOM_MODEL_MANIFEST } = await import('./roomModels');
  const names = ROOM_MODEL_MANIFEST[roomId] ?? [];
  return names.every((n) => namePromises.has(n));
}

/** Démarre la collecte des noms de modèles demandés par un constructeur (dev/tests). */
export function beginModelRequestCollection(): void {
  requestCollector = new Set();
}

/** Termine la collecte et renvoie les noms valides demandés. */
export function endModelRequestCollection(): ModelName[] {
  const valid = new Set<string>(MODEL_NAMES as readonly string[]);
  const out = Array.from(requestCollector ?? []).filter((n) => valid.has(n)) as ModelName[];
  requestCollector = null;
  return out.sort();
}

/** Exécute `fn` en collectant les modèles qu'elle demande (génération du manifeste). */
export function collectModelRequests(fn: () => void): ModelName[] {
  beginModelRequestCollection();
  try {
    fn();
  } finally {
    return endModelRequestCollection();
  }
}

/** Diagnostic : nombre de modèles ayant une promesse de chargement (succès ou repli). */
export function attemptedModelCount(): number {
  return namePromises.size;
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
  if (requestCollector) requestCollector.add(name);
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

/**
 * Renvoie un clone d'une variante du modèle : `base`, `base_b` puis `base_c`
 * selon les fichiers chargés. `seed` (position, identifiant…) choisit la
 * variante de façon déterministe pour éviter de répéter le même modèle.
 */
export function instantiateVariant(base: ModelName, seed: number | string = 0, shadows = true): THREE.Group | null {
  if (requestCollector) {
    const valid = new Set<string>(MODEL_NAMES as readonly string[]);
    for (const n of [base, `${base}_b`, `${base}_c`]) if (valid.has(n)) requestCollector.add(n);
  }
  const candidates = [base, `${base}_b`, `${base}_c`].filter((n) => templates.has(n));
  if (candidates.length === 0) return null;
  const s = String(seed);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  // Les chaînes courtes ("1", "2") doivent alterner : mélange supplémentaire.
  h = (h ^ (h >>> 16)) * 0x45d9f3b;
  h = (h ^ (h >>> 16)) >>> 0;
  return instantiateModel(candidates[h % candidates.length] as ModelName, shadows);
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
