import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Phase 37 — personnages en corps segmentés (croupiers et bots).
 *
 * Chaque personnage est un squelette de pivots articulés :
 *   root ─┬─ torse (bassin → épaules) ─┬─ tête (cou → visage, cheveux, yeux…)
 *         │                             ├─ épaule G → coude G → main G
 *         │                             └─ épaule D → coude D → main D
 *         ├─ hanche G → genou G (jambe + chaussure)
 *         └─ hanche D → genou D
 *
 * Les sous-parties rigides d'un même segment (veste, gilet, chemise, nœud
 * papillon, boutons, visage, doigts…) sont fusionnées en UN maillage à couleurs
 * par sommet : un segment = un draw call (12 au total en version détaillée,
 * 8 assis, 6 en qualité faible). Les géométries sont mises en cache et
 * partagées entre personnages identiques.
 */

export type SegmentedRole = 'dealer' | 'walker' | 'bot-sit';

export interface SegmentedPalette {
  skin: number;
  hair: number;
  eyes: number;
  suit: number;
  vest: number;
  shirt: number;
  tie: number;
}

/** Palettes variées (peaux, cheveux, yeux, tenues) pour des visages et des costumes différents. */
export const SEGMENTED_PALETTES: readonly SegmentedPalette[] = [
  { skin: 0xf0c9a4, hair: 0x2a1a12, eyes: 0x4a6fa5, suit: 0x1c2333, vest: 0xb3141f, shirt: 0xf4f1ea, tie: 0xe0b84a },
  { skin: 0xc99268, hair: 0x120d0a, eyes: 0x3b2a1a, suit: 0x3a1d2c, vest: 0xd4a53a, shirt: 0xf4f1ea, tie: 0x7a1f2b },
  { skin: 0x8d5a3b, hair: 0x0e0c0c, eyes: 0x2e1b10, suit: 0x103b2e, vest: 0x1f6b52, shirt: 0xe8dcc0, tie: 0x0f4a38 },
  { skin: 0xe7b891, hair: 0x5a3a1c, eyes: 0x3d7a4f, suit: 0x2b2440, vest: 0x8a6cff, shirt: 0xf4f1ea, tie: 0x8a6cff },
  { skin: 0xf3d3b3, hair: 0xb8863f, eyes: 0x4a6fa5, suit: 0x4a2a12, vest: 0xffb347, shirt: 0xf4f1ea, tie: 0x20160e },
  { skin: 0xc99268, hair: 0x9a9a9a, eyes: 0x3b2a1a, suit: 0x1a3d55, vest: 0x9fe0ff, shirt: 0xf4f1ea, tie: 0x123246 },
  { skin: 0x6f452b, hair: 0x1a1210, eyes: 0x2e1b10, suit: 0x26262e, vest: 0xe8e2d2, shirt: 0xffffff, tie: 0xb3141f },
  { skin: 0xf0c9a4, hair: 0xc0392b, eyes: 0x3d7a4f, suit: 0x2e1a12, vest: 0xb3141f, shirt: 0xf4f1ea, tie: 0xd4a53a },
];

/** Tenue de croupier : smoking noir, gilet bordeaux, nœud papillon doré. */
const DEALER_OVERRIDE: Partial<SegmentedPalette> = { suit: 0x16161c, vest: 0x7a0f1e, shirt: 0xf4f1ea, tie: 0xe0b84a };

export interface SegmentedParts {
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  foreL: THREE.Group | null;
  foreR: THREE.Group | null;
  handL: THREE.Group | null;
  handR: THREE.Group | null;
  legL: THREE.Group | null;
  legR: THREE.Group | null;
  shinL: THREE.Group | null;
  shinR: THREE.Group | null;
}

export interface SegmentedCharacter {
  group: THREE.Group;
  parts: SegmentedParts;
  role: SegmentedRole;
  low: boolean;
  /** Nombre de segments (maillages) du personnage. */
  segments: number;
}

type Vec3 = [number, number, number];

interface Piece {
  geo: THREE.BufferGeometry;
  color: number;
  pos?: Vec3;
  rot?: Vec3;
  scale?: Vec3;
}

/** Hauteur de hanche (m) du personnage debout (1,74 m au total). */
export const SEGMENTED_HIP_Y = 0.855;

