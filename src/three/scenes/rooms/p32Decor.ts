import * as THREE from 'three';
import { usePolish } from '../../../polish/polishStore';
import type { RoomDef } from '../../../data/rooms';
import { instantiateModel, instantiateVariant } from '../../assets/ModelLibrary';
import { createPlanter, createReceptionDesk, createSofa } from '../../models/Furniture';
import { createArtDecoAtlasTexture, createCarpetMedallionTexture, createCurtainTexture } from '../../materials/phase32Textures';
import { roomArt } from './artDirection';
import type { SceneKit } from './kit';

/**
 * Phase 32 — Refonte graphique : pièces maîtresses communes.
 * Chaque fonction utilise le modèle Blender (GLB) quand il est chargé et garde
 * un repli procédural détaillé sinon. Tout est fusionné par matériau ensuite.
 */

const H = 6.5;

/**
 * Matériaux « détail » : clonés une fois par salle et marqués `p32LowHide`.
 * En qualité faible, HallScene masque ces maillages (cadres, palmiers, statues,
 * lustres secondaires) pour rester sous 60 draw calls ; en qualité haute, ils
 * sont tous visibles. Les clones partagent le même matériau dans une salle.
 */
const lowCloneCache = new WeakMap<SceneKit, Map<THREE.Material, THREE.Material>>();

export function tagLowDetail(kit: SceneKit, root: THREE.Object3D): void {
  let cache = lowCloneCache.get(kit);
  if (!cache) {
    cache = new Map();
    lowCloneCache.set(kit, cache);
  }
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.Material | undefined;
    if (!mat || Array.isArray(mat)) return;
    if (mat.userData?.p32LowHide) return;
    let cloned = cache.get(mat);
    if (!cloned) {
      cloned = mat.clone();
      cloned.userData = { ...cloned.userData, p32LowHide: true };
      kit.track(cloned);
      cache.set(mat, cloned);
    }
    mesh.material = cloned;
  });
}

/** Lustre cristal Blender suspendu au plafond (repli : lustre procédural allégé). */
export function addP32Chandelier(kit: SceneKit, x: number, z: number, radius = 1.4, topPad = 0.12, lowDetail = false, fallbackOnly = false): void {
  const mats = kit.mats;
  const y = H - 1.365 * radius - topPad;
  // Phase 47 (lot 13) : fallbackOnly force le lustre procédural allégé (lustres secondaires).
  const glb = fallbackOnly ? null : instantiateVariant('chandelier', 3);
  if (glb) {
    glb.scale.setScalar(radius / 1.7);
    glb.position.set(x, y, z);
    glb.name = 'P32Chandelier';
    if (lowDetail) tagLowDetail(kit, glb);
    kit.add(glb);
    return;
  }
  // Repli sans Blender : tige, deux couronnes, bougies et cristaux (géométrie légère).
  const g = kit.group(x, y, z);
  kit.cylinder(0.035, 0.035, 2.2, mats.gold, 0, 1.0, 0, { seg: 8, parent: g, cast: false });
  kit.cylinder(0.3, 0.42, 0.14, mats.gold, 0, 2.1, 0, { seg: 16, parent: g, cast: false });
  kit.sphere(0.2, mats.goldBright, 0, -0.32, 0, { seg: 10, parent: g, cast: false }).scale.set(1, 1.4, 1);
  // Étape 3 — budget : couronnes, bougies et cristaux en géométrie basse (≈ 900 tri
  // au lieu de ≈ 5 000), pour que le pic du hall (reflet du sol inclus) reste sous 150 000.
  for (let t = 0; t < 2; t++) {
    const r = radius * (1 - t * 0.32);
    const ty = -t * 0.5;
    const ring = new THREE.Mesh(kit.geo(new THREE.TorusGeometry(r, 0.055, 4, 12)), mats.gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ty;
    g.add(ring);
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      kit.cylinder(0.04, 0.05, 0.2, mats.whiteMarble, cx, ty + 0.15, cz, { seg: 4, parent: g, cast: false });
      kit.sphere(0.08, mats.warmGlow, cx, ty + 0.33, cz, { seg: 5, parent: g, cast: false });
      const drop = new THREE.Mesh(kit.geo(new THREE.OctahedronGeometry(0.07)), mats.crystal);
      drop.position.set(cx * 0.9, ty - 0.18, cz * 0.9);
      drop.scale.set(0.8, 1.7, 0.8);
      g.add(drop);
    }
  }
}

