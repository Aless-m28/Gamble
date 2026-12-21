import * as THREE from 'three';
import type { RoomDef } from '../../../data/rooms';
import { instantiateModel } from '../../assets/ModelLibrary';
import { tagLowDetail } from './p32Decor';
import type { SceneKit } from './kit';

/**
 * Phase 35 — Les Enchères (18e salle) et la machine à sous « Cascades ».
 * Estrade, marteau, grand écran des lots, pupitres d'enchérisseurs et vitrines
 * viennent des GLB Blender `p35_*` (tools/blender/p35.py), avec un repli
 * procédural sinon. Les pupitres, vitrines et cordons portent `p32LowHide`
 * pour rester sous 60 draw calls en qualité faible : l'estrade, le marteau et
 * l'écran des lots restent visibles dans les deux qualités.
 */
const H = 6.5;

type P35Model = 'p35_estrade' | 'p35_marteau' | 'p35_ecran' | 'p35_pupitre' | 'p35_vitrine';

function glb(kit: SceneKit, name: P35Model, x: number, y: number, z: number, rotY = 0, scale = 1): THREE.Group | null {
  const model = instantiateModel(name);
  if (!model) return null;
  model.position.set(x, y, z);
  model.rotation.y = rotY;
  model.scale.setScalar(scale);
  kit.add(model);
  return model;
}

