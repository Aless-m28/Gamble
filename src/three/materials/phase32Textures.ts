import * as THREE from 'three';

/**
 * Phase 32 — Refonte graphique : textures peintes et cartes de relief (normal maps)
 * générées en canvas, sans fichier externe. Elles servent aux matériaux PBR
 * (tissu, cuir, marbre, bois, moquette) et aux œuvres murales du casino.
 */

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h = w): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');
  return { c, ctx };
}

function toTexture(c: HTMLCanvasElement, repeat = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Carte de relief tuilable (normal map) : bruit fractal + trame textile optionnelle.
 * Utilisée en `normalMap` sur les matériaux pour donner du relief aux reflets.
 */
export function createReliefNormalMap(options: {
  seed?: number;
  size?: number;
  strength?: number;
  weave?: number;
  grain?: number;
} = {}): THREE.CanvasTexture {
  const size = options.size ?? 256;
  const strength = options.strength ?? 1.2;
  const weave = options.weave ?? 0;
  const grain = options.grain ?? 0.6;
  const rnd = rng(options.seed ?? 17);
  const { c, ctx } = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const data = img.data as Uint8ClampedArray;
  // Hauteur tuilable : bruit + plis + trame (périodes entières pour un raccord parfait).
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      let h = 0;
      h += Math.sin((u * 2 + v * 1) * Math.PI * 2) * 0.05;
      h += Math.sin((u * 5 - v * 3) * Math.PI * 2 + 1.7) * 0.03;
      h += Math.sin((u * 9 + v * 7) * Math.PI * 2 + 0.4) * 0.015;
      h += (rnd() - 0.5) * grain * 0.22;
      if (weave > 0) {
        h += (Math.sin(u * Math.PI * 2 * 64) + Math.sin(v * Math.PI * 2 * 64)) * 0.08 * weave;
        h += (Math.sin(u * Math.PI * 2 * 96 + 1.3) * Math.sin(v * Math.PI * 2 * 96)) * 0.06 * weave;
      }
      heights[y * size + x] = h;
    }
  }
  const at = (x: number, y: number): number => heights[((y + size) % size) * size + ((x + size) % size)] ?? 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Sobel : pente de la hauteur → normale (encodée 0..255).
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) * strength * 6;
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) * strength * 6;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      data[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = toTexture(c, true);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/** Médaillon de moquette circulaire : rosace dorée sur fond bordeaux (hall). */
export function createCarpetMedallionTexture(): THREE.CanvasTexture {
  const size = 768;
  const { c, ctx } = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.49;

  const bg = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
  bg.addColorStop(0, '#5a0e1c');
  bg.addColorStop(0.62, '#430a15');
  bg.addColorStop(1, '#25050b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Couronnes et liserés.
  for (const [r, w, a] of [
    [0.97, 11, 0.95],
    [0.9, 3, 0.65],
    [0.74, 4, 0.55],
    [0.48, 4, 0.6],
    [0.3, 3, 0.5],
  ] as const) {
    ctx.beginPath();
    ctx.arc(cx, cy, R * r, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(222, 180, 86, ${a})`;
    ctx.lineWidth = w;
    ctx.stroke();
  }

  // Soleil rayonnant : 32 pétales alternés.
  const petals = 32;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    const long = i % 2 === 0;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(R * 0.31, 0);
    ctx.quadraticCurveTo(R * 0.5, long ? -R * 0.1 : -R * 0.055, R * (long ? 0.72 : 0.56), 0);
    ctx.quadraticCurveTo(R * 0.5, long ? R * 0.1 : R * 0.055, R * 0.31, 0);
    ctx.fillStyle = long ? 'rgba(214, 168, 74, 0.9)' : 'rgba(126, 26, 40, 0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(248, 219, 146, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (long) {
      ctx.beginPath();
      ctx.arc(R * 0.84, 0, R * 0.022, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(244, 210, 126, 0.9)';
      ctx.fill();
    }
    ctx.restore();
  }

  // Étoile centrale à huit branches.
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const len = i % 2 === 0 ? R * 0.3 : R * 0.19;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a - 0.09) * R * 0.055, Math.sin(a - 0.09) * R * 0.055);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.lineTo(Math.cos(a + 0.09) * R * 0.055, Math.sin(a + 0.09) * R * 0.055);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#e0b45a' : '#8f1a2a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 238, 190, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.07, 0, Math.PI * 2);
  ctx.fillStyle = '#2a0710';
  ctx.fill();
  ctx.strokeStyle = '#f1cd80';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // Grain textile.
  const rnd = rng(321);
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(rnd() * size, rnd() * size, 1.5, 1.5);
  }
  return toTexture(c, false);
}

/** Affiche / tableau Art déco encadré d'or (trois variantes : roue, couronne, cartes). */
export function createArtDecoTexture(variant: 0 | 1 | 2): THREE.CanvasTexture {
  const W = 512;
  const H = 640;
  const { c, ctx } = makeCanvas(W, H);
  const palettes = [
    ['#071a18', '#0e3a33', '#e8c46a'],
    ['#1b070d', '#5a0f1f', '#f0cc7a'],
    ['#081226', '#162e5a', '#e7c36a'],
  ] as const;
  const [deep, mid, gold] = palettes[variant] ?? palettes[0];
  const bg = ctx.createRadialGradient(W / 2, H * 0.42, 20, W / 2, H * 0.5, H * 0.75);
  bg.addColorStop(0, mid);
  bg.addColorStop(0.65, deep);
  bg.addColorStop(1, '#050408');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Rayons Art déco depuis le bas.
  ctx.save();
  ctx.translate(W / 2, H * 0.78);
  for (let i = 0; i < 24; i++) {
    const a = Math.PI + (i / 23) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, H, a, a + 0.035);
    ctx.closePath();
    ctx.fillStyle = i % 3 === 0 ? 'rgba(232, 196, 106, 0.14)' : 'rgba(255, 255, 255, 0.035)';
    ctx.fill();
  }
  ctx.restore();

  // Arcs concentriques dorés.
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(W / 2, H * 0.42, 60 + i * 34, Math.PI * 0.08, Math.PI * 0.92);
    ctx.strokeStyle = `rgba(232, 196, 106, ${0.5 - i * 0.075})`;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(W / 2, H * 0.42);
  if (variant === 0) {
    // Roue de roulette stylisée.
    ctx.strokeStyle = gold;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 118, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 36, Math.sin(a) * 36);
      ctx.lineTo(Math.cos(a) * 112, Math.sin(a) * 112);
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(240, 204, 122, 0.95)' : 'rgba(240, 204, 122, 0.38)';
      ctx.lineWidth = i % 2 === 0 ? 7 : 3;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.fillStyle = '#120b12';
    ctx.fill();
    ctx.strokeStyle = gold;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fillStyle = gold;
    ctx.fill();
  } else if (variant === 1) {
    // Couronne royale.
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(-112, 58);
    ctx.lineTo(-132, -44);
    ctx.lineTo(-64, 4);
    ctx.lineTo(-38, -76);
    ctx.lineTo(0, -14);
    ctx.lineTo(38, -76);
    ctx.lineTo(64, 4);
    ctx.lineTo(132, -44);
    ctx.lineTo(112, 58);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(60, 32, 8, 0.65)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#2a1208';
    ctx.fillRect(-118, 62, 236, 22);
    for (const [px, py] of [
      [-132, -52],
      [-38, -86],
      [38, -86],
      [132, -52],
    ] as const) {
      ctx.beginPath();
      ctx.arc(px, py, 12, 0, Math.PI * 2);
      ctx.fillStyle = '#fff0c0';
      ctx.fill();
    }
    ctx.fillStyle = '#8a1324';
    for (const [px, py] of [
      [-58, 38],
      [0, 30],
      [58, 38],
    ] as const) {
      ctx.beginPath();
      ctx.arc(px, py, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Éventail de cartes et as de pique.
    for (const ang of [-0.34, 0, 0.34]) {
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = '#f6efdd';
      ctx.strokeStyle = gold;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.rect(-44, -148, 88, 128);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ang === 0 ? '#b3141f' : '#17151a';
      ctx.beginPath();
      ctx.arc(0, -84, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = gold;
    ctx.font = "700 42px Georgia, 'Times New Roman', serif";
    ctx.textAlign = 'center';
    ctx.fillText('ROYALE', 0, 90);
  }
  ctx.restore();

  // Bandeau de titre et frise.
  ctx.fillStyle = 'rgba(5, 4, 8, 0.55)';
  ctx.fillRect(36, H - 112, W - 72, 66);
  ctx.strokeStyle = 'rgba(232, 196, 106, 0.75)';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, H - 112, W - 72, 66);
  ctx.fillStyle = gold;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = "700 26px Georgia, 'Times New Roman', serif";
  ctx.fillText(variant === 0 ? 'LA ROUE TOURNE' : variant === 1 ? 'MAISON DE ROYAUME' : 'DAME DE PIQUE', W / 2, H - 78);
  ctx.strokeStyle = 'rgba(232, 196, 106, 0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, W - 28, H - 28);
  ctx.strokeRect(26, 26, W - 52, H - 52);

  // Vernis et grain.
  const rnd = rng(90 + variant);
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(rnd() * W, rnd() * H, 1.5, 1.5);
  }
  return toTexture(c, false);
}

/** Grand rideau de velours théâtral : plis peints, reflets soyeux, cantonnière dorée. */
export function createCurtainTexture(): THREE.CanvasTexture {
  const { c, ctx } = makeCanvas(512, 512);
  // Fond bordeaux profond.
  const base = ctx.createLinearGradient(0, 0, 0, 512);
  base.addColorStop(0, '#4a0a18');
  base.addColorStop(0.45, '#7a1226');
  base.addColorStop(1, '#2a0510');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);
  // Plis verticaux : dégradé sombre → reflet → sombre sur chaque lanière.
  const folds = 11;
  const fw = 512 / folds;
  for (let i = 0; i < folds; i++) {
    const fx = i * fw;
    const wave = 0.78 + 0.22 * Math.sin(i * 1.7);
    const g = ctx.createLinearGradient(fx, 0, fx + fw, 0);
    g.addColorStop(0, 'rgba(12,1,5,0.72)');
    g.addColorStop(0.28, 'rgba(28,3,10,0.28)');
    g.addColorStop(0.5, `rgba(238,112,126,${0.4 * wave})`);
    g.addColorStop(0.72, 'rgba(28,3,10,0.3)');
    g.addColorStop(1, 'rgba(10,1,4,0.74)');
    ctx.fillStyle = g;
    ctx.fillRect(fx, 58, fw + 1, 454);
  }
  // Cantonnière dorée en festons avec franges.
  const top = ctx.createLinearGradient(0, 0, 0, 62);
  top.addColorStop(0, '#f8e2a4');
  top.addColorStop(0.45, '#d2a346');
  top.addColorStop(1, '#6e4a12');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, 512, 46);
  ctx.fillStyle = '#3a0712';
  for (let i = 0; i < 6; i++) {
    const cx = i * (512 / 6) + 512 / 12;
    ctx.beginPath();
    ctx.ellipse(cx, 46, 512 / 12 - 3, 24, 0, 0, Math.PI);
    ctx.fill();
  }
  ctx.strokeStyle = '#e8c672';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const cx = i * (512 / 6) + 512 / 12;
    ctx.beginPath();
    ctx.ellipse(cx, 46, 512 / 12 - 3, 24, 0, 0, Math.PI);
    ctx.stroke();
  }
  // Franges dorées sous les festons.
  ctx.fillStyle = 'rgba(232,198,114,0.85)';
  for (let x = 2; x < 512; x += 6) ctx.fillRect(x, 70 + 8 * Math.abs(Math.sin(x * 0.05)), 2, 8);
  // Embrasses dorées sur les côtés (courbes vers le centre).
  ctx.strokeStyle = '#e5c27a';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  for (const sx of [0, 512]) {
    ctx.beginPath();
    ctx.moveTo(sx, 250);
    ctx.quadraticCurveTo(sx + (sx === 0 ? 70 : -70), 350, sx + (sx === 0 ? 46 : -46), 512);
    ctx.stroke();
  }
  // Vignettage doux pour la profondeur.
  const vg = ctx.createRadialGradient(256, 250, 80, 256, 250, 380);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, 512, 512);
  return toTexture(c, false);
}

/**
 * Atlas des trois tableaux Art déco (512 × 640 chacun, côte à côte) : un seul
 * matériau par salle, donc un seul draw call pour tous les cadres.
 */
export function createArtDecoAtlasTexture(): THREE.CanvasTexture {
  const { c, ctx } = makeCanvas(1536, 640);
  const parts = [createArtDecoTexture(0), createArtDecoTexture(1), createArtDecoTexture(2)];
  parts.forEach((part, i) => {
    ctx.drawImage(part.image as CanvasImageSource, i * 512, 0);
    part.dispose();
  });
  return toTexture(c, false);
}

/** Tapis de table / chemin de moquette orné (variante de couleur par salle). */
export function createRunnerTexture(): THREE.CanvasTexture {
  const size = 512;
  const { c, ctx } = makeCanvas(size);
  ctx.fillStyle = '#3d0a16';
  ctx.fillRect(0, 0, size, size);
  // Bordure festonnée.
  ctx.strokeStyle = 'rgba(228, 187, 96, 0.9)';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, size - 36, size - 36);
  ctx.strokeStyle = 'rgba(228, 187, 96, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(34, 34, size - 68, size - 68);
  // Treillis de losanges et fleurons.
  const cell = 128;
  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      const ox = gx * cell + cell / 2;
      const oy = gy * cell + cell / 2;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = 'rgba(228, 187, 96, 0.5)';
      ctx.lineWidth = 3;
      ctx.strokeRect(-30, -30, 60, 60);
      ctx.strokeStyle = 'rgba(255, 232, 178, 0.3)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-40, -40, 80, 80);
      ctx.restore();
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(ox + Math.cos(a) * 15, oy + Math.sin(a) * 15, 10, 4, a, 0, Math.PI * 2);
        ctx.fillStyle = p % 2 === 0 ? 'rgba(228, 187, 96, 0.75)' : 'rgba(120, 24, 40, 0.9)';
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(ox, oy, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#f4d58e';
      ctx.fill();
    }
  }
  const rnd = rng(72);
  for (let i = 0; i < 4200; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.055)';
    ctx.fillRect(rnd() * size, rnd() * size, 1.5, 1.5);
  }
  return toTexture(c, true);
}
