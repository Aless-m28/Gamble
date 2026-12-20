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

/**
 * Tapis de casino « Palace » : bordeaux profond, treillis de losanges, rosaces
 * dorées et volutes, raccord parfait sur les quatre bords (motif 2 × 2).
 */
export function createCarpetTexture(): THREE.CanvasTexture {
  const size = 512;
  const { c, ctx } = canvas(size);
  const rnd = mulberry32(77);
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#3a0611');
  grad.addColorStop(0.35, '#671020');
  grad.addColorStop(0.65, '#4a0915');
  grad.addColorStop(1, '#2e040c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const gold = 'rgba(224, 182, 92, ';
  const cell = size / 4;
  // Treillis continu de losanges dorés (raccord aux bords par périodes de cell).
  ctx.lineWidth = 2.2;
  for (let i = -4; i <= 8; i++) {
    ctx.strokeStyle = gold + '0.24)';
    ctx.beginPath();
    ctx.moveTo(i * cell, 0);
    ctx.lineTo(i * cell + size, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i * cell, 0);
    ctx.lineTo(i * cell - size, size);
    ctx.stroke();
  }
  for (let gy = -1; gy <= 4; gy++) {
    for (let gx = -1; gx <= 4; gx++) {
      const ox = gx * cell + cell / 2;
      const oy = gy * cell + cell / 2;
      const major = (gx + gy) % 2 === 0;
      // Volutes feuillagées autour du fleuron.
      ctx.save();
      ctx.translate(ox, oy);
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2 + Math.PI / 8;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(cell * 0.12, 0);
        ctx.quadraticCurveTo(cell * 0.28, -cell * 0.12, cell * 0.42, 0);
        ctx.quadraticCurveTo(cell * 0.28, cell * 0.12, cell * 0.12, 0);
        ctx.fillStyle = major ? gold + '0.5)' : gold + '0.22)';
        ctx.fill();
        ctx.strokeStyle = gold + '0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }
      // Losange intérieur et rosace à huit pétales.
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = gold + (major ? '0.8)' : '0.38)');
      ctx.lineWidth = major ? 3 : 1.8;
      const s = major ? cell * 0.3 : cell * 0.2;
      ctx.strokeRect(-s, -s, s * 2, s * 2);
      ctx.rotate(-Math.PI / 4);
      const petals = major ? 8 : 4;
      for (let p = 0; p < petals; p++) {
        const a = (p / petals) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * cell * 0.1, Math.sin(a) * cell * 0.1, major ? cell * 0.065 : cell * 0.04, 0, Math.PI * 2);
        ctx.fillStyle = p % 2 === 0 ? 'rgba(232, 192, 104, 0.78)' : 'rgba(142, 28, 46, 0.95)';
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(0, 0, major ? cell * 0.09 : cell * 0.055, 0, Math.PI * 2);
      ctx.fillStyle = major ? '#e8c46a' : 'rgba(232, 196, 106, 0.6)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, major ? cell * 0.035 : cell * 0.022, 0, Math.PI * 2);
      ctx.fillStyle = '#4a0915';
      ctx.fill();
      ctx.restore();
    }
  }
  // Étoiles aux nœuds du treillis (raccord parfait).
  for (let gy = 0; gy <= 4; gy++) {
    for (let gx = 0; gx <= 4; gx++) {
      const fx = gx * cell;
      const fy = gy * cell;
      ctx.beginPath();
      ctx.arc(fx, fy, 6, 0, Math.PI * 2);
      ctx.fillStyle = gold + '0.75)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(fx, fy, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = '#3a0611';
      ctx.fill();
    }
  }
  // Grain textile et reflets de velours.
  for (let i = 0; i < 12000; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,236,214,0.028)' : 'rgba(0,0,0,0.055)';
    ctx.fillRect(rnd() * size, rnd() * size, 1.5, 1.5);
  }
  for (let i = 0; i < 16; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 40 + rnd() * 90;
    const sheen = ctx.createRadialGradient(x, y, 0, x, y, r);
    sheen.addColorStop(0, 'rgba(255, 120, 110, 0.08)');
    sheen.addColorStop(1, 'rgba(255, 120, 110, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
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
  const accent = options.color ?? '#f5d47a';
  // Fond profond avec halo chaud derrière le titre (plus de noir plat).
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#1a0d16');
  bgGrad.addColorStop(0.45, bg);
  bgGrad.addColorStop(1, '#050408');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);
  const halo = ctx.createRadialGradient(width / 2, height * 0.42, 4, width / 2, height * 0.42, width * 0.55);
  halo.addColorStop(0, 'rgba(255, 190, 92, 0.22)');
  halo.addColorStop(0.5, 'rgba(255, 150, 70, 0.06)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);

  // Double filet doré et losanges d'angle : une vraie marquise de casino.
  const lineOuter = Math.max(3, height * 0.012);
  ctx.strokeStyle = 'rgba(212,175,55,0.7)';
  ctx.lineWidth = lineOuter;
  ctx.strokeRect(lineOuter, lineOuter, width - lineOuter * 2, height - lineOuter * 2);
  ctx.strokeStyle = 'rgba(247,220,138,0.28)';
  ctx.lineWidth = Math.max(1.5, lineOuter * 0.4);
  ctx.strokeRect(lineOuter * 3, lineOuter * 3, width - lineOuter * 6, height - lineOuter * 6);
  const corner = lineOuter * 3.4;
  for (const [cx, cy] of [
    [corner, corner],
    [width - corner, corner],
    [corner, height - corner],
    [width - corner, height - corner],
  ] as const) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = accent;
    ctx.fillRect(-lineOuter * 1.3, -lineOuter * 1.3, lineOuter * 2.6, lineOuter * 2.6);
    ctx.restore();
  }

  const mainLines = options.lines;
  let fontSize = Math.floor((height * (options.sub ? 0.4 : 0.48)) / Math.max(1, mainLines.length * 0.82));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Cinzel (si la police est chargée) pour les enseignes, sinon Georgia.
  const family = options.font ?? "'Cinzel', Georgia, 'Times New Roman', serif";
  const cinzel = "'Cinzel', Georgia, 'Times New Roman', serif";
  let fitted = fontSize;
  ctx.font = `700 ${fitted}px ${family}`;
  const widest = Math.max(...mainLines.map((line) => ctx.measureText(line).width));
  const maxWidth = width * 0.84;
  if (widest > maxWidth) {
    fitted = Math.floor((fitted * maxWidth) / widest);
    ctx.font = `700 ${fitted}px ${family}`;
  }
  fontSize = fitted;
  ctx.shadowColor = accent;
  ctx.shadowBlur = fontSize * 0.22;
  ctx.fillStyle = accent;
  const totalMain = mainLines.length * fontSize * 0.92;
  const startY = options.sub ? height * 0.42 - totalMain / 2 + fontSize * 0.46 : height * 0.5 - totalMain / 2 + fontSize * 0.46;
  // Liseré sombre sous le texte pour le relief, puis texte lumineux.
  mainLines.forEach((line, i) => {
    ctx.fillStyle = 'rgba(20, 8, 4, 0.8)';
    ctx.shadowBlur = 0;
    ctx.fillText(line, width / 2, startY + i * fontSize * 0.92 + Math.max(1.5, fontSize * 0.035));
  });
  ctx.shadowColor = accent;
  ctx.shadowBlur = fontSize * 0.18;
  ctx.fillStyle = accent;
  mainLines.forEach((line, i) => {
    ctx.fillText(line, width / 2, startY + i * fontSize * 0.92);
  });

  if (options.sub) {
    const subSize = Math.floor(height * 0.12);
    const subY = height * 0.8;
    // Filets et losange de part et d'autre du sous-titre.
    const subW = Math.min(width * 0.34, width / 2 - 24);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(247, 220, 138, 0.45)';
    ctx.lineWidth = Math.max(1.5, height * 0.008);
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(width / 2 + sx * width * 0.24, subY);
      ctx.lineTo(width / 2 + sx * subW, subY);
      ctx.stroke();
      ctx.save();
      ctx.translate(width / 2 + sx * width * 0.22, subY);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = accent;
      ctx.fillRect(-subSize * 0.14, -subSize * 0.14, subSize * 0.28, subSize * 0.28);
      ctx.restore();
    }
    ctx.shadowBlur = subSize * 0.12;
    ctx.shadowColor = options.subColor ?? '#e8c66a';
    ctx.fillStyle = options.subColor ?? '#e8c66a';
    ctx.font = `600 ${subSize}px ${cinzel}`;
    ctx.fillText(options.sub, width / 2, subY);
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
