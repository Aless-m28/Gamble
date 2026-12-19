import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { instantiateModel, instantiateVariant } from '../../assets/ModelLibrary';
import type { P12GameId } from '../../../games/p12/games';
import { astralCosmetics3D } from '../../../games/p12/astralCosmetics';
import { tablesInRoom } from '../../../data/tables';
import { useProfile } from '../../../progression/profileStore';
import type { SceneKit } from './kit';

/**
 * Phase 13 — Décor 3D des salles Salon Astral et Taverne du Pirate.
 * S'appuie sur les GLB p12 (tools/blender/p12.py) quand ils sont présents
 * (public/models/astral_*.glb, pirate_*.glb) et sur un repli procédural sinon.
 * Les parties statiques sont fusionnées par matériau ; seules les pièces
 * animées (roue, rouleaux, dés) restent dynamiques.
 */

export type P12RoomStyle = 'astral' | 'taverne';

const ASTRAL = {
  body: 0x1a1440,
  panel: 0x2a1f66,
  cyan: '#5ad8ff',
  violet: '#8f7bff',
  gold: 0xe7b64a,
  chrome: 0xd8dde6,
  felt: 0x3a1d6e,
  glass: 0xcfe6ff,
};

const PIRATE = {
  wood: 0x5a3418,
  woodDark: 0x2e180c,
  iron: 0x22262e,
  rope: 0xb89b6a,
  candle: 0xffe2a0,
  felt: 0x5a1820,
};

/** Fusionne une liste de géométries en une seule (1 draw call). */
function merged(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const prepared = geos.map((g) => {
    const n = g.index ? g.toNonIndexed() : g.clone();
    for (const name of Object.keys(n.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') n.deleteAttribute(name);
    }
    if (!n.attributes.uv) {
      n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2));
    }
    n.clearGroups();
    return n;
  });
  const out = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  return out ?? new THREE.BufferGeometry();
}

/** Matériaux partagés (un seul par salle et par teinte grâce à MaterialLibrary). */
function astralMats(kit: SceneKit) {
  return {
    body: kit.mat({ color: ASTRAL.body, roughness: 0.28, metalness: 0.55, envMapIntensity: 1.1 }),
    panel: kit.mat({ color: ASTRAL.panel, roughness: 0.32, metalness: 0.45, envMapIntensity: 1.0 }),
    cyan: kit.glow(ASTRAL.cyan, 1.9),
    violet: kit.glow(ASTRAL.violet, 2.0),
    gold: kit.mat({ color: ASTRAL.gold, roughness: 0.22, metalness: 1, envMapIntensity: 1.3 }),
    chrome: kit.mat({ color: ASTRAL.chrome, roughness: 0.12, metalness: 1, envMapIntensity: 1.4 }),
    felt: kit.mat({ color: ASTRAL.felt, roughness: 0.9, metalness: 0 }),
  };
}

function pirateMats(kit: SceneKit) {
  return {
    wood: kit.mat({ color: PIRATE.wood, roughness: 0.72, metalness: 0.02 }),
    woodDark: kit.mat({ color: PIRATE.woodDark, roughness: 0.82, metalness: 0.02 }),
    iron: kit.mat({ color: PIRATE.iron, roughness: 0.38, metalness: 0.82 }),
    rope: kit.mat({ color: PIRATE.rope, roughness: 0.85, metalness: 0 }),
    candle: kit.glow('#ffcf6a', 2.2),
    felt: kit.mat({ color: PIRATE.felt, roughness: 0.88, metalness: 0 }),
    ivory: kit.mat({ color: 0xf2ead6, roughness: 0.3, metalness: 0.04, envMapIntensity: 0.9 }),
  };
}

