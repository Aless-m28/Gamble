import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { RoomDef } from '../../../data/rooms';
import { playableKind, tablePromptLabel, type TableDef } from '../../../data/tables';
import {
  createBaccaratMatTexture,
  createCardTexture,
  createCrapsMatTexture,
  createDiceFaceTexture,
  createFeltTexture,
  createRouletteMatTexture,
  createRouletteWheelTexture,
} from '../../materials/roomTextures';
import { createPlanter } from '../../models/Furniture';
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
  const tex = kit.track(createCardTexture(face));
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
  const mat = seatMat ?? kit.mat({ color: 0x8a1220, roughness: 0.55, metalness: 0.05 });
  kit.cylinder(0.21, 0.21, 0.09, mat, x, 0.8, z, { seg: 16, parent });
  kit.cylinder(0.04, 0.04, 0.74, kit.mats.gold, x, 0.39, z, { seg: 10, parent });
  kit.cylinder(0.22, 0.24, 0.035, kit.mats.gold, x, 0.02, z, { seg: 16, parent });
  kit.torus(0.16, 0.016, kit.mats.gold, x, 0.32, z, { parent, rotX: Math.PI / 2, seg: 16 });
}

/** PNJ assis à une table de poker (silhouette stylisée : torse, tête, bras posés, accessoire). */
function addSeatedNpc(
  kit: SceneKit,
  parent: THREE.Object3D,
  x: number,
  z: number,
  rotY: number,
  palette: { vest: string; skin: string; hair: string; hat?: 'cap' | 'fedora' | 'none' },
): void {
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

const POKER_NPC_PALETTES: Array<{ vest: string; skin: string; hair: string; hat?: 'cap' | 'fedora' | 'none' }> = [
  { vest: '#6d1020', skin: '#e6b98f', hair: '#2b1a12', hat: 'fedora' },
  { vest: '#123f7a', skin: '#c98e62', hair: '#111114', hat: 'none' },
  { vest: '#1f3d2b', skin: '#f0c9a4', hair: '#7a4a1c', hat: 'cap' },
  { vest: '#3a2350', skin: '#d9a077', hair: '#1a1a1f', hat: 'none' },
];

/** Table de blackjack, de poker ou de baccarat : pied, feutre, bordure, cartes, jetons et chaises. */
export function addFeltsTable(
  kit: SceneKit,
  x: number,
  z: number,
  rotY: number,
  kind: 'blackjack' | 'poker' | 'baccarat',
  tableId?: string,
): void {
  const g = kit.group(x, 0, z, rotY);
  if (tableId) g.userData.tableId = tableId;
  const isPoker = kind === 'poker';
  const isBaccarat = kind === 'baccarat';
  const radius = isPoker ? 1.5 : isBaccarat ? 1.45 : 1.3;
  const feltColor = kind === 'blackjack' ? '#0b5c38' : kind === 'poker' ? '#123f7a' : '#6d1020';
  const feltTex = kit.track(createFeltTexture(feltColor));
  feltTex.repeat.set(2, 2);
  const feltMat = kit.mat({ map: feltTex, roughness: 0.95, metalness: 0 });

  // Pied et colonne.
  kit.cylinder(0.62, 0.7, 0.1, kit.mats.wood, 0, 0.05, 0, { seg: 22, parent: g });
  kit.cylinder(0.2, 0.26, 0.66, kit.mats.darkMetal, 0, 0.42, 0, { seg: 18, parent: g });
  kit.cylinder(0.5, 0.3, 0.12, kit.mats.gold, 0, 0.78, 0, { seg: 22, parent: g });
  // Plateau de feutre + bordure rembourrée.
  kit.cylinder(radius, radius, 0.1, feltMat, 0, 0.87, 0, { seg: 36, parent: g });
  kit.torus(radius - 0.02, 0.085, kit.mats.wood, 0, 0.9, 0, { parent: g, rotX: Math.PI / 2, seg: 40 });
  kit.torus(radius + 0.035, 0.022, kit.mats.gold, 0, 0.855, 0, { parent: g, rotX: Math.PI / 2, seg: 40 });

  const topY = 0.925;

  if (isBaccarat) {
    const matTex = kit.track(createBaccaratMatTexture());
    const layout = kit.mat({ map: matTex, roughness: 0.92, metalness: 0 });
    const disc = new THREE.Mesh(kit.geo(new THREE.CircleGeometry(radius - 0.16, 32)), layout);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = topY + 0.002;
    g.add(disc);
    // Sabot à cartes et jetons.
    kit.box(0.3, 0.12, 0.18, kit.mats.lacquer, 0.9, topY + 0.06, -0.55, { parent: g });
    addCard(kit, g, 0.55, topY + 0.01, 0.5, 0.3, 'ace');
    addCard(kit, g, -0.55, topY + 0.01, 0.5, -0.25, 'king');
    addChipStack(kit, g, -0.8, topY, -0.4, 4, 6);
    addChipStack(kit, g, 0.78, topY, -0.5, 0, 4);
  } else if (isPoker) {
    // Logo central, cartes communes et jetons.
    const logo = new THREE.Mesh(kit.geo(new THREE.RingGeometry(0.36, 0.42, 32)), kit.glow('#ffd45e', 0.5));
    logo.rotation.x = -Math.PI / 2;
    logo.position.y = topY + 0.003;
    g.add(logo);
    const faces: Array<'back' | 'ace' | 'king'> = ['ace', 'king', 'back', 'ace', 'king'];
    faces.forEach((face, i) => addCard(kit, g, -0.36 + i * 0.18, topY + 0.006 + i * 0.001, 0, 0, face));
    addChipStack(kit, g, 0.7, topY, 0.3, 2, 5);
    addChipStack(kit, g, -0.75, topY, -0.25, 1, 4);
    addChipStack(kit, g, 0.62, topY, -0.45, 0, 3);
    // Quatre PNJ assis autour de la table (les adversaires du joueur).
    const npcChairs = [0, 1, 2, 3];
    npcChairs.forEach((ci, k) => {
      const a = -Math.PI * 0.72 + (ci / 6) * Math.PI * 1.44;
      const cx = Math.cos(a) * (radius + 0.62);
      const cz = Math.sin(a) * (radius + 0.62) + 0.1;
      const pal = POKER_NPC_PALETTES[k % POKER_NPC_PALETTES.length]!;
      addSeatedNpc(kit, g, cx, cz, Math.atan2(-cx, -cz), pal);
    });
  } else {
    // Blackjack : arc de mise, cartes du croupier et des joueurs, sabot.
    const arc = new THREE.Mesh(kit.geo(new THREE.RingGeometry(0.72, 0.78, 30, 1, Math.PI * 0.12, Math.PI * 0.76)), kit.glow('#f5d47a', 0.35));
    arc.rotation.x = -Math.PI / 2;
    arc.position.y = topY + 0.003;
    g.add(arc);
    kit.box(0.28, 0.13, 0.2, kit.mats.lacquer, 0.72, topY + 0.065, -0.35, { parent: g });
    addCard(kit, g, 0.76, topY + 0.02, -0.3, 0.2, 'ace');
    addCard(kit, g, -0.78, topY + 0.02, -0.3, -0.2, 'king');
    addCard(kit, g, 0.42, topY + 0.008, 0.62, 0.35, 'king');
    addCard(kit, g, 0.54, topY + 0.012, 0.64, 0.15, 'ace');
    addCard(kit, g, -0.44, topY + 0.008, 0.62, -0.3, 'ace');
    addChipStack(kit, g, 0.06, topY, 0.5, 0, 4);
    addChipStack(kit, g, -0.18, topY, 0.4, 3, 3);
    addChipStack(kit, g, 0.9, topY, 0.25, 1, 5);
  }

  // Chaises autour de la table.
  const chairs = isPoker ? 7 : isBaccarat ? 5 : 5;
  for (let i = 0; i < chairs; i++) {
    const a = -Math.PI * 0.72 + (i / (chairs - 1)) * Math.PI * 1.44;
    const cx = Math.cos(a) * (radius + 0.62);
    const cz = Math.sin(a) * (radius + 0.62) + 0.1;
    const chair = addChair(kit, g, cx, cz, Math.atan2(-cx, -cz), { tall: isBaccarat });
    chair.scale.setScalar(1);
  }

  kit.obstacleAt(x, z, radius + 0.16, radius + 0.16);
  // Les chaises du côté sud (vers le joueur) sont incluses dans l'obstacle global de la table.
  kit.obstacleAt(x, z + radius + 0.45, radius * 0.75, 0.35);
}

/** Table de roulette européenne avec roue et tapis 3D. */
export function addRouletteTable(kit: SceneKit, x: number, z: number, rotY: number, big = false, tableId?: string): RouletteSpin {
  const g = kit.group(x, 0, z, rotY);
  if (tableId) g.userData.tableId = tableId;
  const w = big ? 4.0 : 3.5;
  const d = big ? 2.5 : 2.2;
  // Piètement et caisse.
  kit.box(w * 0.86, 0.72, d * 0.66, kit.mats.wood, 0, 0.36, 0, { parent: g });
  kit.box(w * 0.9, 0.08, d * 0.7, kit.mats.gold, 0, 0.74, 0, { parent: g });
  // Tapis incliné vers le joueur : plateau feutre + texture de mise.
  const matTex = kit.track(createRouletteMatTexture());
  const feltMat = kit.mat({ map: matTex, roughness: 0.92, metalness: 0 });
  const top = new THREE.Mesh(kit.geo(new THREE.BoxGeometry(w, 0.1, d)), kit.mats.wood);
  top.position.set(0, 0.84, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);
  const felt = new THREE.Mesh(kit.geo(new THREE.PlaneGeometry(w * 0.92, d * 0.86)), feltMat);
  felt.rotation.x = -Math.PI / 2;
  felt.position.set(-0.12, 0.896, 0);
  felt.receiveShadow = true;
  g.add(felt);
  // Bordure rembourrée dorée.
  for (const sz of [-1, 1]) {
    kit.box(w + 0.06, 0.1, 0.12, kit.mats.leather, 0, 0.93, sz * (d / 2 - 0.02), { parent: g });
  }
  for (const sx of [-1, 1]) {
    kit.box(0.12, 0.1, d, kit.mats.leather, sx * (w / 2 - 0.02), 0.93, 0, { parent: g });
  }
  // Roue : cuvette en bois, rotor numéroté, tourelle dorée et bille.
  const wheel = new THREE.Group();
  wheel.position.set(w / 2 - 0.72, 0.92, 0);
  g.add(wheel);
  const R = big ? 0.68 : 0.56;
  kit.cylinder(R * 1.06, R * 0.9, 0.16, kit.mats.wood, 0, 0.08, 0, { seg: 32, parent: wheel });
  kit.torus(R * 1.04, 0.045, kit.mats.gold, 0, 0.17, 0, { parent: wheel, rotX: Math.PI / 2, seg: 36 });
  const rotorTex = kit.track(createRouletteWheelTexture());
  const rotorMat = kit.mat({ map: rotorTex, roughness: 0.4, metalness: 0.15 });
  const rotor = new THREE.Group();
  rotor.userData.dynamic = true;
  rotor.position.y = 0.19;
  wheel.add(rotor);
  const rotorDisc = new THREE.Mesh(kit.geo(new THREE.CircleGeometry(R * 0.94, 36)), rotorMat);
  rotorDisc.rotation.x = -Math.PI / 2;
  rotor.add(rotorDisc);
  // Tourelle fixe au centre de la roue.
  kit.cylinder(0.08, 0.12, 0.24, kit.mats.gold, 0, 0.33, 0, { seg: 18, parent: wheel });
  kit.sphere(0.09, kit.mats.goldBright, 0, 0.48, 0, { seg: 16, parent: wheel });
  // Bille en orbite.
  const ball = new THREE.Mesh(kit.geo(new THREE.SphereGeometry(0.035, 12, 10)), kit.glow('#fff8e8', 0.4));
  ball.userData.dynamic = true;
  ball.position.set(R * 0.72, 0.22, 0);
  wheel.add(ball);
  // Jetons posés sur le tapis.
  addChipStack(kit, g, -0.9, 0.896, 0.55, 0, 4);
  addChipStack(kit, g, -0.6, 0.896, -0.6, 1, 3);
  addChipStack(kit, g, -1.25, 0.896, 0.2, 4, 5);
  // Deux chaises côté joueur.
  addChair(kit, g, -0.5, d / 2 + 0.35, Math.PI);
  addChair(kit, g, 0.7, d / 2 + 0.35, Math.PI);
  kit.obstacleAt(x, z, w / 2 + 0.08, d / 2 + 0.08);
  kit.obstacleAt(x, z + (rotY === 0 ? 1 : 1) * (d / 2 + 0.38), w * 0.34, 0.32);
  return { rotor, ball, speed: big ? 1.4 : 1.0, tableId, group: g, wheel, radius: R };
}

/** Table de craps : longue table en feutre, dés géants et rail en bois. */
export function addCrapsTable(kit: SceneKit, x: number, z: number, rotY: number, tableId?: string): void {
  const g = kit.group(x, 0, z, rotY);
  if (tableId) g.userData.tableId = tableId;
  const w = 4.4;
  const d = 2.0;
  kit.box(w * 0.82, 0.72, d * 0.6, kit.mats.wood, 0, 0.36, 0, { parent: g });
  kit.box(w * 0.9, 0.08, d * 0.72, kit.mats.gold, 0, 0.74, 0, { parent: g });
  const top = new THREE.Mesh(kit.geo(new THREE.BoxGeometry(w, 0.14, d)), kit.mats.wood);
  top.position.set(0, 0.83, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);
  const matTex = kit.track(createCrapsMatTexture());
  const feltMat = kit.mat({ map: matTex, roughness: 0.93, metalness: 0 });
  const felt = new THREE.Mesh(kit.geo(new THREE.PlaneGeometry(w * 0.9, d * 0.78)), feltMat);
  felt.rotation.x = -Math.PI / 2;
  felt.position.set(0, 0.904, 0);
  felt.receiveShadow = true;
  g.add(felt);
  // Rail rembourré en bois.
  for (const sz of [-1, 1]) {
    kit.box(w + 0.1, 0.16, 0.18, kit.mats.wood, 0, 0.96, sz * (d / 2 - 0.02), { parent: g });
    kit.box(w + 0.1, 0.03, 0.05, kit.mats.gold, 0, 1.045, sz * (d / 2 - 0.02), { parent: g, cast: false });
  }
  for (const sx of [-1, 1]) {
    kit.box(0.18, 0.16, d, kit.mats.wood, sx * (w / 2 - 0.02), 0.96, 0, { parent: g });
    kit.box(0.05, 0.03, d, kit.mats.darkMetal, sx * (w / 2 - 0.02), 1.045, 0, { parent: g, cast: false });
  }
  // Deux gros dés ivoire à points.
  const diceFaces = [3, 4, 1, 6, 2, 5].map((pips) => {
    const tex = kit.track(createDiceFaceTexture(pips));
    return kit.mat({ map: tex, roughness: 0.35, metalness: 0, envMapIntensity: 0.9 });
  });
  const dieGeo = kit.geo(new RoundedBoxGeometry(0.3, 0.3, 0.3, 3, 0.04));
  const die1 = new THREE.Mesh(dieGeo, diceFaces);
  die1.name = 'static-die';
  die1.userData.dynamic = true;
  die1.position.set(0.55, 1.06, 0.18);
  die1.rotation.set(0.3, 0.6, 0.15);
  die1.castShadow = true;
  g.add(die1);
  const die2 = new THREE.Mesh(dieGeo, diceFaces);
  die2.name = 'static-die';
  die2.userData.dynamic = true;
  die2.position.set(0.95, 1.06, -0.2);
  die2.rotation.set(-0.2, 1.1, 0.35);
  die2.castShadow = true;
  g.add(die2);
  // Bâton du croupier et jetons.
  kit.cylinder(0.025, 0.025, 0.9, kit.mats.gold, -0.7, 0.97, 0.45, { seg: 8, parent: g });
  addChipStack(kit, g, -1.5, 0.906, 0.45, 0, 5);
  addChipStack(kit, g, -1.15, 0.906, -0.5, 1, 3);
  addChipStack(kit, g, 1.55, 0.906, 0.4, 2, 4);
  // Chaises côté joueur.
  addChair(kit, g, -0.9, d / 2 + 0.35, Math.PI);
  addChair(kit, g, 0.2, d / 2 + 0.35, Math.PI);
  addChair(kit, g, 1.3, d / 2 + 0.35, Math.PI);
  kit.obstacleAt(x, z, w / 2 + 0.1, d / 2 + 0.1);
  kit.obstacleAt(x, z + d / 2 + 0.38, w * 0.42, 0.32);
}

/** Fontaine octogonale avec jet d'eau animé. */
export function addFountain(kit: SceneKit, x: number, z: number): { water: THREE.Object3D; jet: THREE.Object3D } {
  const g = kit.group(x, 0, z);
  kit.cylinder(2.25, 2.4, 0.62, kit.mats.whiteMarble, 0, 0.31, 0, { seg: 8, parent: g });
  kit.torus(2.3, 0.09, kit.mats.gold, 0, 0.62, 0, { parent: g, rotX: Math.PI / 2, seg: 8 });
  const waterMat = kit.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1d6fa8,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.78,
      emissive: 0x1b4f7a,
      emissiveIntensity: 0.35,
      clearcoat: 1,
    }),
  );
  const water = kit.cylinder(2.05, 2.05, 0.04, waterMat, 0, 0.58, 0, { seg: 8, parent: g, cast: false });
  // Vasque centrale à deux étages.
  kit.cylinder(0.28, 0.42, 0.9, kit.mats.whiteMarble, 0, 1.05, 0, { seg: 16, parent: g });
  kit.cylinder(0.95, 0.5, 0.22, kit.mats.whiteMarble, 0, 1.55, 0, { seg: 20, parent: g });
  kit.cylinder(0.85, 0.85, 0.03, waterMat, 0, 1.67, 0, { seg: 20, parent: g, cast: false });
  kit.cylinder(0.16, 0.22, 0.5, kit.mats.gold, 0, 1.95, 0, { seg: 14, parent: g });
  kit.cylinder(0.5, 0.28, 0.14, kit.mats.whiteMarble, 0, 2.26, 0, { seg: 18, parent: g });
  kit.sphere(0.16, kit.mats.goldBright, 0, 2.46, 0, { seg: 16, parent: g });
  // Jet d'eau émissif.
  const jetMat = kit.track(
    new THREE.MeshStandardMaterial({
      color: 0xcdeeff,
      emissive: 0x7fd0ff,
      emissiveIntensity: 1.1,
      transparent: true,
      opacity: 0.55,
      roughness: 0.2,
    }),
  );
  const jet = kit.cylinder(0.02, 0.16, 1.15, jetMat, 0, 3.0, 0, { seg: 12, parent: g, cast: false });
  water.userData.dynamic = true;
  jet.userData.dynamic = true;
  kit.obstacleAt(x, z, 2.45, 2.45);
  return { water, jet };
}

