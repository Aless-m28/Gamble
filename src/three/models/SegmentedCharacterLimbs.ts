import * as THREE from 'three';
import { shade, type SegmentedPalette, type SegmentedLook } from './SegmentedCharacterParts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
const lathe = (pts: ReadonlyArray<readonly [number, number]>, seg = 16): THREE.LatheGeometry =>
  new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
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
    // Étape 4 : UV conservées pour les normal maps de peau et de tissu.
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

/** Phase 47 — bras, mains et jambes des personnages segmentés (look-aware, sans texture). */

/** Couleurs des bras selon le look : veste, manche de chemise ou bras nue (robe). */
export function armColours(pal: SegmentedPalette, look: SegmentedLook): { sleeve: number; arm: number; cuff: number; bracelet: boolean } {
  if (look === 'dress') return { sleeve: pal.suit, arm: pal.skin, cuff: 0xe7c15a, bracelet: true };
  if (look === 'vest' || look === 'shirt') return { sleeve: pal.shirt, arm: shade(pal.shirt, 0.97), cuff: shade(pal.shirt, 0.9), bracelet: false };
  return { sleeve: pal.suit, arm: pal.suit, cuff: pal.shirt, bracelet: false };
}

/** Bras supérieur détaillé (pivot à l'épaule, vers -Y) : deltoïde, biceps galbé, coude. */
export function upperArmGeometry(pal: SegmentedPalette, look: SegmentedLook): THREE.BufferGeometry {
  const c = armColours(pal, look);
  return bake([
    { geo: sph(0.076, 14, 10), color: c.sleeve, pos: [0, -0.002, 0], scale: [1, 0.94, 0.94] },
    { geo: lathe([[0.001, 0.0], [0.062, -0.01], [0.066, -0.07], [0.062, -0.15], [0.054, -0.235], [0.052, -0.262], [0.001, -0.268]], 14), color: c.sleeve, pos: [0, 0, 0], scale: [1, 1, 0.95] },
    { geo: sph(0.058, 12, 8), color: c.sleeve, pos: [0, -0.075, 0.008], scale: [0.95, 1.3, 0.9] },
    { geo: sph(0.054, 12, 8), color: c.arm, pos: [0, -0.266, 0], scale: [1, 0.82, 0.96] },
  ]);
}

/** Avant-bras détaillé (pivot au coude, vers -Y) : galbe, manchette, bouton de manchette ou bracelet. */
export function foreArmGeometry(pal: SegmentedPalette, look: SegmentedLook): THREE.BufferGeometry {
  const c = armColours(pal, look);
  const pieces: Piece[] = [
    { geo: sph(0.058, 12, 8), color: c.arm, pos: [0, -0.002, 0] },
    { geo: lathe([[0.001, 0.0], [0.056, -0.01], [0.058, -0.07], [0.05, -0.15], [0.041, -0.205], [0.001, -0.212]], 14), color: c.arm, pos: [0, 0, 0], scale: [1, 1, 0.94] },
    { geo: cyl(0.05, 0.046, 0.04, 12), color: c.cuff, pos: [0, -0.192, 0] },
    { geo: cyl(0.04, 0.045, 0.03, 10), color: shade(pal.skin, 0.96), pos: [0, -0.224, 0] },
  ];
  if (c.bracelet) {
    pieces.push({ geo: new THREE.TorusGeometry(0.044, 0.007, 6, 14), color: c.cuff, pos: [0, -0.19, 0], rot: [Math.PI / 2, 0, 0] });
  } else {
    pieces.push({ geo: sph(0.009, 6, 4), color: 0xe7c15a, pos: [0.04, -0.192, 0.012] });
  }
  return bake(pieces);
}