/** Construit la salle des Enchères (x 84..96, z -27..-3, porte au sud à x=90). */
export function buildEncheresDecor(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2; // 90
  const mats = kit.mats;
  const velvet = kit.mat({ color: 0x8e1424, roughness: 0.92 });
  const velvetDark = kit.mat({ color: 0x4a0d18, roughness: 0.94 });
  const wood = kit.mat({ color: 0x4b2a16, roughness: 0.6 });
  const woodDark = kit.mat({ color: 0x2e180d, roughness: 0.68 });
  const goldSoft = kit.mat({ color: 0xe8c35e, metalness: 0.9, roughness: 0.26 });
  const cream = kit.mat({ color: 0xe9e1d2, roughness: 0.55 });
  const neon = kit.glow('#ffb347', 1.9);

  // ------------------------------------------------------------ Estrade du commissaire-priseur
  const stageZ = -23.0;
  const estrade = glb(kit, 'p35_estrade', cx, 0, stageZ, 0, 1);
  if (!estrade) {
    kit.box(5.2, 0.78, 3.4, mats.blackMarble, cx, 0.39, stageZ);
    kit.box(3.7, 0.04, 1.75, velvet, cx, 0.81, stageZ - 0.2, { cast: false });
    kit.box(3.8, 0.05, 0.08, mats.gold, cx, 0.8, stageZ + 0.68, { cast: false });
    kit.box(3.8, 0.05, 0.08, mats.gold, cx, 0.8, stageZ - 1.08, { cast: false });
    for (let i = 0; i < 3; i++) {
      const top = 0.26 * (i + 1);
      const zz = stageZ + 1.72 + i * 0.38;
      kit.box(5.2 - i * 0.12, top, 0.4, mats.blackMarble, cx, top / 2, zz);
      kit.box(5.24 - i * 0.12, 0.06, 0.07, mats.gold, cx, top - 0.03, zz - 0.2, { cast: false });
      kit.box(5.1 - i * 0.12, 0.05, 0.03, velvet, cx, top - 0.14, zz - 0.19 + 0.2, { cast: false });
    }
    // Pupitre incliné, micro et colonnes d'angle.
    kit.box(1.3, 0.62, 0.62, wood, cx, 1.03, stageZ - 1.1);
    kit.box(1.5, 0.09, 0.78, woodDark, cx, 1.38, stageZ - 1.5).rotation.x = 0.28;
    kit.box(1.36, 0.05, 0.66, mats.gold, cx, 0.98, stageZ - 1.38, { cast: false });
    kit.cylinder(0.03, 0.03, 0.72, mats.gold, cx + 0.86, 1.5, stageZ - 1.44, { seg: 8, cast: false });
    kit.sphere(0.07, mats.darkMetal, cx + 0.82, 1.88, stageZ - 1.5, { seg: 10, cast: false });
    for (const sx of [-1, 1]) {
      kit.cylinder(0.14, 0.16, 2.3, mats.blackMarble, cx + sx * 2.32, 1.1, stageZ - 0.75, { seg: 12 });
      kit.torus(0.17, 0.035, mats.gold, cx + sx * 2.32, 1.42, stageZ - 0.75, { rotX: Math.PI / 2, seg: 20, cast: false });
      kit.sphere(0.12, goldSoft, cx + sx * 2.32, 2.34, stageZ - 0.75, { seg: 12, cast: false });
    }
    kit.box(3.2, 0.14, 0.05, mats.blackMarble, cx, 0.12, stageZ + 1.55, { cast: false });
    kit.box(2.8, 0.04, 0.04, neon, cx, 0.12, stageZ + 1.58, { cast: false });
  }
  kit.obstacleAt(cx, stageZ, 2.75, 1.85);

  // Marteau du commissaire-priseur posé sur le pupitre de l'estrade.
  const marteau = glb(kit, 'p35_marteau', cx + 0.25, 0.86, stageZ - 1.42, 0, 1.15);
  if (!marteau) {
    kit.cylinder(0.035, 0.04, 0.42, wood, cx + 0.25, 1.07, stageZ - 1.42, { seg: 12 });
    kit.cylinder(0.085, 0.085, 0.3, woodDark, cx + 0.25, 1.31, stageZ - 1.42, { seg: 16 }).rotation.z = Math.PI / 2;
    for (const sx of [-1, 1]) kit.torus(0.088, 0.02, mats.gold, cx + 0.25 + sx * 0.11, 1.31, stageZ - 1.42, { rotZ: Math.PI / 2, seg: 18, cast: false });
    kit.cylinder(0.16, 0.17, 0.06, woodDark, cx + 0.6, 0.82, stageZ - 1.42, { seg: 18, cast: false });
  }

  // ------------------------------------------------------------ Grand écran des lots (mur nord)
  const screenZ = b.minZ + 0.45;
  const ecran = glb(kit, 'p35_ecran', cx, 2.6, screenZ, 0, 1);
  if (!ecran) {
    kit.box(6.8, 3.9, 0.22, mats.blackMarble, cx, 2.9, screenZ);
    kit.box(6.2, 3.3, 0.06, kit.glow('#2a4c8f', 1.3), cx, 2.9, screenZ + 0.14, { cast: false });
    kit.box(6.9, 0.07, 0.1, mats.gold, cx, 4.9, screenZ + 0.02, { cast: false });
    kit.box(6.9, 0.07, 0.1, mats.gold, cx, 0.9, screenZ + 0.02, { cast: false });
    for (let i = 0; i < 3; i++) {
      kit.box(1.5, 1.3, 0.04, mats.gold, cx - 2 + i * 2, 3.0, screenZ + 0.16, { cast: false });
      kit.box(1.34, 1.14, 0.04, cream, cx - 2 + i * 2, 3.0, screenZ + 0.18, { cast: false });
    }
  }
  // Bandeau néon « VENTE » au-dessus de l'écran.
  kit.sign(['VENTE AUX ENCHÈRES'], 'LOTS UNIQUES · 3 ENCHÉRISSEURS IA · 100 % ROYAL CHIPS', 5.4, 0.9, [cx, 5.75, screenZ + 0.3], 0, {
    color: '#ffd88a',
    subColor: '#ffb347',
    emissive: 1.0,
    frame: true,
    background: '#120b08',
  });

  // ------------------------------------------------------------ Pupitres des 3 enchérisseurs IA
  const bidderZ = -14.2;
  for (let i = 0; i < 3; i++) {
    const px = cx + (i - 1) * 3.3; // 86.7, 90, 93.3
    const pupitre = glb(kit, 'p35_pupitre', px, 0, bidderZ, Math.PI, 0.95);
    if (pupitre) {
      tagLowDetail(kit, pupitre);
    } else {
      kit.box(0.9, 0.14, 0.8, velvet, px, 0.66, bidderZ + 0.1);
      kit.box(0.92, 0.86, 0.16, velvetDark, px, 1.08, bidderZ + 0.46);
      kit.box(0.95, 0.07, 0.6, wood, px, 0.98, bidderZ - 0.36);
      kit.box(0.5, 0.34, 0.05, kit.glow('#2a4c8f', 1.2), px, 1.16, bidderZ - 0.58, { cast: false });
      kit.cylinder(0.035, 0.045, 0.86, mats.gold, px + 0.64, 0.43, bidderZ + 0.05, { seg: 10, cast: false });
      kit.box(0.28, 0.04, 0.28, cream, px + 0.66, 0.98, bidderZ + 0.05, { cast: false }).rotation.y = Math.PI / 4;
    }
    kit.obstacleAt(px, bidderZ, 0.65, 0.6);
  }

  // ------------------------------------------------------------ Vitrines des lots (côté est et ouest)
  const vitrines: Array<[number, number, number]> = [
    [b.minX + 1.05, -18.0, Math.PI / 2],
    [b.maxX - 1.05, -18.0, -Math.PI / 2],
  ];
  for (const [vx, vz, ry] of vitrines) {
    const v = glb(kit, 'p35_vitrine', vx, 0, vz, ry, 0.82);
    if (v) {
      tagLowDetail(kit, v);
    } else {
      kit.box(1.0, 0.95, 1.0, mats.blackMarble, vx, 0.475, vz);
      kit.box(1.06, 0.06, 1.06, mats.gold, vx, 0.98, vz, { cast: false });
      kit.box(0.9, 0.1, 0.9, velvet, vx, 1.06, vz, { cast: false });
      kit.sphere(0.16, mats.goldBright, vx, 1.3, vz, { seg: 14, cast: false });
    }
    kit.obstacleAt(vx, vz, 0.72, 0.72);
  }

  // ------------------------------------------------------------ Tapis de l'allée centrale et cordons
  kit.box(3.2, 0.025, 17.2, velvet, cx, 0.03, -12.6, { cast: false });
  kit.box(0.1, 0.035, 17.2, mats.gold, cx - 1.6, 0.032, -12.6, { cast: false });
  kit.box(0.1, 0.035, 17.2, mats.gold, cx + 1.6, 0.032, -12.6, { cast: false });
  kit.box(3.2, 0.035, 0.1, mats.gold, cx, 0.032, -4.0, { cast: false });
  kit.box(3.2, 0.035, 0.1, mats.gold, cx, 0.032, -21.2, { cast: false });
  // Tapis de l'estrade (devant les marches) et sous les pupitres.
  kit.box(7.6, 0.02, 6.2, velvetDark, cx, 0.028, -15.6, { cast: false });
  kit.box(7.7, 0.03, 0.09, mats.gold, cx, 0.03, -18.72, { cast: false });
  kit.box(7.7, 0.03, 0.09, mats.gold, cx, 0.03, -12.48, { cast: false });

  const ropes: Array<[number, number]> = [];
  for (let i = 0; i < 3; i++) {
    const rz = -19.6 + i * 6.2; // -19.6, -13.4, -7.2
    for (const sx of [-1, 1]) {
      const px = cx + sx * 2.15;
      const g = kit.group(px, 0, rz);
      kit.cylinder(0.05, 0.07, 0.06, mats.gold, 0, 0.03, 0, { parent: g, seg: 12, cast: false });
      kit.cylinder(0.025, 0.03, 0.92, mats.gold, 0, 0.49, 0, { parent: g, seg: 10, cast: false });
      kit.sphere(0.07, goldSoft, 0, 0.97, 0, { parent: g, seg: 12, cast: false });
      ropes.push([px, rz]);
    }
    if (i < 2) {
      for (const sx of [-1, 1]) {
        const rope = kit.cylinder(0.022, 0.022, 6.2, velvet, cx + sx * 2.15, 0.86, rz + 3.1, { seg: 8, cast: false });
        rope.rotation.x = Math.PI / 2;
        tagLowDetail(kit, rope);
      }
    }
  }
  for (const [px, pz] of ropes) {
    const fake = kit.group(px, 0, pz);
    tagLowDetail(kit, fake);
  }

  // ------------------------------------------------------------ Projecteurs et rails du plafond
  for (const z of [-10.5, -18.5]) {
    kit.box(7.4, 0.07, 0.12, mats.darkMetal, cx, H - 0.55, z, { cast: false });
    for (let i = 0; i < 4; i++) {
      const lamp = kit.sphere(0.1, kit.glow('#ffe6a8', 2.1), cx - 2.4 + i * 1.6, H - 0.72, z, { seg: 10, cast: false });
      tagLowDetail(kit, lamp);
    }
  }

  // Lustre doré au centre de la salle.
  kit.cylinder(0.035, 0.035, 1.5, mats.darkMetal, cx, H - 0.75, -11.4, { seg: 8, cast: false });
  kit.torus(1.25, 0.05, mats.gold, cx, H - 1.62, -11.4, { rotX: Math.PI / 2, seg: 32, cast: false });
  kit.torus(0.8, 0.04, mats.gold, cx, H - 1.32, -11.4, { rotX: Math.PI / 2, seg: 28, cast: false });
  kit.sphere(0.24, mats.warmGlow, cx, H - 1.82, -11.4, { seg: 16, cast: false });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    kit.sphere(0.1, kit.glow('#ffe6a8', 2.0), cx + Math.cos(a) * 1.25, H - 1.52, -11.4 + Math.sin(a) * 1.25, { seg: 10, cast: false });
  }

  // Enseigne de la salle au-dessus de l'entrée (mur sud, face à l'intérieur).
  kit.sign(['LES ENCHÈRES', 'VENTE AUX ENCHÈRES'], 'ESTAMPES · MARTEAU · LOTS UNIQUES', 5.4, 0.95, [cx, 5.2, b.maxZ - 0.28], Math.PI, {
    color: '#ffd88a',
    subColor: '#ffb347',
    emissive: 0.95,
    frame: true,
    background: '#0b060c',
  });
}

