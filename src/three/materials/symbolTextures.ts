import * as THREE from 'three';
import type { SymbolArt } from '../../slots/types';

/**
 * Tuiles de symboles des rouleaux : dessin vectoriel détaillé sur canvas
 * (cadre doré biseauté, fond ivoire, halo coloré, symbole avec dégradé et reflet).
 * Chaque tuile est ensuite plaquée sur un segment de cylindre du rouleau 3D.
 */

const SIZE = 256;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function starPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, outer: number, inner: number, points = 5): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function polygon(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

/**
 * Trace le symbole centré en (cx, cy) dans un carré de côté `s`.
 * Le tracé utilise le chemin courant : l'appelant applique remplissage et contour.
 */
function traceArt(ctx: CanvasRenderingContext2D, art: SymbolArt, cx: number, cy: number, s: number): void {
  const h = s / 2;
  switch (art) {
    case 'seven': {
      ctx.beginPath();
      ctx.moveTo(cx - h * 0.62, cy - h * 0.78);
      ctx.lineTo(cx + h * 0.68, cy - h * 0.78);
      ctx.lineTo(cx + h * 0.68, cy - h * 0.42);
      ctx.lineTo(cx - h * 0.02, cy + h * 0.82);
      ctx.lineTo(cx - h * 0.52, cy + h * 0.82);
      ctx.lineTo(cx + h * 0.1, cy - h * 0.38);
      ctx.lineTo(cx - h * 0.62, cy - h * 0.38);
      ctx.closePath();
      break;
    }
    case 'star': {
      starPath(ctx, cx, cy + h * 0.04, h * 0.94, h * 0.4, 5);
      break;
    }
    case 'diamond': {
      polygon(ctx, [
        [cx, cy - h * 0.92],
        [cx + h * 0.78, cy - h * 0.12],
        [cx, cy + h * 0.92],
        [cx - h * 0.78, cy - h * 0.12],
      ]);
      break;
    }
    case 'club': {
      ctx.beginPath();
      ctx.arc(cx, cy - h * 0.42, h * 0.36, 0, Math.PI * 2);
      ctx.moveTo(cx + h * 0.42 + h * 0.34, cy + h * 0.04);
      ctx.arc(cx + h * 0.42, cy + h * 0.04, h * 0.34, 0, Math.PI * 2);
      ctx.moveTo(cx - h * 0.42 + h * 0.34, cy + h * 0.04);
      ctx.arc(cx - h * 0.42, cy + h * 0.04, h * 0.34, 0, Math.PI * 2);
      ctx.moveTo(cx - h * 0.16, cy + h * 0.3);
      ctx.quadraticCurveTo(cx - h * 0.5, cy + h * 0.86, cx - h * 0.04, cy + h * 0.86);
      ctx.lineTo(cx + h * 0.04, cy + h * 0.86);
      ctx.quadraticCurveTo(cx + h * 0.5, cy + h * 0.86, cx + h * 0.16, cy + h * 0.3);
      ctx.closePath();
      break;
    }
    case 'spade': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * 0.94);
      ctx.bezierCurveTo(cx + h * 0.5, cy - h * 0.4, cx + h * 0.9, cy - h * 0.02, cx + h * 0.9, cy + h * 0.2);
      ctx.bezierCurveTo(cx + h * 0.9, cy + h * 0.58, cx + h * 0.42, cy + h * 0.66, cx + h * 0.14, cy + h * 0.38);
      ctx.quadraticCurveTo(cx + h * 0.22, cy + h * 0.7, cx + h * 0.36, cy + h * 0.86);
      ctx.lineTo(cx - h * 0.36, cy + h * 0.86);
      ctx.quadraticCurveTo(cx - h * 0.22, cy + h * 0.7, cx - h * 0.14, cy + h * 0.38);
      ctx.bezierCurveTo(cx - h * 0.42, cy + h * 0.66, cx - h * 0.9, cy + h * 0.58, cx - h * 0.9, cy + h * 0.2);
      ctx.bezierCurveTo(cx - h * 0.9, cy - h * 0.02, cx - h * 0.5, cy - h * 0.4, cx, cy - h * 0.94);
      ctx.closePath();
      break;
    }
    case 'heart': {
      ctx.beginPath();
      ctx.moveTo(cx, cy + h * 0.86);
      ctx.bezierCurveTo(cx - h * 1.08, cy + h * 0.16, cx - h * 0.92, cy - h * 0.86, cx, cy - h * 0.36);
      ctx.bezierCurveTo(cx + h * 0.92, cy - h * 0.86, cx + h * 1.08, cy + h * 0.16, cx, cy + h * 0.86);
      ctx.closePath();
      break;
    }
    case 'crown': {
      polygon(ctx, [
        [cx - h * 0.86, cy + h * 0.56],
        [cx - h * 0.94, cy - h * 0.5],
        [cx - h * 0.42, cy - h * 0.06],
        [cx, cy - h * 0.84],
        [cx + h * 0.42, cy - h * 0.06],
        [cx + h * 0.94, cy - h * 0.5],
        [cx + h * 0.86, cy + h * 0.56],
      ]);
      break;
    }
    case 'coin': {
      ctx.beginPath();
      ctx.arc(cx, cy, h * 0.9, 0, Math.PI * 2);
      break;
    }
    case 'moon': {
      ctx.beginPath();
      ctx.arc(cx, cy, h * 0.88, 0.35 * Math.PI, 1.65 * Math.PI, false);
      ctx.arc(cx + h * 0.42, cy, h * 0.7, 1.45 * Math.PI, 0.55 * Math.PI, true);
      ctx.closePath();
      break;
    }
    case 'bell': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * 0.92);
      ctx.bezierCurveTo(cx + h * 0.62, cy - h * 0.72, cx + h * 0.48, cy + h * 0.12, cx + h * 0.86, cy + h * 0.46);
      ctx.lineTo(cx + h * 0.86, cy + h * 0.62);
      ctx.lineTo(cx - h * 0.86, cy + h * 0.62);
      ctx.lineTo(cx - h * 0.86, cy + h * 0.46);
      ctx.bezierCurveTo(cx - h * 0.48, cy + h * 0.12, cx - h * 0.62, cy - h * 0.72, cx, cy - h * 0.92);
      ctx.closePath();
      break;
    }
    case 'scarab': {
      ctx.beginPath();
      ctx.ellipse(cx, cy + h * 0.14, h * 0.56, h * 0.72, 0, 0, Math.PI * 2);
      ctx.moveTo(cx + h * 0.3, cy - h * 0.62);
      ctx.arc(cx, cy - h * 0.62, h * 0.3, 0, Math.PI * 2);
      break;
    }
    case 'skull': {
      ctx.beginPath();
      ctx.arc(cx, cy - h * 0.14, h * 0.74, Math.PI * 0.85, Math.PI * 2.15);
      ctx.lineTo(cx + h * 0.44, cy + h * 0.62);
      ctx.quadraticCurveTo(cx + h * 0.44, cy + h * 0.86, cx + h * 0.2, cy + h * 0.86);
      ctx.lineTo(cx - h * 0.2, cy + h * 0.86);
      ctx.quadraticCurveTo(cx - h * 0.44, cy + h * 0.86, cx - h * 0.44, cy + h * 0.62);
      ctx.closePath();
      break;
    }
    case 'bolt': {
      polygon(ctx, [
        [cx + h * 0.22, cy - h * 0.96],
        [cx - h * 0.56, cy + h * 0.08],
        [cx - h * 0.04, cy + h * 0.08],
        [cx - h * 0.3, cy + h * 0.96],
        [cx + h * 0.58, cy - h * 0.14],
        [cx + h * 0.06, cy - h * 0.14],
      ]);
      break;
    }
    case 'eye': {
      ctx.beginPath();
      ctx.moveTo(cx - h * 0.96, cy);
      ctx.quadraticCurveTo(cx, cy - h * 0.86, cx + h * 0.96, cy);
      ctx.quadraticCurveTo(cx, cy + h * 0.86, cx - h * 0.96, cy);
      ctx.closePath();
      break;
    }
    case 'leaf': {
      ctx.beginPath();
      ctx.moveTo(cx - h * 0.7, cy + h * 0.8);
      ctx.bezierCurveTo(cx - h * 0.94, cy - h * 0.2, cx - h * 0.1, cy - h * 0.94, cx + h * 0.82, cy - h * 0.8);
      ctx.bezierCurveTo(cx + h * 0.86, cy + h * 0.2, cx + h * 0.2, cy + h * 0.9, cx - h * 0.7, cy + h * 0.8);
      ctx.closePath();
      break;
    }
    case 'ankh': {
      ctx.beginPath();
      ctx.ellipse(cx, cy - h * 0.5, h * 0.32, h * 0.42, 0, 0, Math.PI * 2);
      ctx.rect(cx - h * 0.13, cy - h * 0.08, h * 0.26, h * 0.94);
      ctx.rect(cx - h * 0.52, cy - h * 0.08, h * 1.04, h * 0.22);
      break;
    }
    case 'key': {
      ctx.beginPath();
      ctx.arc(cx - h * 0.46, cy - h * 0.36, h * 0.42, 0, Math.PI * 2);
      ctx.rect(cx - h * 0.12, cy - h * 0.28, h * 0.26, h * 1.16);
      ctx.rect(cx + h * 0.1, cy + h * 0.5, h * 0.42, h * 0.2);
      ctx.rect(cx + h * 0.1, cy + h * 0.16, h * 0.3, h * 0.2);
      break;
    }
    case 'sun': {
      ctx.beginPath();
      ctx.arc(cx, cy, h * 0.46, 0, Math.PI * 2);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI * 2) / 12;
        const a1 = a - 0.13;
        const a2 = a + 0.13;
        const r1 = h * 0.62;
        const r2 = h * 0.98;
        ctx.moveTo(cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1);
        ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
        ctx.lineTo(cx + Math.cos(a2) * r1, cy + Math.sin(a2) * r1);
        ctx.closePath();
      }
      break;
    }
    case 'anchor': {
      ctx.beginPath();
      ctx.arc(cx, cy - h * 0.76, h * 0.2, 0, Math.PI * 2);
      ctx.rect(cx - h * 0.1, cy - h * 0.56, h * 0.2, h * 1.34);
      ctx.rect(cx - h * 0.46, cy - h * 0.36, h * 0.92, h * 0.18);
      ctx.moveTo(cx - h * 0.82, cy + h * 0.24);
      ctx.quadraticCurveTo(cx - h * 0.66, cy + h * 0.84, cx, cy + h * 0.86);
      ctx.quadraticCurveTo(cx + h * 0.66, cy + h * 0.84, cx + h * 0.82, cy + h * 0.24);
      ctx.lineTo(cx + h * 0.52, cy + h * 0.44);
      ctx.lineTo(cx + h * 0.82, cy + h * 0.5);
      ctx.lineTo(cx + h * 0.88, cy + h * 0.2);
      ctx.lineTo(cx - h * 0.9, cy + h * 0.2);
      ctx.lineTo(cx - h * 0.84, cy + h * 0.5);
      ctx.lineTo(cx - h * 0.54, cy + h * 0.44);
      ctx.closePath();
      break;
    }
    default: {
      ctx.beginPath();
      ctx.arc(cx, cy, h * 0.7, 0, Math.PI * 2);
    }
  }
}

