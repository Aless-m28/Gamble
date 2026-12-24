/**
 * Phase 53 — boîte à outils de la scène de poker 3D « entre amis » (multi P2P) :
 * constantes de jetons, décomposition des mises, géométries de cartes/ovales et
 * textures procédurales. Extrait de `OnlinePokerScene` pour garder des modules
 * lisibles ; aucun état global.
 */
import * as THREE from 'three';
import type { SegmentedCharacter } from '../models/SegmentedCharacter';

export interface OpponentSlot {
  slot: number;
  rig: SegmentedCharacter | null;
  merged: THREE.Mesh | null;
  seatIndex: number;
  active: boolean;
  folded: boolean;
  allIn: boolean;
  turn: boolean;
  winner: boolean;
  gesture: number;
}

export interface StageHost {
  scene: THREE.Scene;
  low: boolean;
  track<T extends { dispose(): void }>(x: T): T;
  mat(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial;
  cardGeo: THREE.ShapeGeometry;
  backMat: THREE.MeshBasicMaterial;
  goldMat: THREE.MeshStandardMaterial | null;
  chipMesh: THREE.InstancedMesh | null;
  dealerRig: SegmentedCharacter | null;
  opponents: OpponentSlot[];
  /** Enseigne au fond de la salle (poker ou blackjack). */
  signText?: string;
  /** Lot 18 — couleur du tapis choisie à la création de la salle. */
  feltColor?: string;
}

export const MAX_CHIPS = 360;
const DENOMS: ReadonlyArray<{ value: number; color: number }> = [
  { value: 500, color: 0x7a2d9c },
  { value: 100, color: 0x1c1c22 },
  { value: 50, color: 0xd4a53a },
  { value: 20, color: 0x118a4a },
  { value: 10, color: 0x2457c5 },
];

export function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}
export function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}


/** Décompose un montant en jetons de casino (max 5 jetons par envoi). */
export function chipBreakdown(amount: number): number[] {
  let left = Math.max(0, Math.round(amount));
  const out: number[] = [];
  for (const d of DENOMS) {
    while (left >= d.value && out.length < 5) {
      out.push(d.value);
      left -= d.value;
    }
  }
  if (out.length === 0 && left > 0) out.push(Math.max(10, left));
  return out;
}

export function chipColor(value: number): THREE.Color {
  for (const d of DENOMS) if (value >= d.value) return new THREE.Color(d.color);
  return new THREE.Color(0xc8242e);
}

/** Couleur de jeton propre à chaque siège (le joueur garde la même couleur pour sa cave et ses mises). */
export const PLAYER_CHIP_COLORS: ReadonlyArray<number> = [
  0x2457c5, // 0 : sud (bleu)
  0xd4a53a, // 1 : sud-est (or)
  0x118a4a, // 2 : est (vert)
  0x7a2d9c, // 3 : nord-est (violet)
  0xc8242e, // 4 : nord-ouest (rouge)
  0x1c1c22, // 5 : ouest (noir)
  0x1aa3a3, // 6 : sud-ouest (turquoise)
];

export function playerChipColor(slot: number): THREE.Color {
  return new THREE.Color(PLAYER_CHIP_COLORS[((slot % PLAYER_CHIP_COLORS.length) + PLAYER_CHIP_COLORS.length) % PLAYER_CHIP_COLORS.length] ?? 0x2457c5);
}

export function roundedCardGeometry(w: number, h: number, r: number): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ShapeGeometry(s, 5);
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
  }
  uv.needsUpdate = true;
  return g;
}

export function ellipseShape(rx: number, rz: number): THREE.Shape {
  const s = new THREE.Shape();
  s.absellipse(0, 0, rx, rz, 0, Math.PI * 2, false, 0);
  return s;
}

export function ellipseRing(rxOut: number, rzOut: number, rxIn: number, rzIn: number): THREE.Shape {
  const s = new THREE.Shape();
  s.absellipse(0, 0, rxOut, rzOut, 0, Math.PI * 2, false, 0);
  const hole = new THREE.Path();
  hole.absellipse(0, 0, rxIn, rzIn, 0, Math.PI * 2, true, 0);
  s.holes.push(hole);
  return s;
}

export function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) draw(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function carpetTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#1a0b18';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(212,175,55,0.18)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const s = 20 + i * 28;
      ctx.strokeRect(s, s, 256 - s * 2, 256 - s * 2);
    }
    ctx.fillStyle = 'rgba(122,24,44,0.45)';
    ctx.beginPath();
    ctx.moveTo(128, 56);
    ctx.lineTo(200, 128);
    ctx.lineTo(128, 200);
    ctx.lineTo(56, 128);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(212,175,55,0.35)';
    ctx.stroke();
    for (let i = 0; i < 64; i++) {
      const x = (i * 53) % 256;
      const y = (i * 97 + ((i * i) % 13)) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.025)';
      ctx.fillRect(x, y, 3, 3);
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 7);
  return tex;
}