/** Table jouable Phase 13 (GLB astral_holo_table / pirate_table + repli procédural). */
export function addP12Table(kit: SceneKit, x: number, z: number, rotY: number, game: P12GameId, style: P12RoomStyle): void {
  const g = kit.group(x, 0, z, rotY);
  if (style === 'astral') {
    const m = astralMats(kit);
    const glb = instantiateModel('astral_holo_table');
    if (glb) {
      glb.scale.setScalar(1.12);
      g.add(glb);
    } else {
      kit.cylinder(0.78, 0.88, 0.12, m.body, 0, 0.06, 0, { seg: 28, parent: g });
      kit.cylinder(0.22, 0.28, 0.74, m.panel, 0, 0.49, 0, { seg: 20, parent: g });
      kit.cylinder(1.04, 1.04, 0.11, m.body, 0, 0.96, 0, { seg: 32, parent: g });
      kit.cylinder(0.94, 0.94, 0.03, m.felt, 0, 1.03, 0, { seg: 32, parent: g });
      kit.torus(1.0, 0.035, m.gold, 0, 0.96, 0, { parent: g, rotX: Math.PI / 2, seg: 36 });
      kit.torus(0.85, 0.028, m.cyan, 0, 1.07, 0, { parent: g, rotX: Math.PI / 2, seg: 36 });
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        kit.box(0.16, 0.3, 0.11, m.panel, Math.cos(a) * 1.06, 1.1, Math.sin(a) * 1.06, { parent: g }).rotation.y = -a;
      }
    }
    // Marqueur lumineux propre au jeu posé sur le plateau.
    const color = game === 'roulette-fr' ? m.violet : game === 'double-exposure' ? m.gold : m.cyan;
    kit.torus(0.32, 0.025, color, 0, 1.085, 0, { parent: g, rotX: Math.PI / 2, seg: 24, cast: false });
    if (game === 'roulette-fr') {
      kit.torus(0.22, 0.02, m.gold, 0, 1.095, 0, { parent: g, rotX: Math.PI / 2, seg: 20, cast: false });
    } else if (game === 'double-exposure') {
      kit.box(0.16, 0.015, 0.24, m.gold, -0.22, 1.095, 0.05, { parent: g, cast: false });
      kit.box(0.16, 0.015, 0.24, m.gold, 0.22, 1.095, -0.05, { parent: g, cast: false });
    } else {
      // Cascade 243 : cinq petits rouleaux lumineux sur la table.
      for (let i = 0; i < 5; i++) {
        kit.box(0.1, 0.03, 0.26, i % 2 === 0 ? m.cyan : m.violet, -0.32 + i * 0.16, 1.1, 0, { parent: g, cast: false });
      }
    }
    kit.obstacleAt(x, z, 1.18, 1.18);
  } else {
    const m = pirateMats(kit);
    const glb = instantiateVariant('pirate_table', `${x},${z}`);
    if (glb) {
      glb.scale.setScalar(1.05);
      g.add(glb);
    } else {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          kit.box(0.16, 0.78, 0.16, m.woodDark, sx * 0.62, 0.39, sz * 0.36, { parent: g });
        }
      }
      kit.box(1.6, 0.12, 0.96, m.wood, 0, 0.84, 0, { parent: g });
      kit.box(1.42, 0.03, 0.8, m.felt, 0, 0.915, 0, { parent: g });
      for (const sx of [-1, 1]) kit.box(0.06, 0.1, 0.92, m.iron, sx * 0.76, 0.84, 0, { parent: g });
    }
    kit.cylinder(0.16, 0.12, 0.08, m.iron, 0, 0.97, 0, { parent: g, seg: 16 });
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const cx = Math.cos(a) * 0.14;
      const cz = Math.sin(a) * 0.14;
      kit.cylinder(0.035, 0.04, 0.16, m.rope, cx, 1.09, cz, { parent: g, seg: 8, cast: false });
      kit.sphere(0.045, m.candle, cx, 1.21, cz, { parent: g, seg: 8, cast: false });
    }
    // Marqueur de jeu : carte, dé ou jeton selon la table.
    if (game === 'war') {
      kit.box(0.2, 0.015, 0.28, m.ivory, 0.36, 0.945, 0.12, { parent: g, cast: false });
      kit.box(0.2, 0.015, 0.28, m.ivory, 0.12, 0.955, 0.12, { parent: g, cast: false }).rotation.y = 0.25;
    } else if (game === 'baccarat-banque') {
      kit.box(0.28, 0.12, 0.2, m.iron, -0.34, 0.99, 0.05, { parent: g, cast: false });
      kit.box(0.18, 0.015, 0.26, m.ivory, 0.3, 0.945, -0.08, { parent: g, cast: false });
    }
    kit.obstacleAt(x, z, 1.0, 0.72);
  }
}

/**
 * Phase 14 — Cosmétiques de la Saison 2 « Croisière Astrale » dans les salles 3D :
 *  - tapis Nébuleuse : halo constellé posé sur les tables de la salle ;
 *  - émote Comète : comète lumineuse en orbite au-dessus de la salle ;
 *  - effet Tempête du Kraken : nuage d'orage, éclairs et pluie tropicale.
 * Les maillages sont construits une seule fois (masqués) et affichés à chaque
 * image selon l'équipement du profil : aucun coût de rendu quand rien n'est équipé.
 */