/** Statue dorée sur socle (décor). */
export function addStatue(kit: SceneKit, x: number, z: number, rotY = 0, accent = '#d4a53a'): void {
  const g = kit.group(x, 0, z, rotY);
  kit.box(0.9, 0.75, 0.9, kit.mats.blackMarble, 0, 0.375, 0, { parent: g });
  kit.box(1.0, 0.07, 1.0, kit.mats.gold, 0, 0.78, 0, { parent: g });
  const statueMat = kit.mat({ color: accent, metalness: 0.95, roughness: 0.22, envMapIntensity: 1.4 });
  // Silhouette stylisée : robe, torse, tête, bras levés, couronne.
  kit.cylinder(0.16, 0.34, 0.9, statueMat, 0, 1.27, 0, { seg: 14, parent: g });
  kit.cylinder(0.2, 0.15, 0.5, statueMat, 0, 1.95, 0, { seg: 14, parent: g });
  kit.sphere(0.14, statueMat, 0, 2.32, 0, { seg: 14, parent: g });
  for (const sx of [-1, 1]) {
    const arm = kit.cylinder(0.055, 0.05, 0.62, statueMat, sx * 0.27, 2.12, 0.05, { seg: 10, parent: g });
    arm.rotation.z = sx * 0.9;
    arm.rotation.x = -0.5;
  }
  for (let i = -1; i <= 1; i++) {
    const spike = kit.cylinder(0.005, 0.04, 0.18, kit.mats.goldBright, i * 0.09, 2.5, 0, { seg: 8, parent: g });
    spike.castShadow = false;
  }
  kit.obstacleAt(x, z, 0.55, 0.55);
}

