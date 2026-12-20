import * as THREE from 'three';
import type { RoomDef } from '../../../data/rooms';
import { instantiateModel } from '../../assets/ModelLibrary';
import { createArtDecoAtlasTexture, createCarpetMedallionTexture, createCurtainTexture } from '../../materials/phase32Textures';
import { addP32Chandelier, createP32ArtSet, tagLowDetail } from './p32Decor';
import type { SceneKit } from './kit';

/**
 * Phase 33 — Ornements des salles historiques (Astral, Taverne, Prestige, Cabaret,
 * Belvédère, Lagon, Tournois, VIP, Social, Roulette, Craps).
 *
 * Chaque pièce utilise le GLB Blender `p33_*` (tools/blender/p33.py) quand il est
 * chargé, avec un repli procédural détaillé sinon. Tous les ajouts sont marqués
 * « détail » : en qualité faible, HallScene les masque pour rester sous 60 draw
 * calls, comme les cadres et palmiers du hall (Phase 32).
 */
const H = 6.5;

const lowMatCache = new WeakMap<SceneKit, Map<THREE.Material, THREE.Material>>();
const keyMatCache = new WeakMap<SceneKit, Map<string, THREE.Material>>();
const artSetCache = new WeakMap<SceneKit, ReturnType<typeof createP32ArtSet>>();
const curtainTexCache = new WeakMap<SceneKit, THREE.Texture>();

function keyCache(kit: SceneKit): Map<string, THREE.Material> {
  let c = keyMatCache.get(kit);
  if (!c) {
    c = new Map();
    keyMatCache.set(kit, c);
  }
  return c;
}

/** Matériau « détail » unique par salle et par clé (partagé entre toutes les copies). */
function sharedLowMat(kit: SceneKit, key: string, make: () => THREE.Material): THREE.Material {
  const cache = keyCache(kit);
  let mat = cache.get(key);
  if (!mat) {
    mat = make();
    mat.userData = { ...mat.userData, p32LowHide: true };
    kit.track(mat);
    cache.set(key, mat);
  }
  return mat;
}

/** Clone un matériau partagé et le marque comme détail masqué en qualité faible. */
function lowMat<T extends THREE.Material>(kit: SceneKit, mat: T): T {
  let cache = lowMatCache.get(kit);
  if (!cache) {
    cache = new Map();
    lowMatCache.set(kit, cache);
  }
  let clone = cache.get(mat);
  if (!clone) {
    clone = mat.clone();
    clone.userData = { ...clone.userData, p32LowHide: true };
    kit.track(clone);
    cache.set(mat, clone);
  }
  return clone as T;
}

/** Recolore des matériaux du GLB par préfixe de nom (P33Marble, P33Velvet, P33Canvas…). */
function tintGlb(kit: SceneKit, root: THREE.Object3D, colors: Record<string, number>): void {
  void kit;
  const entries = Object.entries(colors);
  if (entries.length === 0) return;
  const cache = new Map<THREE.Material, THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (!mat || Array.isArray(mat) || !mat.name) return;
    const hit = entries.find(([prefix]) => mat.name.startsWith(prefix));
    if (!hit) return;
    let cloned = cache.get(mat);
    if (!cloned) {
      const c = mat.clone() as THREE.MeshStandardMaterial;
      c.color.setHex(hit[1]);
      kit.track(c);
      cache.set(mat, c);
      cloned = c;
    }
    mesh.material = cloned;
  });
}

function addGlb(kit: SceneKit, name: Parameters<typeof instantiateModel>[0], x: number, z: number, rotY = 0, scale = 1, y = 0): THREE.Group | null {
  void kit;
  const glb = instantiateModel(name);
  if (!glb) return null;
  glb.position.set(x, y, z);
  glb.rotation.y = rotY;
  glb.scale.setScalar(scale);
  return glb;
}

// ------------------------------------------------------------------ pièces communes

export interface P33Style {
  marble?: number;
  marbleLight?: number;
  velvet?: number;
  canvas?: number;
}

/** Colonne cannelée 5 m (GLB p33_colonne, repli riche à fût galbé et cannelures). */
export function addP33Column(kit: SceneKit, x: number, z: number, scale = 1, style: P33Style = {}): void {
  const glb = addGlb(kit, 'p33_colonne', x, 0, 0, scale);
  if (glb) {
    glb.position.set(x, 0, z);
    tintGlb(kit, glb, {
      ...(style.marble !== undefined ? { P33Marble: style.marble } : {}),
      ...(style.marbleLight !== undefined ? { P33MarbleLight: style.marbleLight } : {}),
    });
    tagLowDetail(kit, glb);
    kit.add(glb);
    kit.obstacleAt(x, z, 0.58 * scale, 0.58 * scale);
    return;
  }
  const mats = kit.mats;
  const marbleKey = `col-marble-${style.marble ?? 'default'}`;
  const marble = sharedLowMat(kit, marbleKey, () => {
    const m = mats.blackMarble.clone();
    if (style.marble !== undefined) m.color.setHex(style.marble);
    return m;
  });
  const gold = lowMat(kit, mats.gold);
  const goldBright = lowMat(kit, mats.goldBright);
  const g = kit.group(x, 0, z);
  kit.box(1.02 * scale, 0.22 * scale, 1.02 * scale, marble, 0, 0.11 * scale, 0, { parent: g });
  kit.box(1.06 * scale, 0.045 * scale, 1.06 * scale, gold, 0, 0.245 * scale, 0, { parent: g, cast: false });
  kit.cylinder(0.54 * scale, 0.6 * scale, 0.12 * scale, gold, 0, 0.32 * scale, 0, { seg: 14, parent: g, cast: false });
  kit.cylinder(0.42 * scale, 0.46 * scale, 3.86 * scale, marble, 0, 2.42 * scale, 0, { seg: 14, parent: g });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    kit.cylinder(0.03 * scale, 0.036 * scale, 3.7 * scale, gold, Math.cos(a) * 0.405 * scale, 2.42 * scale, Math.sin(a) * 0.405 * scale, {
      seg: 5, parent: g, cast: false,
    });
  }
  kit.torus(0.36 * scale, 0.04 * scale, gold, 0, 4.32 * scale, 0, { seg: 14, rotX: Math.PI / 2, parent: g, cast: false });
  kit.cylinder(0.32 * scale, 0.62 * scale, 0.42 * scale, gold, 0, 4.64 * scale, 0, { seg: 12, parent: g, cast: false });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const leaf = kit.sphere(0.12 * scale, goldBright, Math.cos(a) * 0.55 * scale, 4.66 * scale, Math.sin(a) * 0.55 * scale, { seg: 6, parent: g, cast: false });
    leaf.scale.set(0.6, 0.9, 1.5);
    leaf.rotation.y = -a;
  }
  kit.box(1.16 * scale, 0.14 * scale, 1.16 * scale, gold, 0, 4.94 * scale, 0, { parent: g, cast: false });
  kit.box(1.24 * scale, 0.04 * scale, 1.24 * scale, goldBright, 0, 5.02 * scale, 0, { parent: g, cast: false });
  kit.obstacleAt(x, z, 0.58 * scale, 0.58 * scale);
}