/** Colonne cannelée en marbre avec chapiteau et base dorés (GLB colonne). */
export function addP32Column(kit: SceneKit, x: number, z: number, scale = 1.26, fallbackOnly = false): void {
  const mats = kit.mats;
  const glb = fallbackOnly ? null : instantiateVariant('column', `${x},${z}`);
  if (glb) {
    glb.scale.setScalar(scale);
    glb.position.set(x, 0, z);
    kit.add(glb);
  } else {
    const g = kit.group(x, 0, z);
    // Base, fût cannelé et chapiteau : volumes plus riches que l'ancien cylindre nu.
    kit.box(1.42 * scale, 0.22 * scale, 1.42 * scale, mats.blackMarble, 0, 0.11 * scale, 0, { parent: g });
    kit.box(1.52 * scale, 0.07 * scale, 1.52 * scale, mats.gold, 0, 0.24 * scale, 0, { parent: g, cast: false });
    kit.cylinder(0.5 * scale, 0.55 * scale, 0.18 * scale, mats.gold, 0, 0.38 * scale, 0, { seg: 28, parent: g });
    kit.cylinder(0.42 * scale, 0.48 * scale, 4.2 * scale, mats.blackMarble, 0, 2.57 * scale, 0, { seg: 24, parent: g });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      kit.cylinder(0.055 * scale, 0.055 * scale, 4.1 * scale, mats.gold, Math.cos(a) * 0.44 * scale, 2.57 * scale, Math.sin(a) * 0.44 * scale, {
        seg: 8,
        parent: g,
        cast: false,
      });
    }
    kit.torus(0.47 * scale, 0.05 * scale, mats.gold, 0, 4.68 * scale, 0, { seg: 24, parent: g, rotX: Math.PI / 2, cast: false });
    kit.cylinder(0.64 * scale, 0.46 * scale, 0.3 * scale, mats.gold, 0, 4.84 * scale, 0, { seg: 24, parent: g });
    kit.box(1.28 * scale, 0.16 * scale, 1.28 * scale, mats.goldBright, 0, 5.05 * scale, 0, { parent: g, cast: false });
  }
  kit.obstacleAt(x, z, 0.68 * scale, 0.68 * scale);
}

/** Canapé de velours Blender (createSofa gère déjà le GLB et son repli). */
export function addP32Sofa(kit: SceneKit, x: number, z: number, rotY: number, length = 2.4, tint?: number): void {
  const piece = createSofa(kit.mats);
  piece.group.position.set(x, 0, z);
  piece.group.rotation.y = rotY;
  piece.group.scale.x = length / 2.4;
  if (tint !== undefined) {
    // Teinte le velours du GLB (matériau nommé Velvet) sans toucher aux autres.
    piece.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat?.name === 'Velvet' || mat?.name?.startsWith('Velvet')) {
        const clone = mat.clone();
        clone.color.setHex(tint);
        kit.track(clone);
        mesh.material = clone;
      }
    });
  }
  kit.add(piece.group);
  kit.extras.push(...piece.disposables);
  const alongZ = Math.abs(Math.sin(rotY)) > 0.5;
  if (alongZ) kit.obstacleAt(x, z, 0.55, length / 2 + 0.08);
  else kit.obstacleAt(x, z, length / 2 + 0.08, 0.55);
}

/** Fauteuil crapaud doré (GLB armchair, repli : petit canapé de velours). */
export function addP32Armchair(kit: SceneKit, x: number, z: number, rotY: number): void {
  const glb = instantiateModel('armchair');
  if (glb) {
    glb.position.set(x, 0.42, z);
    glb.rotation.y = rotY;
    kit.add(glb);
  } else {
    // Repli léger : fauteuil crapaud (assise, dossier galbé, accoudoirs, pieds dorés).
    const g = kit.group(x, 0, z, rotY);
    kit.box(0.78, 0.36, 0.74, kit.mats.velvet, 0, 0.4, 0, { parent: g });
    kit.box(0.84, 0.62, 0.2, kit.mats.velvet, 0, 0.8, -0.32, { parent: g });
    for (const sx of [-1, 1]) {
      kit.box(0.15, 0.44, 0.72, kit.mats.velvet, sx * 0.39, 0.62, 0, { parent: g });
      kit.cylinder(0.03, 0.025, 0.22, kit.mats.gold, sx * 0.32, 0.11, 0.28, { seg: 8, parent: g, cast: false });
      kit.cylinder(0.03, 0.025, 0.22, kit.mats.gold, sx * 0.32, 0.11, -0.28, { seg: 8, parent: g, cast: false });
    }
  }
  kit.obstacleAt(x, z, 0.42, 0.42);
}