function shade(color: number, k: number): number {
  const c = new THREE.Color(color);
  c.multiplyScalar(k);
  return c.getHex();
}

function mix(a: number, b: number, t: number): number {
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  ca.lerp(cb, t);
  return ca.getHex();
}

const cyl = (rt: number, rb: number, h: number, seg = 14, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
const sph = (r: number, w = 18, h = 12, thetaLen = Math.PI) => new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, 0, thetaLen);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cap = (r: number, len: number, seg = 10) => new THREE.CapsuleGeometry(r, len, 4, seg);

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** Fusionne des pièces colorées en un seul BufferGeometry (attributs position, normal, color). */
function bake(pieces: Piece[]): THREE.BufferGeometry {
  const prepared: THREE.BufferGeometry[] = [];
  for (const p of pieces) {
    let g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    const pos = p.pos ?? [0, 0, 0];
    const rot = p.rot ?? [0, 0, 0];
    const sc = p.scale ?? [1, 1, 1];
    _e.set(rot[0], rot[1], rot[2]);
    _q.setFromEuler(_e);
    _m.compose(_p.set(pos[0], pos[1], pos[2]), _q, _s.set(sc[0], sc[1], sc[2]));
    g.applyMatrix4(_m);
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    }
    const count = (g.attributes.position as THREE.BufferAttribute).count;
    const col = new Float32Array(count * 3);
    const c = new THREE.Color(p.color);
    for (let i = 0; i < count; i++) {
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    prepared.push(g);
  }
  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  if (!merged) throw new Error('SegmentedCharacter : fusion impossible');
  merged.computeBoundingSphere();
  return merged;
}

// ---------------------------------------------------------------- pièces

function torsoGeometry(pal: SegmentedPalette, bowTie: boolean, pocket: number): THREE.BufferGeometry {
  const suitDark = shade(pal.suit, 0.6);
  const lapel = shade(pal.suit, 0.48);
  const gold = 0xe7c15a;
  const pieces: Piece[] = [
    // Hanches / pantalon.
    { geo: cyl(0.176, 0.168, 0.16, 14), color: suitDark, pos: [0, 0.03, 0], scale: [1, 1, 0.72] },
    // Veste cintrée.
    { geo: cyl(0.236, 0.176, 0.5, 18), color: pal.suit, pos: [0, 0.32, 0], scale: [1, 1, 0.68] },
    // Épaules arrondies.
    { geo: sph(0.135, 18, 10), color: pal.suit, pos: [0, 0.552, 0], scale: [1.86, 0.64, 1.12] },
    // Plastron de chemise.
    { geo: box(0.15, 0.36, 0.03), color: pal.shirt, pos: [0, 0.4, 0.143] },
    // Gilet (deux pans + pointes).
    { geo: box(0.085, 0.43, 0.036), color: pal.vest, pos: [-0.086, 0.345, 0.15] },
    { geo: box(0.085, 0.43, 0.036), color: pal.vest, pos: [0.086, 0.345, 0.15] },
    { geo: box(0.1, 0.1, 0.037), color: shade(pal.vest, 0.86), pos: [-0.052, 0.095, 0.15], rot: [0, 0, -0.5] },
    { geo: box(0.1, 0.1, 0.037), color: shade(pal.vest, 0.86), pos: [0.052, 0.095, 0.15], rot: [0, 0, 0.5] },
    // Revers de veste.
    { geo: box(0.04, 0.31, 0.02), color: lapel, pos: [-0.1, 0.465, 0.158], rot: [0, 0, 0.17] },
    { geo: box(0.04, 0.31, 0.02), color: lapel, pos: [0.1, 0.465, 0.158], rot: [0, 0, -0.17] },
    // Col de chemise.
    { geo: cyl(0.072, 0.084, 0.055, 14), color: pal.shirt, pos: [0, 0.588, 0.012], scale: [1, 1, 0.9] },
    // Boutons dorés.
    { geo: sph(0.013, 8, 6), color: gold, pos: [0.014, 0.27, 0.176] },
    { geo: sph(0.013, 8, 6), color: gold, pos: [0.014, 0.2, 0.176] },
    { geo: sph(0.013, 8, 6), color: gold, pos: [0.014, 0.13, 0.176] },
    // Badge doré et pochette.
    { geo: box(0.058, 0.028, 0.014), color: gold, pos: [-0.132, 0.452, 0.148] },
    { geo: box(0.04, 0.02, 0.012), color: pocket, pos: [0.14, 0.435, 0.142] },
  ];
  if (bowTie) {
    pieces.push({ geo: box(0.062, 0.052, 0.026), color: pal.tie, pos: [-0.038, 0.546, 0.162], rot: [0, 0, 0.42] });
    pieces.push({ geo: box(0.062, 0.052, 0.026), color: pal.tie, pos: [0.038, 0.546, 0.162], rot: [0, 0, -0.42] });
    pieces.push({ geo: box(0.028, 0.038, 0.032), color: shade(pal.tie, 0.78), pos: [0, 0.546, 0.168] });
  } else {
    pieces.push({ geo: box(0.042, 0.27, 0.018), color: pal.tie, pos: [0, 0.415, 0.162] });
    pieces.push({ geo: box(0.05, 0.046, 0.028), color: shade(pal.tie, 0.8), pos: [0, 0.552, 0.164] });
  }
  return bake(pieces);
}