/** Grand lustre trois étages (GLB p33_lustre, repli lustre cristal Phase 32). */
export function addP33Chandelier(kit: SceneKit, x: number, z: number, scale = 1, style: P33Style = {}): void {
  const glb = addGlb(kit, 'p33_lustre', x, z, (x * 0.7 + z * 0.3) % 1.2, scale, H - 2.66 * scale);
  if (glb) {
    tintGlb(kit, glb, {
      ...(style.velvet !== undefined ? { P33Velvet: style.velvet } : {}),
      ...(style.marble !== undefined ? { P33Marble: style.marble } : {}),
    });
    tagLowDetail(kit, glb);
    kit.add(glb);
    return;
  }
  addP32Chandelier(kit, x, z, 1.25 * scale, 0.02, true);
}

/** Applique murale Art déco (GLB p33_applique). */
export function addP33Sconce(kit: SceneKit, x: number, y: number, z: number, rotY: number, scale = 1): void {
  const glb = addGlb(kit, 'p33_applique', x, z, rotY, scale, y - 0.1 * scale);
  if (glb) {
    tagLowDetail(kit, glb);
    kit.add(glb);
    return;
  }
  const gold = lowMat(kit, kit.mats.gold);
  const warm = lowMat(kit, kit.mats.warmGlow);
  const g = kit.group(x, y, z, rotY);
  kit.box(0.2, 0.46, 0.05, gold, 0, 0, 0, { parent: g, cast: false });
  kit.box(0.1, 0.06, 0.22, gold, 0, -0.08, 0.13, { parent: g, cast: false });
  kit.cylinder(0.07, 0.15, 0.36, warm, 0, 0.18, 0.14, { seg: 12, parent: g, cast: false });
  kit.sphere(0.055, warm, 0, 0.38, 0.14, { seg: 8, parent: g, cast: false });
  kit.sphere(0.04, lowMat(kit, kit.mats.crystal), 0, 0.38, 0.14, { seg: 6, parent: g, cast: false });
}

/** Cadre doré mouluré (GLB p33_cadre) avec toile teintée. */
export function addP33Frame(kit: SceneKit, x: number, y: number, z: number, rotY: number, w = 1.6, h = 2.0, style: P33Style = {}): void {
  const glb = addGlb(kit, 'p33_cadre', x, z, rotY, 1, y);
  if (glb) {
    glb.scale.set(w / 1.6, h / 2.0, 1);
    if (style.canvas !== undefined) tintGlb(kit, glb, { P33Canvas: style.canvas });
    tagLowDetail(kit, glb);
    kit.add(glb);
    return;
  }
  const gold = lowMat(kit, kit.mats.gold);
  const goldBright = lowMat(kit, kit.mats.goldBright);
  const canvas = sharedLowMat(kit, `frame-canvas-${style.canvas ?? 0x5b3550}`, () => new THREE.MeshStandardMaterial({ color: style.canvas ?? 0x5b3550, roughness: 0.62, metalness: 0.05 }));
  const g = kit.group(x, y, z, rotY);
  kit.box(w - 0.2, h - 0.2, 0.03, canvas, 0, 0, 0.02, { parent: g, cast: false });
  for (const [bw, bh, bx, by] of [[w, 0.15, 0, h / 2], [w, 0.15, 0, -h / 2], [0.15, h, -w / 2, 0], [0.15, h, w / 2, 0]] as const) {
    kit.box(bw, bh, 0.12, gold, bx, by, 0.07, { parent: g, cast: false });
  }
  for (const [bw, bh, bx, by] of [[w - 0.28, 0.035, 0, h / 2 - 0.16], [w - 0.28, 0.035, 0, -h / 2 + 0.16], [0.035, h - 0.28, -w / 2 + 0.16, 0], [0.035, h - 0.28, w / 2 - 0.16, 0]] as const) {
    kit.box(bw, bh, 0.05, goldBright, bx, by, 0.13, { parent: g, cast: false });
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      kit.sphere(0.075, goldBright, sx * w / 2, sz * h / 2, 0.14, { seg: 8, parent: g, cast: false }).scale.z = 0.5;
    }
  }
  kit.sphere(0.14, goldBright, 0, h / 2 + 0.08, 0.1, { seg: 10, parent: g, cast: false }).scale.z = 0.5;
}

/** Fauteuil crapaud de velours (GLB p33_fauteuil). */
export function addP33Armchair(kit: SceneKit, x: number, z: number, rotY: number, style: P33Style = {}): void {
  const glb = addGlb(kit, 'p33_fauteuil', x, z, rotY, 1, 0);
  if (glb) {
    if (style.velvet !== undefined) tintGlb(kit, glb, { P33Velvet: style.velvet });
    tagLowDetail(kit, glb);
    kit.add(glb);
  } else {
    const velvet = lowMat(kit, kit.mats.velvet);
    const gold = lowMat(kit, kit.mats.gold);
    const g = kit.group(x, 0, z, rotY);
    kit.box(0.86, 0.22, 0.78, velvet, 0, 0.44, 0, { parent: g });
    kit.box(0.84, 0.74, 0.18, velvet, 0, 0.86, 0.34, { parent: g });
    kit.sphere(0.38, velvet, 0, 0.95, 0.36, { seg: 12, parent: g, cast: false }).scale.set(1.1, 1, 0.4);
    for (const sx of [-1, 1]) {
      kit.cylinder(0.085, 0.1, 0.66, velvet, sx * 0.48, 0.66, 0.02, { seg: 10, parent: g }).rotation.z = Math.PI / 2;
      kit.sphere(0.11, gold, sx * 0.8, 0.66, 0.02, { seg: 8, parent: g, cast: false });
      for (const sz of [-0.3, 0.3]) kit.cylinder(0.035, 0.055, 0.3, gold, sx * 0.36, 0.15, sz, { seg: 8, parent: g, cast: false });
    }
  }
  kit.obstacleAt(x, z, 0.48, 0.48);
}

