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

/** Décor fixe et animations du Salon Astral. */
export function buildAstralDecor(kit: SceneKit, room: { bounds: { minX: number; maxX: number; minZ: number; maxZ: number } }): void {
  const m = astralMats(kit);
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;

  // Tapis central nébuleux et étoiles au sol (fusionnés).
  const rug = kit.box(3.2, 0.02, 15.5, m.felt, cx, 0.03, -15.5, { cast: false });
  rug.receiveShadow = false;
  for (const sx of [-1, 1]) {
    kit.box(0.1, 0.03, 15.5, m.violet, cx + sx * 1.62, 0.035, -15.5, { cast: false });
  }

  // Modules de sièges orbitaux (GLB astral_pod + repli).
  const podPositions: Array<[number, number, number]> = [
    [b.minX + 1.5, -8.2, Math.PI / 2],
    [b.maxX - 1.5, -8.2, -Math.PI / 2],
    [b.minX + 1.5, -17.2, Math.PI / 2],
    [b.maxX - 1.5, -17.2, -Math.PI / 2],
  ];
  for (const [px, pz, ry] of podPositions) {
    const pod = instantiateModel('astral_pod');
    if (pod) {
      pod.position.set(px, 0, pz);
      pod.rotation.y = ry;
      kit.add(pod);
    } else {
      kit.cylinder(0.5, 0.56, 0.18, m.body, px, 0.09, pz, { seg: 20 });
      kit.cylinder(0.42, 0.44, 0.22, m.felt, px, 0.36, pz, { seg: 20 });
      kit.sphere(0.44, m.cyan, px, 0.86, pz, { seg: 16 });
      kit.torus(0.46, 0.035, m.violet, px, 0.68, pz, { seg: 20, rotX: Math.PI / 2 });
    }
    kit.obstacleAt(px, pz, 0.5, 0.5);
  }

  // Lampadaires astraux (GLB astral_lamp + repli).
  const lampPositions: Array<[number, number]> = [
    [b.minX + 1.3, -12.4],
    [b.maxX - 1.3, -12.4],
    [b.minX + 1.3, -22.2],
    [b.maxX - 1.3, -22.2],
  ];
  for (const [lx, lz] of lampPositions) {
    const lamp = instantiateModel('astral_lamp');
    if (lamp) {
      lamp.position.set(lx, 0, lz);
      lamp.scale.setScalar(1.05);
      kit.add(lamp);
    } else {
      kit.cylinder(0.26, 0.32, 0.08, m.body, lx, 0.04, lz, { seg: 16 });
      kit.cylinder(0.05, 0.06, 1.9, m.chrome, lx, 1.0, lz, { seg: 10 });
      kit.sphere(0.17, m.cyan, lx, 2.12, lz, { seg: 14 });
      kit.torus(0.28, 0.022, m.violet, lx, 2.12, lz, { seg: 20, rotX: Math.PI / 2 });
    }
    kit.obstacleAt(lx, lz, 0.3, 0.3);
  }

  // Machine « Cascade 243 » (GLB astral_cascade_slot) + rouleaux 3D animés.
  const slotX = b.minX + 3.2;
  const slotZ = b.minZ + 2.6;
  const slotGlb = instantiateModel('astral_cascade_slot');
  if (slotGlb) {
    slotGlb.position.set(slotX, 0, slotZ);
    kit.add(slotGlb);
  } else {
    kit.box(1.3, 0.16, 0.85, m.body, slotX, 0.08, slotZ);
    kit.box(1.0, 1.15, 0.7, m.panel, slotX, 0.72, slotZ + 0.05);
    kit.box(1.12, 0.84, 0.14, m.gold, slotX, 1.55, slotZ - 0.22).rotation.x = -0.14;
    kit.box(1.0, 0.72, 0.04, m.body, slotX, 1.55, slotZ - 0.3).rotation.x = -0.14;
    kit.box(1.14, 0.24, 0.16, m.violet, slotX, 2.08, slotZ - 0.18);
    kit.box(1.1, 0.14, 0.5, m.panel, slotX, 1.06, slotZ - 0.52).rotation.x = 0.28;
  }
  kit.box(0.05, 1.0, 0.05, m.cyan, slotX - 0.56, 1.5, slotZ - 0.2, { cast: false });
  kit.box(0.05, 1.0, 0.05, m.cyan, slotX + 0.56, 1.5, slotZ - 0.2, { cast: false });
  kit.obstacleAt(slotX, slotZ, 0.72, 0.5);
  // Phase 14 : la machine Cascade Astrale 243 est cliquable (ouvre son jeu dédié).
  kit.interactable({ id: 'astral-cascade-slot', label: 'Jouer à Cascade Astrale 243', astralGame: 'astral-cascade' }, slotX, 1.55, slotZ + 0.55);

  // Rouleaux en cascade : 5 rouleaux dynamiques (1 draw call chacun) devant l'écran.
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
      // Les rouleaux tournent puis se figent brièvement en cascade, en boucle.
      const cycle = (elapsed * 0.55 + i * 0.13) % 1;
      const spin = cycle < 0.72 ? 1 : cycle < 0.82 ? 0.15 : 0.02;
      reel.rotation.x += dt * spin * (5.2 + i * 0.7);
    }
  });

  // Roue de bonus astrale (GLB astral_bonus_wheel) + disque rotatif 3D visible.
  const wheelX = b.maxX - 3.0;
  const wheelZ = b.minZ + 2.5;
  const wheelGlb = instantiateModel('astral_bonus_wheel');
  if (wheelGlb) {
    wheelGlb.position.set(wheelX, 0, wheelZ);
    kit.add(wheelGlb);
  } else {
    kit.box(1.2, 0.16, 0.8, m.body, wheelX, 0.08, wheelZ);
    for (const sx of [-1, 1]) kit.box(0.12, 2.0, 0.24, m.panel, wheelX + sx * 0.62, 1.1, wheelZ);
    kit.torus(0.82, 0.07, m.gold, wheelX, 1.7, wheelZ, { seg: 36 });
    kit.cylinder(0.14, 0.16, 0.16, m.chrome, wheelX, 1.7, wheelZ, { seg: 20 }).rotation.x = Math.PI / 2;
    kit.box(1.3, 0.24, 0.14, m.violet, wheelX, 2.86, wheelZ);
  }
  kit.obstacleAt(wheelX, wheelZ, 0.78, 0.5);
  // Phase 14 : la roue de bonus est cliquable (ouvre le Tour de bonus Astral).
  kit.interactable({ id: 'astral-bonus-wheel', label: 'Jouer au Tour de bonus Astral', astralGame: 'astral-bonus' }, wheelX, 1.75, wheelZ + 0.5);

  // Disque animé : 12 secteurs + jante, fusionnés en 1 seul maillage.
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
  wheelRing.position.set(0, 0, 0);
  wheelRing.userData.dynamic = true;
  wheelDisc.add(wheelRing);
  kit.animations.push((dt) => {
    wheelDisc.rotation.z -= dt * 1.6;
  });

  // Voûte étoilée : poussière d'étoiles (1 maillage fusionné) et planète suspendue.
  const starGeos: THREE.BufferGeometry[] = [];
  let seed = 17;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 70; i++) {
    const s = new THREE.SphereGeometry(0.045 + rnd() * 0.05, 5, 4);
    s.translate(b.minX + 1 + rnd() * (b.maxX - b.minX - 2), 5.2 + rnd() * 1.05, b.minZ + 1 + rnd() * (b.maxZ - b.minZ - 3));
    starGeos.push(s);
  }
  const starsGeo = merged(starGeos);
  for (const g of starGeos) g.dispose();
  const stars = new THREE.Mesh(kit.geo(starsGeo), m.cyan);
  stars.castShadow = false;
  stars.userData.keepSeparate = true;
  stars.userData.dynamic = true;
  kit.add(stars);
  kit.animations.push((_dt, elapsed) => {
    const mat = stars.material as THREE.MeshStandardMaterial;
    if (mat.emissiveIntensity !== undefined) mat.emissiveIntensity = 1.7 + Math.sin(elapsed * 2.4) * 0.35;
  });

  // Planète et anneau au-dessus de la salle (statique, fusionnés par matériau).
  kit.sphere(0.95, m.panel, cx, 5.7, -21.5, { seg: 26, cast: false });
  kit.torus(1.5, 0.07, m.violet, cx, 5.7, -21.5, { rotX: Math.PI / 2.5, seg: 40, cast: false });

  // Anneaux lumineux du plafond (coque).
  for (const z of [-9, -15, -21]) {
    kit.torus(2.6, 0.04, m.violet, cx, 6.42, z, { rotX: Math.PI / 2, seg: 40, cast: false });
  }

  // Enseignes et écrans.
  kit.sign(['SALON ASTRAL'], 'STATION ORBITALE · ROULETTE FRANÇAISE · DOUBLE EXPOSURE · CASCADE 243', 8.4, 1.9, [cx, 5.1, b.minZ + 0.28], 0, {
    color: '#b7a8ff',
    subColor: '#8fe8ff',
    emissive: 1.1,
  });
  kit.board('CASCADE 243', ['5 rouleaux · 3 rangées · 243 façons', 'Cascades successives jusqu’à ×8', 'Approchez une table et appuyez sur E'], 3.4, 1.75, [b.minX + 0.28, 4.1, -19.5], Math.PI / 2, { accent: '#8fe8ff', background: '#0a0c28' });
  kit.board('ROULETTE FRANÇAISE', ['La Partage et En Prison sur le zéro', 'Blackjack Double Exposure : croupier visible'], 3.4, 1.75, [b.maxX - 0.28, 4.1, -19.5], -Math.PI / 2, { accent: '#c0b0ff', background: '#0a0c28' });

  // Phase 14 : cosmétiques Saison 2 visibles quand équipés (tapis Nébuleuse, comète, tempête du Kraken).
  addSeasonCosmetics(kit, 'astral', b);

  // Lumière principale violette #8f7bff (2 lumières = budget de la salle).
  kit.pointLight(0x8f7bff, 7.6, 30, cx, 5.0, -13);
  kit.pointLight(0x5ad8ff, 5.2, 22, cx, 4.6, -21);
}