/** Tête complète (visage, yeux, sourcils, nez, bouche, oreilles, cheveux) — pivot au cou. */
function headGeometry(pal: SegmentedPalette, hairStyle: number, facialHair: boolean): THREE.BufferGeometry {
  const skin = pal.skin;
  const skinDark = shade(pal.skin, 0.9);
  const lip = mix(pal.skin, 0xb04a4a, 0.55);
  const blush = mix(pal.skin, 0xd97373, 0.28);
  const white = 0xf8f4ec;
  const hair = pal.hair;
  const hairLight = shade(pal.hair, 1.22);
  const pieces: Piece[] = [
    { geo: cyl(0.046, 0.056, 0.12, 12), color: skinDark, pos: [0, 0.035, 0] }, // cou
    { geo: sph(0.125, 24, 18), color: skin, pos: [0, 0.176, 0], scale: [0.94, 1.07, 0.98] }, // crâne
    { geo: sph(0.088, 18, 12), color: skin, pos: [0, 0.108, 0.026], scale: [0.9, 0.74, 0.86] }, // mâchoire
    { geo: sph(0.03, 10, 8), color: skinDark, pos: [-0.118, 0.168, 0.0], scale: [0.5, 0.85, 0.85] }, // oreilles
    { geo: sph(0.03, 10, 8), color: skinDark, pos: [0.118, 0.168, 0.0], scale: [0.5, 0.85, 0.85] },
    { geo: sph(0.024, 12, 8), color: skinDark, pos: [0, 0.155, 0.124], scale: [0.72, 1.15, 0.95] }, // nez
    // Yeux : sclère, iris, pupille, reflet.
    { geo: sph(0.027, 14, 8), color: white, pos: [-0.048, 0.19, 0.105], scale: [1, 0.85, 0.5] },
    { geo: sph(0.027, 14, 8), color: white, pos: [0.048, 0.19, 0.105], scale: [1, 0.85, 0.5] },
    { geo: sph(0.0145, 10, 8), color: pal.eyes, pos: [-0.048, 0.19, 0.12] },
    { geo: sph(0.0145, 10, 8), color: pal.eyes, pos: [0.048, 0.19, 0.12] },
    { geo: sph(0.0075, 8, 6), color: 0x14100c, pos: [-0.048, 0.19, 0.128] },
    { geo: sph(0.0075, 8, 6), color: 0x14100c, pos: [0.048, 0.19, 0.128] },
    { geo: sph(0.0035, 6, 4), color: 0xffffff, pos: [-0.043, 0.197, 0.131] },
    { geo: sph(0.0035, 6, 4), color: 0xffffff, pos: [0.053, 0.197, 0.131] },
    // Sourcils et bouche.
    { geo: box(0.056, 0.012, 0.014), color: hair, pos: [-0.05, 0.232, 0.111], rot: [0, 0, -0.14] },
    { geo: box(0.056, 0.012, 0.014), color: hair, pos: [0.05, 0.232, 0.111], rot: [0, 0, 0.14] },
    { geo: box(0.058, 0.013, 0.012), color: lip, pos: [0, 0.104, 0.113] },
    { geo: sph(0.022, 8, 6), color: blush, pos: [-0.072, 0.142, 0.092], scale: [1, 0.7, 0.4] },
    { geo: sph(0.022, 8, 6), color: blush, pos: [0.072, 0.142, 0.092], scale: [1, 0.7, 0.4] },
  ];
  if (facialHair) {
    pieces.push({ geo: box(0.074, 0.015, 0.014), color: hair, pos: [0, 0.124, 0.114] });
    pieces.push({ geo: box(0.024, 0.05, 0.014), color: hair, pos: [-0.024, 0.124, 0.114], rot: [0, 0, 0.35] });
    pieces.push({ geo: box(0.024, 0.05, 0.014), color: hair, pos: [0.024, 0.124, 0.114], rot: [0, 0, -0.35] });
  }
  // Cheveux : 4 coiffures différentes.
  pieces.push({ geo: sph(0.132, 22, 12, Math.PI * 0.52), color: hair, pos: [0, 0.19, 0.0], rot: [-0.17, 0, 0] });
  pieces.push({ geo: sph(0.112, 16, 10), color: hair, pos: [0, 0.195, -0.036], scale: [1.04, 0.86, 0.78] });
  pieces.push({ geo: box(0.02, 0.06, 0.05), color: hair, pos: [-0.112, 0.2, 0.018] });
  pieces.push({ geo: box(0.02, 0.06, 0.05), color: hair, pos: [0.112, 0.2, 0.018] });
  if (hairStyle === 1) {
    // Mèche sur le côté.
    pieces.push({ geo: sph(0.06, 14, 8), color: hairLight, pos: [0.036, 0.292, 0.052], rot: [0, 0, -0.28], scale: [1.38, 0.72, 1.0] });
  } else if (hairStyle === 2) {
    // Chignon et frange.
    pieces.push({ geo: sph(0.062, 14, 10), color: hair, pos: [0, 0.226, -0.132] });
    pieces.push({ geo: box(0.18, 0.036, 0.032), color: hairLight, pos: [0, 0.258, 0.094], rot: [0.32, 0, 0] });
  } else if (hairStyle === 3) {
    // Carré long.
    pieces.push({ geo: sph(0.09, 14, 10), color: hair, pos: [-0.106, 0.13, -0.012], scale: [0.56, 1.25, 0.82] });
    pieces.push({ geo: sph(0.09, 14, 10), color: hair, pos: [0.106, 0.13, -0.012], scale: [0.56, 1.25, 0.82] });
  }
  return bake(pieces);
}