/** Banquette de velours 2,5 m (GLB p33_banquette). */
export function addP33Bench(kit: SceneKit, x: number, z: number, rotY: number, style: P33Style = {}): void {
  const glb = addGlb(kit, 'p33_banquette', x, z, rotY, 1, 0);
  if (glb) {
    if (style.velvet !== undefined) tintGlb(kit, glb, { P33Velvet: style.velvet });
    tagLowDetail(kit, glb);
    kit.add(glb);
  } else {
    const velvet = lowMat(kit, kit.mats.velvet);
    const gold = lowMat(kit, kit.mats.gold);
    const g = kit.group(x, 0, z, rotY);
    kit.box(2.42, 0.26, 0.86, velvet, 0, 0.4, 0, { parent: g });
    kit.box(2.26, 0.16, 0.72, velvet, 0, 0.58, 0, { parent: g });
    kit.box(2.42, 0.74, 0.2, velvet, 0, 0.86, 0.36, { parent: g });
    for (let i = 0; i < 7; i++) kit.cylinder(0.12, 0.12, 0.68, velvet, -0.96 + i * 0.32, 0.9, 0.45, { seg: 8, parent: g, cast: false });
    for (const sx of [-1, 1]) {
      kit.cylinder(0.1, 0.11, 0.84, velvet, sx * 1.26, 0.62, 0, { seg: 10, parent: g }).rotation.x = Math.PI / 2;
      kit.sphere(0.115, gold, sx * 1.26, 0.62, 0.42, { seg: 8, parent: g, cast: false });
      for (const sz of [-0.32, 0.32]) kit.cylinder(0.04, 0.06, 0.3, gold, sx * 1.02, 0.15, sz, { seg: 8, parent: g, cast: false });
    }
  }
  const alongZ = Math.abs(Math.sin(rotY)) > 0.5;
  if (alongZ) kit.obstacleAt(x, z, 0.55, 1.34);
  else kit.obstacleAt(x, z, 1.34, 0.55);
}

/** Chaise de table ronde (GLB p33_chaise). */
export function addP33Chair(kit: SceneKit, x: number, z: number, rotY: number, style: P33Style = {}): void {
  const glb = addGlb(kit, 'p33_chaise', x, z, rotY, 1, 0);
  if (glb) {
    if (style.velvet !== undefined) tintGlb(kit, glb, { P33Velvet: style.velvet });
    tagLowDetail(kit, glb);
    kit.add(glb);
  } else {
    const velvet = lowMat(kit, kit.mats.velvet);
    const gold = lowMat(kit, kit.mats.gold);
    const g = kit.group(x, 0, z, rotY);
    kit.cylinder(0.29, 0.27, 0.14, velvet, 0, 0.51, 0, { seg: 16, parent: g });
    kit.torus(0.3, 0.028, gold, 0, 0.48, 0, { seg: 18, rotX: Math.PI / 2, parent: g, cast: false });
    kit.sphere(0.28, velvet, 0, 0.96, 0.29, { seg: 12, parent: g, cast: false }).scale.set(0.95, 1, 0.25);
    for (const sx of [-1, 1]) {
      kit.cylinder(0.026, 0.03, 0.4, gold, sx * 0.22, 0.71, 0.27, { seg: 8, parent: g, cast: false });
      kit.cylinder(0.026, 0.03, 0.46, gold, sx * 0.2, 0.23, -0.18, { seg: 8, parent: g, cast: false });
      kit.cylinder(0.026, 0.03, 0.46, gold, sx * 0.2, 0.23, 0.2, { seg: 8, parent: g, cast: false });
    }
  }
}

/** Lanterne en fer forgé suspendue (GLB p33_lanterne). */
export function addP33Lantern(kit: SceneKit, x: number, z: number, scale = 1, hangY = H): void {
  const glb = addGlb(kit, 'p33_lanterne', x, z, x * 0.5 + z * 0.25, scale, hangY - 1.88 * scale);
  if (glb) {
    tagLowDetail(kit, glb);
    kit.add(glb);
    return;
  }
  const iron = lowMat(kit, kit.mats.darkMetal);
  const warm = lowMat(kit, kit.mats.warmGlow);
  const gold = lowMat(kit, kit.mats.gold);
  kit.cylinder(0.016, 0.016, 1.1, iron, x, hangY - 0.55, z, { seg: 6, cast: false });
  kit.cylinder(0.05, 0.3, 0.3, iron, x, hangY - 1.2, z, { seg: 10, cast: false });
  kit.cylinder(0.2, 0.26, 0.46, warm, x, hangY - 1.52, z, { seg: 12, cast: false });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    kit.cylinder(0.018, 0.018, 0.56, iron, x + Math.cos(a) * 0.27, hangY - 1.52, z + Math.sin(a) * 0.27, { seg: 5, cast: false });
  }
  kit.torus(0.3, 0.02, iron, x, hangY - 1.28, z, { seg: 16, rotX: Math.PI / 2, cast: false });
  kit.cylinder(0.05, 0.2, 0.16, iron, x, hangY - 1.8, z, { seg: 10, cast: false });
  kit.sphere(0.05, gold, x, hangY - 1.92, z, { seg: 8, cast: false });
}

/** Palmier en bac de marbre (GLB p33_palmier, repli tronc annelé et palmes arquées). */
export function addP33Palm(kit: SceneKit, x: number, z: number, scale = 1, seed = 0, lightLeaf = false): void {
  const glb = addGlb(kit, 'p33_palmier', x, z, seed * 1.31, scale);
  if (glb) {
    if (lightLeaf) tintGlb(kit, glb, { P33Leaf: 0x2f9a62, P33LeafDark: 0x1e7448 });
    tagLowDetail(kit, glb);
    kit.add(glb);
  } else {
    const pot = lowMat(kit, kit.mats.whiteMarble);
    const gold = lowMat(kit, kit.mats.gold);
    const trunk = lowMat(kit, kit.mats.wood);
    const leaf = sharedLowMat(kit, `leaf-${lightLeaf ? 'l' : 'd'}`, () => new THREE.MeshStandardMaterial({ color: lightLeaf ? 0x2f9a62 : 0x1f7a4a, roughness: 0.78, metalness: 0.02 }));
    const leafDark = sharedLowMat(kit, `leafdark-${lightLeaf ? 'l' : 'd'}`, () => new THREE.MeshStandardMaterial({ color: lightLeaf ? 0x1e7448 : 0x155a3a, roughness: 0.84, metalness: 0.02 }));
    const g = kit.group(x, 0, z);
    g.scale.setScalar(scale);
    kit.cylinder(0.42, 0.34, 0.54, pot, 0, 0.27, 0, { seg: 18, parent: g });
    kit.torus(0.44, 0.035, gold, 0, 0.53, 0, { seg: 20, rotX: Math.PI / 2, parent: g, cast: false });
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      kit.cylinder(0.16 - t * 0.06, 0.19 - t * 0.06, 0.32, i % 4 === 3 ? gold : trunk, Math.sin(t * 1.15) * 0.32, 0.62 + t * 2.62, 0, { seg: 6, parent: g, cast: false });
    }
    const top: [number, number, number] = [Math.sin(1.15) * 0.32, 3.25, 0];
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + seed * 0.7;
      const lean = 1.45 + (k % 2) * 0.32;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s < 6; s++) {
        const t = s / 5;
        const r = t * lean;
        const yy = top[1] - 0.05 + Math.sin(t * Math.PI * 0.72) * 0.74 - t * t * 0.95;
        pts.push(new THREE.Vector3(top[0] + Math.cos(a) * r, yy, Math.sin(a) * r));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const frond = new THREE.Mesh(kit.geo(new THREE.TubeGeometry(curve, 5, 0.042, 4, false)), k % 2 === 0 ? leaf : leafDark);
      frond.castShadow = false;
      g.add(frond);
      for (let j = 1; j < pts.length; j += 2) {
        const p = pts[j]!;
        for (const side of [-1, 1]) {
          const ox = -Math.sin(a) * side * 0.2;
          const oz = Math.cos(a) * side * 0.2;
          const blade = kit.box(0.5 - j * 0.05, 0.03, 0.2, (j + side) % 2 === 0 ? leaf : leafDark, p.x + ox, p.y - 0.08, p.z + oz, { parent: g, cast: false });
          blade.rotation.y = -a + side * 0.5;
          blade.rotation.x = side * 0.3;
        }
      }
    }
    kit.sphere(0.1, trunk, top[0] + 0.08, top[1] - 0.03, 0.08, { seg: 8, parent: g, cast: false });
  }
  kit.obstacleAt(x, z, 0.42 * scale, 0.42 * scale);
}