/** Palmier en pot doré (GLB planter, posé au sol) avec collision. */
export function addP32Planter(kit: SceneKit, x: number, z: number, seed = 1, scale = 1.0, fallbackOnly = false): void {
  const glb = fallbackOnly ? null : instantiateVariant('planter', seed);
  if (glb) {
    // Les GLB sont centrés : le pot touche le sol après décalage.
    glb.position.set(x, glb.name === 'planter_b' ? 0.3 * scale : 0.35 * scale, z);
    glb.rotation.y = seed * 1.37;
    glb.scale.setScalar(scale);
    tagLowDetail(kit, glb);
    kit.add(glb);
  } else {
    const p = createPlanter(kit.mats, seed);
    p.group.position.set(x, 0, z);
    p.group.rotation.y = seed * 1.37;
    p.group.scale.setScalar(scale);
    kit.add(p.group);
    kit.extras.push(...p.disposables);
  }
  kit.obstacleAt(x, z, 0.48 * scale, 0.48 * scale);
}

/** Comptoir d'accueil en marbre et laiton (GLB reception_desk). */
export function addP32ReceptionDesk(kit: SceneKit, x: number, z: number, rotY: number, scale = 1.0): void {
  const piece = createReceptionDesk(kit.mats);
  piece.group.position.set(x, 0, z);
  piece.group.rotation.y = rotY;
  piece.group.scale.setScalar(scale);
  kit.add(piece.group);
  kit.extras.push(...piece.disposables);
  const halfW = 2.86 * scale;
  const halfD = 0.74 * scale;
  const quarter = Math.round(rotY / (Math.PI / 2));
  if (Math.abs(quarter) % 2 === 1) kit.obstacleAt(x, z, halfD, halfW);
  else kit.obstacleAt(x, z, halfW, halfD);
}

/** Statue dorée sur socle de marbre (GLB statue). */
export function addP32Statue(kit: SceneKit, x: number, z: number, rotY = 0, pedestal = 0.6, seed = `${x},${z}`): void {
  const mats = kit.mats;
  const g = kit.group(x, 0, z, rotY);
  kit.box(1.02, pedestal, 1.02, mats.blackMarble, 0, pedestal / 2, 0, { parent: g });
  kit.box(1.14, 0.08, 1.14, mats.gold, 0, pedestal + 0.04, 0, { parent: g });
  kit.box(1.06, 0.05, 1.06, mats.goldBright, 0, 0.03, 0, { parent: g, cast: false });
  const glb = instantiateVariant('statue', seed);
  if (glb) {
    glb.position.y = pedestal + 0.08 + 0.31;
    tagLowDetail(kit, glb);
    g.add(glb);
  } else {
    const gold = mats.goldBright;
    kit.cylinder(0.2, 0.38, 0.95, gold, 0, pedestal + 0.55, 0, { seg: 18, parent: g });
    kit.cylinder(0.23, 0.18, 0.5, gold, 0, pedestal + 1.25, 0, { seg: 16, parent: g });
    kit.sphere(0.15, gold, 0, pedestal + 1.62, 0, { seg: 16, parent: g });
    for (const sx of [-1, 1]) {
      const arm = kit.cylinder(0.06, 0.05, 0.68, gold, sx * 0.3, pedestal + 1.42, 0.04, { seg: 10, parent: g });
      arm.rotation.z = sx * 0.95;
      arm.rotation.x = -0.5;
    }
    for (let i = -1; i <= 1; i++) {
      kit.cylinder(0.008, 0.045, 0.2, mats.gold, i * 0.1, pedestal + 1.84, 0, { seg: 8, parent: g, cast: false });
    }
  }
  kit.obstacleAt(x, z, 0.62, 0.62);
}

