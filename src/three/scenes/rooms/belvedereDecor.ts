import * as THREE from 'three';
import type { RoomDef } from '../../../data/rooms';
import { instantiateModel } from '../../assets/ModelLibrary';
import type { SceneKit } from './kit';

/**
 * Phase 26 — Le Belvédère (15e salle) : la salle haute limite tout en haut du
 * casino, vitrée sur la ville de nuit. Quatre tables neuves (deux blackjacks
 * haute limite, une roulette européenne, un baccara) sont placées par les
 * données ; ce décor ajoute la moquette et le tapis Blender (belvedere_carpet /
 * belvedere_rug, avec repli procédural), la baie vitrée et la ville illuminée,
 * et le grand luminaire suspendu. Aucune lumière supplémentaire : 2 lumières
 * de salle, comme partout.
 */
const H = 6.5;

function addFallbackCarpet(kit: SceneKit, x: number, z: number): void {
  const mat = kit.track(new THREE.MeshStandardMaterial({ color: 0x1c335c, roughness: 0.96 }));
  const gold = kit.mats.gold;
  kit.box(8.4, 0.024, 12.0, mat, x, 0.012, z, { cast: false });
  for (const sx of [-1, 1]) kit.box(0.14, 0.03, 11.5, gold, x + sx * 3.9, 0.017, z, { cast: false });
  for (const sz of [-1, 1]) kit.box(7.9, 0.03, 0.14, gold, x, 0.017, z + sz * 5.7, { cast: false });
}

function addFallbackRug(kit: SceneKit, x: number, z: number): void {
  const mat = kit.track(new THREE.MeshStandardMaterial({ color: 0x2d4f80, roughness: 0.94 }));
  kit.box(3.4, 0.03, 4.2, mat, x, 0.015, z, { cast: false });
  kit.box(1.3, 0.036, 1.3, kit.mats.goldBright, x, 0.022, z, { cast: false });
}

/** Grande baie vitrée nord + silhouette de la ville de nuit. */
function addNightWindow(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const glassZ = b.minZ + 0.22;
  const glass = kit.track(new THREE.MeshStandardMaterial({
    color: 0x08142e, emissive: 0x0d2448, emissiveIntensity: 0.75, roughness: 0.25, metalness: 0.45,
  }));
  // Baie vitrée : un seul grand panneau sombre, reflets bleus.
  kit.box(14.6, 4.9, 0.08, glass, cx, 3.25, glassZ, { cast: false });
  // Montants et traverses dorés (même matériau, fusionnés au build).
  const gold = kit.mats.gold;
  for (const mx of [-4.4, 0, 4.4]) kit.box(0.12, 5.0, 0.14, gold, cx + mx, 3.25, glassZ + 0.09, { cast: false });
  for (const my of [0.85, 3.25, 5.65]) kit.box(14.7, 0.12, 0.14, gold, cx, my, glassZ + 0.09, { cast: false });
  // Ville : immeubles sombres et fenêtres chaudes, juste derrière le verre.
  const dark = kit.track(new THREE.MeshStandardMaterial({ color: 0x050b18, roughness: 0.9 }));
  const warm = kit.mats.warmGlow;
  // Fenêtres éteintes : même matériau chaud que les fenêtres allumées (un draw call de moins).
  const cool = warm;
  const towers: Array<[number, number, number]> = [
    [-5.6, 2.2, 3.4], [-3.8, 1.5, 5.2], [-1.9, 2.6, 4.1], [0.2, 1.7, 6.1],
    [2.1, 2.4, 4.6], [4.0, 1.4, 5.4], [5.8, 2.0, 3.6],
  ];
  for (let i = 0; i < towers.length; i++) {
    const [dx, w, h] = towers[i]!;
    kit.box(w, h, 0.12, dark, cx + dx, 0.4 + h / 2, glassZ - 0.35, { cast: false });
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 2; c++) {
        const lit = (i + r + c) % 3 !== 0;
        kit.box(0.16, 0.2, 0.04, lit ? warm : cool, cx + dx - w * 0.22 + c * w * 0.4, 0.9 + r * 0.95 + (h - 3) * 0.25, glassZ - 0.27, { cast: false });
      }
    }
  }
  // Lune froide en haut de la baie.
  kit.sphere(0.24, kit.glow('#dfe9ff', 1.1), cx + 4.9, 5.2, glassZ - 0.2, { seg: 14, cast: false });
}

/** Grand luminaire suspendu au-dessus de l'allée centrale. */
function addHangingFixture(kit: SceneKit, x: number, z: number): void {
  const mats = kit.mats;
  kit.cylinder(0.035, 0.035, 1.7, mats.gold, x, H - 0.85, z, { seg: 8, cast: false });
  kit.torus(1.85, 0.06, mats.gold, x, H - 1.85, z, { rotX: Math.PI / 2, seg: 40, cast: false });
  kit.torus(1.05, 0.045, mats.gold, x, H - 2.2, z, { rotX: Math.PI / 2, seg: 32, cast: false });
  for (const sx of [-1.85, 1.85]) kit.box(0.05, 0.05, 0.05, mats.goldBright, x + sx, H - 1.85, z, { cast: false });
  kit.cylinder(0.02, 0.02, 3.6, mats.gold, x, H - 1.85, z, { seg: 6, cast: false }).rotation.z = Math.PI / 2;
  for (let i = 0; i < 5; i++) {
    const a = (Math.PI * 2 * i) / 5;
    kit.sphere(0.2, mats.warmGlow, x + Math.cos(a) * 1.45, H - 2.12, z + Math.sin(a) * 1.45, { seg: 12, cast: false });
  }
  kit.sphere(0.28, mats.warmGlow, x, H - 2.35, z, { seg: 16, cast: false });
}

/** Construit le décor du Belvédère. */
export function buildBelvedereDecor(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2; // 76
  const cz = (b.minZ + b.maxZ) / 2; // -15

  // Moquette et tapis : GLB Blender (tools/blender/p26.py) avec repli procédural.
  const carpet = instantiateModel('belvedere_carpet', false);
  if (carpet) {
    carpet.position.set(cx, 0.03, cz - 0.4);
    carpet.traverse((o) => { o.userData.static = true; });
    kit.add(carpet);
  } else {
    addFallbackCarpet(kit, cx, cz - 0.4);
  }
  const rug = instantiateModel('belvedere_rug', false);
  if (rug) {
    rug.position.set(cx, 0.04, b.minZ + 5.2);
    rug.traverse((o) => { o.userData.static = true; });
    kit.add(rug);
  } else {
    addFallbackRug(kit, cx, b.minZ + 5.2);
  }

  addNightWindow(kit, room);
  addHangingFixture(kit, cx, -17.7);

  // Deux colonnes fines en marbre bleu de part et d'autre de l'allée.
  const marble = kit.mat({ color: 0x1d2c4a, roughness: 0.32, metalness: 0.22 });
  const gold = kit.mats.gold;
  for (const sx of [-1, 1]) {
    for (const z of [-10.5, -24.4]) {
      kit.cylinder(0.28, 0.34, 4.4, marble, cx + sx * 3.5, 2.2, z, { seg: 16 });
      kit.box(0.8, 0.16, 0.8, gold, cx + sx * 3.5, 4.46, z, { cast: false });
      kit.box(0.86, 0.2, 0.86, gold, cx + sx * 3.5, 0.1, z, { cast: false });
      kit.obstacleAt(cx + sx * 3.5, z, 0.42, 0.42);
    }
  }
}