/** Machine à sous « Cascades » (5 rouleaux, 10 lignes, tours gratuits) dans la salle des machines. */
export function addCascadeCabinet(kit: SceneKit, x: number, z: number, rotY = 0): void {
  const mats = kit.mats;
  const g = kit.group(x, 0, z, rotY);
  const body = kit.mat({ color: 0x121a2b, metalness: 0.45, roughness: 0.32 });
  const bodyDark = kit.mat({ color: 0x0a0f1a, metalness: 0.3, roughness: 0.5 });
  const gold = mats.gold;
  const neon = kit.glow('#5ad8ff', 2.0);

  // Socle, caisson et fronton.
  kit.box(1.16, 0.1, 0.78, gold, 0, 0.05, 0, { parent: g });
  kit.box(1.08, 1.2, 0.7, body, 0, 0.7, 0, { parent: g });
  kit.box(0.96, 0.42, 0.26, body, 0, 1.98, 0.14, { parent: g });
  kit.box(1.12, 0.07, 0.74, gold, 0, 1.49, 0, { parent: g, cast: false });
  kit.box(1.12, 0.07, 0.74, gold, 0, 0.2, 0, { parent: g, cast: false });
  kit.box(1.0, 0.56, 0.06, bodyDark, 0, 1.24, 0.35, { parent: g, cast: false });

  // 5 rouleaux × 3 rangées de symboles lumineux.
  const symColors = ['#ff4d6d', '#3d8bff', '#2fbf71', '#f6c453', '#a45cff', '#5ad8ff'];
  for (let r = 0; r < 5; r++) {
    const rx = -0.4 + r * 0.2;
    kit.box(0.16, 0.72, 0.05, bodyDark, rx, 1.24, 0.37, { parent: g, cast: false });
    for (let row = 0; row < 3; row++) {
      kit.box(0.115, 0.14, 0.03, kit.glow(symColors[(r * 2 + row) % symColors.length]!, 1.5), rx, 1.0 + row * 0.22, 0.41, { parent: g, cast: false });
    }
  }
  // Bandeau néon horizontal, logo et néons latéraux.
  kit.box(0.88, 0.05, 0.05, neon, 0, 1.62, 0.39, { parent: g, cast: false });
  kit.cylinder(0.13, 0.13, 0.06, kit.glow('#ffd166', 1.7), 0, 1.98, 0.29, { parent: g, cast: false }).rotation.x = Math.PI / 2;
  for (const sx of [-1, 1]) {
    kit.box(0.04, 1.3, 0.04, neon, sx * 0.55, 0.95, 0.36, { parent: g, cast: false });
  }
  // Boutons et monnayeur.
  kit.cylinder(0.05, 0.05, 0.04, kit.glow('#ffd166', 1.6), 0.3, 1.72, 0.38, { parent: g, cast: false }).rotation.x = Math.PI / 2;
  kit.cylinder(0.05, 0.05, 0.04, kit.glow('#2fbf71', 1.6), 0.12, 1.72, 0.38, { parent: g, cast: false }).rotation.x = Math.PI / 2;
  kit.cylinder(0.035, 0.035, 0.05, kit.glow('#ff4d6d', 1.6), -0.06, 1.72, 0.38, { parent: g, cast: false }).rotation.x = Math.PI / 2;
  kit.box(0.3, 0.26, 0.08, bodyDark, -0.32, 0.55, 0.38, { parent: g, cast: false });
  kit.box(0.22, 0.05, 0.03, neon, -0.32, 0.58, 0.43, { parent: g, cast: false });

  // Enseigne 3D « CASCADES » au-dessus du fronton, face au joueur.
  const tx = x + Math.sin(rotY) * 0.3;
  const tz = z + Math.cos(rotY) * 0.3;
  kit.sign(['CASCADES'], '5 ROULEAUX · 10 LIGNES · TOURS GRATUITS', 1.5, 0.48, [tx, 2.42, tz], rotY, {
    color: '#9fe6ff',
    subColor: '#ffd166',
    emissive: 1.15,
    frame: true,
    background: '#07101c',
  });
  kit.obstacleAt(x, z, 0.68, 0.55);
}