/** Cadres muraux Art déco : un jeu de 3 tableaux partagés par salle (1 draw call par tableau). */
export function createP32ArtSet(
  kit: SceneKit,
  kinds: Array<0 | 1 | 2> = [0, 1, 2],
): (variant: 0 | 1 | 2, x: number, y: number, z: number, rotY: number, w?: number, h?: number) => void {
  // Un seul atlas (trois tableaux côte à côte) → un seul matériau, un seul draw call.
  const tex = kit.track(createArtDecoAtlasTexture());
  const mat = kit.track(
    new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: 0.42,
      roughness: 0.52,
      metalness: 0.18,
    }),
  );
  mat.userData = { ...mat.userData, p32LowHide: true };
  // Cadres dans un matériau cloné marqué « détail » : en qualité faible, cadres et
  // tableaux disparaissent ensemble (pas de cadre vide).
  const frameMat = kit.track(kit.mats.gold.clone());
  frameMat.userData = { ...frameMat.userData, p32LowHide: true };
  const allowed = new Set(kinds);
  return (variant, x, y, z, rotY, w = 1.55, h = 1.95) => {
    const g = kit.group(x, y, z, rotY);
    const actual = allowed.has(variant) ? variant : kinds[0]!;
    // Géométrie dédiée : les UV pointent vers la troisième du tableau choisie.
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.getAttribute('uv');
    const i0 = actual / 3;
    const i1 = (actual + 1) / 3;
    for (let i = 0; i < uv.count; i++) uv.setX(i, i0 + uv.getX(i) * (i1 - i0));
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(kit.geo(geo), mat);
    mesh.position.z = 0.035;
    g.add(mesh);
    const bar = 0.075;
    for (const [bw, bh, bx, by] of [
      [w + bar * 2, bar, 0, h / 2 + bar / 2],
      [w + bar * 2, bar, 0, -h / 2 - bar / 2],
      [bar, h + bar * 0.4, -w / 2 - bar / 2, 0],
      [bar, h + bar * 0.4, w / 2 + bar / 2, 0],
    ] as const) {
      kit.box(bw, bh, 0.1, frameMat, bx, by, 0.035, { parent: g, cast: false });
    }
    // Cadre intérieur fin et éclairage de tableau (halo doré).
    for (const [bw, bh, bx, by] of [
      [w - 0.12, 0.02, 0, h / 2 - 0.06],
      [w - 0.12, 0.02, 0, -h / 2 + 0.06],
      [0.02, h - 0.12, -w / 2 + 0.06, 0],
      [0.02, h - 0.12, w / 2 - 0.06, 0],
    ] as const) {
      kit.box(bw, bh, 0.03, frameMat, bx, by, 0.06, { parent: g, cast: false });
    }
    kit.box(w * 0.72, 0.035, 0.09, frameMat, 0, h / 2 + 0.16, 0.14, { parent: g, cast: false });
    kit.box(0.1, 0.1, 0.08, frameMat, -w * 0.36, h / 2 + 0.13, 0.08, { parent: g, cast: false });
    kit.box(0.1, 0.1, 0.08, frameMat, w * 0.36, h / 2 + 0.13, 0.08, { parent: g, cast: false });
  };
}

/** Applique murale dorée (sans lumière réelle : halo par bloom). */
export function addP32Sconce(kit: SceneKit, x: number, y: number, z: number, rotY: number): void {
  const g = kit.group(x, y, z, rotY);
  kit.box(0.2, 0.5, 0.05, kit.mats.gold, 0, 0, 0, { parent: g, cast: false });
  kit.box(0.1, 0.06, 0.22, kit.mats.gold, 0, -0.08, 0.13, { parent: g, cast: false });
  kit.cylinder(0.07, 0.1, 0.34, kit.mats.warmGlow, 0, 0.18, 0.14, { seg: 12, parent: g, cast: false });
  kit.sphere(0.06, kit.mats.goldBright, 0, 0.38, 0.14, { seg: 10, parent: g, cast: false });
}

/** Tapis orné (chemin de moquette) avec liserés dorés. Réutilise le matériau moquette partagé. */
export function addP32Rug(kit: SceneKit, x: number, z: number, w: number, d: number, tint: number, y = 0.032): THREE.Material {
  void tint;
  const mat = kit.mats.carpet;
  // UV multipliés pour garder une maille de motif carrée sur les grandes longueurs.
  const geo = kit.geo(new THREE.BoxGeometry(w, 0.022, d));
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 2.3) + x, uv.getY(i) * (d / 2.3) + z);
  uv.needsUpdate = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  kit.add(mesh);
  const bw = 0.075;
  kit.box(w + bw * 2, 0.03, bw, kit.mats.gold, x, y + 0.004, z - d / 2 - bw / 2, { cast: false });
  kit.box(w + bw * 2, 0.03, bw, kit.mats.gold, x, y + 0.004, z + d / 2 + bw / 2, { cast: false });
  kit.box(bw, 0.03, d, kit.mats.gold, x - w / 2 - bw / 2, y + 0.004, z, { cast: false });
  kit.box(bw, 0.03, d, kit.mats.gold, x + w / 2 + bw / 2, y + 0.004, z, { cast: false });
  return mat;
}

/** Tapis de table : pendentifs Blender au-dessus de chaque table (repli : cône). */
const pendantShadeCache = new WeakMap<SceneKit, Map<string, THREE.Material>>();