/** Rideau de velours plissé teinté (texture de plis Phase 32), avec embrasse dorée. */
export function addP33Curtain(
  kit: SceneKit,
  x: number,
  z: number,
  w: number,
  h: number,
  rotY: number,
  color: number,
  opts: { y?: number; rod?: boolean } = {},
): void {
  const y = opts.y ?? h / 2 + 0.02;
  let tex = curtainTexCache.get(kit);
  if (!tex) {
    tex = kit.track(createCurtainTexture());
    curtainTexCache.set(kit, tex);
  }
  const mat = sharedLowMat(kit, `curtain-${color}`, () => {
    const m = kit.mats.velvet.clone();
    m.map = tex;
    m.emissiveMap = tex;
    m.color.setHex(color);
    m.emissive = new THREE.Color(color);
    m.emissiveIntensity = 0.22;
    m.roughness = 0.84;
    m.normalMap = null;
    m.roughnessMap = null;
    m.needsUpdate = true;
    return m;
  });
  const geo = new THREE.PlaneGeometry(w, h, 26, 3);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    pos.setZ(i, Math.sin(px * 8.4) * 0.085 + Math.sin(px * 3.7 + 0.6) * 0.04);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(kit.geo(geo), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  kit.add(mesh);
  const gold = lowMat(kit, kit.mats.gold);
  const rod = kit.cylinder(0.04, 0.04, w + 0.36, gold, x, y + h / 2 + 0.04, z, { seg: 10, cast: false });
  rod.rotation.z = Math.PI / 2;
  rod.rotation.y = rotY;
  if (opts.rod !== false) {
    for (const sx of [-1, 1]) {
      const ex = x + Math.cos(rotY) * sx * (w / 2 + 0.2);
      const ez = z - Math.sin(rotY) * sx * (w / 2 + 0.2);
      kit.sphere(0.075, gold, ex, y + h / 2 + 0.04, ez, { seg: 10, cast: false });
    }
  }
}

/** Médaillon de moquette orné posé au sol (texture peintre + anneaux dorés). */
export function addP33FloorMedallion(kit: SceneKit, x: number, z: number, radius: number, ringMat?: THREE.Material): void {
  const tex = kit.track(createCarpetMedallionTexture());
  const mat = sharedLowMat(kit, 'floor-medallion', () => new THREE.MeshStandardMaterial({
    map: tex,
    normalMap: kit.mats.carpet.normalMap ?? null,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.84,
    metalness: 0.08,
    envMapIntensity: 0.5,
  }));
  const mesh = new THREE.Mesh(kit.geo(new THREE.CircleGeometry(radius, 48)), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.056, z);
  mesh.receiveShadow = true;
  kit.add(mesh);
  const ring = ringMat ?? lowMat(kit, kit.mats.gold);
  kit.torus(radius, 0.045, ring, x, 0.06, z, { rotX: Math.PI / 2, seg: 48, cast: false });
  kit.torus(radius * 0.82, 0.025, lowMat(kit, kit.mats.goldBright), x, 0.064, z, { rotX: Math.PI / 2, seg: 40, cast: false });
}

/** Moulure de plafond dorée sur le pourtour de la salle (cache la jonction mur/plafond). */
export function addP33Crown(kit: SceneKit, room: RoomDef, y = H - 0.24): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const gold = lowMat(kit, kit.mats.gold);
  const W = b.maxX - b.minX;
  const D = b.maxZ - b.minZ;
  kit.box(W - 0.3, 0.2, 0.2, gold, cx, y, b.minZ + 0.28, { cast: false });
  kit.box(W - 0.3, 0.2, 0.2, gold, cx, y, b.maxZ - 0.28, { cast: false });
  kit.box(0.2, 0.2, D - 0.3, gold, b.minX + 0.28, y, cz, { cast: false });
  kit.box(0.2, 0.2, D - 0.3, gold, b.maxX - 0.28, y, cz, { cast: false });
  // Caisson central discret : baguettes dorées tous les 2,4 m.
  const n = Math.floor(W / 2.4);
  for (let i = 0; i <= n; i++) {
    const px = b.minX + 1.2 + i * 2.4;
    kit.box(0.1, 0.07, D - 1.0, gold, px, H - 0.08, cz, { cast: false });
  }
}

/** Grand tableau Art déco de la Phase 32 (atlas 3 œuvres, un seul matériau). */
export function addP33ArtWall(kit: SceneKit, room: RoomDef, zs: number[], opts: { y?: number; w?: number; h?: number; seed?: number; back?: boolean } = {}): void {
  const b = room.bounds;
  let artFrame = artSetCache.get(kit);
  if (!artFrame) {
    artFrame = createP32ArtSet(kit, [0, 1, 2]);
    artSetCache.set(kit, artFrame);
  }
  const y = opts.y ?? 3.5;
  const w = opts.w ?? 1.55;
  const h = opts.h ?? 1.95;
  zs.forEach((z, i) => {
    const v0 = ((i + (opts.seed ?? 0)) % 3) as 0 | 1 | 2;
    const v1 = ((i + (opts.seed ?? 0) + 1) % 3) as 0 | 1 | 2;
    artFrame(v0, b.minX + 0.3, y, z, Math.PI / 2, w, h);
    artFrame(v1, b.maxX - 0.3, y, z, -Math.PI / 2, w, h);
  });
  void opts.back;
}

// ------------------------------------------------------------------ salles

