import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mix, shade, type SegmentedLook, type SegmentedPalette } from './SegmentedCharacterParts';

type Vec3 = [number, number, number];
interface Piece {
  geo: THREE.BufferGeometry;
  color: number;
  pos?: Vec3;
  rot?: Vec3;
  scale?: Vec3;
}
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const cyl = (rt: number, rb: number, h: number, seg = 14, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
const sph = (r: number, w = 18, h = 12, thetaLen = Math.PI) => new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, 0, thetaLen);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cap = (r: number, len: number, seg = 10) => new THREE.CapsuleGeometry(r, len, 4, seg);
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
    // Étape 4 : UV conservées pour les normal maps de peau et de cheveux.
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

/** Phase 47 — têtes détaillées et simplifiées (volumes du visage, coiffures, barbe). */

/** Tête complète (visage, yeux, sourcils, nez, bouche, oreilles, cheveux) — pivot au cou. */
export function headGeometry(pal: SegmentedPalette, hairStyle: number, facialHair: boolean): THREE.BufferGeometry {
  const skin = pal.skin;
  const skinDark = shade(pal.skin, 0.9);
  const lip = mix(pal.skin, 0xb04a4a, 0.55);
  const blush = mix(pal.skin, 0xd97373, 0.28);
  const white = 0xf8f4ec;
  const hair = pal.hair;
  const hairLight = shade(pal.hair, 1.22);
  const pieces: Piece[] = [
    { geo: cyl(0.046, 0.056, 0.12, 12), color: skinDark, pos: [0, 0.035, 0] },
    { geo: sph(0.125, 24, 18), color: skin, pos: [0, 0.176, 0], scale: [0.94, 1.07, 0.98] },
    { geo: sph(0.088, 18, 12), color: skin, pos: [0, 0.108, 0.026], scale: [0.9, 0.74, 0.86] },
    { geo: sph(0.034, 12, 8), color: skin, pos: [0, 0.07, 0.09], scale: [1.12, 0.86, 0.86] },
    { geo: sph(0.036, 10, 8), color: skin, pos: [-0.063, 0.151, 0.078], scale: [1.0, 0.8, 0.8] },
    { geo: sph(0.036, 10, 8), color: skin, pos: [0.063, 0.151, 0.078], scale: [1.0, 0.8, 0.8] },
    { geo: sph(0.094, 16, 10), color: skin, pos: [0, 0.222, 0.045], scale: [1.0, 0.5, 0.78] },
    { geo: box(0.108, 0.018, 0.024), color: mix(skin, hair, 0.18), pos: [0, 0.213, 0.109], rot: [0.18, 0, 0] },
    { geo: sph(0.028, 10, 6), color: mix(skin, hair, 0.12), pos: [-0.048, 0.191, 0.101], scale: [1.12, 0.62, 0.36] },
    { geo: sph(0.028, 10, 6), color: mix(skin, hair, 0.12), pos: [0.048, 0.191, 0.101], scale: [1.12, 0.62, 0.36] },
    { geo: sph(0.032, 10, 8), color: skin, pos: [-0.123, 0.166, 0.004], scale: [0.55, 0.95, 0.9] },
    { geo: sph(0.032, 10, 8), color: skin, pos: [0.123, 0.166, 0.004], scale: [0.55, 0.95, 0.9] },
    { geo: sph(0.016, 8, 6), color: shade(skin, 0.8), pos: [-0.131, 0.164, 0.014], scale: [0.4, 0.7, 0.7] },
    { geo: sph(0.016, 8, 6), color: shade(skin, 0.8), pos: [0.131, 0.164, 0.014], scale: [0.4, 0.7, 0.7] },
    { geo: cap(0.012, 0.04, 8), color: skinDark, pos: [0, 0.176, 0.118], rot: [0.24, 0, 0] },
    { geo: sph(0.024, 12, 8), color: skinDark, pos: [0, 0.155, 0.124], scale: [0.72, 1.15, 0.95] },
    { geo: sph(0.01, 8, 6), color: shade(skin, 0.82), pos: [-0.012, 0.141, 0.122], scale: [1, 0.7, 0.8] },
    { geo: sph(0.01, 8, 6), color: shade(skin, 0.82), pos: [0.012, 0.141, 0.122], scale: [1, 0.7, 0.8] },
    { geo: sph(0.027, 14, 8), color: white, pos: [-0.048, 0.19, 0.105], scale: [1, 0.85, 0.5] },
    { geo: sph(0.027, 14, 8), color: white, pos: [0.048, 0.19, 0.105], scale: [1, 0.85, 0.5] },
    { geo: sph(0.0145, 10, 8), color: pal.eyes, pos: [-0.048, 0.19, 0.12] },
    { geo: sph(0.0145, 10, 8), color: pal.eyes, pos: [0.048, 0.19, 0.12] },
    { geo: sph(0.0075, 8, 6), color: 0x14100c, pos: [-0.048, 0.19, 0.128] },
    { geo: sph(0.0075, 8, 6), color: 0x14100c, pos: [0.048, 0.19, 0.128] },
    { geo: sph(0.0035, 6, 4), color: 0xffffff, pos: [-0.043, 0.197, 0.131] },
    { geo: sph(0.0035, 6, 4), color: 0xffffff, pos: [0.053, 0.197, 0.131] },
    { geo: box(0.056, 0.012, 0.014), color: hair, pos: [-0.05, 0.232, 0.111], rot: [0, 0, -0.14] },
    { geo: box(0.056, 0.012, 0.014), color: hair, pos: [0.05, 0.232, 0.111], rot: [0, 0, 0.14] },
    { geo: box(0.058, 0.013, 0.012), color: lip, pos: [0, 0.104, 0.113] },
    { geo: sph(0.019, 8, 6), color: lip, pos: [-0.014, 0.112, 0.114], scale: [1.25, 0.5, 0.7] },
    { geo: sph(0.019, 8, 6), color: shade(lip, 1.08), pos: [0.014, 0.112, 0.114], scale: [1.25, 0.5, 0.7] },
    { geo: sph(0.021, 8, 6), color: lip, pos: [0, 0.096, 0.112], scale: [1.35, 0.55, 0.75] },
    { geo: sph(0.022, 8, 6), color: blush, pos: [-0.072, 0.142, 0.092], scale: [1, 0.7, 0.4] },
    { geo: sph(0.022, 8, 6), color: blush, pos: [0.072, 0.142, 0.092], scale: [1, 0.7, 0.4] },
  ];
  if (facialHair) {
    pieces.push({ geo: box(0.074, 0.015, 0.014), color: hair, pos: [0, 0.124, 0.114] });
    pieces.push({ geo: box(0.024, 0.05, 0.014), color: hair, pos: [-0.024, 0.124, 0.114], rot: [0, 0, 0.35] });
    pieces.push({ geo: box(0.024, 0.05, 0.014), color: hair, pos: [0.024, 0.124, 0.114], rot: [0, 0, -0.35] });
  }
  // Étape 8 : calotte limitée au crâne (au-dessus des sourcils) pour dégager le visage.
  pieces.push({ geo: sph(0.132, 22, 12, Math.PI * 0.34), color: hair, pos: [0, 0.19, 0.0], rot: [-0.04, 0, 0] });
  pieces.push({ geo: sph(0.112, 16, 10), color: hair, pos: [0, 0.195, -0.036], scale: [1.04, 0.86, 0.78] });
  pieces.push({ geo: box(0.02, 0.06, 0.05), color: hair, pos: [-0.112, 0.2, 0.018] });
  pieces.push({ geo: box(0.02, 0.06, 0.05), color: hair, pos: [0.112, 0.2, 0.018] });
  if (hairStyle === 1) {
    pieces.push({ geo: sph(0.06, 14, 8), color: hairLight, pos: [0.036, 0.292, 0.052], rot: [0, 0, -0.28], scale: [1.38, 0.72, 1.0] });
  } else if (hairStyle === 2) {
    pieces.push({ geo: sph(0.062, 14, 10), color: hair, pos: [0, 0.226, -0.132] });
    pieces.push({ geo: box(0.18, 0.036, 0.032), color: hairLight, pos: [0, 0.258, 0.094], rot: [0.32, 0, 0] });
  } else if (hairStyle === 3) {
    pieces.push({ geo: sph(0.09, 14, 10), color: hair, pos: [-0.106, 0.13, -0.012], scale: [0.56, 1.25, 0.82] });
    pieces.push({ geo: sph(0.09, 14, 10), color: hair, pos: [0.106, 0.13, -0.012], scale: [0.56, 1.25, 0.82] });
  }
  return bake(pieces);
}