export function addP32TablePendant(kit: SceneKit, x: number, z: number, shadeColor: number, radius = 0.52): void {
  const glb = instantiateVariant('pendant_lamp', `${x},${z}`);
  if (glb) {
    const s = radius / 0.42;
    glb.scale.setScalar(s);
    glb.position.set(x, H - 1.9, z);
    let cache = pendantShadeCache.get(kit);
    if (!cache) {
      cache = new Map();
      pendantShadeCache.set(kit, cache);
    }
    const tint = new THREE.Color(shadeColor);
    glb.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (!mat?.name?.startsWith('shade_lamp')) return;
      // Un seul matériau d'abat-jour par couleur et par salle : les 3 suspensions
      // d'une même table se fusionnent en un seul draw call.
      const key = `${mat.uuid}:${shadeColor}`;
      let c = cache!.get(key);
      if (!c) {
        const cl = mat.clone();
        (cl as THREE.MeshStandardMaterial).color.copy(tint);
        (cl as THREE.MeshStandardMaterial).emissive = tint.clone().multiplyScalar(0.35);
        kit.track(cl);
        cache!.set(key, cl);
        c = cl;
      }
      mesh.material = c;
    });
    // Salle de poker : les suspensions GLB sont des détails. En qualité faible,
    // on les masque pour rester sous le budget de 60 draw calls.
    if (kit.root.name === 'Room_poker') tagLowDetail(kit, glb);
    kit.add(glb);
    return;
  }
  const mats = kit.mats;
  kit.cylinder(0.014, 0.014, 1.8, mats.darkMetal, x, H - 0.9, z, { seg: 6, cast: false });
  const shade = kit.mat({ color: shadeColor, roughness: 0.5, metalness: 0.3 });
  kit.cylinder(0.12, radius, 0.36, shade, x, H - 1.95, z, { seg: 24, cast: false });
  kit.torus(radius, 0.028, mats.gold, x, H - 1.77, z, { seg: 24, rotX: Math.PI / 2, cast: false });
  kit.sphere(0.1, mats.warmGlow, x, H - 2.14, z, { seg: 12, cast: false });
}

/**
 * Habillage léger des salons (machines à sous, tournois, VIP, bar, social) :
 * lustres cristal, appliques dorées, cadres Art déco et chemin de moquette.
 * N'ajoute aucune lumière et réutilise les matériaux partagés (hors cadre/tableau).
 */
export function dressP32Lounge(
  kit: SceneKit,
  room: RoomDef,
  opts: {
    chandeliers?: Array<[number, number, number]>;
    rug?: [number, number, number, number];
    sconceZs?: number[];
    artZs?: number[];
    seed?: number;
  },
): void {
  const b = room.bounds;
  if (opts.rug) {
    const [x, z, w, d] = opts.rug;
    addP32Rug(kit, x, z, w, d, 0xffffff, 0.046);
  }
  for (const [x, z, r] of opts.chandeliers ?? []) addP32Chandelier(kit, x, z, r, 0.12, false);
  for (const z of opts.sconceZs ?? []) {
    addP32Sconce(kit, b.minX + 0.26, 2.95, z, Math.PI / 2);
    addP32Sconce(kit, b.maxX - 0.26, 2.95, z, -Math.PI / 2);
  }
  if (opts.artZs && opts.artZs.length > 0) {
    const artFrame = createP32ArtSet(kit);
    const seed = opts.seed ?? 1;
    opts.artZs.forEach((z, i) => {
      const v0 = ((i + seed) % 3) as 0 | 1 | 2;
      const v1 = ((i + seed + 1) % 3) as 0 | 1 | 2;
      artFrame(v0, b.minX + 0.3, 3.45, z, Math.PI / 2, 1.55, 1.95);
      artFrame(v1, b.maxX - 0.3, 3.45, z, -Math.PI / 2, 1.55, 1.95);
    });
  }
}

/**
 * Habillage commun des salles de tables : chemin de moquette orné, cadres Art déco,
 * appliques, palmiers à l'entrée et lustre cristal au-dessus de l'allée.
 */
export function dressP32TableRoom(
  kit: SceneKit,
  room: RoomDef,
  opts: { tint: number; shade: number; seed: number; skipPlanters?: boolean },
): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const W = b.maxX - b.minX;
  const D = b.maxZ - b.minZ;
  const art = roomArt(room.id);
  void art;

  // Chemin de moquette orné sous les tables.
  const rugW = Math.min(W - 3.0, 6.8);
  const rugD = D - 4.4;
  addP32Rug(kit, cx, cz + 0.1, rugW, rugD, opts.tint);
  // Cadres Art déco (une œuvre en trois exemplaires : un seul matériau) et appliques.
  const artFrame = createP32ArtSet(kit, [((opts.seed % 3) + 3) % 3 as 0 | 1 | 2]);
  const zs = [b.minZ + D * 0.2, b.minZ + D * 0.5, b.minZ + D * 0.8];
  for (let i = 0; i < zs.length; i++) {
    const z = zs[i]!;
    artFrame(i as 0 | 1 | 2, b.minX + 0.26, 3.35, z, Math.PI / 2, 1.45, 1.85);
    artFrame(((i + 1) % 3) as 0 | 1 | 2, b.maxX - 0.26, 3.35, z, -Math.PI / 2, 1.45, 1.85);
  }
  for (const z of [b.minZ + D * 0.35, b.minZ + D * 0.65]) {
    addP32Sconce(kit, b.minX + 0.24, 2.85, z, Math.PI / 2);
    addP32Sconce(kit, b.maxX - 0.24, 2.85, z, -Math.PI / 2);
  }

  // Entrée : deux palmiers en pot et un lustre cristal au-dessus de l'allée.
  const entranceZ = room.door.side === 'north' ? b.maxZ - 1.25 : b.minZ + 1.25;
  const inward = room.door.side === 'north' ? -1 : 1;
  const off = room.door.width / 2 + 1.15;
  if (!opts.skipPlanters) {
    addP32Planter(kit, room.door.x - off, entranceZ, opts.seed);
    addP32Planter(kit, room.door.x + off, entranceZ, opts.seed + 1);
  }
  // Phase 47 (lot 13) : le lustre d'entrée (GLB 10–13k triangles) est retiré des salles de table ;
  // les lustres principaux et les suspensions de table suffisent.
  void inward;
}