function dressAstral(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const style: P33Style = { marble: 0x241f52, velvet: 0x3a1d6e, canvas: 0x3a2a6e };
  addP33Column(kit, b.minX + 1.7, b.minZ + 5.2, 0.9, style);
  addP33Column(kit, b.maxX - 1.7, b.minZ + 5.2, 0.9, style);
  addP33Column(kit, b.minX + 1.7, b.maxZ - 5.8, 0.9, style);
  addP33Column(kit, b.maxX - 1.7, b.maxZ - 5.8, 0.9, style);
  addP33Chandelier(kit, cx, b.minZ + 8.6, 0.95, style);
  addP33Chandelier(kit, cx, b.minZ + 19.2, 0.95, style);
  addP33Palm(kit, b.minX + 1.3, b.maxZ - 1.6, 0.9, 1, true);
  addP33Palm(kit, b.maxX - 1.3, b.maxZ - 1.6, 0.9, 2, true);
  addP33ArtWall(kit, room, [b.minZ + 7.0, b.minZ + 13.0, b.minZ + 19.0], { w: 1.45, h: 1.85, seed: 2 });
  for (const z of [b.minZ + 5.4, b.minZ + 10.4, b.minZ + 16.0, b.minZ + 21.4]) {
    addP33Sconce(kit, b.minX + 0.32, 3.0, z, Math.PI / 2);
    addP33Sconce(kit, b.maxX - 0.32, 3.0, z, -Math.PI / 2);
  }
  // Anneaux gravitationnels au sol de part et d'autre de l'allée.
  const cyan = lowMat(kit, kit.glow('#5ad8ff', 0.9));
  const violet = lowMat(kit, kit.glow('#8f7bff', 0.9));
  for (const z of [b.minZ + 6.4, b.maxZ - 4.6]) {
    kit.torus(1.05, 0.04, cyan, cx, 0.06, z, { rotX: Math.PI / 2, seg: 44, cast: false });
    kit.torus(0.72, 0.026, violet, cx, 0.065, z, { rotX: Math.PI / 2, seg: 36, cast: false });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      kit.sphere(0.075, cyan, cx + Math.cos(a) * 1.05, 0.08, z + Math.sin(a) * 1.05, { seg: 8, cast: false });
    }
  }
  addP33Bench(kit, b.minX + 2.4, b.minZ + 17.0, Math.PI / 2, style);
  addP33Armchair(kit, b.minX + 2.6, b.maxZ - 3.2, 0.7, style);
  addP33Armchair(kit, b.maxX - 2.6, b.maxZ - 3.2, -0.7, style);
  addP33Crown(kit, room);
}

function dressTaverne(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const style: P33Style = { marble: 0x4a2c16, marbleLight: 0x6b4525, velvet: 0x5a1820, canvas: 0x5a3a1e };
  // Colonnes en bois tourné et poutres.
  addP33Column(kit, b.minX + 1.6, b.minZ + 18.6, 0.88, style);
  addP33Column(kit, b.maxX - 1.6, b.minZ + 18.6, 0.88, style);
  addP33Column(kit, b.minX + 1.6, b.maxZ - 4.8, 0.88, style);
  addP33Column(kit, b.maxX - 1.6, b.maxZ - 4.8, 0.88, style);
  // Nouvelles poutres et lanternes en fer forgé.
  const wood = lowMat(kit, kit.mats.wood);
  for (const z of [b.minZ + 7.0, b.minZ + 12.0, b.minZ + 17.4]) {
    kit.box(b.maxX - b.minX - 1.2, 0.24, 0.28, wood, cx, 6.08, z, { cast: false });
  }
  addP33Lantern(kit, cx, b.minZ + 3.0, 1.05);
  addP33Lantern(kit, cx, b.maxZ - 1.6, 1.1);
  addP33Lantern(kit, b.minX + 3.0, b.minZ + 9.8, 0.95);
  addP33Lantern(kit, b.maxX - 3.0, b.minZ + 9.8, 0.95);
  addP33Bench(kit, b.minX + 1.1, b.minZ + 11.2, Math.PI / 2, style);
  addP33Bench(kit, b.maxX - 1.1, b.minZ + 11.2, -Math.PI / 2, style);
  addP33Armchair(kit, b.minX + 2.2, b.minZ + 19.6, 0.65, style);
  addP33Armchair(kit, b.maxX - 2.2, b.minZ + 19.6, -0.65, style);
  // Tonneaux supplémentaires près des murs.
  const barrel = instantiateModel('pirate_barrel');
  for (const [bx, bz] of [[b.minX + 1.2, b.minZ + 15.4], [b.maxX - 1.2, b.minZ + 15.4]] as const) {
    if (barrel) {
      const clone = barrel.clone(true);
      clone.position.set(bx, 0, bz);
      clone.rotation.y = bx * 0.7;
      tagLowDetail(kit, clone);
      kit.add(clone);
    } else {
      const iron = lowMat(kit, kit.mats.darkMetal);
      kit.cylinder(0.66, 0.66, 1.3, wood, bx, 0.65, bz, { seg: 16 });
      kit.cylinder(0.7, 0.7, 0.56, wood, bx, 0.65, bz, { seg: 16 });
      for (const y of [0.14, 1.18]) kit.torus(0.67, 0.045, iron, bx, y, bz, { seg: 20, rotX: Math.PI / 2, cast: false });
    }
    kit.obstacleAt(bx, bz, 0.72, 0.72);
  }
  addP33ArtWall(kit, room, [b.minZ + 7.6, b.minZ + 13.0, b.minZ + 19.2], { w: 1.35, h: 1.7, seed: 1 });
  for (const z of [b.minZ + 5.4, b.minZ + 10.4, b.minZ + 16.2, b.minZ + 21.2]) {
    addP33Sconce(kit, b.minX + 0.32, 3.0, z, Math.PI / 2);
    addP33Sconce(kit, b.maxX - 0.32, 3.0, z, -Math.PI / 2);
  }
  addP33Palm(kit, b.minX + 1.5, b.maxZ - 1.4, 0.8, 3);
  addP33Palm(kit, b.maxX - 1.5, b.maxZ - 1.4, 0.8, 4);
  // Liseré de laiton au sol devant le comptoir.
  const gold = lowMat(kit, kit.mats.gold);
  kit.box(4.6, 0.03, 0.09, gold, cx, 0.035, b.maxZ - 2.2, { cast: false });
  addP33Crown(kit, room);
}