/** Tête simplifiée (qualité faible) : mêmes volumes, segments réduits, visage lisible. */
function lowHeadGeometry(pal: SegmentedPalette, hairStyle: number, facialHair: boolean): THREE.BufferGeometry {
  const skin = pal.skin;
  const hair = pal.hair;
  const pieces: Piece[] = [
    { geo: cyl(0.046, 0.056, 0.12, 8), color: shade(skin, 0.9), pos: [0, 0.035, 0] },
    { geo: sph(0.125, 12, 8), color: skin, pos: [0, 0.176, 0], scale: [0.94, 1.07, 0.98] },
    { geo: sph(0.088, 8, 6), color: skin, pos: [0, 0.108, 0.026], scale: [0.9, 0.74, 0.86] },
    { geo: sph(0.024, 6, 4), color: shade(skin, 0.9), pos: [0, 0.155, 0.124], scale: [0.72, 1.15, 0.95] },
    { geo: sph(0.022, 6, 4), color: 0xf8f4ec, pos: [-0.048, 0.19, 0.11], scale: [1, 0.7, 0.4] },
    { geo: sph(0.022, 6, 4), color: 0xf8f4ec, pos: [0.048, 0.19, 0.11], scale: [1, 0.7, 0.4] },
    { geo: sph(0.011, 6, 4), color: pal.eyes, pos: [-0.048, 0.19, 0.121] },
    { geo: sph(0.011, 6, 4), color: pal.eyes, pos: [0.048, 0.19, 0.121] },
    { geo: box(0.056, 0.012, 0.014), color: hair, pos: [-0.05, 0.232, 0.111], rot: [0, 0, -0.14] },
    { geo: box(0.056, 0.012, 0.014), color: hair, pos: [0.05, 0.232, 0.111], rot: [0, 0, 0.14] },
    { geo: box(0.056, 0.013, 0.012), color: mix(skin, 0xb04a4a, 0.55), pos: [0, 0.104, 0.113] },
    { geo: sph(0.132, 12, 6, Math.PI * 0.52), color: hair, pos: [0, 0.19, 0], rot: [-0.17, 0, 0] },
    { geo: sph(0.112, 8, 5), color: hair, pos: [0, 0.195, -0.036], scale: [1.04, 0.86, 0.78] },
  ];
  if (hairStyle === 1) {
    pieces.push({ geo: sph(0.055, 6, 4), color: shade(hair, 1.2), pos: [0.036, 0.292, 0.052], scale: [1.38, 0.72, 1.0] });
  } else if (hairStyle === 2) {
    pieces.push({ geo: sph(0.062, 6, 4), color: hair, pos: [0, 0.226, -0.132] });
  } else if (hairStyle === 3) {
    pieces.push({ geo: box(0.045, 0.17, 0.1), color: hair, pos: [-0.108, 0.13, -0.012] });
    pieces.push({ geo: box(0.045, 0.17, 0.1), color: hair, pos: [0.108, 0.13, -0.012] });
  }
  if (facialHair) pieces.push({ geo: box(0.074, 0.015, 0.014), color: hair, pos: [0, 0.124, 0.114] });
  return bake(pieces);
}