/** Jardinière (réutilise le modèle du hall) + collision. */
export function addPlanter(kit: SceneKit, x: number, z: number, seed = 1): void {
  const p = createPlanter(kit.mats, seed);
  p.group.position.set(x, 0, z);
  kit.add(p.group);
  kit.extras.push(...p.disposables);
  kit.obstacleAt(x, z, 0.55, 0.55);
}

/** Vitrine en verre avec trophée doré. */
export function addVitrine(kit: SceneKit, x: number, z: number, rotY = 0): void {
  const g = kit.group(x, 0, z, rotY);
  kit.box(1.6, 0.9, 0.8, kit.mats.blackMarble, 0, 0.45, 0, { parent: g });
  kit.box(1.66, 0.06, 0.86, kit.mats.gold, 0, 0.93, 0, { parent: g });
  const glassMat = kit.track(kit.mats.glass.clone());
  kit.box(1.46, 1.15, 0.64, glassMat, 0, 1.55, 0, { parent: g, cast: false });
  kit.box(1.6, 0.08, 0.78, kit.mats.gold, 0, 2.16, 0, { parent: g });
  kit.box(1.4, 0.04, 0.6, kit.glow('#ffe9b0', 1.1), 0, 2.105, 0, { parent: g, cast: false });
  // Trophée : coupe, tige, socle et anses.
  kit.cylinder(0.09, 0.26, 0.4, kit.mats.goldBright, 0, 1.6, 0, { seg: 18, parent: g });
  kit.cylinder(0.035, 0.05, 0.22, kit.mats.gold, 0, 1.32, 0, { seg: 10, parent: g });
  kit.box(0.34, 0.08, 0.34, kit.mats.blackMarble, 0, 1.17, 0, { parent: g });
  for (const sx of [-1, 1]) {
    kit.torus(0.1, 0.022, kit.mats.gold, sx * 0.27, 1.64, 0, { parent: g, seg: 16 });
  }
  kit.obstacleAt(x, z, 0.85, 0.46);
}