/** Décor fixe et animations de la Taverne du Pirate. */
export function buildPirateDecor(kit: SceneKit, room: { bounds: { minX: number; maxX: number; minZ: number; maxZ: number } }): void {
  const m = pirateMats(kit);
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;

  // Tapis de planches cirées et poutres de plafond (coque taverne).
  for (const z of [-9.5, -15.5, -21.5]) {
    kit.box(b.maxX - b.minX - 1.2, 0.22, 0.26, m.woodDark, cx, 6.15, z, { cast: false });
  }
  for (const x of [b.minX + 3, cx, b.maxX - 3]) {
    kit.box(0.24, 0.22, b.maxZ - b.minZ - 1.2, m.woodDark, x, 6.2, (b.minZ + b.maxZ) / 2, { cast: false });
  }

  // Tonneaux (GLB pirate_barrel + repli) le long des murs.
  const barrelPositions: Array<[number, number, number]> = [
    [b.minX + 1.2, -7.6, 0.9],
    [b.minX + 1.2, -8.9, 1.08],
    [b.minX + 2.4, -8.2, 0.95],
    [b.maxX - 1.2, -8.2, 1.0],
    [b.maxX - 1.3, -21.8, 1.02],
    [b.minX + 1.3, -21.8, 0.96],
  ];
  for (const [bx, bz, sc] of barrelPositions) {
    const barrel = instantiateVariant('pirate_barrel', `${bx},${bz}`);
    if (barrel) {
      barrel.position.set(bx, 0, bz);
      barrel.scale.setScalar(sc);
      kit.add(barrel);
    } else {
      kit.cylinder(0.44 * sc, 0.44 * sc, 1.05 * sc, m.wood, bx, 0.56 * sc, bz, { seg: 20 });
      kit.cylinder(0.5 * sc, 0.5 * sc, 0.36 * sc, m.wood, bx, 0.56 * sc, bz, { seg: 20 });
      for (const y of [0.2, 0.56, 0.92]) kit.torus(0.48 * sc, 0.035, m.iron, bx, y * sc, bz, { rotX: Math.PI / 2, seg: 22 });
      kit.cylinder(0.4 * sc, 0.4 * sc, 0.05, m.woodDark, bx, 1.1 * sc, bz, { seg: 20 });
    }
    kit.obstacleAt(bx, bz, 0.5, 0.5);
  }

  // Canons de pirate (GLB pirate_cannon + repli) près des coins.
  const cannons: Array<[number, number, number]> = [
    [b.minX + 2.3, -11.6, Math.PI / 2],
    [b.maxX - 2.3, -24.0, 0],
  ];
  for (const [cxx, czz, ry] of cannons) {
    const cannon = instantiateVariant('pirate_cannon', `${cxx},${czz}`);
    if (cannon) {
      cannon.position.set(cxx, 0, czz);
      cannon.rotation.y = ry;
      kit.add(cannon);
    } else {
      const cg = kit.group(cxx, 0, czz, ry);
      kit.box(0.62, 0.3, 0.9, m.woodDark, 0, 0.22, 0.1, { parent: cg });
      for (const sx of [-1, 1]) {
        const wheel = kit.cylinder(0.28, 0.28, 0.1, m.wood, sx * 0.38, 0.28, 0.1, { parent: cg, seg: 18 });
        wheel.rotation.z = Math.PI / 2;
      }
      const barrel = kit.cylinder(0.16, 0.22, 1.25, m.iron, 0, 0.58, -0.15, { parent: cg, seg: 20 });
      barrel.rotation.x = Math.PI / 2 - 0.2;
      kit.sphere(0.16, m.iron, 0, 0.82, -0.95, { parent: cg, seg: 14 });
    }
    kit.obstacleAt(cxx, czz, 0.75, 0.75);
  }

  // Comptoir de rhum au fond avec tonneaux et chopes.
  const barZ = b.minZ + 2.0;
  const barX = cx;
  kit.box(6.2, 1.05, 0.7, m.wood, barX, 0.525, barZ);
  kit.box(6.4, 0.1, 0.86, m.woodDark, barX, 1.1, barZ);
  kit.box(6.0, 0.06, 0.76, m.iron, barX, 0.08, barZ);
  for (let i = 0; i < 6; i++) {
    kit.cylinder(0.05, 0.07, 0.24, m.rope, barX - 2.5 + i * 1.0, 1.27, barZ, { seg: 10, cast: false });
    kit.cylinder(0.04, 0.06, 0.18, m.iron, barX - 2.5 + i * 1.0, 1.22, barZ, { seg: 10, cast: false });
  }
  kit.obstacleAt(barX, barZ, 3.2, 0.5);

  // Lanternes suspendues (statiques, fusionnées).
  const lanternPositions: Array<[number, number]> = [
    [cx - 3.4, -9.5],
    [cx + 3.4, -9.5],
    [cx - 3.4, -17],
    [cx + 3.4, -17],
    [cx, -23],
  ];
  for (const [lx, lz] of lanternPositions) {
    kit.cylinder(0.02, 0.02, 1.4, m.iron, lx, 5.6, lz, { seg: 6, cast: false });
    kit.box(0.26, 0.06, 0.26, m.iron, lx, 4.86, lz, { cast: false });
    kit.box(0.2, 0.28, 0.2, m.candle, lx, 4.7, lz, { cast: false });
    kit.box(0.28, 0.05, 0.28, m.iron, lx, 4.54, lz, { cast: false });
  }

  // Affiches et enseigne.
  kit.sign(['TAVERNE DU PIRATE'], 'RHUMERIE · DÉ DU KRAKEN · GUERRE DE CARTES · BACCARAT BANQUE', 8.4, 1.9, [cx, 5.1, b.minZ + 0.28], 0, {
    color: '#ffcf8f',
    subColor: '#ffb25e',
    emissive: 1.05,
  });
  kit.board('DÉ DU KRAKEN', ['3 dés · Tentacule ×8 · Kraken ×4', 'Tempête ×2 · Trésor ×3', 'Approchez une table et appuyez sur E'], 3.4, 1.75, [b.minX + 0.28, 4.0, -15.5], Math.PI / 2, { accent: '#ffb25e', background: '#1a0f08' });
  kit.board('GUERRE DE CARTES', ['Une carte contre le croupier', 'Égalité : bataille ou égalité simple', 'Baccarat Banque : commission 5 %'], 3.4, 1.75, [b.maxX - 0.28, 4.0, -15.5], -Math.PI / 2, { accent: '#ffcf8f', background: '#1a0f08' });

  // Phase 14 : cosmétiques Saison 2 visibles quand équipés (tapis Nébuleuse, comète, tempête du Kraken).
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
  // Dés posés sur la table « Dé du Kraken » (x = 57.4, z = -13).
  const dieOrigin: Array<[number, number]> = [
    [57.15, -13.05],
    [57.58, -13.18],
    [57.38, -12.88],
  ];
  kit.animations.push((_dt, elapsed) => {
    for (let i = 0; i < dice.length; i++) {
      const die = dice[i]!;
      const [ox, oz] = dieOrigin[i]!;
      const phase = elapsed * 1.5 + i * 1.7;
      // Les dés roulent, rebondissent sur le feutre et retombent en boucle.
      const hop = Math.abs(Math.sin(phase));
      die.position.set(ox + Math.sin(phase * 0.63 + i) * 0.14, 1.12 + hop * 0.18, oz + Math.cos(phase * 0.57 + i * 2) * 0.11);
      die.rotation.x = elapsed * (2.2 + i * 0.5);
      die.rotation.y = elapsed * (1.7 + i * 0.4);
      die.rotation.z = elapsed * (2.6 - i * 0.3);
    }
  });

  // Lumière principale ambrée #ffb25e + appoint chaude.
  kit.pointLight(0xffb25e, 7.4, 28, cx, 4.8, -12);
  kit.pointLight(0xffc98a, 4.6, 22, cx, 4.6, -21);
  // Vacillement des lanternes (les deux lumières de la salle).
  kit.animations.push((_dt, elapsed) => {
    for (let i = 0; i < kit.lights.length; i++) {
      const light = kit.lights[i]!;
      light.intensity = (i === 0 ? 7.4 : 4.6) + Math.sin(elapsed * (7 + i * 1.3)) * 0.28;
    }
  });
}
