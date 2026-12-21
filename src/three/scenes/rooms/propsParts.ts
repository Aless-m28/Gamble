import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createCardTexture } from '../../materials/roomTextures';
import { shop39CardBack } from '../../../games/phase39/shop39Store';
import { instantiateModel, instantiateVariant, tintCharacter } from '../../assets/ModelLibrary';
import type { SceneKit } from './kit';

/** Roue de roulette animée (retournée aux salles pour l'animation). */
export interface RouletteSpin {
  rotor: THREE.Object3D;
  ball: THREE.Object3D;
  speed: number;
  tableId?: string;
  group?: THREE.Group;
  wheel?: THREE.Group;
  radius?: number;
}

const CHIP_COLORS = ['#c8102e', '#1d4ed8', '#0f8a3c', '#111114', '#d4a53a'];

/** Petite pile de jetons. */
export function addChipStack(kit: SceneKit, parent: THREE.Object3D, x: number, y: number, z: number, colorIndex = 0, count = 5): void {
  const chipKeys = ['chips_red', 'chips_blue', 'chips_green', 'chips_black', 'chips_gold'] as const;
  const glbChips = instantiateModel(chipKeys[colorIndex % chipKeys.length]!, false);
  if (glbChips) {
    glbChips.position.set(x, y, z);
    glbChips.rotation.y = colorIndex * 0.7 + x * 3.1 + z * 1.7;
    parent.add(glbChips);
    return;
  }
  const color = CHIP_COLORS[colorIndex % CHIP_COLORS.length];
  const mat = kit.mat({ color, roughness: 0.5, metalness: 0.1 });
  for (let i = 0; i < count; i++) {
    kit.cylinder(0.055, 0.055, 0.022, mat, x, y + 0.011 + i * 0.024, z, { seg: 12, parent, cast: false });
  }
}