/** Décor du hall : grand tapis, médaillon, cadres, colonnes et tentures. */
export function dressP32Hall(kit: SceneKit, room: RoomDef): void {
  const mats = kit.mats;
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const H0 = H;

  // Grand tapis de velours « Palace » : motif bordeaux, losanges et rosaces dorées.
  // Même matériau que la moquette partagée ; les UV sont multipliés pour la maille.
  const runnerGeo = kit.geo(new THREE.BoxGeometry(5.6, 0.022, 16.6));
  const runnerUv = runnerGeo.getAttribute('uv');
  for (let i = 0; i < runnerUv.count; i++) runnerUv.setXY(i, runnerUv.getX(i) * 2.6, runnerUv.getY(i) * 7.2);
  runnerUv.needsUpdate = true;
  const runner = new THREE.Mesh(runnerGeo, mats.carpet);
  runner.position.set(cx, 0.032, 11.9);
  runner.receiveShadow = true;
  kit.add(runner);
  // Liserés dorés et passepoil clair.
  for (const sx of [-1, 1]) {
    kit.box(0.095, 0.032, 16.6, mats.gold, cx + sx * 2.86, 0.036, 11.9, { cast: false });
    kit.box(0.035, 0.03, 16.3, mats.goldBright, cx + sx * 2.56, 0.04, 11.9, { cast: false });
  }
  kit.box(5.82, 0.032, 0.095, mats.gold, cx, 0.036, 3.68, { cast: false });
  kit.box(5.82, 0.032, 0.095, mats.gold, cx, 0.036, 20.12, { cast: false });

  // Médaillon circulaire au centre du tapis (rosace dorée).
  const medTex = kit.track(createCarpetMedallionTexture());
  const medMat = kit.track(
    new THREE.MeshStandardMaterial({
      map: medTex,
      normalMap: mats.carpet.normalMap ?? null,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.82,
      metalness: 0.1,
      envMapIntensity: 0.55,
    }),
  );
  medMat.userData = { ...medMat.userData, p32LowHide: true };
  const med = new THREE.Mesh(kit.geo(new THREE.CircleGeometry(2.72, 56)), medMat);
  med.rotation.x = -Math.PI / 2;
  med.position.set(cx, 0.048, 12.0);
  med.receiveShadow = true;
  kit.add(med);
  kit.torus(2.72, 0.045, mats.gold, cx, 0.052, 12.0, { rotX: Math.PI / 2, seg: 64, cast: false });

  // Colonnes cannelées Blender (quatre) : rythme majestueux de la nef.
  for (const z of [8.4, 14.2]) {
    for (const sx of [-1, 1]) addP32Column(kit, sx * 5.6, z, 1.26, true);
  }

  // Lustre monumental au centre + deux lustres cristal au-dessus des salons latéraux.
  addP32Chandelier(kit, cx, 12.7, 1.55, 0.02);
  addP32Chandelier(kit, -10.2, 15.6, 1.1, 0.2, true, true);
  addP32Chandelier(kit, 10.2, 9.6, 1.1, 0.2, true, true);

  // Salon latéral ouest : canapé de velours, fauteuils crapaud et table basse en marbre.
  // Le côté est est laissé libre : l'escalier de la mezzanine occupe son emprise.
  addP32Sofa(kit, -13.35, 12.6, Math.PI / 2, 3.0);
  addP32Armchair(kit, -12.0, 10.1, Math.PI * 0.75);
  addP32Armchair(kit, -12.0, 15.1, Math.PI * 0.25);
  for (const sx of [-1]) {
    const tx = sx * 10.7;
    const tz = 12.6;
    kit.cylinder(0.62, 0.66, 0.075, mats.whiteMarble, tx, 0.47, tz, { seg: 28 });
    kit.torus(0.62, 0.035, mats.gold, tx, 0.47, tz, { seg: 28, rotX: Math.PI / 2, cast: false });
    kit.cylinder(0.1, 0.18, 0.42, mats.darkMetal, tx, 0.22, tz, { seg: 14 });
    kit.cylinder(0.3, 0.34, 0.04, mats.gold, tx, 0.025, tz, { seg: 22, cast: false });
    // Coupe de champagne et bougie sur la table basse.
    kit.cylinder(0.06, 0.03, 0.025, mats.goldBright, tx - 0.18, 0.52, tz + 0.08, { seg: 14 });
    kit.cylinder(0.012, 0.012, 0.11, mats.goldBright, tx - 0.18, 0.58, tz + 0.08, { seg: 8, cast: false });
    kit.cylinder(0.085, 0.028, 0.17, mats.crystal, tx - 0.18, 0.7, tz + 0.08, { seg: 14, cast: false });
    kit.cylinder(0.045, 0.05, 0.16, mats.warmGlow, tx + 0.2, 0.59, tz - 0.06, { seg: 12, cast: false });
    kit.obstacleAt(tx, tz, 0.72, 0.72);
  }

  // Palmiers en pot aux angles et autour de l'enseigne.
  addP32Planter(kit, -4.35, 4.55, 1, 1.08, true);
  addP32Planter(kit, 4.35, 4.55, 2, 1.08, true);
  addP32Planter(kit, -14.4, 4.35, 3, 1.0, true);
  addP32Planter(kit, 14.4, 4.35, 4, 1.0, true);
  addP32Planter(kit, -14.45, 20.4, 5, 1.0, true);
  addP32Planter(kit, 14.45, 20.4, 6, 1.0, true);

  // Statues dorées sur socle, de part et d'autre de l'enseigne.
  addP32Statue(kit, -6.75, 4.65, 0.18, 0.72, 'hall-left');
  addP32Statue(kit, 6.75, 4.65, -0.18, 0.72, 'hall-right');

  // Tentures de velours à plis et embrasses dorées autour de l'enseigne.
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = sx * (7.9 + i * 0.28);
      const east = sx > 0 ? 1 : 0;
      const r = 0.13 + (i % 2) * 0.035;
      const fold = kit.cylinder(r, r + 0.025, 3.6, mats.velvet, x, 4.35, 3.42 - (east ? 0 : 0.02), { seg: 10, cast: false });
      fold.scale.z = 0.6;
    }
    kit.torus(0.24, 0.04, mats.gold, sx * 8.3, 3.25, 3.34, { seg: 20, cast: false });
    kit.cylinder(0.3, 0.3, 0.06, mats.gold, sx * 8.3, 2.53, 3.38, { seg: 20, cast: false });
  }

  // Cadres Art déco et appliques le long des murs latéraux.
  const artFrame = createP32ArtSet(kit);
  const zs = [6.6, 11.5, 16.4];
  for (let i = 0; i < zs.length; i++) {
    const z = zs[i]!;
    artFrame(i as 0 | 1 | 2, b.minX + 0.3, 3.45, z, Math.PI / 2, 1.7, 2.15);
    artFrame(((i + 1) % 3) as 0 | 1 | 2, b.maxX - 0.3, 3.45, z, -Math.PI / 2, 1.7, 2.15);
  }
  for (const z of [9.05, 13.95, 18.8]) {
    addP32Sconce(kit, b.minX + 0.26, 2.95, z, Math.PI / 2);
    addP32Sconce(kit, b.maxX - 0.26, 2.95, z, -Math.PI / 2);
  }

  // Accueil : comptoir Blender en marbre et laiton, à gauche de l'entrée (hors passage).
  addP32ReceptionDesk(kit, -9.6, 20.55, 0, 1.0);

  // Cordon de velours et bornes dorées de part et d'autre de l'entrée.
  for (const sx of [-1, 1]) {
    const px = sx * 2.95;
    const pz = 21.45;
    kit.cylinder(0.2, 0.24, 0.05, mats.gold, px, 0.03, pz, { seg: 20 });
    kit.cylinder(0.035, 0.035, 0.94, mats.gold, px, 0.5, pz, { seg: 12 });
    kit.torus(0.06, 0.02, mats.gold, px, 0.92, pz, { seg: 18, rotX: Math.PI / 2, cast: false });
    kit.sphere(0.075, mats.goldBright, px, 1.01, pz, { seg: 14 });
  }
  const ropeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.95, 0.9, 21.45),
    new THREE.Vector3(-1.5, 0.62, 21.45),
    new THREE.Vector3(0, 0.56, 21.45),
    new THREE.Vector3(1.5, 0.62, 21.45),
    new THREE.Vector3(2.95, 0.9, 21.45),
  ]);
  const rope = new THREE.Mesh(kit.geo(new THREE.TubeGeometry(ropeCurve, 28, 0.045, 8, false)), mats.velvet);
  rope.castShadow = true;
  kit.add(rope);

  // Grand rideau de velours plissé dans l'embrasure nord : ferme la perspective sur
  // le couloir (y compris en qualité faible où la coque du couloir est masquée) et
  // sert de fond théâtral à l'enseigne. On le traverse à pied vers l'Avenue Royale.
  // Géométrie plissée fusionnée avec le velours du hall : aucun draw call de plus.
  const drapeGeo = new THREE.PlaneGeometry(5.7, 3.52, 32, 4);
  const pos = drapeGeo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, Math.sin(x * 7.2) * 0.11 + Math.sin(x * 3.1 + 0.7) * 0.05);
  }
  drapeGeo.computeVertexNormals();
  // Velours théâtral légèrement auto-éclairé : lisible même dans la pénombre de l'embrasure.
  const curtainMat = kit.track(mats.velvet.clone());
  const curtainTex = kit.track(createCurtainTexture());
  curtainMat.color.setHex(0xffffff);
  curtainMat.map = curtainTex;
  curtainMat.emissiveMap = curtainTex;
  curtainMat.emissive = new THREE.Color(0xffffff);
  curtainMat.emissiveIntensity = 0.34;
  curtainMat.roughness = 0.82;
  curtainMat.normalMap = null;
  curtainMat.roughnessMap = null;
  curtainMat.needsUpdate = true;
  const curtain = new THREE.Mesh(kit.geo(drapeGeo), curtainMat);
  curtain.name = 'HallVelvetCurtain';
  curtain.position.set(0, 1.82, 3.24);
  kit.add(curtain);
  // Embrasse dorée en feston au-dessus du rideau.
  kit.box(5.95, 0.16, 0.16, mats.gold, 0, 3.66, 3.22, { cast: false });
  kit.box(5.75, 0.08, 0.1, mats.goldBright, 0, 3.54, 3.28, { cast: false });
  for (const sx of [-1, 1]) {
    kit.torus(0.22, 0.04, mats.gold, sx * 2.62, 2.35, 3.3, { seg: 20, cast: false });
  }
  // Lot 25 — enseigne lumineuse localisée du hall : « EN DIRECT · LAS VEGAS » en
  // français, « LIVE · LAS VEGAS » en anglais. Le texte est redessiné dès que la
  // langue change (réglage mémorisé sur l'appareil), même rendu néon doré.
  addLocalizedHallMarquee(kit);
  void H0;
}