function dressPrestige(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const style: P33Style = { marble: 0x17131c, velvet: 0x5a1224, canvas: 0x4a1426 };
  addP33Column(kit, b.minX + 1.9, b.minZ + 3.4, 1.02, style);
  addP33Column(kit, b.maxX - 1.9, b.minZ + 3.4, 1.02, style);
  addP33Column(kit, b.minX + 1.9, b.maxZ - 2.8, 1.02, style);
  addP33Column(kit, b.maxX - 1.9, b.maxZ - 2.8, 1.02, style);
  addP33Chandelier(kit, cx, cz + 0.4, 1.18, style);
  addP33Chandelier(kit, cx, b.minZ + 4.2, 0.82, style);
  addP33Chandelier(kit, cx, b.maxZ - 3.0, 0.86, style);
  addP33Bench(kit, cx - 4.1, b.maxZ - 1.1, Math.PI, style);
  addP33Bench(kit, cx + 4.1, b.maxZ - 1.1, Math.PI, style);
  addP33Armchair(kit, cx - 3.2, b.maxZ - 5.0, 0.55, style);
  addP33Armchair(kit, cx + 3.2, b.maxZ - 5.0, -0.55, style);
  addP33Armchair(kit, b.minX + 2.9, b.minZ + 7.6, 2.3, style);
  addP33Armchair(kit, b.maxX - 2.9, b.minZ + 7.6, -2.3, style);
  // Tentures pourpres de part et d'autre de l'enseigne.
  addP33Curtain(kit, b.minX + 2.6, b.maxZ - 0.34, 2.5, 4.5, Math.PI, 0x7a1028, { y: 2.55 });
  addP33Curtain(kit, b.maxX - 2.6, b.maxZ - 0.34, 2.5, 4.5, Math.PI, 0x7a1028, { y: 2.55 });
  addP33ArtWall(kit, room, [b.minZ + 6.2, b.minZ + 11.2, b.minZ + 16.2], { w: 1.6, h: 2.05, seed: 0 });
  for (const z of [b.minZ + 8.4, b.minZ + 14.0, b.minZ + 19.2]) {
    addP33Sconce(kit, b.minX + 0.32, 3.0, z, Math.PI / 2);
    addP33Sconce(kit, b.maxX - 0.32, 3.0, z, -Math.PI / 2);
  }
  addP33Palm(kit, b.minX + 1.3, b.minZ + 1.4, 0.95, 1);
  addP33Palm(kit, b.maxX - 1.3, b.minZ + 1.4, 0.95, 2);
  addP33FloorMedallion(kit, cx, cz, 1.85, lowMat(kit, kit.mats.goldBright));
  addP33Crown(kit, room);
}

function dressCabaret(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const style: P33Style = { marble: 0x1a1318, velvet: 0x8a1028, canvas: 0x5a1a22 };
  addP33Column(kit, b.minX + 1.4, b.minZ + 4.2, 0.88, style);
  addP33Column(kit, b.maxX - 1.4, b.minZ + 4.2, 0.88, style);
  addP33Column(kit, b.minX + 1.5, b.maxZ - 4.4, 0.88, style);
  addP33Column(kit, b.maxX - 1.5, b.maxZ - 4.4, 0.88, style);
  addP33Chandelier(kit, cx, b.minZ + 5.2, 0.92, style);
  addP33Chandelier(kit, cx, b.minZ + 9.8, 1.06, style);
  addP33Chandelier(kit, cx, b.minZ + 13.2, 0.82, style);
  addP33Bench(kit, b.minX + 1.15, b.minZ + 9.4, Math.PI / 2, style);
  addP33Bench(kit, b.maxX - 1.15, b.minZ + 9.4, -Math.PI / 2, style);
  addP33Armchair(kit, b.minX + 1.7, b.minZ + 2.1, 0.65, style);
  addP33Armchair(kit, b.maxX - 1.7, b.minZ + 2.1, -0.65, style);
  addP33Armchair(kit, b.minX + 1.9, b.minZ + 15.2, 0.55, style);
  addP33Armchair(kit, b.maxX - 1.9, b.minZ + 15.2, -0.55, style);
  addP33ArtWall(kit, room, [b.minZ + 3.4, b.minZ + 6.2], { y: 3.65, w: 1.35, h: 1.65, seed: 2 });
  addP33ArtWall(kit, room, [b.minZ + 11.6, b.minZ + 15.2], { y: 5.35, w: 1.3, h: 1.55, seed: 1 });
  for (const z of [b.minZ + 3.6, b.minZ + 6.3]) {
    addP33Sconce(kit, b.minX + 0.32, 2.9, z, Math.PI / 2);
    addP33Sconce(kit, b.maxX - 0.32, 2.9, z, -Math.PI / 2);
  }
  // Étoile dorée de l'allée (la scène garde ses rideaux de velours d'origine).
  const gold = lowMat(kit, kit.mats.goldBright);
  for (const z of [b.minZ + 5.8, b.minZ + 10.6]) {
    kit.torus(1.1, 0.035, gold, cx, 0.07, z, { rotX: Math.PI / 2, seg: 40, cast: false });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const ray = kit.box(0.04, 0.025, 0.5, gold, cx + Math.cos(a) * 0.62, 0.068, z + Math.sin(a) * 0.62, { cast: false });
      ray.rotation.y = -a + Math.PI / 2;
    }
  }
  addP33Crown(kit, room);
}

function dressBelvedere(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const style: P33Style = { marble: 0x243550, velvet: 0x1f3358, canvas: 0x1e3558 };
  addP33Column(kit, b.minX + 1.8, b.minZ + 4.4, 1.0, style);
  addP33Column(kit, b.maxX - 1.8, b.minZ + 4.4, 1.0, style);
  addP33Chandelier(kit, cx, b.maxZ - 4.6, 0.95, style);
  addP33Bench(kit, b.minX + 1.15, cz, Math.PI / 2, style);
  addP33Bench(kit, b.maxX - 1.15, cz, -Math.PI / 2, style);
  // Rideaux de velours bleu nuit de part et d'autre de la baie vitrée.
  addP33Curtain(kit, b.minX + 2.0, b.minZ + 0.42, 2.6, 5.2, 0, 0x162a54, { y: 2.9 });
  addP33Curtain(kit, b.maxX - 2.0, b.minZ + 0.42, 2.6, 5.2, 0, 0x162a54, { y: 2.9 });
  addP33Palm(kit, b.minX + 1.3, b.maxZ - 1.5, 0.95, 1);
  addP33Palm(kit, b.maxX - 1.3, b.maxZ - 1.5, 0.95, 2);
  addP33Crown(kit, room);
}

