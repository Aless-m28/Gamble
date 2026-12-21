import * as THREE from 'three';
import type { RoomDef } from '../../../data/rooms';
import { instantiateModel } from '../../assets/ModelLibrary';
import { usePersonalJackpot } from '../../../games/personalJackpot';
import { tagLowDetail } from './p32Decor';
import type { SceneKit } from './kit';

/**
 * Phase 34 — Le Studio (17e salle) : plateau télévisé.
 * Gradins, projecteurs, caméras, grand écran et pupitre viennent des GLB
 * Blender `p34_*` (tools/blender/p34.py) avec un repli procédural sinon.
 * Les foyers « détail » (projecteurs, caméras, néons) portent `p32LowHide`
 * pour rester sous 60 draw calls en qualité faible.
 */
const H = 6.5;
const PINK = 0xff4d8d;

/** Tableau lumineux du jackpot personnel, mis à jour en direct (canvas 2D). */
export function addPersonalJackpotBoard(kit: SceneKit, x: number, y: number, z: number, w: number, h: number, rotY = 0): void {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const tex = kit.track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = kit.track(new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: 0xffffff,
    emissiveIntensity: 1.05,
    roughness: 0.35,
    metalness: 0.1,
  }));
  const g = kit.group(x, y, z, rotY);
  const panel = new THREE.Mesh(kit.geo(new THREE.PlaneGeometry(w, h)), mat);
  g.add(panel);
  // Cadre doré + néon rose autour du panneau.
  const frameMat = kit.track(new THREE.MeshStandardMaterial({ color: 0xe8c35e, metalness: 0.9, roughness: 0.28 }));
  const neonMat = kit.track(new THREE.MeshStandardMaterial({ color: PINK, emissive: PINK, emissiveIntensity: 2.4, roughness: 0.3 }));
  for (const sy of [-1, 1]) {
    kit.box(w + 0.14, 0.07, 0.07, frameMat, 0, sy * (h / 2 + 0.035), 0.02, { parent: g, cast: false });
    kit.box(w + 0.02, 0.03, 0.035, neonMat, 0, sy * (h / 2 - 0.045), 0.045, { parent: g, cast: false });
  }
  for (const sx of [-1, 1]) {
    kit.box(0.07, h + 0.14, 0.07, frameMat, sx * (w / 2 + 0.035), 0, 0.02, { parent: g, cast: false });
    kit.box(0.03, h + 0.02, 0.035, neonMat, sx * (w / 2 - 0.045), 0, 0.045, { parent: g, cast: false });
  }
  tagLowDetail(kit, g);

  const draw = (pool: number, wins: number) => {
    const cw = canvas.width;
    const ch = canvas.height;
    const bg = ctx.createLinearGradient(0, 0, cw, ch);
    bg.addColorStop(0, '#1c0d24');
    bg.addColorStop(0.55, '#12081a');
    bg.addColorStop(1, '#250f1c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = 'rgba(255, 77, 141, 0.75)';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, cw - 10, ch - 10);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffb2cf';
    ctx.font = "700 28px Georgia, 'Times New Roman', serif";
    ctx.fillText('JACKPOT PERSONNEL', cw / 2, 54);
    const fmt = new Intl.NumberFormat('fr-FR').format(Math.max(0, Math.round(pool)));
    ctx.fillStyle = '#fff0c4';
    ctx.font = "700 86px 'Courier New', monospace";
    ctx.fillText(fmt, cw / 2, 138);
    ctx.fillStyle = 'rgba(244, 238, 226, 0.68)';
    ctx.font = "700 22px 'Courier New', monospace";
    ctx.fillText(`ROYAL CHIPS · 5 % DES MISES · ${wins} CHUTE${wins > 1 ? 'S' : ''}`, cw / 2, 216);
    tex.needsUpdate = true;
  };
  let last = -1;
  let acc = 0;
  const refresh = () => {
    const s = usePersonalJackpot.getState();
    if (s.pool !== last) {
      last = s.pool;
      draw(s.pool, s.wins);
    }
  };
  refresh();
  kit.animations.push((dt: number) => {
    acc += dt;
    if (acc >= 0.4) {
      acc = 0;
      refresh();
    }
  });
}