/** Banc de velours avec dossier et pieds dorés. */
export function addBench(kit: SceneKit, x: number, z: number, rotY: number, length = 2.6, seatMat?: THREE.Material): void {
  const g = kit.group(x, 0, z, rotY);
  const mat = seatMat ?? kit.mats.velvet;
  kit.box(length, 0.16, 0.6, mat, 0, 0.48, 0, { parent: g });
  kit.box(length, 0.62, 0.14, mat, 0, 0.86, -0.26, { parent: g });
  for (const sx of [-1, 1]) {
    kit.box(0.1, 0.44, 0.54, kit.mats.gold, sx * (length / 2 - 0.2), 0.22, 0, { parent: g });
  }
}

/** Suspension conique au-dessus d'une table (abat-jour + ampoule). */
export function addPendant(kit: SceneKit, x: number, z: number, y: number, accentMat: THREE.Material, radius = 0.42): void {
  kit.cylinder(0.012, 0.012, 6.5 - y, kit.mats.darkMetal, x, (6.5 - y) / 2 + y, z, { seg: 6, cast: false });
  kit.cylinder(0.12, radius, 0.34, accentMat, x, y, z, { seg: 20, cast: false });
  kit.sphere(0.1, kit.mats.warmGlow, x, y - 0.14, z, { seg: 12, cast: false });
}