function dressLagoon(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const style: P33Style = { marble: 0x2f5e5a, marbleLight: 0x9fb7a8, velvet: 0x1c7a80, canvas: 0x2a6a6a };
  addP33Lantern(kit, cx, b.minZ + 2.6, 1.05);
  addP33Lantern(kit, b.maxX - 3.6, b.minZ + 15.4, 0.95);
  addP33Bench(kit, b.minX + 1.15, b.minZ + 10.4, Math.PI / 2, style);
  addP33Bench(kit, b.maxX - 1.15, b.maxZ - 3.4, -Math.PI / 2, style);
  addP33Armchair(kit, b.minX + 2.2, b.minZ + 2.2, 0.7, style);
  addP33Armchair(kit, b.maxX - 2.4, b.minZ + 1.6, -0.7, style);
  addP33Palm(kit, b.minX + 1.2, b.maxZ - 1.3, 1.0, 1, true);
  addP33Palm(kit, b.maxX - 1.2, b.maxZ - 1.3, 1.0, 2, true);
  // Comptoir du bar : étagères, miroirs et bouteilles sur le mur est.
  const wood = lowMat(kit, kit.mats.wood);
  const gold = lowMat(kit, kit.mats.gold);
  const mirror = lowMat(kit, kit.mats.glass);
  const shelfX = b.maxX - 0.72;
  for (const y of [1.75, 2.42, 3.08]) {
    kit.box(0.42, 0.065, 6.6, wood, shelfX, y, cz, { cast: false });
    kit.box(0.46, 0.025, 6.64, gold, shelfX + 0.02, y - 0.045, cz, { cast: false });
  }
  kit.box(0.05, 1.9, 6.2, mirror, b.maxX - 0.28, 2.55, cz, { cast: false });
  for (const z of [cz - 3.15, cz, cz + 3.15]) kit.box(0.07, 2.05, 0.09, gold, b.maxX - 0.3, 2.55, z, { cast: false });
  kit.box(0.07, 0.09, 6.4, gold, b.maxX - 0.3, 3.58, cz, { cast: false });
  const bottleCols = ['#e8a04a', '#5ad0a8'];
  for (let i = 0; i < 15; i++) {
    const y = [1.75, 2.42, 3.08][i % 3]! + 0.2;
    const z = cz - 2.8 + ((i * 37) % 57) / 10;
    const mat = lowMat(kit, kit.glow(bottleCols[i % bottleCols.length]!, 0.5));
    kit.cylinder(0.042, 0.07, 0.3 + (i % 3) * 0.04, mat, shelfX - 0.1, y, z, { seg: 8, cast: false });
  }
  // Les tableaux restent sur les murs latéraux, remplacés ici par les lanternes et le bar.
  addP33Crown(kit, room, H - 0.22);
}

function dressRoulette(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const style: P33Style = { marble: 0x2a1a1a, velvet: 0x7a1a22, canvas: 0x5a1c1c };
  addP33Column(kit, b.minX + 1.15, b.minZ + 4.6, 0.78, style);
  addP33Column(kit, b.maxX - 1.15, b.minZ + 4.6, 0.78, style);
  addP33Column(kit, b.minX + 1.15, b.maxZ - 4.2, 0.78, style);
  addP33Column(kit, b.maxX - 1.15, b.maxZ - 4.2, 0.78, style);
  addP33Chandelier(kit, cx, b.maxZ - 5.2, 0.85, style);
  addP33Bench(kit, b.minX + 2.3, cz - 0.6, Math.PI / 2, style);
  addP33Bench(kit, b.maxX - 2.3, cz - 0.6, -Math.PI / 2, style);
  addP33Armchair(kit, b.minX + 2.4, b.minZ + 3.2, 0.65, style);
  addP33Armchair(kit, b.maxX - 2.4, b.minZ + 3.2, -0.65, style);
  addP33Palm(kit, b.minX + 0.85, b.minZ + 1.2, 0.82, 1);
  addP33Palm(kit, b.maxX - 0.85, b.minZ + 1.2, 0.82, 2);
  addP33FloorMedallion(kit, cx, cz - 0.1, 1.15, lowMat(kit, kit.mats.goldBright));
  addP33Crown(kit, room);
}

function dressCraps(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const style: P33Style = { marble: 0x1a2a2c, velvet: 0x12565e, canvas: 0x1a4a50 };
  addP33Column(kit, b.minX + 1.15, b.minZ + 5.0, 0.8, style);
  addP33Column(kit, b.maxX - 1.15, b.minZ + 5.0, 0.8, style);
  addP33Column(kit, b.minX + 1.15, b.maxZ - 2.6, 0.8, style);
  addP33Column(kit, b.maxX - 1.15, b.maxZ - 2.6, 0.8, style);
  addP33Chandelier(kit, cx, b.minZ + 3.4, 0.8, style);
  addP33Chandelier(kit, cx, b.maxZ - 2.2, 0.8, style);
  addP33Bench(kit, b.minX + 1.5, b.minZ + 10.2, Math.PI / 2, style);
  addP33Bench(kit, b.maxX - 1.5, b.minZ + 10.2, -Math.PI / 2, style);
  addP33Armchair(kit, b.minX + 1.6, b.minZ + 7.2, 0.65, style);
  addP33Armchair(kit, b.maxX - 1.6, b.minZ + 7.2, -0.65, style);
  addP33Palm(kit, b.minX + 0.85, b.maxZ - 1.2, 0.8, 1);
  addP33Palm(kit, b.maxX - 0.85, b.maxZ - 1.2, 0.8, 2);
  addP33FloorMedallion(kit, cx, b.minZ + 13.4, 1.0, lowMat(kit, kit.mats.goldBright));
  addP33Crown(kit, room);
}

function dressTournaments(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const style: P33Style = { marble: 0x241c36, velvet: 0x3a1e66, canvas: 0x2e1a52 };
  addP33Column(kit, b.minX + 1.6, b.minZ + 5.0, 0.95, style);
  addP33Column(kit, b.maxX - 1.6, b.minZ + 5.0, 0.95, style);
  addP33Column(kit, b.minX + 1.7, b.minZ + 15.6, 0.95, style);
  addP33Column(kit, b.maxX - 1.7, b.minZ + 15.6, 0.95, style);
  addP33Chandelier(kit, b.minX + 4.2, b.minZ + 7.4, 0.82, style);
  addP33Chandelier(kit, b.maxX - 4.2, b.minZ + 7.4, 0.82, style);
  // Rideaux de scène en velours violet et valance dorée.
  addP33Curtain(kit, b.minX + 3.4, b.minZ + 0.62, 2.8, 5.2, 0, 0x4a2272, { y: 2.9 });
  addP33Curtain(kit, b.maxX - 3.4, b.minZ + 0.62, 2.8, 5.2, 0, 0x4a2272, { y: 2.9 });
  const gold = lowMat(kit, kit.mats.gold);
  kit.box(b.maxX - b.minX - 5.2, 0.24, 0.26, gold, cx, 5.62, b.minZ + 0.54, { cast: false });
  addP33Bench(kit, b.minX + 1.1, cz + 0.4, Math.PI / 2, style);
  addP33Bench(kit, b.maxX - 1.1, cz + 0.4, -Math.PI / 2, style);
  addP33Armchair(kit, b.minX + 2.0, b.minZ + 17.0, 0.7, style);
  addP33Armchair(kit, b.maxX - 2.0, b.minZ + 17.0, -0.7, style);
  addP33Palm(kit, b.minX + 1.2, b.maxZ - 1.3, 0.95, 1);
  addP33Palm(kit, b.maxX - 1.2, b.maxZ - 1.3, 0.95, 2);
  addP33Palm(kit, b.minX + 1.2, b.minZ + 1.4, 0.9, 3);
  addP33Palm(kit, b.maxX - 1.2, b.minZ + 1.4, 0.9, 4);
  addP33FloorMedallion(kit, cx, b.minZ + 11.6, 1.55, lowMat(kit, kit.mats.goldBright));
  addP33Crown(kit, room);
}