/** Carte à jouer posée à plat. */
export function addCard(
  kit: SceneKit,
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  face: 'back' | 'ace' | 'king' = 'back',
): void {
  const tex = kit.track(createCardTexture(face, face === 'back' ? shop39CardBack() ?? undefined : undefined));
  const mat = kit.mat({ map: tex, roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(kit.geo(new THREE.PlaneGeometry(0.12, 0.17)), mat);
  mesh.name = 'static-card';
  mesh.userData.dynamic = true;
  mesh.rotation.set(-Math.PI / 2, 0, rotY);
  mesh.position.set(x, y, z);
  parent.add(mesh);
}

/** Chaise simple (assise, dossier, piètement). */
export function addChair(
  kit: SceneKit,
  parent: THREE.Object3D,
  x: number,
  z: number,
  rotY: number,
  opts: { seat?: THREE.Material; frame?: THREE.Material; tall?: boolean } = {},
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  parent.add(g);
  const seatMat = opts.seat ?? kit.mats.leather;
  const frameMat = opts.frame ?? kit.mats.gold;
  const rounded = kit.geo(new RoundedBoxGeometry(0.46, 0.07, 0.46, 2, 0.02));
  const seat = new THREE.Mesh(rounded, seatMat);
  seat.position.y = 0.48;
  seat.castShadow = true;
  g.add(seat);
  const backH = opts.tall ? 0.75 : 0.5;
  const back = new THREE.Mesh(kit.geo(new RoundedBoxGeometry(0.46, backH, 0.06, 2, 0.02)), seatMat);
  back.position.set(0, 0.48 + backH / 2 + 0.03, -0.2);
  back.castShadow = true;
  g.add(back);
  // Piètement doré : un pied central et un socle.
  kit.cylinder(0.045, 0.05, 0.44, frameMat, 0, 0.22, 0, { seg: 10, parent: g });
  kit.cylinder(0.2, 0.22, 0.035, frameMat, 0, 0.02, 0, { seg: 14, parent: g });
  return g;
}

/** Tabouret de bar. */
export function addStool(kit: SceneKit, parent: THREE.Object3D, x: number, z: number, seatMat?: THREE.Material): void {
  const glbStool = instantiateVariant('bar_stool', `${Math.round(x * 10)},${Math.round(z * 10)}`);
  if (glbStool) {
    glbStool.position.set(x, 0, z);
    glbStool.rotation.y = (x * 1.7 + z * 0.9) % 6.28;
    parent.add(glbStool);
    return;
  }
  const mat = seatMat ?? kit.mat({ color: 0x8a1220, roughness: 0.55, metalness: 0.05 });
  kit.cylinder(0.21, 0.21, 0.09, mat, x, 0.8, z, { seg: 16, parent });
  kit.cylinder(0.04, 0.04, 0.74, kit.mats.gold, x, 0.39, z, { seg: 16, parent });
  kit.cylinder(0.22, 0.24, 0.035, kit.mats.gold, x, 0.02, z, { seg: 16, parent });
  kit.torus(0.16, 0.016, kit.mats.gold, x, 0.32, z, { parent, rotX: Math.PI / 2, seg: 16 });
}

/** PNJ assis à une table de poker (silhouette stylisée : torse, tête, bras posés, accessoire). */
export function addSeatedNpc(
  kit: SceneKit,
  parent: THREE.Object3D,
  x: number,
  z: number,
  rotY: number,
  palette: { vest: string; skin: string; hair: string; hat?: 'cap' | 'fedora' | 'none' },
): void {
  // Personnage Blender assis (modeles patron.glb / croupier.glb, parties animables).
  const glbNpc = instantiateModel('patron', false);
  if (glbNpc) {
    tintCharacter(glbNpc, { Suit: palette.vest, Vest: palette.vest, Hair: palette.hair, Skin: palette.skin, Tie: palette.hair });
    glbNpc.position.set(x, -0.36, z);
    glbNpc.rotation.y = rotY;
    for (const name of ['LegL', 'LegR']) {
      const leg = glbNpc.getObjectByName(name);
      if (leg) leg.rotation.x = -1.3;
    }
    for (const name of ['ArmL', 'ArmR']) {
      const arm = glbNpc.getObjectByName(name);
      if (arm) arm.rotation.x = -0.95;
    }
    // Pose assise fixe : fusionnable avec le décor de la table.
    parent.add(glbNpc);
    return;
  }
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  parent.add(g);
  const vest = kit.mat({ color: palette.vest, roughness: 0.55, metalness: 0.05 });
  const skin = kit.mat({ color: palette.skin, roughness: 0.7, metalness: 0 });
  const hair = kit.mat({ color: palette.hair, roughness: 0.8, metalness: 0 });
  // Torse et épaules.
  kit.cylinder(0.15, 0.19, 0.5, vest, 0, 0.86, 0, { seg: 14, parent: g });
  kit.cylinder(0.2, 0.17, 0.12, vest, 0, 1.08, 0, { seg: 14, parent: g });
  // Bras posés vers le tapis.
  for (const sx of [-1, 1]) {
    const arm = kit.cylinder(0.045, 0.05, 0.42, vest, sx * 0.21, 0.92, 0.17, { seg: 10, parent: g });
    arm.rotation.x = 1.05;
    arm.rotation.z = sx * -0.22;
    kit.sphere(0.05, skin, sx * 0.24, 0.84, 0.36, { seg: 10, parent: g });
  }
  // Tête, cou et cheveux.
  kit.cylinder(0.05, 0.055, 0.09, skin, 0, 1.17, 0, { seg: 10, parent: g });
  kit.sphere(0.14, skin, 0, 1.32, 0, { seg: 16, parent: g });
  if (palette.hat === 'fedora') {
    kit.cylinder(0.2, 0.2, 0.025, hair, 0, 1.42, 0, { seg: 16, parent: g });
    kit.cylinder(0.11, 0.13, 0.12, hair, 0, 1.48, 0, { seg: 14, parent: g });
  } else if (palette.hat === 'cap') {
    kit.cylinder(0.145, 0.15, 0.08, hair, 0, 1.43, 0, { seg: 16, parent: g });
    kit.box(0.18, 0.025, 0.13, hair, 0, 1.4, 0.13, { parent: g, cast: false });
  } else {
    kit.sphere(0.145, hair, 0, 1.36, -0.02, { seg: 14, parent: g });
  }
}

export const POKER_NPC_PALETTES: Array<{ vest: string; skin: string; hair: string; hat?: 'cap' | 'fedora' | 'none' }> = [
  { vest: '#6d1020', skin: '#e6b98f', hair: '#2b1a12', hat: 'fedora' },
  { vest: '#123f7a', skin: '#c98e62', hair: '#111114', hat: 'none' },
  { vest: '#1f3d2b', skin: '#f0c9a4', hair: '#7a4a1c', hat: 'cap' },
  { vest: '#3a2350', skin: '#d9a077', hair: '#1a1a1f', hat: 'none' },
];
