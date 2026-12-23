import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Phase 47 — volumes et looks des personnages segmentés : helpers communs et torse.
 * Un segment = un maillage fusionné à couleurs par sommet ; aucune texture.
 */

export type SegmentedLook = 'black' | 'navy' | 'burgundy' | 'vest' | 'dress' | 'shirt';

export interface SegmentedPalette {
  skin: number;
  hair: number;
  eyes: number;
  suit: number;
  vest: number;
  shirt: number;
  tie: number;
}

type Vec3 = [number, number, number];

interface Piece {
  geo: THREE.BufferGeometry;
  color: number;
  pos?: Vec3;
  rot?: Vec3;
  scale?: Vec3;
}

export function shade(color: number, k: number): number {
  const c = new THREE.Color(color);
  c.multiplyScalar(k);
  return c.getHex();
}

export function mix(a: number, b: number, t: number): number {
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  ca.lerp(cb, t);
  return ca.getHex();
}

/** Profil de révolution (rayon, hauteur) : silhouettes galbées de torse, bras et jambes. */
const lathe = (pts: ReadonlyArray<readonly [number, number]>, seg = 16): THREE.LatheGeometry =>
  new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

const cyl = (rt: number, rb: number, h: number, seg = 14, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
const sph = (r: number, w = 18, h = 12, thetaLen = Math.PI) => new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, 0, thetaLen);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** Fusionne des pièces colorées en un seul BufferGeometry (attributs position, normal, color). */
function bake(pieces: Piece[]): THREE.BufferGeometry {
  const prepared: THREE.BufferGeometry[] = [];
  for (const p of pieces) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    const pos = p.pos ?? [0, 0, 0];
    const rot = p.rot ?? [0, 0, 0];
    const sc = p.scale ?? [1, 1, 1];
    _e.set(rot[0], rot[1], rot[2]);
    _q.setFromEuler(_e);
    _m.compose(_p.set(pos[0], pos[1], pos[2]), _q, _s.set(sc[0], sc[1], sc[2]));
    g.applyMatrix4(_m);
    // Étape 4 : on conserve les UV des primitives pour les textures de détail PBR
    // (grain de peau, trame des tissus, cheveux) appliquées au matériau du personnage.
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    if (!g.attributes.uv) {
      const countUv = (g.attributes.position as THREE.BufferAttribute).count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(countUv * 2), 2));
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