/** Grande horloge / panneau lumineux mural décoratif (écran d'info). */
export function addInfoScreen(
  kit: SceneKit,
  title: string,
  lines: string[],
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
  accent: string,
): THREE.MeshStandardMaterial {
  return kit.board(title, lines, w, h, [x, y, z], rotY, { accent });
}

/** Palier et marches d'une petite scène. */
export function addStage(
  kit: SceneKit,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  height = 0.5,
  accent = '#a45cff',
): void {
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const w = maxX - minX;
  const d = maxZ - minZ;
  kit.box(w, height, d, kit.mats.blackMarble, cx, height / 2, cz);
  kit.box(w + 0.1, 0.06, d + 0.1, kit.mat({ color: accent, metalness: 0.5, roughness: 0.3, emissive: new THREE.Color(accent), emissiveIntensity: 0.35 }), cx, height + 0.03, cz, { cast: false });
  // Marches centrales.
  for (let i = 0; i < 3; i++) {
    const sh = height - (i + 1) * (height / 3.4);
    kit.box(3.0, sh <= 0 ? 0.06 : sh, 0.34, kit.mats.blackMarble, cx, sh / 2, maxZ + 0.17 + i * 0.32);
    kit.box(3.0, 0.04, 0.04, kit.mats.gold, cx, sh + 0.02, maxZ + i * 0.32, { cast: false });
  }
  kit.obstacle(minX, maxX, minZ, maxZ + 0.95);
}