/** Torse simplifié (qualité faible) : veste, gilet, chemise et nœud papillon en volumes réduits. */
function lowTorsoGeometry(pal: SegmentedPalette, bowTie: boolean, pocket: number): THREE.BufferGeometry {
  const suitDark = shade(pal.suit, 0.6);
  const gold = 0xe7c15a;
  const pieces: Piece[] = [
    { geo: cyl(0.176, 0.168, 0.16, 8), color: suitDark, pos: [0, 0.03, 0], scale: [1, 1, 0.72] },
    { geo: cyl(0.236, 0.176, 0.5, 10), color: pal.suit, pos: [0, 0.32, 0], scale: [1, 1, 0.68] },
    { geo: sph(0.135, 10, 6), color: pal.suit, pos: [0, 0.552, 0], scale: [1.86, 0.64, 1.12] },
    { geo: box(0.15, 0.36, 0.03), color: pal.shirt, pos: [0, 0.4, 0.143] },
    { geo: box(0.17, 0.43, 0.036), color: pal.vest, pos: [0, 0.345, 0.15] },
    { geo: box(0.04, 0.31, 0.02), color: shade(pal.suit, 0.48), pos: [-0.1, 0.465, 0.158], rot: [0, 0, 0.17] },
    { geo: box(0.04, 0.31, 0.02), color: shade(pal.suit, 0.48), pos: [0.1, 0.465, 0.158], rot: [0, 0, -0.17] },
    { geo: cyl(0.072, 0.084, 0.055, 8), color: pal.shirt, pos: [0, 0.588, 0.012], scale: [1, 1, 0.9] },
    { geo: sph(0.015, 6, 4), color: gold, pos: [0.014, 0.25, 0.176] },
    { geo: sph(0.015, 6, 4), color: gold, pos: [0.014, 0.15, 0.176] },
    { geo: box(0.058, 0.028, 0.014), color: gold, pos: [-0.132, 0.452, 0.148] },
    { geo: box(0.04, 0.02, 0.012), color: pocket, pos: [0.14, 0.435, 0.142] },
  ];
  if (bowTie) {
    pieces.push({ geo: box(0.062, 0.052, 0.026), color: pal.tie, pos: [-0.038, 0.546, 0.162], rot: [0, 0, 0.42] });
    pieces.push({ geo: box(0.062, 0.052, 0.026), color: pal.tie, pos: [0.038, 0.546, 0.162], rot: [0, 0, -0.42] });
    pieces.push({ geo: box(0.028, 0.038, 0.032), color: shade(pal.tie, 0.78), pos: [0, 0.546, 0.168] });
  } else {
    pieces.push({ geo: box(0.042, 0.27, 0.018), color: pal.tie, pos: [0, 0.415, 0.162] });
  }
  return bake(pieces);
}

/** Bras supérieur détaillé (pivot à l'épaule, vers -Y). */
function upperArmGeometry(pal: SegmentedPalette): THREE.BufferGeometry {
  return bake([
    { geo: sph(0.075, 14, 10), color: pal.suit, pos: [0, -0.005, 0], scale: [1, 0.94, 0.94] },
    { geo: cap(0.06, 0.155, 12), color: pal.suit, pos: [0, -0.14, 0] },
  ]);
}

