import * as THREE from 'three';

/**
 * Textures procédurales (canvas). Aucune image externe : tout est généré au chargement,
 * ce qui garde le site 100 % statique et léger, avec de vrais matériaux PBR.
 */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(size: number, height = size): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = height;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');
  return { c, ctx };
}

function toTexture(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Marbre veiné : base + veines fractales + nuages doux. */
export function createMarbleTexture(options: {
  base: string;
  cloud: string;
  vein: string;
  veinLight?: string;
  veins?: number;
  seed?: number;
  size?: number;
}): THREE.CanvasTexture {
  const size = options.size ?? 512;
  const rnd = mulberry32(options.seed ?? 1);
  const { c, ctx } = canvas(size);

  ctx.fillStyle = options.base;
  ctx.fillRect(0, 0, size, size);

  // Nuages doux pour casser l'uniformité.
  for (let i = 0; i < 26; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 60 + rnd() * 160;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, options.cloud);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.08 + rnd() * 0.12;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;

  // Veines : marches aléatoires avec dérive, dessinées en tuilant sur les bords.
  const veinCount = options.veins ?? 9;
  for (let v = 0; v < veinCount; v++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const angle = rnd() * Math.PI * 2;
    const steps = 60 + Math.floor(rnd() * 60);
    const width = 0.6 + rnd() * 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [color, w] of [
      [options.vein, width],
      [options.veinLight ?? options.vein, width * 0.4],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.globalAlpha = color === options.vein ? 0.4 + rnd() * 0.3 : 0.25;
      ctx.beginPath();
      let sx = x;
      let sy = y;
      let sa = angle;
      ctx.moveTo(sx, sy);
      for (let s = 0; s < steps; s++) {
        sa += (rnd() - 0.5) * 0.7;
        sx += Math.cos(sa) * (4 + rnd() * 9);
        sy += Math.sin(sa) * (4 + rnd() * 9);
        ctx.lineTo(sx, sy);
        // Répétition pour un raccord sans couture.
        for (const ox of [-size, 0, size]) {
          for (const oy of [-size, 0, size]) {
            if (ox === 0 && oy === 0) continue;
            ctx.lineTo(sx + ox, sy + oy);
          }
        }
      }
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  return toTexture(c);
}

/** Tapis de casino : rouge profond avec motif doré symétrique. */
export function createCarpetTexture(): THREE.CanvasTexture {
  const size = 512;
  const { c, ctx } = canvas(size);
  const rnd = mulberry32(77);
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#4a0714');
  grad.addColorStop(0.5, '#6b0a1c');
  grad.addColorStop(1, '#3d0510');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Motif répété 2x2 (raccord parfait sur les bords).
  const cell = size / 2;
  for (let cy = 0; cy < 2; cy++) {
    for (let cx = 0; cx < 2; cx++) {
      const ox = cx * cell;
      const oy = cy * cell;
      ctx.save();
      ctx.translate(ox + cell / 2, oy + cell / 2);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = 'rgba(212,175,55,0.85)';
      ctx.lineWidth = 3;
      ctx.strokeRect(-cell * 0.26, -cell * 0.26, cell * 0.52, cell * 0.52);
      ctx.strokeStyle = 'rgba(212,175,55,0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-cell * 0.34, -cell * 0.34, cell * 0.68, cell * 0.68);
      ctx.restore();

      ctx.beginPath();
      ctx.arc(ox + cell / 2, oy + cell / 2, 16, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(212,175,55,0.8)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ox + cell / 2, oy + cell / 2, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#6b0a1c';
      ctx.fill();

      // Fleurons aux coins.
      for (const [fx, fy] of [
        [ox, oy],
        [ox + cell, oy],
        [ox, oy + cell],
        [ox + cell, oy + cell],
      ] as const) {
        ctx.beginPath();
        ctx.arc(fx, fy, 10, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(212,175,55,0.7)';
        ctx.fill();
      }
    }
  }
  // Grain textile.
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(rnd() * size, rnd() * size, 1.5, 1.5);
  }
  return toTexture(c);
}

/** Texture de rugosité pour le marbre (veines plus mates). */
export function createRoughnessNoise(seed = 9, base = 0.22, range = 0.18): THREE.CanvasTexture {
  const size = 256;
  const rnd = mulberry32(seed);
  const { c, ctx } = canvas(size);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.round((base + rnd() * range) * 255);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = toTexture(c, false);
  return tex;
}

/** Enseigne / panneau LED : texte lumineux sur fond sombre. */
export function createSignTexture(options: {
  lines: string[];
  sub?: string;
  width?: number;
  height?: number;
  background?: string;
  color?: string;
  subColor?: string;
  border?: boolean;
  font?: string;
}): THREE.CanvasTexture {
  const width = options.width ?? 1024;
  const height = options.height ?? 384;
  const { c, ctx } = canvas(width, height);
  const bg = options.background ?? '#08060a';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  if (options.border) {
    // Filet discret et épais (pas de ligne d'un pixel qui scintille).
    ctx.strokeStyle = 'rgba(212,175,55,0.55)';
    ctx.lineWidth = Math.max(6, height * 0.025);
    ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, width - ctx.lineWidth * 2, height - ctx.lineWidth * 2);
  }

  const mainLines = options.lines;
  let fontSize = Math.floor((height * (options.sub ? 0.42 : 0.52)) / Math.max(1, mainLines.length * 0.82));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const family = options.font ?? "Georgia, 'Times New Roman', serif";
  let fitted = fontSize;
  ctx.font = `700 ${fitted}px ${family}`;
  const widest = Math.max(...mainLines.map((line) => ctx.measureText(line).width));
  const maxWidth = width * (options.border ? 0.86 : 0.92);
  if (widest > maxWidth) {
    fitted = Math.floor((fitted * maxWidth) / widest);
    ctx.font = `700 ${fitted}px ${family}`;
  }
  fontSize = fitted;
  ctx.shadowColor = options.color ?? '#f5d47a';
  ctx.shadowBlur = fontSize * 0.12;
  ctx.fillStyle = options.color ?? '#f5d47a';
  const totalMain = mainLines.length * fontSize * 0.92;
  const startY = options.sub ? height * 0.44 - totalMain / 2 + fontSize * 0.46 : height / 2 - totalMain / 2 + fontSize * 0.46;
  mainLines.forEach((line, i) => {
    ctx.fillText(line, width / 2, startY + i * fontSize * 0.92);
  });

  if (options.sub) {
    const subSize = Math.floor(height * 0.135);
    ctx.shadowBlur = subSize * 0.1;
    ctx.shadowColor = options.subColor ?? '#e8c66a';
    ctx.fillStyle = options.subColor ?? '#e8c66a';
    ctx.font = `600 ${subSize}px ${family}`;
    ctx.fillText(options.sub, width / 2, height * 0.82);
  }
  ctx.shadowBlur = 0;
  const tex = toTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Bande de rouleau de machine à sous : symboles alignés horizontalement.
 * Enroulée autour du cylindre (axe X), la bande présente un symbole face au joueur.
 */
export function createReelTexture(symbols: string[], accent: string): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const { c, ctx } = canvas(w, h);
  const cell = w / symbols.length;
  symbols.forEach((sym, i) => {
    const x = i * cell;
    const g = ctx.createLinearGradient(x, 0, x + cell, 0);
    g.addColorStop(0, '#cfc6b4');
    g.addColorStop(0.12, '#f3ede0');
    g.addColorStop(0.5, '#ffffff');
    g.addColorStop(0.88, '#f3ede0');
    g.addColorStop(1, '#cfc6b4');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, cell, h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.strokeRect(x + 5, 5, cell - 10, h - 10);
    ctx.fillStyle = i % 2 === 0 ? accent : '#1a1014';
    ctx.font = `900 ${Math.floor(h * 0.58)}px Georgia, 'Times New Roman', serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sym, x + cell / 2, h / 2 + 6);
  });
  const tex = toTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Bois sombre pour les meubles. */
export function createWoodTexture(): THREE.CanvasTexture {
  const size = 512;
  const { c, ctx } = canvas(size);
  const rnd = mulberry32(42);
  ctx.fillStyle = '#2a160d';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 220; i++) {
    const y = rnd() * size;
    ctx.strokeStyle = rnd() > 0.5 ? 'rgba(70,38,20,0.5)' : 'rgba(15,7,3,0.55)';
    ctx.lineWidth = 1 + rnd() * 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 32) {
      ctx.lineTo(x, y + Math.sin((x / size) * Math.PI * 2 + i) * 5);
    }
    ctx.stroke();
  }
  return toTexture(c);
}

/** Sol de marbre en damier noir / blanc (une texture = une dalle 2x2). */
export function createCheckerMarbleTexture(size = 1024, seed = 5): THREE.CanvasTexture {
  const { c, ctx } = canvas(size);
  const rnd = mulberry32(seed);
  const half = size / 2;

  const drawTile = (ox: number, oy: number, dark: boolean) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, half, half);
    ctx.clip();
    ctx.fillStyle = dark ? '#0c0c10' : '#ece7dc';
    ctx.fillRect(ox, oy, half, half);
    const vein = dark ? 'rgba(210,200,180,0.22)' : 'rgba(80,78,86,0.28)';
    const cloud = dark ? 'rgba(70,70,85,0.22)' : 'rgba(255,250,240,0.5)';
    for (let i = 0; i < 10; i++) {
      const x = ox + rnd() * half;
      const y = oy + rnd() * half;
      const r = half * (0.15 + rnd() * 0.35);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, cloud);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(ox, oy, half, half);
    }
    for (let v = 0; v < 5; v++) {
      let x = ox + rnd() * half;
      let y = oy + rnd() * half;
      let a = rnd() * Math.PI * 2;
      ctx.strokeStyle = vein;
      ctx.lineWidth = 0.8 + rnd() * 2.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 40; s++) {
        a += (rnd() - 0.5) * 0.8;
        x += Math.cos(a) * (4 + rnd() * 7);
        y += Math.sin(a) * (4 + rnd() * 7);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  };

  drawTile(0, 0, false);
  drawTile(half, 0, true);
  drawTile(0, half, true);
  drawTile(half, half, false);

  // Joints fins.
  ctx.strokeStyle = 'rgba(180,150,80,0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, size - 3, size - 3);
  ctx.beginPath();
  ctx.moveTo(half, 0);
  ctx.lineTo(half, size);
  ctx.moveTo(0, half);
  ctx.lineTo(size, half);
  ctx.stroke();

  const tex = toTexture(c);
  return tex;
}