/** Main détaillée (paume, dos, pouce à deux phalanges, quatre doigts, articulations) — `side` = -1 gauche, +1 droite. */
export function handGeometry(pal: SegmentedPalette, side: -1 | 1): THREE.BufferGeometry {
  const skin = pal.skin;
  const skinDark = shade(skin, 0.94);
  const pieces: Piece[] = [
    { geo: sph(0.05, 16, 10), color: skin, pos: [0, -0.05, 0], scale: [1.0, 1.16, 0.62] },
    { geo: sph(0.036, 10, 8), color: skin, pos: [0, -0.086, 0.002], scale: [1.08, 0.55, 0.66] },
    { geo: cap(0.017, 0.03, 8), color: skin, pos: [side * -0.044, -0.04, 0.014], rot: [0.25, 0, side * 0.85] },
    { geo: cap(0.014, 0.024, 8), color: skinDark, pos: [side * -0.066, -0.062, 0.022], rot: [0.3, 0, side * 1.15] },
  ];
  for (const [i, fx] of [-0.031, -0.011, 0.011, 0.031].entries()) {
    const len = i === 1 || i === 2 ? 0.046 : 0.038;
    pieces.push({ geo: sph(0.0125, 8, 6), color: skinDark, pos: [fx, -0.088, 0.006] });
    pieces.push({ geo: cap(0.0115, len, 7), color: i === 0 ? skinDark : skin, pos: [fx, -0.106 - len * 0.28, 0.003], rot: [0.1, 0, (i - 1.5) * -0.05] });
  }
  return bake(pieces);
}

/** Cuisse détaillée (pivot à la hanche, vers -Y). Robe : cuisse à l'ombre de la jupe. */
export function thighGeometry(pal: SegmentedPalette, look: SegmentedLook): THREE.BufferGeometry {
  const trouser = look === 'dress' ? shade(pal.suit, 0.72) : shade(pal.suit, 0.62);
  return bake([
    { geo: sph(0.086, 12, 10), color: trouser, pos: [0, -0.02, 0], scale: [1, 0.82, 0.95] },
    { geo: lathe([[0.001, -0.03], [0.082, -0.04], [0.079, -0.16], [0.07, -0.32], [0.064, -0.42], [0.001, -0.44]], 14), color: trouser, pos: [0, 0, 0], scale: [1, 1, 0.94] },
  ]);
}

/** Tibia + chaussure détaillés (pivot au genou, vers -Y). Robe : bas nus et escarpin assorti. */
export function shinGeometry(pal: SegmentedPalette, look: SegmentedLook): THREE.BufferGeometry {
  const trouser = look === 'dress' ? pal.skin : shade(pal.suit, 0.62);
  const shoe = look === 'dress' ? shade(pal.suit, 0.8) : 0x111116;
  const pieces: Piece[] = [
    { geo: sph(0.072, 12, 8), color: trouser, pos: [0, -0.008, 0] },
    { geo: lathe([[0.001, 0.0], [0.067, -0.01], [0.068, -0.09], [0.058, -0.2], [0.047, -0.33], [0.046, -0.365], [0.001, -0.372]], 14), color: trouser, pos: [0, 0, 0], scale: [1, 1, 0.94] },
  ];
  if (look === 'dress') {
    pieces.push({ geo: sph(0.052, 12, 8), color: shoe, pos: [0, -0.388, 0.085], scale: [0.92, 0.6, 2.2] });
    pieces.push({ geo: box(0.03, 0.085, 0.035), color: shoe, pos: [0, -0.43, -0.035] });
    pieces.push({ geo: box(0.04, 0.02, 0.04), color: 0x050507, pos: [0, -0.472, -0.035] });
  } else {
    pieces.push({ geo: cyl(0.05, 0.056, 0.05, 10), color: 0x0c0c10, pos: [0, -0.374, 0] });
    pieces.push({ geo: box(0.105, 0.075, 0.25), color: shoe, pos: [0, -0.383, 0.045] });
    pieces.push({ geo: sph(0.052, 12, 8), color: shade(shoe, 1.5), pos: [0, -0.388, 0.158], scale: [1, 0.72, 1.0] });
    pieces.push({ geo: box(0.112, 0.02, 0.27), color: 0x050507, pos: [0, -0.425, 0.045] });
  }
  return bake(pieces);
}

/** Bras simplifié (qualité faible) : une seule pièce épaule → manchette → main, couleur du look. */
export function simpleArmGeometry(pal: SegmentedPalette, look: SegmentedLook): THREE.BufferGeometry {
  const c = armColours(pal, look);
  return bake([
    { geo: sph(0.072, 6, 4), color: c.sleeve, pos: [0, 0, 0] },
    { geo: cap(0.057, 0.33, 5), color: c.arm, pos: [0, -0.26, 0] },
    { geo: cyl(0.054, 0.05, 0.04, 5), color: c.cuff, pos: [0, -0.445, 0] },
    { geo: sph(0.055, 6, 4), color: pal.skin, pos: [0, -0.495, 0.01], scale: [1, 1.18, 0.7] },
  ]);
}