export function torsoGeometry(pal: SegmentedPalette, look: SegmentedLook, bowTie: boolean, pocket: number): THREE.BufferGeometry {
  const suit = pal.suit;
  const suitDark = shade(pal.suit, 0.62);
  const lapel = shade(pal.suit, 0.5);
  const gold = 0xe7c15a;
  const skin = pal.skin;
  const pieces: Piece[] = [];

  if (look === 'dress') {
    // Robe : jupe évasée, corsage ajusté, épaules nues, ceinture et collier dorés.
    pieces.push({ geo: lathe([[0.001, -0.57], [0.272, -0.57], [0.256, -0.42], [0.214, -0.22], [0.178, -0.02], [0.153, 0.06], [0.001, 0.06]], 20), color: suit, pos: [0, 0, 0], scale: [1, 1, 0.82] });
    pieces.push({ geo: lathe([[0.262, -0.566], [0.276, -0.566], [0.272, -0.545], [0.258, -0.545]], 20), color: shade(suit, 1.25), pos: [0, 0, 0], scale: [1, 1, 0.82] });
    pieces.push({ geo: lathe([[0.001, 0.04], [0.151, 0.04], [0.142, 0.15], [0.155, 0.26], [0.186, 0.37], [0.19, 0.44], [0.12, 0.47], [0.001, 0.47]], 18), color: suit, pos: [0, 0, 0], scale: [1, 1, 0.7] });
    pieces.push({ geo: sph(0.17, 18, 10), color: skin, pos: [0, 0.5, 0.005], scale: [1.12, 0.42, 0.62] });
    pieces.push({ geo: sph(0.075, 12, 8), color: skin, pos: [0, 0.442, 0.083], scale: [1.15, 0.55, 0.55] });
    pieces.push({ geo: box(0.024, 0.14, 0.03), color: suit, pos: [-0.086, 0.51, 0.088], rot: [-0.22, 0, 0] });
    pieces.push({ geo: box(0.024, 0.14, 0.03), color: suit, pos: [0.086, 0.51, 0.088], rot: [-0.22, 0, 0] });
    pieces.push({ geo: new THREE.TorusGeometry(0.152, 0.011, 8, 22), color: gold, pos: [0, 0.246, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.72, 1] });
    pieces.push({ geo: new THREE.TorusGeometry(0.062, 0.006, 6, 16), color: gold, pos: [0, 0.497, 0.022], rot: [1.2, 0, 0] });
    pieces.push({ geo: sph(0.014, 8, 6), color: gold, pos: [0, 0.452, 0.121] });
    return bake(pieces);
  }

  if (look === 'shirt') {
    // Chemise : col ouvert, pan de boutons, poche poitrine et bretelles, sans veste.
    pieces.push({ geo: lathe([[0.001, -0.075], [0.152, -0.075], [0.176, -0.01], [0.17, 0.05], [0.001, 0.05]], 16), color: suitDark, pos: [0, 0, 0], scale: [1, 1, 0.74] });
    pieces.push({ geo: lathe([[0.001, 0.05], [0.16, 0.05], [0.155, 0.16], [0.168, 0.28], [0.202, 0.40], [0.214, 0.49], [0.19, 0.545], [0.085, 0.575], [0.001, 0.58]], 18), color: pal.shirt, pos: [0, 0, 0], scale: [1, 1, 0.68] });
    pieces.push({ geo: sph(0.115, 14, 8), color: pal.shirt, pos: [-0.185, 0.535, 0], scale: [0.92, 0.72, 1.0] });
    pieces.push({ geo: sph(0.115, 14, 8), color: pal.shirt, pos: [0.185, 0.535, 0], scale: [0.92, 0.72, 1.0] });
    pieces.push({ geo: box(0.03, 0.42, 0.02), color: shade(pal.shirt, 0.93), pos: [0, 0.335, 0.143] });
    for (const y of [0.5, 0.4, 0.3, 0.2, 0.12]) pieces.push({ geo: sph(0.011, 8, 6), color: shade(pal.shirt, 0.62), pos: [0, y, 0.156] });
    pieces.push({ geo: box(0.072, 0.08, 0.02), color: shade(pal.shirt, 0.97), pos: [-0.052, 0.555, 0.108], rot: [0.2, 0, 0.5] });
    pieces.push({ geo: box(0.072, 0.08, 0.02), color: shade(pal.shirt, 0.97), pos: [0.052, 0.555, 0.108], rot: [0.2, 0, -0.5] });
    pieces.push({ geo: cyl(0.062, 0.075, 0.046, 14), color: shade(pal.shirt, 0.95), pos: [0, 0.585, 0.006], scale: [1, 1, 0.9] });
    pieces.push({ geo: sph(0.036, 10, 8), color: skin, pos: [0, 0.556, 0.092], scale: [0.85, 1.0, 0.6] });
    pieces.push({ geo: box(0.075, 0.022, 0.012), color: shade(pal.shirt, 0.84), pos: [0.122, 0.42, 0.128] });
    pieces.push({ geo: box(0.028, 0.46, 0.014), color: 0x15161c, pos: [-0.088, 0.31, 0.139], rot: [0, 0, 0.02] });
    pieces.push({ geo: box(0.028, 0.46, 0.014), color: 0x15161c, pos: [0.088, 0.31, 0.139], rot: [0, 0, -0.02] });
    return bake(pieces);
  }

  if (look === 'vest') {
    // Croupier à gilet : chemise blanche, gilet ajusté, montre à gousset, nœud papillon doré.
    pieces.push({ geo: lathe([[0.001, -0.075], [0.152, -0.075], [0.176, -0.01], [0.17, 0.05], [0.001, 0.05]], 16), color: 0x17181f, pos: [0, 0, 0], scale: [1, 1, 0.74] });
    pieces.push({ geo: lathe([[0.001, 0.05], [0.16, 0.05], [0.155, 0.16], [0.168, 0.28], [0.202, 0.40], [0.214, 0.49], [0.19, 0.545], [0.085, 0.575], [0.001, 0.58]], 18), color: pal.shirt, pos: [0, 0, 0], scale: [1, 1, 0.68] });
    pieces.push({ geo: sph(0.115, 14, 8), color: pal.shirt, pos: [-0.185, 0.535, 0], scale: [0.92, 0.72, 1.0] });
    pieces.push({ geo: sph(0.115, 14, 8), color: pal.shirt, pos: [0.185, 0.535, 0], scale: [0.92, 0.72, 1.0] });
    pieces.push({ geo: box(0.105, 0.44, 0.05), color: pal.vest, pos: [-0.082, 0.345, 0.112], rot: [0, 0.16, 0] });
    pieces.push({ geo: box(0.105, 0.44, 0.05), color: pal.vest, pos: [0.082, 0.345, 0.112], rot: [0, -0.16, 0] });
    pieces.push({ geo: box(0.105, 0.15, 0.055), color: pal.vest, pos: [-0.105, 0.5, 0.088], rot: [0, 0.22, -0.08] });
    pieces.push({ geo: box(0.105, 0.15, 0.055), color: pal.vest, pos: [0.105, 0.5, 0.088], rot: [0, -0.22, 0.08] });
    pieces.push({ geo: box(0.25, 0.42, 0.05), color: shade(pal.vest, 0.84), pos: [0, 0.35, -0.102] });
    pieces.push({ geo: box(0.075, 0.075, 0.052), color: shade(pal.vest, 0.82), pos: [-0.046, 0.1, 0.118], rot: [0, 0, -0.55] });
    pieces.push({ geo: box(0.075, 0.075, 0.052), color: shade(pal.vest, 0.82), pos: [0.046, 0.1, 0.118], rot: [0, 0, 0.55] });
    pieces.push({ geo: box(0.046, 0.22, 0.022), color: shade(pal.vest, 0.7), pos: [-0.082, 0.472, 0.145], rot: [0, 0.1, 0.18] });
    pieces.push({ geo: box(0.046, 0.22, 0.022), color: shade(pal.vest, 0.7), pos: [0.082, 0.472, 0.145], rot: [0, -0.1, -0.18] });
    for (const y of [0.34, 0.27, 0.2, 0.13]) pieces.push({ geo: sph(0.013, 8, 6), color: gold, pos: [0.012, y, 0.148] });
    pieces.push({ geo: new THREE.TorusGeometry(0.042, 0.006, 6, 12, Math.PI), color: gold, pos: [0.045, 0.262, 0.15], rot: [0, 0, 0.35] });
    pieces.push({ geo: cyl(0.062, 0.075, 0.046, 14), color: pal.shirt, pos: [0, 0.585, 0.006], scale: [1, 1, 0.9] });
    pieces.push({ geo: box(0.05, 0.045, 0.018), color: pal.shirt, pos: [-0.042, 0.566, 0.1], rot: [0.15, 0, 0.45] });
    pieces.push({ geo: box(0.05, 0.045, 0.018), color: pal.shirt, pos: [0.042, 0.566, 0.1], rot: [0.15, 0, -0.45] });
    pieces.push({ geo: box(0.062, 0.052, 0.026), color: pal.tie, pos: [-0.038, 0.55, 0.115], rot: [0, 0, 0.42] });
    pieces.push({ geo: box(0.062, 0.052, 0.026), color: pal.tie, pos: [0.038, 0.55, 0.115], rot: [0, 0, -0.42] });
    pieces.push({ geo: box(0.028, 0.038, 0.032), color: shade(pal.tie, 0.78), pos: [0, 0.55, 0.118] });
    return bake(pieces);
  }

  // Costume (noir, bleu nuit, bordeaux) : veste galbée, gilet, revers, pochette.
  pieces.push({ geo: lathe([[0.001, -0.075], [0.152, -0.075], [0.176, -0.01], [0.17, 0.05], [0.001, 0.05]], 16), color: suitDark, pos: [0, 0, 0], scale: [1, 1, 0.74] });
  pieces.push({ geo: lathe([[0.001, 0.04], [0.178, 0.04], [0.168, 0.14], [0.156, 0.24], [0.179, 0.36], [0.208, 0.46], [0.212, 0.5], [0.186, 0.552], [0.09, 0.585], [0.001, 0.59]], 20), color: suit, pos: [0, 0, 0], scale: [1, 1, 0.68] });
  pieces.push({ geo: sph(0.12, 14, 8), color: suit, pos: [-0.2, 0.535, 0], scale: [0.96, 0.68, 1.0] });
  pieces.push({ geo: sph(0.12, 14, 8), color: suit, pos: [0.2, 0.535, 0], scale: [0.96, 0.68, 1.0] });
  pieces.push({ geo: box(0.13, 0.32, 0.03), color: pal.shirt, pos: [0, 0.41, 0.128] });
  pieces.push({ geo: box(0.072, 0.4, 0.03), color: pal.vest, pos: [-0.076, 0.345, 0.142] });
  pieces.push({ geo: box(0.072, 0.4, 0.03), color: pal.vest, pos: [0.076, 0.345, 0.142] });
  pieces.push({ geo: box(0.075, 0.075, 0.032), color: shade(pal.vest, 0.86), pos: [-0.042, 0.105, 0.142], rot: [0, 0, -0.55] });
  pieces.push({ geo: box(0.075, 0.075, 0.032), color: shade(pal.vest, 0.86), pos: [0.042, 0.105, 0.142], rot: [0, 0, 0.55] });
  pieces.push({ geo: box(0.046, 0.32, 0.022), color: lapel, pos: [-0.096, 0.46, 0.15], rot: [0, 0, 0.18] });
  pieces.push({ geo: box(0.046, 0.32, 0.022), color: lapel, pos: [0.096, 0.46, 0.15], rot: [0, 0, -0.18] });
  pieces.push({ geo: box(0.032, 0.3, 0.02), color: suit, pos: [-0.148, 0.468, 0.126], rot: [0, 0, 0.3] });
  pieces.push({ geo: box(0.032, 0.3, 0.02), color: suit, pos: [0.148, 0.468, 0.126], rot: [0, 0, -0.3] });
  pieces.push({ geo: cyl(0.07, 0.082, 0.052, 14), color: pal.shirt, pos: [0, 0.588, 0.012], scale: [1, 1, 0.9] });
  pieces.push({ geo: sph(0.013, 8, 6), color: gold, pos: [0.014, 0.27, 0.158] });
  pieces.push({ geo: sph(0.013, 8, 6), color: gold, pos: [0.014, 0.2, 0.158] });
  pieces.push({ geo: sph(0.013, 8, 6), color: gold, pos: [0.014, 0.13, 0.158] });
  pieces.push({ geo: box(0.058, 0.028, 0.014), color: gold, pos: [-0.146, 0.452, 0.128] });
  pieces.push({ geo: box(0.05, 0.026, 0.016), color: pocket, pos: [0.145, 0.44, 0.126] });
  if (bowTie) {
    pieces.push({ geo: box(0.062, 0.052, 0.026), color: pal.tie, pos: [-0.038, 0.552, 0.142], rot: [0, 0, 0.42] });
    pieces.push({ geo: box(0.062, 0.052, 0.026), color: pal.tie, pos: [0.038, 0.552, 0.142], rot: [0, 0, -0.42] });
    pieces.push({ geo: box(0.028, 0.038, 0.032), color: shade(pal.tie, 0.78), pos: [0, 0.552, 0.148] });
  } else {
    pieces.push({ geo: box(0.04, 0.27, 0.018), color: pal.tie, pos: [0, 0.41, 0.148] });
    pieces.push({ geo: lathe([[0.001, 0.04], [0.026, 0.03], [0.036, 0.0], [0.03, -0.035], [0.001, -0.04]], 10), color: shade(pal.tie, 0.86), pos: [0, 0.558, 0.148], scale: [1, 1, 0.6] });
  }
  return bake(pieces);
}