/** Avant-bras détaillé (pivot au coude, vers -Y ; manchette de chemise et poignet). */
function foreArmGeometry(pal: SegmentedPalette): THREE.BufferGeometry {
  return bake([
    { geo: sph(0.062, 12, 8), color: pal.suit, pos: [0, -0.005, 0] },
    { geo: cap(0.053, 0.105, 12), color: pal.suit, pos: [0, -0.08, 0] },
    { geo: cyl(0.055, 0.05, 0.042, 12), color: pal.shirt, pos: [0, -0.198, 0] },
    { geo: cyl(0.04, 0.046, 0.032, 10), color: shade(pal.skin, 0.96), pos: [0, -0.228, 0] },
  ]);
}

/** Main détaillée (paume, pouce, quatre doigts) — `side` = -1 gauche, +1 droite. */
function handGeometry(pal: SegmentedPalette, side: -1 | 1): THREE.BufferGeometry {
  const skin = pal.skin;
  const pieces: Piece[] = [
    { geo: sph(0.05, 14, 10), color: skin, pos: [0, -0.052, 0], scale: [1.0, 1.16, 0.62] },
    { geo: cap(0.017, 0.038, 8), color: skin, pos: [side * -0.045, -0.052, 0.014], rot: [0.25, 0, side * 0.85] },
  ];
  for (const [i, fx] of [-0.031, -0.011, 0.011, 0.031].entries()) {
    const len = i === 1 || i === 2 ? 0.046 : 0.038;
    pieces.push({ geo: cap(0.0115, len, 7), color: i === 0 ? shade(skin, 0.96) : skin, pos: [fx, -0.104 - len * 0.28, 0.004] });
  }
  return bake(pieces);
}

/** Cuisse détaillée (pivot à la hanche, vers -Y). */
function thighGeometry(pal: SegmentedPalette): THREE.BufferGeometry {
  const trouser = shade(pal.suit, 0.6);
  return bake([
    { geo: sph(0.086, 12, 10), color: trouser, pos: [0, -0.02, 0], scale: [1, 0.82, 0.95] },
    { geo: cap(0.08, 0.235, 12), color: trouser, pos: [0, -0.215, 0] },
  ]);
}

/** Tibia + chaussure détaillés (pivot au genou, vers -Y). */
function shinGeometry(pal: SegmentedPalette): THREE.BufferGeometry {
  const trouser = shade(pal.suit, 0.6);
  const shoe = 0x111116;
  return bake([
    { geo: sph(0.075, 12, 8), color: trouser, pos: [0, -0.008, 0] },
    { geo: cap(0.068, 0.195, 12), color: trouser, pos: [0, -0.198, 0] },
    { geo: cyl(0.05, 0.056, 0.05, 10), color: 0x0c0c10, pos: [0, -0.374, 0] },
    { geo: box(0.105, 0.075, 0.25), color: shoe, pos: [0, -0.383, 0.045] },
    { geo: sph(0.052, 12, 8), color: shade(shoe, 1.5), pos: [0, -0.388, 0.158], scale: [1, 0.72, 1.0] },
    { geo: box(0.112, 0.02, 0.27), color: 0x050507, pos: [0, -0.425, 0.045] },
  ]);
}

/** Bras simplifié (qualité faible) : une seule pièce épaule → manchette → main. */
function simpleArmGeometry(pal: SegmentedPalette): THREE.BufferGeometry {
  return bake([
    { geo: sph(0.072, 8, 5), color: pal.suit, pos: [0, 0, 0] },
    { geo: cap(0.057, 0.33, 6), color: pal.suit, pos: [0, -0.26, 0] },
    { geo: cyl(0.054, 0.05, 0.04, 6), color: pal.shirt, pos: [0, -0.445, 0] },
    { geo: sph(0.055, 8, 5), color: pal.skin, pos: [0, -0.495, 0.01], scale: [1, 1.18, 0.7] },
  ]);
}