function drawArtDetails(ctx: CanvasRenderingContext2D, art: SymbolArt, cx: number, cy: number, s: number, bg: string): void {
  const h = s / 2;
  ctx.save();
  switch (art) {
    case 'diamond': {
      // Facettes du diamant.
      ctx.strokeStyle = 'rgba(255,255,255,0.62)';
      ctx.lineWidth = s * 0.022;
      ctx.beginPath();
      ctx.moveTo(cx - h * 0.78, cy - h * 0.12);
      ctx.lineTo(cx + h * 0.78, cy - h * 0.12);
      ctx.moveTo(cx - h * 0.38, cy - h * 0.12);
      ctx.lineTo(cx, cy - h * 0.92);
      ctx.moveTo(cx + h * 0.38, cy - h * 0.12);
      ctx.lineTo(cx, cy - h * 0.92);
      ctx.moveTo(cx - h * 0.38, cy - h * 0.12);
      ctx.lineTo(cx, cy + h * 0.92);
      ctx.moveTo(cx + h * 0.38, cy - h * 0.12);
      ctx.lineTo(cx, cy + h * 0.92);
      ctx.stroke();
      break;
    }
    case 'coin': {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = s * 0.03;
      ctx.beginPath();
      ctx.arc(cx, cy, h * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      starPath(ctx, cx, cy, h * 0.38, h * 0.16, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fill();
      break;
    }
    case 'skull': {
      ctx.fillStyle = bg;
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(cx + sx * h * 0.3, cy - h * 0.14, h * 0.2, h * 0.23, sx * 0.18, 0, Math.PI * 2);
        ctx.fill();
      }
      polygon(ctx, [
        [cx, cy + h * 0.14],
        [cx - h * 0.1, cy + h * 0.32],
        [cx + h * 0.1, cy + h * 0.32],
      ]);
      ctx.fill();
      ctx.strokeStyle = bg;
      ctx.lineWidth = s * 0.035;
      for (const dx of [-0.18, 0, 0.18]) {
        ctx.beginPath();
        ctx.moveTo(cx + h * dx, cy + h * 0.58);
        ctx.lineTo(cx + h * dx, cy + h * 0.86);
        ctx.stroke();
      }
      break;
    }
    case 'eye': {
      const iris = ctx.createRadialGradient(cx, cy, 0, cx, cy, h * 0.44);
      iris.addColorStop(0, '#12060a');
      iris.addColorStop(0.45, bg);
      iris.addColorStop(1, '#0a0406');
      ctx.fillStyle = iris;
      ctx.beginPath();
      ctx.arc(cx, cy, h * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(cx - h * 0.14, cy - h * 0.14, h * 0.09, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'leaf': {
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = s * 0.03;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - h * 0.72, cy + h * 0.82);
      ctx.quadraticCurveTo(cx, cy + h * 0.1, cx + h * 0.62, cy - h * 0.62);
      ctx.stroke();
      break;
    }
    case 'ankh': {
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(cx, cy - h * 0.5, h * 0.15, h * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'key': {
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx - h * 0.46, cy - h * 0.36, h * 0.15, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'sun': {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(cx, cy, h * 0.24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'star': {
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = s * 0.02;
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * 0.84);
      ctx.lineTo(cx, cy + h * 0.06);
      ctx.stroke();
      break;
    }
    case 'seven': {
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      polygon(ctx, [
        [cx - h * 0.6, cy - h * 0.76],
        [cx + h * 0.66, cy - h * 0.76],
        [cx + h * 0.66, cy - h * 0.6],
        [cx - h * 0.6, cy - h * 0.6],
      ]);
      ctx.fill();
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

/** Crée la texture carrée (256×256) d'une tuile de symbole. */
export function createSymbolTileTexture(art: SymbolArt, color: string, glow: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');

  // Fond ivoire avec dégradé vertical et vignettage doux.
  const bg = ctx.createLinearGradient(0, 0, 0, SIZE);
  bg.addColorStop(0, '#fbf6ea');
  bg.addColorStop(0.55, '#efe6d2');
  bg.addColorStop(1, '#cfc3a8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Halo coloré derrière le symbole.
  const halo = ctx.createRadialGradient(SIZE / 2, SIZE / 2, SIZE * 0.04, SIZE / 2, SIZE / 2, SIZE * 0.44);
  halo.addColorStop(0, hexToRgba(glow, 0.42));
  halo.addColorStop(0.6, hexToRgba(glow, 0.12));
  halo.addColorStop(1, hexToRgba(glow, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Cadre biseauté : liseré extérieur sombre, dorure, liseré intérieur clair.
  const inset = 16;
  roundRect(ctx, inset, inset, SIZE - inset * 2, SIZE - inset * 2, 44);
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#2a1c08';
  ctx.stroke();
  roundRect(ctx, inset + 10, inset + 10, SIZE - (inset + 10) * 2, SIZE - (inset + 10) * 2, 36);
  const gold = ctx.createLinearGradient(0, 0, SIZE, SIZE);
  gold.addColorStop(0, '#ffe9a8');
  gold.addColorStop(0.35, '#d4af37');
  gold.addColorStop(0.65, '#8a651c');
  gold.addColorStop(1, '#f2c85c');
  ctx.lineWidth = 20;
  ctx.strokeStyle = gold;
  ctx.stroke();
  roundRect(ctx, inset + 24, inset + 24, SIZE - (inset + 24) * 2, SIZE - (inset + 24) * 2, 26);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.stroke();

  // Pastille intérieure voilée pour faire ressortir le symbole.
  roundRect(ctx, 74, 74, SIZE - 148, SIZE - 148, 26);
  const disc = ctx.createRadialGradient(SIZE / 2, SIZE * 0.42, 10, SIZE / 2, SIZE / 2, SIZE * 0.4);
  disc.addColorStop(0, 'rgba(255,255,255,0.55)');
  disc.addColorStop(1, 'rgba(210,196,164,0.22)');
  ctx.fillStyle = disc;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = hexToRgba(accent, 0.35);
  ctx.stroke();

  // Symbole : ombre portée, dégradé lumineux, contour sombre, reflet.
  const cx = SIZE / 2;
  const cy = SIZE / 2 + 4;
  const s = 300;
  ctx.save();
  ctx.shadowColor = 'rgba(20, 12, 4, 0.45)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 10;
  const fill = ctx.createLinearGradient(0, cy - s / 2, 0, cy + s / 2);
  fill.addColorStop(0, mixHex(glow, '#ffffff', 0.35));
  fill.addColorStop(0.45, glow);
  fill.addColorStop(1, color);
  traceArt(ctx, art, cx, cy, s);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();

  traceArt(ctx, art, cx, cy, s);
  ctx.lineJoin = 'round';
  ctx.lineWidth = s * 0.048;
  ctx.strokeStyle = 'rgba(28, 16, 8, 0.85)';
  ctx.stroke();

  // Reflets internes des détails (facettes, yeux, pointes...).
  drawArtDetails(ctx, art, cx, cy, s, mixHex(color, '#140a06', 0.55));

  // Reflet vitré en haut de la tuile.
  ctx.save();
  roundRect(ctx, inset + 26, inset + 26, SIZE - (inset + 26) * 2, SIZE * 0.28, 24);
  const gloss = ctx.createLinearGradient(0, inset + 26, 0, inset + 26 + SIZE * 0.28);
  gloss.addColorStop(0, 'rgba(255,255,255,0.42)');
  gloss.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gloss;
  ctx.fill();
  ctx.restore();

  // Vis décoratives aux quatre coins du cadre.
  for (const [rx, ry] of [
    [inset + 26, inset + 26],
    [SIZE - inset - 26, inset + 26],
    [inset + 26, SIZE - inset - 26],
    [SIZE - inset - 26, SIZE - inset - 26],
  ] as const) {
    const rivet = ctx.createRadialGradient(rx - 3, ry - 3, 1, rx, ry, 10);
    rivet.addColorStop(0, '#fff3c9');
    rivet.addColorStop(0.6, '#c79a35');
    rivet.addColorStop(1, '#5a3f10');
    ctx.fillStyle = rivet;
    ctx.beginPath();
    ctx.arc(rx, ry, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Atlas horizontal des symboles d'une machine : une colonne par symbole.
 * Les trois rouleaux partagent ainsi une seule texture et un seul matériau,
 * ce qui permet de fusionner chaque rouleau en un seul maillage (1 draw call).
 */
export interface SymbolStripAtlas {
  texture: THREE.CanvasTexture;
  indexById: Map<string, number>;
  count: number;
}

export function createSymbolStripAtlas(
  symbols: ReadonlyArray<{ id: string; art: SymbolArt; color: string; glow: string }>,
  accent: string,
): SymbolStripAtlas {
  const count = Math.max(1, symbols.length);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE * count;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');
  const indexById = new Map<string, number>();
  symbols.forEach((sym, i) => {
    indexById.set(sym.id, i);
    const tile = createSymbolTileTexture(sym.art, sym.color, sym.glow, accent);
    ctx.drawImage(tile.image as CanvasImageSource, i * SIZE, 0);
    tile.dispose();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return { texture, indexById, count };
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return [255, 255, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function mixHex(a: string, b: string, t: number): string {
  const ca = parseHex(a);
  const cb = parseHex(b);
  const mix = ca.map((v, i) => Math.round(v + ((cb[i] ?? v) - v) * t));
  return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
}

/**
 * Segment de cylindre incurvé portant une tuile de symbole.
 * L'axe du cylindre est local Y ; le centre de la tuile regarde vers +Z.
 * UV : u le long de la largeur (vers le bas du rouleau), v vers le haut de l'image.
 */
export function createCurvedTileGeometry(radius: number, width: number, arc: number, segments = 6): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const halfArc = arc / 2;
  const sinHalf = Math.sin(halfArc);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const theta = -halfArc + arc * t;
    const sx = Math.sin(theta);
    const cz = Math.cos(theta);
    const v = (sx + sinHalf) / (2 * sinHalf);
    for (let j = 0; j <= 1; j++) {
      const y = -width / 2 + width * j;
      positions.push(radius * sx, y, radius * cz);
      normals.push(sx, 0, cz);
      // u le long de la largeur : miroir pour que l'image ne soit pas inversée après rotation.
      uvs.push(1 - j, v);
    }
  }
  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}