function addSeasonCosmetics(kit: SceneKit, roomId: P12RoomStyle, b: { minX: number; maxX: number; minZ: number; maxZ: number }): void {
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;

  // --- Tapis Nébuleuse : un maillage fusionné par table (3 tables par salle).
  const nebulaMat = kit.mat({ color: 0x241a5e, emissive: 0x5a3cff, emissiveIntensity: 0.85, roughness: 0.82, metalness: 0.05 });
  const nebula = new THREE.Group();
  nebula.userData.dynamic = true;
  nebula.visible = false;
  kit.add(nebula);
  const tableY = roomId === 'astral' ? 1.13 : 0.965;
  const tableHalf = roomId === 'astral' ? 0.86 : 0.68;
  for (const table of tablesInRoom(roomId)) {
    const [x, z] = table.position;
    const parts: THREE.BufferGeometry[] = [];
    const slab = new THREE.BoxGeometry(tableHalf * 2, 0.03, tableHalf * 2);
    slab.translate(x, tableY, z);
    parts.push(slab);
    for (let i = 0; i < 7; i += 1) {
      const star = new THREE.BoxGeometry(0.06, 0.035, 0.06);
      star.translate(x + Math.cos(i * 1.9 + x * 0.7) * tableHalf * 0.62, tableY + 0.022, z + Math.sin(i * 2.3 + z * 0.7) * tableHalf * 0.62);
      parts.push(star);
    }
    const geo = merged(parts);
    for (const p of parts) p.dispose();
    const mesh = new THREE.Mesh(kit.geo(geo), nebulaMat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    nebula.add(mesh);
  }

  // --- Émote Comète : tête lumineuse et traînée (1 maillage dynamique).
  const cometMat = kit.glow('#ffe9a8', 2.4);
  const cometParts: THREE.BufferGeometry[] = [];
  cometParts.push(new THREE.SphereGeometry(0.16, 12, 8));
  for (let i = 0; i < 5; i += 1) {
    const seg = new THREE.BoxGeometry(0.22 - i * 0.03, 0.06 - i * 0.008, 0.06 - i * 0.008);
    seg.translate(-0.22 - i * 0.17, 0.03 * i, 0);
    cometParts.push(seg);
  }
  const cometGeo = merged(cometParts);
  for (const p of cometParts) p.dispose();
  const comet = new THREE.Mesh(kit.geo(cometGeo), cometMat);
  comet.userData.dynamic = true;
  comet.visible = false;
  comet.castShadow = false;
  kit.add(comet);

  // --- Effet Tempête du Kraken : nuage d'orage + éclairs + pluie (3 maillages).
  const stormMat = kit.mat({ color: 0x263248, emissive: 0x1b2a44, emissiveIntensity: 0.5, roughness: 0.9, metalness: 0 });
  const storm = new THREE.Group();
  storm.userData.dynamic = true;
  storm.visible = false;
  kit.add(storm);
  const cloudParts: THREE.BufferGeometry[] = [];
  const cloudY = 4.85;
  for (let i = 0; i < 6; i += 1) {
    const puff = new THREE.SphereGeometry(0.55 - (i % 2) * 0.12, 10, 7);
    puff.scale(1.5, 0.62, 1.05);
    puff.translate(cx - 1.35 + i * 0.54, cloudY + (i % 2) * 0.12, cz + Math.sin(i * 1.7) * 0.42);
    cloudParts.push(puff);
  }
  const cloudGeo = merged(cloudParts);
  for (const p of cloudParts) p.dispose();
  const cloud = new THREE.Mesh(kit.geo(cloudGeo), stormMat);
  cloud.castShadow = false;
  cloud.receiveShadow = false;
  storm.add(cloud);
  const boltParts: THREE.BufferGeometry[] = [];
  for (const [bx, bz] of [[cx - 0.7, cz - 0.25], [cx + 0.55, cz + 0.3], [cx + 0.1, cz - 0.5]] as Array<[number, number]>) {
    for (let i = 0; i < 5; i += 1) {
      const seg = new THREE.BoxGeometry(0.07, 0.26, 0.07);
      seg.rotateZ(i % 2 === 0 ? 0.35 : -0.35);
      seg.translate(bx + (i % 2 === 0 ? 0.05 : -0.05), 4.35 - i * 0.24, bz);
      boltParts.push(seg);
    }
  }
  const boltGeo = merged(boltParts);
  for (const p of boltParts) p.dispose();
  const bolts = new THREE.Mesh(kit.geo(boltGeo), kit.glow('#bfe6ff', 2.8));
  bolts.castShadow = false;
  bolts.receiveShadow = false;
  storm.add(bolts);
  const rainParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 36; i += 1) {
    const drop = new THREE.BoxGeometry(0.022, 0.42, 0.022);
    drop.translate(cx - 2.4 + ((i * 37) % 48) / 10, 4.0 - (i % 6) * 0.42, cz - 1.6 + ((i * 53) % 32) / 10);
    rainParts.push(drop);
  }
  const rainGeo = merged(rainParts);
  for (const p of rainParts) p.dispose();
  const rain = new THREE.Mesh(
    kit.geo(rainGeo),
    kit.mat({ color: 0x9fd0ff, emissive: 0x4fa8e8, emissiveIntensity: 1.2, roughness: 0.4, metalness: 0, transparent: true, opacity: 0.75 }),
  );
  rain.castShadow = false;
  rain.receiveShadow = false;
  storm.add(rain);

  // Affichage piloté par l'équipement réel du profil (mis à jour à chaque image).
  kit.animations.push((_dt, elapsed) => {
    const cos = astralCosmetics3D(useProfile.getState().profile.equipped);
    nebula.visible = cos.nebulaFelt;
    comet.visible = cos.cometEmote;
    storm.visible = cos.krakenStorm;
    if (comet.visible) {
      const a = elapsed * 0.85;
      comet.position.set(cx + Math.cos(a) * 1.9, 2.75 + Math.sin(elapsed * 1.9) * 0.22, cz + Math.sin(a) * 1.5);
      comet.rotation.y = -a;
    }
    if (storm.visible) {
      bolts.visible = ((elapsed * 2.7) % 1) < 0.22;
      rain.position.y = -((elapsed * 3.4) % 1) * 0.9;
      cloud.position.y = Math.sin(elapsed * 0.9) * 0.06;
    }
  });
}