function glb(kit: SceneKit, name: 'p34_gradins' | 'p34_projecteur' | 'p34_camera' | 'p34_ecran' | 'p34_pupitre', x: number, y: number, z: number, rotY = 0, scale = 1): THREE.Group | null {
  const model = instantiateModel(name);
  if (!model) return null;
  model.position.set(x, y, z);
  model.rotation.y = rotY;
  model.scale.setScalar(scale);
  kit.add(model);
  return model;
}

/** Construit tout le plateau du Studio (salle 84..96 × 3..22, porte au nord à x=90). */
export function buildStudioDecor(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2; // 90
  const mats = kit.mats;

  // Estrade surélevée : scène de 0,28 m, liseré or et néon rose côté public.
  const stageMat = kit.mat({ color: 0x18121f, roughness: 0.62, metalness: 0.18 });
  kit.box(10.4, 0.28, 9.0, stageMat, cx, 0.14, 17.0);
  kit.box(10.5, 0.05, 0.14, mats.gold, cx, 0.29, 12.48, { cast: false });
  const neon = kit.glow('#ff4d8d', 1.9);
  kit.box(9.8, 0.05, 0.05, neon, cx, 0.12, 12.46, { cast: false });
  // Deux colonnes de scène et arcs de projecteurs décoratifs.
  for (const sx of [-1, 1]) {
    kit.cylinder(0.16, 0.2, H - 0.4, mats.darkMetal, cx + sx * 5.0, (H - 0.4) / 2, 12.9, { seg: 12 });
    kit.cylinder(0.22, 0.22, 0.12, mats.gold, cx + sx * 5.0, 0.36, 12.9, { seg: 14 });
    kit.torus(0.34, 0.045, neon, cx + sx * 5.0, 3.1, 12.9, { rotX: Math.PI / 2, seg: 24, cast: false });
    kit.obstacleAt(cx + sx * 5.0, 12.9, 0.35, 0.35);
  }
  // Bandeau néon vertical entre les colonnes.
  for (let i = 0; i < 5; i++) {
    kit.box(0.08, 0.42, 0.08, neon, cx - 2.2 + i * 1.1, H - 0.75, 13.4, { cast: false });
  }

  // Grand écran (GLB p34_ecran), au fond de la scène, face au public.
  const screen = glb(kit, 'p34_ecran', cx, 3.55, b.maxZ - 0.55, Math.PI, 1);
  if (!screen) {
    kit.box(7.2, 3.9, 0.18, mats.blackMarble, cx, 3.55, b.maxZ - 0.55);
    kit.box(6.6, 3.3, 0.06, kit.glow('#2f7bff', 1.2), cx, 3.55, b.maxZ - 0.68, { cast: false });
    kit.box(7.3, 0.08, 0.1, mats.gold, cx, 5.56, b.maxZ - 0.55, { cast: false });
    kit.box(7.3, 0.08, 0.1, mats.gold, cx, 1.54, b.maxZ - 0.55, { cast: false });
  }

  // Gradins (GLB p34_gradins) de part et d'autre de l'allée centrale, face à la scène.
  const gLeft = glb(kit, 'p34_gradins', 85.8, 0, 8.6, Math.PI / 2, 0.86);
  const gRight = glb(kit, 'p34_gradins', 94.2, 0, 8.6, -Math.PI / 2, 0.86);
  if (!gLeft || !gRight) {
    const velvet = kit.mat({ color: 0x8f1638, roughness: 0.9 });
    for (const sx of [-1, 1]) {
      for (let row = 0; row < 3; row++) {
        kit.box(2.4, 0.34 + row * 0.34, 1.0, mats.blackMarble, cx + sx * 4.0, (0.34 + row * 0.34) / 2, 6.2 + row * 0.9);
        for (let s = 0; s < 3; s++) kit.box(0.56, 0.5, 0.52, velvet, cx + sx * (3.25 + s * 0.76), 0.34 + row * 0.34 + 0.42, 6.5 + row * 0.9, { cast: false });
      }
    }
  }
  kit.obstacleAt(85.8, 8.6, 2.4, 1.7);
  kit.obstacleAt(94.2, 8.6, 2.4, 1.7);

  // Pupitre du Grand Quiz (GLB p34_pupitre) au centre de la scène.
  const desk = glb(kit, 'p34_pupitre', cx, 0.28, 15.5, Math.PI, 1);
  if (!desk) {
    kit.box(2.7, 1.1, 0.6, mats.blackMarble, cx, 0.83, 15.5);
    kit.box(2.9, 0.12, 0.8, mats.gold, cx, 1.38, 15.5, { cast: false });
    kit.box(2.3, 0.08, 0.1, neon, cx, 0.38, 15.18, { cast: false });
  }
  kit.obstacleAt(cx, 15.5, 1.45, 0.55);

  // Trois caméras de télévision (GLB p34_camera) autour de la scène.
  const cameras: Array<[number, number, number, number]> = [
    [86.4, 0, 12.4, 0.55],
    [93.6, 0, 12.25, -0.55],
    [88.15, 0, 18.6, 0.2],
  ];
  for (const [x, y, z, ry] of cameras) {
    const cam = glb(kit, 'p34_camera', x, y, z, ry, 0.95);
    if (cam) {
      tagLowDetail(kit, cam);
    } else {
      kit.cylinder(0.05, 0.07, 1.6, mats.darkMetal, x, 0.9, z, { seg: 8, cast: false });
      kit.box(0.5, 0.36, 0.7, mats.blackMarble, x, 2.0, z, { cast: false });
      kit.cylinder(0.14, 0.16, 0.4, mats.darkMetal, x, 2.0, z - 0.5, { seg: 12, cast: false }).rotation.x = Math.PI / 2;
      kit.sphere(0.05, kit.glow('#ff2f45', 2), x, 2.22, z + 0.1, { seg: 8, cast: false });
    }
    kit.obstacleAt(x, z, 0.45, 0.45);
  }

  // Projecteurs de studio (GLB p34_projecteur) : deux latéraux + un central.
  const projectors: Array<[number, number, number, number]> = [
    [85.6, 0, 19.3, 0.7],
    [94.4, 0, 19.3, -0.7],
    [90.0, 0, 20.4, 0],
  ];
  for (const [x, y, z, ry] of projectors) {
    const proj = glb(kit, 'p34_projecteur', x, y, z, ry, 0.95);
    if (proj) {
      tagLowDetail(kit, proj);
    } else {
      kit.cylinder(0.06, 0.08, 2.2, mats.darkMetal, x, 1.1, z, { seg: 8, cast: false });
      kit.cylinder(0.28, 0.32, 0.6, mats.blackMarble, x, 2.6, z, { seg: 14, cast: false }).rotation.x = 1.0;
      kit.sphere(0.2, kit.glow('#ffe6a8', 2), x, 2.78, z - 0.25, { seg: 10, cast: false });
    }
    kit.obstacleAt(x, z, 0.36, 0.36);
  }

  // Deux rails lumineux au plafond au-dessus du public.
  for (const z of [7.2, 10.2]) {
    kit.box(7.2, 0.07, 0.12, mats.darkMetal, cx, H - 0.55, z, { cast: false });
    for (let i = 0; i < 4; i++) {
      const lamp = kit.sphere(0.11, kit.glow('#ffe6a8', 2.2), cx - 2.4 + i * 1.6, H - 0.72, z, { seg: 10, cast: false });
      lamp.userData = { ...lamp.userData };
      tagLowDetail(kit, lamp);
    }
  }

  // Enseigne lumineuse « EN DIRECT » au-dessus de l'écran.
  kit.sign(['EN DIRECT'], 'LE GRAND QUIZ DU ROYAL', 5.2, 1.15, [cx, 5.86, b.maxZ - 0.5], Math.PI, {
    color: '#ffd1e4',
    subColor: '#ff8fb8',
    emissive: 1.0,
    frame: true,
  });

  // Tableau du jackpot personnel côté ouest du Studio (mur x = 84.4).
  addPersonalJackpotBoard(kit, b.minX + 0.45, 2.75, 16.6, 2.2, 1.1, Math.PI / 2);

  // Tapis central du public et cordons dorés.
  const carpet = kit.mat({ color: 0x5c1026, roughness: 0.95 });
  kit.box(2.4, 0.03, 5.4, carpet, cx, 0.035, 9.4, { cast: false });
  kit.box(2.5, 0.035, 0.08, mats.gold, cx, 0.04, 6.68, { cast: false });
  kit.box(2.5, 0.035, 0.08, mats.gold, cx, 0.04, 12.12, { cast: false });
}
