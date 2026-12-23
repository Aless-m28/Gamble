import * as THREE from 'three';

/** Textures procédurales des salles, tables et écrans (Phase 3). */

function makeCanvas(width: number, height: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Contexte 2D indisponible');
  return { c, ctx };
}

function toTexture(c: HTMLCanvasElement, repeat = false, anisotropy = 4): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

/** Tapis de feutre (table de jeu) avec un léger grain. */
export function createFeltTexture(base: string, fleck = 'rgba(255,255,255,0.045)'): THREE.CanvasTexture {
  const { c, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const x = (i * 73) % 256;
    const y = (i * 151 + ((i * i) % 17)) % 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(0,0,0,0.055)' : fleck;
    ctx.fillRect(x, y, 2, 2);
  }
  return toTexture(c, true);
}

const ROULETTE_REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

/** Disque de roue européenne : 37 secteurs numérotés (0 vert, rouge/noir). */
export function createRouletteWheelTexture(): THREE.CanvasTexture {
  const size = 512;
  const { c, ctx } = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  const R = size / 2 - 6;
  ctx.fillStyle = '#3a2410';
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();
  // Ordre réel des 37 secteurs sur une roulette européenne.
  const order = [
    0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18,
    29, 7, 28, 12, 35, 3, 26,
  ];
  const pockets = order.length;
  const outer = R * 0.98;
  const inner = R * 0.7;
  for (let i = 0; i < pockets; i++) {
    const start = -Math.PI / 2 + (i / pockets) * Math.PI * 2 - (Math.PI * 2) / pockets / 2;
    const end = start + (Math.PI * 2) / pockets;
    const n = order[i] ?? 0;
    ctx.beginPath();
    ctx.arc(cx, cy, outer, start, end);
    ctx.arc(cx, cy, inner, end, start, true);
    ctx.closePath();
    ctx.fillStyle = n === 0 ? '#0f8a3c' : ROULETTE_REDS.has(n) ? '#c3181f' : '#15151a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212,175,55,0.75)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Numéro.
    const mid = (start + end) / 2;
    const tx = cx + Math.cos(mid) * (inner + (outer - inner) * 0.52);
    const ty = cy + Math.sin(mid) * (inner + (outer - inner) * 0.52);
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(mid + Math.PI / 2);
    ctx.fillStyle = '#fff6dd';
    ctx.font = '700 17px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n), 0, 0);
    ctx.restore();
  }
  // Moyeu doré.
  ctx.beginPath();
  ctx.arc(cx, cy, inner, 0, Math.PI * 2);
  ctx.fillStyle = '#5a3a16';
  ctx.fill();
  ctx.strokeStyle = '#d4a53a';
  ctx.lineWidth = 6;
  ctx.stroke();
  return toTexture(c);
}

/** Tapis de roulette : grille des numéros et mises extérieures. */
export function createRouletteMatTexture(): THREE.CanvasTexture {
  const { c, ctx } = makeCanvas(1024, 512);
  ctx.fillStyle = '#0b5a35';
  ctx.fillRect(0, 0, 1024, 512);
  ctx.strokeStyle = 'rgba(245,225,170,0.9)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 996, 484);
  const x0 = 70;
  const y0 = 70;
  const cw = 84;
  const ch = 84;
  // Zéro.
  ctx.fillStyle = '#12924a';
  ctx.fillRect(x0 - 58, y0, 54, ch * 3);
  ctx.strokeRect(x0 - 58, y0, 54, ch * 3);
  ctx.fillStyle = '#fff6dd';
  ctx.font = '700 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('0', x0 - 31, y0 + ch * 1.5);
  // Numéros 1 à 36 sur 3 rangées × 12 colonnes.
  for (let n = 1; n <= 36; n++) {
    const col = Math.floor((n - 1) / 3);
    const row = (n - 1) % 3;
    const x = x0 + col * cw;
    const y = y0 + row * ch;
    ctx.fillStyle = ROULETTE_REDS.has(n) ? '#b8171e' : '#17171c';
    ctx.fillRect(x, y, cw, ch);
    ctx.strokeStyle = 'rgba(245,225,170,0.75)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, cw, ch);
    ctx.fillStyle = '#fff6dd';
    ctx.font = '700 32px Georgia, serif';
    ctx.fillText(String(n), x + cw / 2, y + ch / 2 + 2);
  }
  // Mises extérieures.
  const labels = ['MANQUE', 'PASSE', 'PAIR', 'IMPAIR', 'ROUGE', 'NOIR'];
  const colors = ['#17171c', '#b8171e', '#17171c', '#b8171e', '#b8171e', '#17171c'];
  const bw = (cw * 12) / 2;
  for (let i = 0; i < 6; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = x0 + col * bw * 2 - 0;
    const y = y0 + 3 * ch + row * 54;
    ctx.fillStyle = colors[i] ?? '#17171c';
    ctx.fillRect(x0 + col * bw, y, bw - 4, 50);
    ctx.strokeStyle = 'rgba(245,225,170,0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x0 + col * bw, y, bw - 4, 50);
    ctx.fillStyle = '#fff6dd';
    ctx.font = '700 26px Georgia, serif';
    ctx.fillText(labels[i] ?? '', x0 + col * bw + bw / 2 - 2, y + 26);
    void x;
  }
  return toTexture(c);
}