/** Tête simplifiée (qualité faible) : mêmes volumes, segments réduits, visage lisible. */
export function lowHeadGeometry(pal: SegmentedPalette, hairStyle: number, facialHair: boolean): THREE.BufferGeometry {
  const skin = pal.skin;
  const hair = pal.hair;
  const pieces: Piece[] = [
    { geo: cyl(0.046, 0.056, 0.12, 6), color: shade(skin, 0.9), pos: [0, 0.035, 0] },
    { geo: sph(0.125, 10, 6), color: skin, pos: [0, 0.176, 0], scale: [0.94, 1.07, 0.98] },
    { geo: sph(0.088, 6, 4), color: skin, pos: [0, 0.108, 0.026], scale: [0.9, 0.74, 0.86] },
    { geo: sph(0.024, 4, 3), color: shade(skin, 0.9), pos: [0, 0.155, 0.124], scale: [0.72, 1.15, 0.95] },
    { geo: sph(0.022, 4, 3), color: 0xf8f4ec, pos: [-0.048, 0.19, 0.11], scale: [1, 0.7, 0.4] },
    { geo: sph(0.022, 4, 3), color: 0xf8f4ec, pos: [0.048, 0.19, 0.11], scale: [1, 0.7, 0.4] },
    { geo: sph(0.011, 4, 3), color: pal.eyes, pos: [-0.048, 0.19, 0.121] },
    { geo: sph(0.011, 4, 3), color: pal.eyes, pos: [0.048, 0.19, 0.121] },
    { geo: box(0.056, 0.012, 0.014), color: hair, pos: [-0.05, 0.232, 0.111], rot: [0, 0, -0.14] },
    { geo: box(0.056, 0.012, 0.014), color: hair, pos: [0.05, 0.232, 0.111], rot: [0, 0, 0.14] },
    { geo: box(0.056, 0.013, 0.012), color: mix(skin, 0xb04a4a, 0.55), pos: [0, 0.104, 0.113] },
    { geo: sph(0.03, 6, 4), color: skin, pos: [-0.123, 0.166, 0.004], scale: [0.55, 0.95, 0.9] },
    { geo: sph(0.03, 6, 4), color: skin, pos: [0.123, 0.166, 0.004], scale: [0.55, 0.95, 0.9] },
    // Étape 8 : calotte au-dessus des sourcils, le visage reste lisible.
    { geo: sph(0.132, 8, 4, Math.PI * 0.34), color: hair, pos: [0, 0.19, 0], rot: [-0.04, 0, 0] },
    { geo: sph(0.112, 6, 4), color: hair, pos: [0, 0.195, -0.036], scale: [1.04, 0.86, 0.78] },
  ];
  if (hairStyle === 1) {
    pieces.push({ geo: sph(0.055, 5, 3), color: shade(hair, 1.2), pos: [0.036, 0.292, 0.052], scale: [1.38, 0.72, 1.0] });
  } else if (hairStyle === 2) {
    pieces.push({ geo: sph(0.062, 5, 3), color: hair, pos: [0, 0.226, -0.132] });
  } else if (hairStyle === 3) {
    pieces.push({ geo: box(0.045, 0.17, 0.1), color: hair, pos: [-0.108, 0.13, -0.012] });
    pieces.push({ geo: box(0.045, 0.17, 0.1), color: hair, pos: [0.108, 0.13, -0.012] });
  }
  if (facialHair) pieces.push({ geo: box(0.074, 0.015, 0.014), color: hair, pos: [0, 0.124, 0.114] });
  return bake(pieces);
}