function dressVip(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const style: P33Style = { marble: 0x141018, velvet: 0x5a1424, canvas: 0x4a1220 };
  addP33Column(kit, b.minX + 1.25, b.minZ + 4.8, 0.86, style);
  addP33Column(kit, b.maxX - 1.25, b.minZ + 4.8, 0.86, style);
  addP33Column(kit, b.minX + 1.25, b.maxZ - 3.0, 0.86, style);
  addP33Column(kit, b.maxX - 1.25, b.maxZ - 3.0, 0.86, style);
  addP33Chandelier(kit, cx, b.minZ + 6.0, 0.85, style);
  addP33Chandelier(kit, cx, b.maxZ - 3.4, 0.85, style);
  addP33Bench(kit, b.minX + 1.15, cz - 1.4, Math.PI / 2, style);
  addP33Bench(kit, b.maxX - 1.15, cz - 1.4, -Math.PI / 2, style);
  addP33Armchair(kit, b.minX + 1.9, b.minZ + 8.6, 2.2, style);
  addP33Armchair(kit, b.maxX - 1.9, b.minZ + 8.6, -2.2, style);
  addP33Armchair(kit, b.minX + 1.9, b.maxZ - 3.6, 0.7, style);
  addP33Armchair(kit, b.maxX - 1.9, b.maxZ - 3.6, -0.7, style);
  // Rideaux de velours encadrant la sculpture du fond.
  addP33Curtain(kit, b.minX + 2.4, b.minZ + 0.4, 2.3, 4.8, 0, 0x5a1424, { y: 2.7 });
  addP33Curtain(kit, b.maxX - 2.4, b.minZ + 0.4, 2.3, 4.8, 0, 0x5a1424, { y: 2.7 });
  addP33Frame(kit, b.minX + 0.3, 3.65, cz, Math.PI / 2, 1.65, 2.05, { canvas: 0x5a1826 });
  addP33Frame(kit, b.maxX - 0.3, 3.65, cz, -Math.PI / 2, 1.65, 2.05, { canvas: 0x5a1826 });
  for (const z of [cz - 3.4, cz + 3.4]) {
    addP33Sconce(kit, b.minX + 0.32, 3.0, z, Math.PI / 2);
    addP33Sconce(kit, b.maxX - 0.32, 3.0, z, -Math.PI / 2);
  }
  addP33Palm(kit, b.minX + 1.2, b.maxZ - 1.2, 0.88, 1);
  addP33Palm(kit, b.maxX - 1.2, b.maxZ - 1.2, 0.88, 2);
  addP33FloorMedallion(kit, cx, cz, 1.3, lowMat(kit, kit.mats.goldBright));
  addP33Crown(kit, room);
}

function dressSocial(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const style: P33Style = { marble: 0x2a221c, marbleLight: 0xb8a48e, velvet: 0x7a2e26, canvas: 0x6a3828 };
  addP33Column(kit, b.minX + 2.0, b.minZ + 3.4, 1.08, style);
  addP33Column(kit, b.maxX - 2.0, b.minZ + 3.4, 1.08, style);
  addP33Column(kit, b.minX + 2.0, b.maxZ - 3.2, 1.08, style);
  addP33Column(kit, b.maxX - 2.0, b.maxZ - 3.2, 1.08, style);
  addP33Chandelier(kit, cx, b.minZ + 5.2, 1.0, style);
  addP33Chandelier(kit, cx, b.maxZ - 4.8, 0.92, style);
  addP33Bench(kit, cx - 8.0, b.maxZ - 1.1, Math.PI, style);
  addP33Bench(kit, cx + 8.0, b.maxZ - 1.1, Math.PI, style);
  addP33BenchesSide: {
    for (const z of [b.minZ + 6.4, b.maxZ - 5.6]) {
      addP33Bench(kit, b.minX + 1.1, z, Math.PI / 2, style);
      addP33Bench(kit, b.maxX - 1.1, z, -Math.PI / 2, style);
    }
  }
  addP33Armchair(kit, cx - 3.4, b.minZ + 10.6, 0.55, style);
  addP33Armchair(kit, cx + 3.4, b.minZ + 10.6, -0.55, style);
  addP33Armchair(kit, cx - 3.2, b.minZ + 14.4, Math.PI - 0.55, style);
  addP33Armchair(kit, cx + 3.2, b.minZ + 14.4, Math.PI + 0.55, style);
  // Rideaux de velours encadrant l'enseigne du fond.
  addP33Curtain(kit, cx - 6.4, b.maxZ - 0.36, 2.4, 4.9, Math.PI, 0x8a3a28, { y: 2.75 });
  addP33Curtain(kit, cx + 6.4, b.maxZ - 0.36, 2.4, 4.9, Math.PI, 0x8a3a28, { y: 2.75 });
  addP33ArtWall(kit, room, [b.minZ + 6.0, b.minZ + 10.2, b.minZ + 14.6], { w: 1.65, h: 2.1, seed: 1 });
  for (const z of [b.minZ + 8.2, b.minZ + 12.4, b.minZ + 16.8]) {
    addP33Sconce(kit, b.minX + 0.32, 3.0, z, Math.PI / 2);
    addP33Sconce(kit, b.maxX - 0.32, 3.0, z, -Math.PI / 2);
  }
  addP33Palm(kit, b.minX + 1.4, b.minZ + 1.5, 1.08, 1, true);
  addP33Palm(kit, b.maxX - 1.4, b.minZ + 1.5, 1.08, 2, true);
  addP33Palm(kit, b.minX + 1.4, b.maxZ - 1.4, 1.0, 3, true);
  addP33Palm(kit, b.maxX - 1.4, b.maxZ - 1.4, 1.0, 4, true);
  addP33FloorMedallion(kit, cx, cz, 2.1, lowMat(kit, kit.mats.goldBright));
  addP33Crown(kit, room);
}

/** Point d'entrée unique : habille les salles de la Phase 33 selon leur identité. */
export function dressP33Room(kit: SceneKit, room: RoomDef): void {
  switch (room.id) {
    case 'astral':
      dressAstral(kit, room);
      break;
    case 'taverne':
      dressTaverne(kit, room);
      break;
    case 'prestige':
      dressPrestige(kit, room);
      break;
    case 'cabaret':
      dressCabaret(kit, room);
      break;
    case 'belvedere':
      dressBelvedere(kit, room);
      break;
    case 'lagoon':
      dressLagoon(kit, room);
      break;
    case 'roulette':
      dressRoulette(kit, room);
      break;
    case 'craps':
      dressCraps(kit, room);
      break;
    case 'tournaments':
      dressTournaments(kit, room);
      break;
    case 'vip':
      dressVip(kit, room);
      break;
    case 'social':
      dressSocial(kit, room);
      break;
    default:
      break;
  }
}

export { createArtDecoAtlasTexture };