/** Stands et bornes des jeux Phase 4c (primitives légères, matériaux existants). */
function addArcadeKiosk(kit: SceneKit, x: number, z: number, rotY: number, kind: string): void {
  const g = kit.group(x, 0, z, rotY);
  const gold = kit.mats.gold;
  const dark = kit.mats.darkMetal;
  const wood = kit.mats.wood;
  const screen = (color: string, w: number, h: number, y: number, zz = -0.22) => {
    kit.box(w + 0.12, h + 0.12, 0.1, gold, 0, y, zz, { parent: g, cast: false });
    kit.box(w, h, 0.12, kit.glow(color, 0.85), 0, y, zz + 0.02, { parent: g, cast: false });
  };
  switch (kind) {
    case 'wheel': {
      kit.box(2.0, 0.24, 0.8, wood, 0, 0.12, 0, { parent: g });
      kit.box(0.3, 1.0, 0.3, dark, 0, 0.72, 0, { parent: g });
      const rim = new THREE.Mesh(kit.geo(new THREE.TorusGeometry(0.92, 0.1, 10, 32)), gold);
      rim.position.set(0, 2.0, 0);
      g.add(rim);
      const col = ['#d42a2a', '#1c1c22', '#e0b23a', '#2f7fe0'];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const wedge = kit.box(0.3, 0.72, 0.06, kit.mat({ color: col[i % 4] }), Math.sin(a) * 0.44, 2.0 + Math.cos(a) * 0.44, 0.02, { parent: g, cast: false });
        wedge.rotation.z = -a;
      }
      kit.sphere(0.16, gold, 0, 2.0, 0.12, { parent: g, seg: 12 });
      const needle = kit.box(0.08, 0.3, 0.08, gold, 0, 3.02, 0.1, { parent: g, cast: false });
      needle.rotation.z = Math.PI;
      kit.obstacleAt(x, z, 1.0, 0.45);
      break;
    }
    case 'highcard': {
      kit.cylinder(0.95, 0.95, 0.1, kit.mat({ color: 0x123f7a, roughness: 0.9 }), 0, 0.86, 0, { parent: g, seg: 28 });
      kit.cylinder(0.3, 0.36, 0.82, wood, 0, 0.41, 0, { parent: g, seg: 14 });
      kit.torus(0.97, 0.06, gold, 0, 0.9, 0, { parent: g, rotX: Math.PI / 2, seg: 28 });
      for (const sx of [-0.34, 0.34]) {
        const c = kit.box(0.52, 0.03, 0.74, kit.mat({ color: 0xf4f1e8, roughness: 0.5 }), sx, 0.93, 0.12, { parent: g, cast: false });
        c.rotation.y = sx * 0.5;
      }
      kit.box(0.2, 1.65, 0.14, dark, 0, 0.82, -0.92, { parent: g });
      kit.box(0.9, 0.5, 0.1, kit.glow('#3d8bff', 0.7), 0, 1.9, -0.88, { parent: g, cast: false });
      kit.obstacleAt(x, z, 1.15, 1.0);
      break;
    }
    case 'sicbo': {
      kit.box(2.4, 0.72, 1.2, wood, 0, 0.36, 0, { parent: g });
      kit.box(2.5, 0.1, 1.3, gold, 0, 0.76, 0, { parent: g, cast: false });
      kit.box(2.2, 0.06, 1.05, kit.mat({ color: 0x0e4d3a, roughness: 0.95 }), 0, 0.82, 0, { parent: g, cast: false });
      for (let i = 0; i < 3; i++) {
        const d = kit.box(0.34, 0.34, 0.34, kit.mat({ color: 0xf2ead6, roughness: 0.3 }), -0.42 + i * 0.42, 0.99, 0.12, { parent: g });
        d.rotation.set(0.3 * i, 0.5 + i, 0.2);
      }
      kit.obstacleAt(x, z, 1.3, 0.7);
      break;
    }
    case 'keno': {
      kit.box(1.3, 1.0, 0.5, wood, 0, 0.5, 0, { parent: g });
      kit.box(1.5, 1.7, 0.16, dark, 0, 1.75, -0.05, { parent: g });
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 5; c++) {
          kit.box(0.2, 0.2, 0.05, kit.glow((r * 5 + c) % 3 === 0 ? '#ffd166' : '#3ddc97', 0.85), -0.48 + c * 0.24, 1.25 + r * 0.32, 0.05, { parent: g, cast: false });
        }
      }
      kit.box(1.7, 0.2, 0.3, gold, 0, 2.7, -0.05, { parent: g, cast: false });
      kit.obstacleAt(x, z, 0.85, 0.42);
      break;
    }
    case 'lottery': {
      kit.box(1.5, 1.3, 0.6, wood, 0, 0.65, 0, { parent: g });
      kit.box(1.7, 2.2, 0.18, dark, 0, 2.1, -0.1, { parent: g });
      screen('#ffb703', 1.1, 0.5, 2.65, -0.02);
      for (let i = 0; i < 5; i++) {
        const b = kit.sphere(0.17, kit.glow(i % 2 ? '#ff6b6b' : '#ffd166', 0.6), -0.48 + i * 0.24, 1.75 + (i % 2 ? 0.1 : -0.05), 0.12, { parent: g, seg: 10 });
        b.castShadow = false;
      }
      kit.obstacleAt(x, z, 1.0, 0.5);
      break;
    }
    case 'challenge': {
      kit.box(1.1, 0.3, 0.7, wood, 0, 0.15, 0, { parent: g });
      kit.box(0.22, 2.0, 0.22, dark, 0, 1.2, 0, { parent: g });
      kit.box(1.5, 0.95, 0.14, dark, 0, 2.25, 0, { parent: g });
      screen('#ffd166', 1.3, 0.75, 2.25, 0.08);
      kit.box(1.7, 0.14, 0.25, gold, 0, 2.84, 0.02, { parent: g, cast: false });
      kit.obstacleAt(x, z, 0.7, 0.5);
      break;
    }
    case 'barstop': {
      kit.box(1.15, 1.9, 0.65, dark, 0, 0.95, 0, { parent: g });
      kit.box(1.25, 0.22, 0.7, kit.glow('#ff6b9d', 0.8), 0, 1.98, 0, { parent: g, cast: false });
      screen('#ff3d6e', 1.0, 0.55, 1.45, -0.36);
      kit.box(0.8, 0.1, 0.1, kit.glow('#ffd166', 1.1), 0, 1.62, 0.32, { parent: g, cast: false });
      const marker = kit.sphere(0.1, kit.glow('#ffffff', 1.4), 0, 1.72, 0.34, { parent: g, seg: 8 });
      marker.castShadow = false;
      kit.obstacleAt(x, z, 0.72, 0.5);
      break;
    }
    case 'target': {
      kit.box(1.4, 0.35, 0.8, wood, 0, 0.18, 0, { parent: g });
      kit.box(0.2, 1.6, 0.2, dark, 0, 1.15, 0, { parent: g });
      const t1 = new THREE.Mesh(kit.geo(new THREE.CylinderGeometry(0.66, 0.66, 0.08, 28)), kit.mat({ color: 0xf4f1e8, roughness: 0.6 }));
      t1.rotation.x = Math.PI / 2;
      t1.position.set(0, 2.0, -0.1);
      g.add(t1);
      const t2 = new THREE.Mesh(kit.geo(new THREE.CylinderGeometry(0.44, 0.44, 0.1, 28)), kit.glow('#ff3d6e', 0.5));
      t2.rotation.x = Math.PI / 2;
      t2.position.set(0, 2.0, -0.06);
      t2.castShadow = false;
      g.add(t2);
      const t3 = new THREE.Mesh(kit.geo(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 24)), kit.glow('#ffd166', 0.9));
      t3.rotation.x = Math.PI / 2;
      t3.position.set(0, 2.0, -0.02);
      t3.castShadow = false;
      g.add(t3);
      const dart = kit.cylinder(0.025, 0.025, 0.5, gold, 0.2, 2.0, 0.28, { parent: g, seg: 8 });
      dart.rotation.x = Math.PI / 2;
      dart.rotation.z = 0.2;
      kit.obstacleAt(x, z, 0.85, 0.5);
      break;
    }
  }
}