/** Tapis de craps : lignes de mise et libellés. */
export function createCrapsMatTexture(): THREE.CanvasTexture {
  const { c, ctx } = makeCanvas(1024, 512);
  ctx.fillStyle = '#0c5e3a';
  ctx.fillRect(0, 0, 1024, 512);
  ctx.strokeStyle = 'rgba(250,232,180,0.92)';
  ctx.lineWidth = 5;
  ctx.strokeRect(16, 16, 992, 480);
  ctx.lineWidth = 3;
  ctx.strokeRect(48, 90, 928, 130);
  ctx.strokeRect(48, 250, 928, 110);
  ctx.fillStyle = '#fff3d0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 44px Georgia, serif';
  ctx.fillText('PASSE  ·  LINE', 512, 58);
  ctx.fillStyle = '#ffd45e';
  ctx.font = '700 38px Georgia, serif';
  ctx.fillText('NE VIENT PAS', 512, 158);
  ctx.fillStyle = '#fff3d0';
  ctx.font = '700 34px Georgia, serif';
  ctx.fillText('FIELD  ·  2  3  4  9  10  11  12', 512, 305);
  ctx.font = '700 30px Georgia, serif';
  ctx.fillStyle = '#9fe0ff';
  ctx.fillText('COME  ·  BIG 6  ·  BIG 8', 512, 420);
  // Cercles de mise.
  for (let i = 0; i < 6; i++) {
    const x = 150 + i * 145;
    ctx.beginPath();
    ctx.arc(x, 172, 42, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(250,232,180,0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  return toTexture(c);
}

/** Tapis de baccarat : Joueur, Banquier, Égalité. */
export function createBaccaratMatTexture(): THREE.CanvasTexture {
  const { c, ctx } = makeCanvas(1024, 512);
  ctx.fillStyle = '#7a0f1e';
  ctx.fillRect(0, 0, 1024, 512);
  ctx.strokeStyle = 'rgba(245,215,140,0.9)';
  ctx.lineWidth = 5;
  ctx.strokeRect(16, 16, 992, 480);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  const zones: Array<[string, number, number, number, string]> = [
    ['JOUEUR', 220, 160, 300, '#1d3fa8'],
    ['BANQUIER', 804, 160, 300, '#b3141f'],
    ['ÉGALITÉ', 512, 360, 260, '#0f7a3e'],
  ];
  for (const [label, x, y, w, color] of zones) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x - w / 2, y - 70, w, 140);
    ctx.strokeStyle = color;
    ctx.strokeRect(x - w / 2, y - 70, w, 140);
    ctx.fillStyle = '#fff3d0';
    ctx.font = '700 48px Georgia, serif';
    ctx.fillText(label, x, y);
  }
  ctx.fillStyle = 'rgba(245,215,140,0.85)';
  ctx.font = 'italic 600 30px Georgia, serif';
  ctx.fillText('ROYALE CASINO · BACCARAT', 512, 250);
  return toTexture(c);
}

/** Écran / panneau LED : titre et lignes de texte sur fond sombre. */
export function createBoardTexture(options: {
  title: string;
  lines: string[];
  accent?: string;
  background?: string;
  width?: number;
  height?: number;
  highlight?: number;
}): THREE.CanvasTexture {
  const width = options.width ?? 768;
  const height = options.height ?? 384;
  const { c, ctx } = makeCanvas(width, height);
  const bg = options.background ?? '#070a14';
  const accent = options.accent ?? '#ffd45e';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, 'rgba(255,255,255,0.06)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  // Phase 22 : fond uni (plus de balayage LED ni de bruit visuel), filet épais discret.
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = Math.max(6, height * 0.02);
  ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, width - ctx.lineWidth * 2, height - ctx.lineWidth * 2);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titleSize = Math.floor(height * 0.15);
  ctx.font = `700 ${titleSize}px Georgia, serif`;
  const widest = Math.max(1, ctx.measureText(options.title).width);
  const fit = Math.min(titleSize, Math.floor((titleSize * width * 0.86) / widest));
  ctx.font = `700 ${fit}px Georgia, serif`;
  ctx.shadowColor = accent;
  ctx.shadowBlur = fit * 0.12;
  ctx.fillStyle = accent;
  ctx.fillText(options.title, width / 2, height * 0.19);
  ctx.shadowBlur = 0;
  const lines = options.lines;
  const top = height * 0.34;
  const avail = height * 0.6;
  const lineH = Math.min(height * 0.15, avail / Math.max(1, lines.length));
  const fs = Math.floor(lineH * 0.68);
  ctx.font = `600 ${fs}px Georgia, 'Times New Roman', serif`;
  lines.forEach((line, i) => {
    const y = top + lineH * i + lineH * 0.42;
    ctx.fillStyle = i === (options.highlight ?? -1) ? '#ffffff' : '#cfe6ff';
    ctx.fillText(line, width / 2, y);
  });
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (const line of lines) void line;
  return toTexture(c);
}