/** Jambe simplifiée (qualité faible) : une seule pièce hanche → chaussure. */
export function simpleLegGeometry(pal: SegmentedPalette, look: SegmentedLook): THREE.BufferGeometry {
  const trouser = look === 'dress' ? pal.skin : shade(pal.suit, 0.62);
  const shoe = look === 'dress' ? shade(pal.suit, 0.8) : 0x111116;
  return bake([
    { geo: sph(0.084, 8, 5), color: trouser, pos: [0, -0.02, 0], scale: [1, 0.82, 0.95] },
    { geo: cap(0.076, 0.56, 6), color: trouser, pos: [0, -0.42, 0] },
    { geo: box(0.105, 0.08, 0.25), color: shoe, pos: [0, -0.815, 0.045] },
    { geo: box(0.112, 0.02, 0.27), color: 0x050507, pos: [0, -0.855, 0.045] },
  ]);
}

/**
 * Étape 6 — jambe assise complète (hanche → cuisse horizontale → genou → tibia
 * vertical → chaussure au sol), en une seule pièce fusionnée par jambe.
 * Origine au pivot de hanche (hauteur d'assise) ; le pied repose à ~0,56 m
 * sous la hanche, c'est-à-dire au sol quand la hanche est à 0,56 m.
 * `low` réduit le nombre de segments pour la qualité faible.
 */
export function seatedLegGeometry(pal: SegmentedPalette, look: SegmentedLook, low = false): THREE.BufferGeometry {
  const trouser = look === 'dress' ? pal.skin : shade(pal.suit, 0.62);
  const shoe = look === 'dress' ? shade(pal.suit, 0.8) : 0x111116;
  if (low) {
    // Qualité faible : volumes simples (≈ 70 triangles par jambe) pour tenir le budget de 50 000 triangles par salle.
    return bake([
      { geo: box(0.132, 0.132, 0.38), color: trouser, pos: [0, 0.022, 0.2] },
      { geo: box(0.112, 0.38, 0.112), color: trouser, pos: [0, -0.255, 0.405] },
      { geo: box(0.1, 0.075, 0.25), color: shoe, pos: [0, -0.5, 0.45] },
      { geo: box(0.106, 0.02, 0.27), color: 0x050507, pos: [0, -0.549, 0.45] },
    ]);
  }
  const w = 14;
  const pieces: Piece[] = [
    // Hanche et cuisse posées sur l'assise (dessus de cuisse juste au-dessus du coussin).
    { geo: sph(0.074, w, low ? 5 : 8), color: trouser, pos: [0, 0.03, 0.005], scale: [1, 0.9, 1] },
    { geo: cap(0.068, 0.25, low ? 6 : 10), color: trouser, pos: [0, 0.026, 0.205], rot: [Math.PI / 2, 0, 0] },
    { geo: sph(0.062, w, low ? 5 : 8), color: trouser, pos: [0, 0.012, 0.405] },
    // Tibia vertical sous le genou, jusqu'à la cheville.
    { geo: cap(0.054, 0.30, low ? 6 : 10), color: trouser, pos: [0, -0.248, 0.405] },
    { geo: sph(0.052, w, low ? 5 : 8), color: trouser, pos: [0, -0.452, 0.405] },
  ];
  if (look === 'dress') {
    pieces.push({ geo: sph(0.052, w, low ? 5 : 8), color: shoe, pos: [0, -0.508, 0.468], scale: [0.92, 0.56, 2.0] });
    pieces.push({ geo: box(0.032, 0.07, 0.036), color: shoe, pos: [0, -0.525, 0.35] });
    pieces.push({ geo: box(0.042, 0.02, 0.042), color: 0x050507, pos: [0, -0.549, 0.35] });
  } else {
    pieces.push({ geo: cyl(0.05, 0.056, 0.05, low ? 7 : 10), color: 0x0c0c10, pos: [0, -0.462, 0.405] });
    pieces.push({ geo: box(0.10, 0.075, 0.25), color: shoe, pos: [0, -0.505, 0.452] });
    pieces.push({ geo: sph(0.05, w, low ? 5 : 8), color: shade(shoe, 1.45), pos: [0, -0.508, 0.56], scale: [1, 0.7, 1.0] });
    pieces.push({ geo: box(0.106, 0.02, 0.27), color: 0x050507, pos: [0, -0.549, 0.452] });
  }
  return bake(pieces);
}