/** Décor fixe et animations du Salon Astral (Phase 22 : minimal, violet + cyan sur noir). */
export function buildAstralDecor(kit: SceneKit, room: { bounds: { minX: number; maxX: number; minZ: number; maxZ: number } }): void {
  const m = astralMats(kit);
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;

  // Un long tapis violet sombre et deux liserés lumineux cyan (lecture immédiate).
  kit.box(3.4, 0.02, 15.4, m.felt, cx, 0.03, (b.minZ + b.maxZ) / 2, { cast: false });
  for (const sx of [-1, 1]) {
    kit.box(0.06, 0.024, 15.4, m.cyan, cx + sx * 1.72, 0.036, (b.minZ + b.maxZ) / 2, { cast: false });
  }

  // Machine « Cascade 243 » : volumes simples + 5 rouleaux animés.
  const slotX = b.minX + 3.4;
  const slotZ = b.minZ + 2.8;
  kit.box(1.3, 0.16, 0.85, m.body, slotX, 0.08, slotZ);
  kit.box(1.0, 1.15, 0.7, m.panel, slotX, 0.72, slotZ + 0.05);
  kit.box(1.12, 0.84, 0.14, m.gold, slotX, 1.55, slotZ - 0.22).rotation.x = -0.14;
  kit.box(1.0, 0.72, 0.04, m.body, slotX, 1.55, slotZ - 0.3).rotation.x = -0.14;
  kit.box(1.14, 0.24, 0.16, m.violet, slotX, 2.08, slotZ - 0.18);
  kit.box(1.1, 0.14, 0.5, m.panel, slotX, 1.06, slotZ - 0.52).rotation.x = 0.28;
  kit.obstacleAt(slotX, slotZ, 0.72, 0.5);
  kit.interactable({ id: 'astral-cascade-slot', label: 'Jouer à Cascade Astrale 243', astralGame: 'astral-cascade' }, slotX, 1.55, slotZ + 0.55);

  const reelMat = m.cyan;
  const reelGeos = [0, 1, 2, 3].map((k) => {
    const a = (k * Math.PI) / 2;
    const box = new THREE.BoxGeometry(0.14, 0.045, 0.11);
    box.translate(0, Math.sin(a) * 0.1, Math.cos(a) * 0.1);
    return box;
  });
  const reelGeo = merged(reelGeos);
  for (const g of reelGeos) g.dispose();
  const reels: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const mesh = new THREE.Mesh(kit.geo(reelGeo.clone()), i % 2 === 0 ? reelMat : m.violet);
    mesh.position.set(slotX - 0.34 + i * 0.17, 1.52, slotZ - 0.44);
    mesh.rotation.x = -0.14;
    mesh.userData.dynamic = true;
    mesh.castShadow = false;
    kit.add(mesh);
    reels.push(mesh);
  }
  kit.animations.push((dt, elapsed) => {
    for (let i = 0; i < reels.length; i++) {
      const reel = reels[i]!;
      const cycle = (elapsed * 0.55 + i * 0.13) % 1;
      const spin = cycle < 0.72 ? 1 : cycle < 0.82 ? 0.15 : 0.02;
      reel.rotation.x += dt * spin * (5.2 + i * 0.7);
    }
  });

  // Roue de bonus astrale simple : un disque et sa jante.
  const wheelX = b.maxX - 3.2;
  const wheelZ = b.minZ + 2.8;
  kit.box(1.24, 0.14, 0.6, m.body, wheelX, 1.35, wheelZ);
  kit.torus(0.82, 0.07, m.gold, wheelX, 1.7, wheelZ, { seg: 36 });
  kit.cylinder(0.14, 0.16, 0.16, m.chrome, wheelX, 1.7, wheelZ, { seg: 20 }).rotation.x = Math.PI / 2;
  kit.obstacleAt(wheelX, wheelZ, 0.78, 0.5);
  kit.interactable({ id: 'astral-bonus-wheel', label: 'Jouer au Tour de bonus Astral', astralGame: 'astral-bonus' }, wheelX, 1.75, wheelZ + 0.5);

  const spokeGeos: THREE.BufferGeometry[] = [];
  const hub = new THREE.CylinderGeometry(0.12, 0.12, 0.06, 16);
  hub.rotateX(Math.PI / 2);
  spokeGeos.push(hub);
  for (let i = 0; i < 6; i++) {
    const spoke = new THREE.BoxGeometry(0.055, 0.62, 0.05);
    spoke.translate(0, 0.36, 0);
    spoke.rotateZ((i * Math.PI) / 6);
    spokeGeos.push(spoke);
  }
  const wheelGeo = merged(spokeGeos);
  for (const g of spokeGeos) g.dispose();
  const wheelDisc = new THREE.Mesh(kit.geo(wheelGeo), m.violet);
  wheelDisc.position.set(wheelX, 1.7, wheelZ + 0.14);
  wheelDisc.userData.dynamic = true;
  wheelDisc.castShadow = false;
  kit.add(wheelDisc);
  const wheelRing = kit.torus(0.58, 0.035, m.cyan, 0, 0, 0, { cast: false });
  wheelRing.userData.dynamic = true;
  wheelDisc.add(wheelRing);
  kit.animations.push((dt) => {
    wheelDisc.rotation.z -= dt * 1.6;
  });

  // Une seule sphère céleste lumineuse en suspens (signature, sans nuée d'étoiles).
  kit.sphere(0.62, m.violet, cx, 5.55, b.minZ + 6.5, { seg: 28, cast: false });
  kit.torus(1.05, 0.045, m.cyan, cx, 5.55, b.minZ + 6.5, { rotX: Math.PI / 2.5, seg: 40, cast: false });

  // Une seule enseigne, un seul style de texte.
  kit.sign(['SALON ASTRAL'], 'STATION ORBITALE · ROULETTE FRANÇAISE · DOUBLE EXPOSURE · CASCADE 243', 7.6, 1.9, [cx, 4.65, b.minZ + 0.34], 0, {
    color: '#b7a8ff',
    subColor: '#8fe8ff',
    emissive: 0.78,
    frame: false,
    background: '#06071a',
  });

  addSeasonCosmetics(kit, 'astral', b);

  // Lumière clé conique violette + appoint cyan (2 lumières = budget de la salle).
  kit.spotLight(0xc9bcff, 52, 26, cx, 5.9, b.minZ + 9, cx, b.minZ + 15, { angle: 0.62, penumbra: 0.9 });
  kit.pointLight(0x5ad8ff, 4.4, 20, cx, 3.4, b.minZ + 14.5, { decay: 1.9 });
}