/** Phase 39 — palette de dés achetée à la boutique (sinon dés ivoire historiques). */
export interface DicePalette {
  bg?: string;
  pip?: string;
  edge?: string;
}

/** Face de dé : points noirs sur fond ivoire (ou palette de la boutique). */
export function createDiceFaceTexture(pips: number, palette?: DicePalette): THREE.CanvasTexture {
  const size = 128;
  const { c, ctx } = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size * 0.4, size * 0.35, 8, size * 0.5, size * 0.5, size * 0.75);
  g.addColorStop(0, palette?.bg ?? '#fffdf6');
  g.addColorStop(1, palette ? 'rgba(0,0,0,0.28)' : '#e7dfcd');
  ctx.fillStyle = palette ? (palette.bg ?? '#fffdf6') : g;
  ctx.fillRect(0, 0, size, size);
  if (palette) {
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  ctx.strokeStyle = palette?.edge ?? '#c9b98f';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, size - 6, size - 6);
  const P = [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73], [0.73, 0.27], [0.27, 0.73], [0.5, 0.27], [0.5, 0.73]];
  const layouts: Record<number, number[]> = {
    1: [1],
    2: [0, 2],
    3: [0, 1, 2],
    4: [0, 2, 3, 4],
    5: [0, 2, 3, 4, 1],
    6: [0, 2, 3, 4, 5, 6],
  };
  const dots = layouts[pips] ?? [1];
  for (const i of dots) {
    const pt = P[i] ?? [0.5, 0.5];
    const px = pt[0] ?? 0.5;
    const py = pt[1] ?? 0.5;
    ctx.beginPath();
    ctx.arc(size * px, size * py, size * 0.085, 0, Math.PI * 2);
    ctx.fillStyle = palette ? (palette.pip ?? (pips === 1 ? '#b3141f' : '#17171b')) : (pips === 1 ? '#b3141f' : '#17171b');
    ctx.fill();
  }
  return toTexture(c);
}

/** Phase 39 — style de dos de cartes acheté à la boutique. */
export interface CardBackPalette {
  bg?: string;
  accent?: string;
  pattern?: 'check' | 'stripes' | 'monogram' | 'diamond';
}

