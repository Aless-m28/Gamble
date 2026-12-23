import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createCardTexture } from '../../materials/roomTextures';
import { shop39CardBack } from '../../../games/phase39/shop39Store';
import { instantiateVariant } from '../../assets/ModelLibrary';
import { buildSegmentedCharacter } from '../../models/SegmentedCharacter';
import type { SceneKit } from './kit';

/** Cache par salle des matériaux de cartes : un seul matériau par type de carte
 * (dos, as, roi), donc 3 appels de dessin au total au lieu d'un par carte. */
const cardMatCache = new WeakMap<SceneKit, Map<string, THREE.MeshStandardMaterial>>();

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
  // Phase 47 (lot 12) : pile de jetons en cylindres partagés par couleur
  // (≈ 100 triangles au lieu de 1 500 pour le GLB), fusionnée par matériau dans la salle.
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
  let cache = cardMatCache.get(kit);
  if (!cache) {
    cache = new Map();
    cardMatCache.set(kit, cache);
  }
  const backKey = face === 'back' ? shop39CardBack() ?? '' : '';
  const key = `${face}|${backKey}`;
  let mat = cache.get(key);
  if (!mat) {
    const tex = kit.track(createCardTexture(face, face === 'back' ? backKey || undefined : undefined));
    mat = kit.mat({ map: tex, roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
    cache.set(key, mat);
  }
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
  _kit: SceneKit,
  parent: THREE.Object3D,
  x: number,
  z: number,
  rotY: number,
  palette: { vest: string; skin: string; hair: string; hat?: 'cap' | 'fedora' | 'none' },
  index = 0,
): void {
  void palette;
  // Phase 47 (lot 12) : personnage segmenté allégé (4 segments, 1 matériau partagé).
  // Fusionné avec les autres PNJ de table de la salle : 1 appel de dessin pour tous.
  const looks = ['burgundy', 'navy', 'black', 'shirt'] as const;
  // Étape 6 : la palette de chaise (couleurs) module aussi la taille et la corpulence du joueur.
  const h = (palette.vest.charCodeAt(1) + palette.skin.charCodeAt(1) * 3 + palette.hair.charCodeAt(1) * 7 + index * 5) % 5;
  const rig = buildSegmentedCharacter('bot-sit', {
    palette: index % 8,
    variant: index + 1,
    look: looks[index % looks.length],
    low: true,
    girth: 0.93 + h * 0.035,
    height: 0.96 + ((h * 2 + index) % 5) * 0.02,
  });
  rig.group.position.set(x, 0, z);
  rig.group.rotation.y = rotY;
  rig.group.userData.noShadow = true;
  rig.group.traverse((obj) => {
    obj.userData.noShadow = true;
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) mesh.castShadow = false;
  });
  parent.add(rig.group);
}

export const POKER_NPC_PALETTES: Array<{ vest: string; skin: string; hair: string; hat?: 'cap' | 'fedora' | 'none' }> = [
  { vest: '#6d1020', skin: '#e6b98f', hair: '#2b1a12', hat: 'fedora' },
  { vest: '#123f7a', skin: '#c98e62', hair: '#111114', hat: 'none' },
  { vest: '#1f3d2b', skin: '#f0c9a4', hair: '#7a4a1c', hat: 'cap' },
  { vest: '#3a2350', skin: '#d9a077', hair: '#1a1a1f', hat: 'none' },
];