/** Jambe simplifiée (qualité faible) : une seule pièce hanche → chaussure. */
function simpleLegGeometry(pal: SegmentedPalette): THREE.BufferGeometry {
  const trouser = shade(pal.suit, 0.6);
  return bake([
    { geo: sph(0.084, 8, 5), color: trouser, pos: [0, -0.02, 0], scale: [1, 0.82, 0.95] },
    { geo: cap(0.076, 0.56, 6), color: trouser, pos: [0, -0.42, 0] },
    { geo: box(0.105, 0.08, 0.25), color: 0x111116, pos: [0, -0.815, 0.045] },
    { geo: box(0.112, 0.02, 0.27), color: 0x050507, pos: [0, -0.855, 0.045] },
  ]);
}

// ---------------------------------------------------------------- cache

const geoCache = new Map<string, Record<string, THREE.BufferGeometry>>();

function geometriesFor(role: SegmentedRole, pal: SegmentedPalette, paletteIndex: number, variant: number, low: boolean, overrideTag = ''): Record<string, THREE.BufferGeometry> {
  const hairStyle = ((variant % 4) + 4) % 4;
  const facialHair = role !== 'dealer' && variant % 5 === 4;
  const key = `${role}|${paletteIndex}|${variant % 10}|${low ? 'l' : 'd'}${overrideTag ? `|${overrideTag}` : ''}`;
  const hit = geoCache.get(key);
  if (hit) return hit;
  const bowTie = role === 'dealer' || variant % 3 === 0;
  const pocket = mix(pal.vest, 0xffffff, 0.55);
  const g: Record<string, THREE.BufferGeometry> = {
    torso: low ? lowTorsoGeometry(pal, bowTie, pocket) : torsoGeometry(pal, bowTie, pocket),
    head: low ? lowHeadGeometry(pal, hairStyle, facialHair) : headGeometry(pal, hairStyle, facialHair),
  };
  if (low) {
    g.simpleArm = simpleArmGeometry(pal);
    g.simpleLeg = simpleLegGeometry(pal);
  } else {
    g.upperArm = upperArmGeometry(pal);
    g.foreArm = foreArmGeometry(pal);
    g.handL = handGeometry(pal, -1);
    g.handR = handGeometry(pal, 1);
    g.thigh = thighGeometry(pal);
    g.shin = shinGeometry(pal);
  }
  geoCache.set(key, g);
  return g;
}

const matDetailed = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.06 });
const matLow = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.02 });

function addMesh(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, cast: boolean): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = false;
  m.frustumCulled = true;
  parent.add(m);
  return m;
}

export interface SegmentedOptions {
  /** Index de palette (0..7). */
  palette?: number;
  /** Variante (coiffure, nœud papillon/cravate, moustache). */
  variant?: number;
  /** Version simplifiée (qualité faible) : 6 segments au lieu de 12. */
  low?: boolean;
  /** Phase 39 — tenue personnalisée (avatar de la boutique) : remplace des couleurs de la palette. */
  paletteOverride?: Partial<SegmentedPalette>;
}

/**
 * Construit un personnage segmenté prêt à animer. `role: 'bot-sit'` donne un
 * buste assis (torse, tête, bras articulés, sans jambes) posé à même le sol :
 * le pivot du torse est à 0,56 m (hauteur d'assise).
 */