// ============================================================ ENSEIGNE LOCALISÉE (lot 25)

/** Texte de l'enseigne décorative du hall selon la langue (FR par défaut). */
export function hallMarqueeText(lang: 'fr' | 'en'): string {
  return lang === 'en' ? 'LIVE · LAS VEGAS' : 'EN DIRECT · LAS VEGAS';
}

type MarqueeHandle = { draw: (lang: 'fr' | 'en') => void };
const marqueeHandles = new Set<MarqueeHandle>();
let marqueeSubscribed = false;

function addLocalizedHallMarquee(kit: SceneKit): void {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const tex = kit.track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = kit.track(
    new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: 1.05,
      roughness: 0.4,
      metalness: 0.1,
      transparent: false,
    }),
  );
  const mesh = new THREE.Mesh(kit.geo(new THREE.PlaneGeometry(5.4, 0.84)), mat);
  mesh.position.set(0, 3.98, 3.3);
  mesh.name = 'HallLiveMarquee';
  kit.add(mesh);
  const draw = (lang: 'fr' | 'en') => {
    const w = canvas.width;
    const h = canvas.height;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#160b10');
    bg.addColorStop(1, '#07050a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d4a53a';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = "700 82px 'Cinzel', Georgia, 'Times New Roman', serif";
    const text = hallMarqueeText(lang);
    ctx.shadowColor = '#ff7ab8';
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(text, w / 2, h / 2 + 4);
    ctx.shadowBlur = 0;
    tex.needsUpdate = true;
  };
  draw(usePolish.getState().lang);
  const handle: MarqueeHandle = { draw };
  marqueeHandles.add(handle);
  if (!marqueeSubscribed) {
    marqueeSubscribed = true;
    usePolish.subscribe((state, prev) => {
      if (state.lang === prev.lang) return;
      for (const h of marqueeHandles) h.draw(state.lang);
    });
  }
}