/** Carte à jouer (dos ou face). */
export function createCardTexture(face: 'back' | 'ace' | 'king' = 'back', backPalette?: CardBackPalette): THREE.CanvasTexture {
  const w = 96;
  const h = 136;
  const { c, ctx } = makeCanvas(w, h);
  if (face === 'back') {
    ctx.fillStyle = '#f2ead6';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = backPalette?.bg ?? '#8a1220';
    ctx.fillRect(6, 6, w - 12, h - 12);
    ctx.strokeStyle = backPalette?.accent ?? 'rgba(245,215,140,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    const pattern = backPalette?.pattern ?? 'check';
    if (!backPalette || pattern === 'check') {
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 9; j++) {
          if ((i + j) % 2 === 0) {
            ctx.fillStyle = 'rgba(245,215,140,0.35)';
            ctx.fillRect(16 + i * 11, 16 + j * 12, 8, 8);
          }
        }
      }
    } else if (pattern === 'stripes') {
      ctx.fillStyle = backPalette.accent ?? '#f5d78c';
      ctx.globalAlpha = 0.45;
      for (let k = -h; k < w; k += 10) {
        ctx.beginPath();
        ctx.moveTo(k, h - 12);
        ctx.lineTo(k + 22, h - 12);
        ctx.lineTo(k + 22 + 40, 12);
        ctx.lineTo(k + 40, 12);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (pattern === 'diamond') {
      ctx.fillStyle = backPalette.accent ?? '#f5d78c';
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 8; j++) {
          const cx = 22 + i * 13 + (j % 2) * 6;
          const cy = 24 + j * 12;
          ctx.beginPath();
          ctx.moveTo(cx, cy - 4);
          ctx.lineTo(cx + 4, cy);
          ctx.lineTo(cx, cy + 4);
          ctx.lineTo(cx - 4, cy);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    } else {
      // monogramme : médaillon et initiales RC
      ctx.fillStyle = backPalette.accent ?? '#f5d78c';
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 20, 0, Math.PI * 2);
      ctx.strokeStyle = backPalette.accent ?? '#f5d78c';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 17px Georgia, serif';
      ctx.fillText('RC', w / 2, h / 2 + 1);
      ctx.globalAlpha = 1;
    }
  } else {
    ctx.fillStyle = '#fbf7ec';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#cfc3a6';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    const red = face === 'ace';
    ctx.fillStyle = red ? '#c3181f' : '#17171b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 30px Georgia, serif';
    ctx.fillText(face === 'ace' ? 'A' : 'K', 20, 22);
    ctx.font = '700 58px Georgia, serif';
    ctx.fillText(face === 'ace' ? '♥' : '♠', w / 2 + 4, h / 2 + 6);
  }
  return toTexture(c);
}

/** Dimensions et tailles de police de la texture de carte 3D (nettes et lisibles de près). */
export const PLAYING_CARD_TEXTURE = { width: 256, height: 360, rankFont: 62, suitFont: 44, centerFont: 140 } as const;

export interface PlayingCardTextStyle {
  rankFont?: number;
  suitFont?: number;
  centerFont?: number;
}

/** Carte à jouer dynamique (rang + couleur) pour les mains de blackjack, baccarat et poker. */
export function createPlayingCardTexture(rank: string, suit: string, style: PlayingCardTextStyle = {}): THREE.CanvasTexture {
  const w = PLAYING_CARD_TEXTURE.width;
  const h = PLAYING_CARD_TEXTURE.height;
  const rankFont = style.rankFont ?? PLAYING_CARD_TEXTURE.rankFont;
  const suitFont = style.suitFont ?? PLAYING_CARD_TEXTURE.suitFont;
  const centerFont = style.centerFont ?? PLAYING_CARD_TEXTURE.centerFont;
  const { c, ctx } = makeCanvas(w, h);
  const red = suit === '♥' || suit === '♦';
  ctx.fillStyle = '#fbf7ec';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#cfc3a6';
  ctx.lineWidth = 7;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.strokeStyle = 'rgba(160, 145, 112, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(13, 13, w - 26, h - 26);
  ctx.fillStyle = red ? '#c3181f' : '#17171b';
  // Coins lisibles : le rang « 10 » tient dans la marge, le coin bas-droit est pivoté à 180°.
  const drawCorner = (mirror: boolean) => {
    ctx.save();
    if (mirror) {
      ctx.translate(w, h);
      ctx.rotate(Math.PI);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${rankFont}px Georgia, serif`;
    ctx.fillText(rank, 24, 20);
    ctx.font = `700 ${suitFont}px Georgia, serif`;
    ctx.fillText(suit, 27, 20 + rankFont * 1.06);
    ctx.restore();
  };
  drawCorner(false);
  drawCorner(true);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${centerFont}px Georgia, serif`;
  ctx.fillText(suit, w / 2 + 4, h / 2 + 14);
  return toTexture(c, false, 8);
}