/** Décor fixe et animations de la Taverne du Pirate (Phase 22 : ambre + bois sombre sur noir). */
export function buildPirateDecor(kit: SceneKit, room: { bounds: { minX: number; maxX: number; minZ: number; maxZ: number } }): void {
  const m = pirateMats(kit);
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;

  // Trois grosses poutres uniquement, pas de plafond surchargé.
  for (const z of [-10.5, -15.5, -20.5]) {
    kit.box(b.maxX - b.minX - 1.4, 0.26, 0.3, m.woodDark, cx, 6.1, z, { cast: false });
  }

  // Deux tonneaux monumentaux de part et d'autre de l'entrée : signature de la taverne.
  for (const sx of [-1, 1]) {
    const bx = cx + sx * 4.9;
    const bz = b.minZ + 3.0;
    kit.cylinder(0.72, 0.72, 1.6, m.wood, bx, 0.8, bz, { seg: 24 });
    kit.cylinder(0.78, 0.78, 0.55, m.wood, bx, 0.8, bz, { seg: 24 });
    kit.cylinder(0.82, 0.82, 0.12, m.iron, bx, 1.56, bz, { seg: 24, cast: false });
    kit.cylinder(0.82, 0.82, 0.12, m.iron, bx, 0.1, bz, { seg: 24, cast: false });
    kit.torus(0.75, 0.045, m.iron, bx, 0.48, bz, { rotX: Math.PI / 2, seg: 26 });
    kit.torus(0.75, 0.045, m.iron, bx, 1.16, bz, { rotX: Math.PI / 2, seg: 26 });
    kit.obstacleAt(bx, bz, 0.86, 0.86);
  }

  // Trois grosses lanternes coniques en laiton, alignées dans l'axe central.
  for (const z of [cz - 4, cz, cz + 4]) {
    kit.cylinder(0.018, 0.018, 1.6, m.iron, cx, 5.45, z, { seg: 6, cast: false });
    kit.cylinder(0.12, 0.38, 0.42, m.iron, cx, 4.55, z, { seg: 20, cast: false });
    kit.sphere(0.1, m.candle, cx, 4.4, z, { seg: 12, cast: false });
  }

  kit.sign(['TAVERNE DU PIRATE'], 'RHUMERIE · DÉ DU KRAKEN · GUERRE DE CARTES · BACCARAT BANQUE', 7.6, 1.9, [cx, 4.65, b.minZ + 0.34], 0, {
    color: '#ffcf8f',
    subColor: '#ffb25e',
    emissive: 0.78,
    frame: false,
    background: '#0b0604',
  });

  addSeasonCosmetics(kit, 'taverne', b);

  // Dés du Kraken animés sur la table centrale (3 maillages dynamiques).
  const dice: THREE.Mesh[] = [];
  const diceMat = m.ivory;
  for (let i = 0; i < 3; i++) {
    const die = new THREE.Mesh(kit.geo(new THREE.BoxGeometry(0.17, 0.17, 0.17)), diceMat);
    die.castShadow = false;
    die.userData.dynamic = true;
    kit.add(die);
    dice.push(die);
  }
  const dieOrigin: Array<[number, number]> = [
    [57.15, -13.05],
    [57.58, -13.18],
    [57.38, -12.88],
  ];
  kit.animations.push((_dt, elapsed) => {
    for (let i = 0; i < dice.length; i++) {
      const die = dice[i]!;
      const [ox, oz] = dieOrigin[i]!;
      const phase = elapsed * 1.4 + i * 1.7;
      const hop = Math.abs(Math.sin(phase));
      die.position.set(ox + Math.sin(phase * 0.63 + i) * 0.12, 1.12 + hop * 0.14, oz + Math.cos(phase * 0.57 + i * 2) * 0.1);
      die.rotation.x = elapsed * (2.0 + i * 0.5);
      die.rotation.y = elapsed * (1.6 + i * 0.4);
      die.rotation.z = elapsed * (2.4 - i * 0.3);
    }
  });

  // Lumière clé conique ambrée + appoint chaud qui vacille doucement.
  kit.spotLight(0xffd2a0, 50, 26, cx, 5.9, cz + 4, cx, cz, { angle: 0.64, penumbra: 0.9 });
  const fill = kit.pointLight(0xffb25e, 4.2, 20, cx, 3.4, cz - 5, { decay: 1.9 });
  if (fill) {
    kit.animations.push((_dt, elapsed) => {
      fill.intensity = 4.2 + Math.sin(elapsed * 6.4) * 0.22;
    });
  }
}