export function buildSegmentedCharacter(role: SegmentedRole, opts: SegmentedOptions = {}): SegmentedCharacter {
  const paletteIndex = Math.max(0, Math.min(SEGMENTED_PALETTES.length - 1, opts.palette ?? 0));
  const variant = opts.variant ?? paletteIndex;
  const low = !!opts.low;
  const basePal = SEGMENTED_PALETTES[paletteIndex]!;
  let pal: SegmentedPalette = role === 'dealer' ? { ...basePal, ...DEALER_OVERRIDE } : { ...basePal };
  if (opts.paletteOverride) pal = { ...pal, ...opts.paletteOverride };
  const overrideTag = opts.paletteOverride ? Object.entries(opts.paletteOverride).map(([k, v]) => `${k}${v}`).join('') : '';
  const geo = geometriesFor(role, pal, paletteIndex, variant, low, overrideTag);
  const mat = low ? matLow : matDetailed;
  const cast = role !== 'bot-sit';
  const sit = role === 'bot-sit';
  let segments = 0;

  const group = new THREE.Group();
  group.name = `Segmented_${role}`;

  const torsoPivot = new THREE.Group();
  torsoPivot.name = 'hips';
  torsoPivot.position.set(0, sit ? 0.56 : SEGMENTED_HIP_Y, 0);
  group.add(torsoPivot);
  addMesh(geo.torso!, mat, torsoPivot, cast);
  segments += 1;

  const headPivot = new THREE.Group();
  headPivot.name = 'neck';
  headPivot.position.set(0, 0.585, 0.012);
  torsoPivot.add(headPivot);
  addMesh(geo.head!, mat, headPivot, cast);
  segments += 1;

  const makeArm = (side: 'L' | 'R'): { shoulder: THREE.Group; elbow: THREE.Group | null; hand: THREE.Group | null } => {
    const sx = side === 'L' ? -1 : 1;
    const shoulder = new THREE.Group();
    shoulder.name = `shoulder${side}`;
    shoulder.position.set(sx * 0.245, 0.497, 0);
    torsoPivot.add(shoulder);
    if (low) {
      addMesh(geo.simpleArm!, mat, shoulder, cast);
      segments += 1;
      return { shoulder, elbow: null, hand: null };
    }
    addMesh(geo.upperArm!, mat, shoulder, cast);
    segments += 1;
    const elbow = new THREE.Group();
    elbow.name = `elbow${side}`;
    elbow.position.set(0, -0.27, 0);
    shoulder.add(elbow);
    addMesh(geo.foreArm!, mat, elbow, cast);
    segments += 1;
    const hand = new THREE.Group();
    hand.name = `hand${side}`;
    hand.position.set(0, -0.25, 0);
    elbow.add(hand);
    addMesh(side === 'L' ? geo.handL! : geo.handR!, mat, hand, cast);
    segments += 1;
    return { shoulder, elbow, hand };
  };
  const armL = makeArm('L');
  const armR = makeArm('R');

  let legL: THREE.Group | null = null;
  let legR: THREE.Group | null = null;
  let shinL: THREE.Group | null = null;
  let shinR: THREE.Group | null = null;
  if (!sit) {
    const makeLeg = (side: 'L' | 'R'): { hip: THREE.Group; knee: THREE.Group | null } => {
      const sx = side === 'L' ? -1 : 1;
      const hip = new THREE.Group();
      hip.name = `hip${side}`;
      hip.position.set(sx * 0.098, 0, 0);
      group.add(hip);
      if (low) {
        addMesh(geo.simpleLeg!, mat, hip, cast);
        segments += 1;
        return { hip, knee: null };
      }
      addMesh(geo.thigh!, mat, hip, cast);
      segments += 1;
      const knee = new THREE.Group();
      knee.name = `knee${side}`;
      knee.position.set(0, -0.43, 0);
      hip.add(knee);
      addMesh(geo.shin!, mat, knee, cast);
      segments += 1;
      return { hip, knee };
    };
    const l = makeLeg('L');
    const r = makeLeg('R');
    legL = l.hip;
    legR = r.hip;
    shinL = l.knee;
    shinR = r.knee;
  }

  return {
    group,
    role,
    low,
    segments,
    parts: {
      torso: torsoPivot,
      head: headPivot,
      armL: armL.shoulder,
      armR: armR.shoulder,
      foreL: armL.elbow,
      foreR: armR.elbow,
      handL: armL.hand,
      handR: armR.hand,
      legL,
      legR,
      shinL,
      shinR,
    },
  };
}

/** Nombre de segments attendu (pour les tests et le budget). */
export function segmentedSegmentCount(role: SegmentedRole, low: boolean): number {
  if (low) return role === 'bot-sit' ? 4 : 6;
  return role === 'bot-sit' ? 8 : 12;
}

/** Remet un personnage debout dans sa pose de repos (bras le long du corps). */
export function resetStandingPose(parts: SegmentedParts): void {
  for (const a of [parts.armL, parts.armR]) a.rotation.set(0, 0, 0);
  for (const f of [parts.foreL, parts.foreR]) if (f) f.rotation.set(0, 0, 0);
  for (const h of [parts.handL, parts.handR]) if (h) h.rotation.set(0, 0, 0);
  for (const l of [parts.legL, parts.legR]) if (l) l.rotation.set(0, 0, 0);
  for (const s of [parts.shinL, parts.shinR]) if (s) s.rotation.set(0, 0, 0);
  parts.torso.rotation.set(0, 0, 0);
  parts.head.rotation.set(0, 0, 0);
}