/** Ajoute une table/objet défini dans les données (`src/data/tables.ts`), avec son invite. */
export function placeTable(kit: SceneKit, table: TableDef, room: RoomDef): void {
  const [x, z] = table.position;
  let anchorY = 1.1;
  const anchorX = x;
  let anchorZ = z;
  switch (table.kind) {
    case 'blackjack':
      addFeltsTable(kit, x, z, table.rotationY, 'blackjack', table.id);
      anchorY = 1.0;
      break;
    case 'poker':
      addFeltsTable(kit, x, z, table.rotationY, 'poker', table.id);
      anchorY = 1.0;
      break;
    case 'baccarat':
      addFeltsTable(kit, x, z, table.rotationY, 'baccarat', table.id);
      anchorY = 1.0;
      break;
    case 'roulette':
      kit.roulettes.push(addRouletteTable(kit, x, z, table.rotationY, table.id === 'rl-3', table.id));
      anchorY = 1.05;
      break;
    case 'craps':
      addCrapsTable(kit, x, z, table.rotationY, table.id);
      anchorY = 1.05;
      break;
    case 'bar':
      // Le comptoir est construit par la salle du bar ; l'ancre pointe le comptoir.
      anchorY = 1.25;
      break;
    case 'fountain':
      kit.fountains.push(addFountain(kit, x, z));
      anchorY = 1.7;
      break;
    case 'vitrine':
      addVitrine(kit, x, z, table.rotationY);
      anchorY = 1.4;
      break;
    case 'wheel':
    case 'highcard':
    case 'sicbo':
    case 'keno':
    case 'lottery':
    case 'challenge':
    case 'barstop':
    case 'target':
      addArcadeKiosk(kit, x, z, table.rotationY, table.kind);
      anchorY = 1.25;
      break;
    case 'lounge':
      // Le coin salon est construit par la salle sociale.
      anchorY = 0.9;
      break;
    case 'stage':
      anchorY = 1.9;
      anchorZ = z + 2.1;
      break;
    case 'reception':
      anchorY = 1.2;
      anchorZ = z - 0.55;
      break;
  }
  const game = playableKind(table);
  if (game) {
    kit.interactable(
      {
        id: `table-${table.id}`,
        label: tablePromptLabel(table),
        game,
        gameId: table.id,
      },
      anchorX,
      anchorY,
      anchorZ,
    );
  } else {
    kit.interactable(
      {
        id: `table-${table.id}`,
        label: tablePromptLabel(table),
        table: { title: table.name, rules: table.rules, roomName: room.name, kind: table.kind },
      },
      anchorX,
      anchorY,
      anchorZ,
    );
  }
}