/** Torse simplifié (qualité faible) : veste, gilet, chemise et nœud papillon en volumes réduits. */
export function lowTorsoGeometry(pal: SegmentedPalette, look: SegmentedLook, bowTie: boolean, pocket: number): THREE.BufferGeometry {
  const suitDark = shade(pal.suit, 0.6);
  const gold = 0xe7c15a;
  if (look === 'dress') {
    return bake([
      { geo: cyl(0.17, 0.26, 0.6, 12), color: pal.suit, pos: [0, -0.26, 0], scale: [1, 1, 0.82] },
      { geo: cyl(0.19, 0.15, 0.42, 12), color: pal.suit, pos: [0, 0.25, 0], scale: [1, 1, 0.7] },
      { geo: sph(0.17, 12, 6), color: pal.skin, pos: [0, 0.5, 0.005], scale: [1.1, 0.42, 0.62] },
      { geo: sph(0.014, 6, 4), color: gold, pos: [0, 0.46, 0.12] },
      { geo: cyl(0.154, 0.154, 0.03, 12), color: gold, pos: [0, 0.25, 0], scale: [1, 1, 0.74] },
    ]);
  }
  if (look === 'shirt') {
    return bake([
      { geo: cyl(0.176, 0.168, 0.16, 10), color: suitDark, pos: [0, 0.03, 0], scale: [1, 1, 0.72] },
      { geo: cyl(0.225, 0.165, 0.5, 12), color: pal.shirt, pos: [0, 0.32, 0], scale: [1, 1, 0.68] },
      { geo: sph(0.13, 12, 6), color: pal.shirt, pos: [0, 0.552, 0], scale: [1.86, 0.64, 1.12] },
      { geo: box(0.03, 0.4, 0.02), color: shade(pal.shirt, 0.9), pos: [0, 0.32, 0.146] },
      { geo: cyl(0.072, 0.084, 0.055, 10), color: pal.shirt, pos: [0, 0.588, 0.012], scale: [1, 1, 0.9] },
      { geo: sph(0.036, 8, 5), color: pal.skin, pos: [0, 0.556, 0.092], scale: [0.85, 1, 0.6] },
      { geo: box(0.028, 0.44, 0.014), color: 0x15161c, pos: [-0.088, 0.31, 0.14] },
      { geo: box(0.028, 0.44, 0.014), color: 0x15161c, pos: [0.088, 0.31, 0.14] },
    ]);
  }
  if (look === 'vest') {
    return bake([
      { geo: cyl(0.176, 0.168, 0.16, 10), color: 0x17181f, pos: [0, 0.03, 0], scale: [1, 1, 0.72] },
      { geo: cyl(0.225, 0.165, 0.5, 12), color: pal.shirt, pos: [0, 0.32, 0], scale: [1, 1, 0.68] },
      { geo: sph(0.13, 12, 6), color: pal.shirt, pos: [0, 0.552, 0], scale: [1.86, 0.64, 1.12] },
      { geo: box(0.17, 0.44, 0.04), color: pal.vest, pos: [0, 0.345, 0.128] },
      { geo: box(0.24, 0.4, 0.05), color: shade(pal.vest, 0.84), pos: [0, 0.35, -0.1] },
      { geo: cyl(0.072, 0.084, 0.055, 10), color: pal.shirt, pos: [0, 0.588, 0.012], scale: [1, 1, 0.9] },
      { geo: box(0.062, 0.052, 0.026), color: pal.tie, pos: [-0.038, 0.55, 0.134], rot: [0, 0, 0.42] },
      { geo: box(0.062, 0.052, 0.026), color: pal.tie, pos: [0.038, 0.55, 0.134], rot: [0, 0, -0.42] },
      { geo: sph(0.015, 6, 4), color: gold, pos: [0.012, 0.3, 0.15] },
      { geo: sph(0.015, 6, 4), color: gold, pos: [0.012, 0.2, 0.15] },
    ]);
  }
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
