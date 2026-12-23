import * as THREE from 'three';
import type { RoomDef } from '../../../data/rooms';
import type { SceneKit } from './kit';
import { SUNBED_SPOTS } from '../../../game/seatSpots';

/**
 * Phase 29 — Le Lagon (16e salle) : bassin animé, transats, palmiers et bar à
 * cocktails. Lumière basse bleu-vert, une seule palette, pas de nouvelle lumière.
 */
export function buildLagoonDecor(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2; // 76
  const cz = (b.minZ + b.maxZ) / 2; // 12.5
  const mats = kit.mats;

  // Bassin central : eau bleu-vert peinte (texture de caustiques non éclairée pour
  // garder la teinte froide sous les lumières chaudes de la salle), animée doucement.
  let waterTex: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const ctx = cv.getContext('2d');
    if (ctx) {
      const g = ctx.createLinearGradient(0, 0, 256, 256);
      g.addColorStop(0, '#0c6576');
      g.addColorStop(0.5, '#0e7f8e');
      g.addColorStop(1, '#0a5868');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      ctx.lineCap = 'round';
      for (let i = 0; i < 26; i++) {
        const y = (i * 37) % 256;
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(160,240,235,0.38)' : 'rgba(60,190,195,0.24)';
        ctx.lineWidth = 1.4 + (i % 3) * 0.8;
        ctx.beginPath();
        for (let x = -8; x <= 264; x += 8) {
          const yy = y + Math.sin((x + i * 23) * 0.055) * 5 + Math.sin(x * 0.11 + i) * 2;
          if (x === -8) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(210,255,250,0.35)';
      for (let i = 0; i < 18; i++) ctx.fillRect((i * 53) % 248, (i * 97) % 248, 7, 1.4);
      waterTex = new THREE.CanvasTexture(cv);
      waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;
      waterTex.colorSpace = THREE.SRGBColorSpace;
      kit.track(waterTex);
    }
  }
  // Phase 38 — shader d'eau : dégradé profond → turquoise, caustiques animées et reflets doux
  // (un seul maillage, un seul draw call, même en qualité faible).
  const waterUniforms = { uTime: { value: 0 } };
  const waterMat = kit.track(new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 uv = vUv * vec2(7.0, 5.0);
        float w = sin(uv.x * 2.1 + uTime * 0.85) * 0.5 + sin(uv.y * 3.0 - uTime * 0.65 + sin(uv.x * 1.3) * 1.2) * 0.5;
        float caust = pow(max(0.0, 1.0 - abs(w)), 6.0);
        float caust2 = pow(max(0.0, 1.0 - abs(sin(uv.y * 4.2 + uTime * 1.05 + uv.x * 1.7))), 10.0);
        vec3 deep = vec3(0.030, 0.235, 0.300);
        vec3 shallow = vec3(0.075, 0.520, 0.545);
        vec3 col = mix(deep, shallow, 0.48 + 0.24 * sin(uv.x * 1.3 + uv.y * 1.1 + uTime * 0.28));
        col += vec3(0.52, 0.93, 0.88) * (caust * 0.32 + caust2 * 0.22);
        gl_FragColor = vec4(col, 0.95);
      }
    `,
  }));
  void waterTex;
  const water = kit.box(8.6, 0.08, 6.2, waterMat, cx, 0.16, cz, { cast: false });
  water.name = 'lagoon-water';
  const rim = kit.mat({ color: 0x2b4a52, roughness: 0.35, metalness: 0.2 });
  for (const dx of [-4.5, 4.5]) kit.box(0.34, 0.34, 6.7, rim, cx + dx, 0.17, cz);
  for (const dz of [-3.3, 3.3]) kit.box(9.3, 0.34, 0.34, rim, cx, 0.17, cz + dz);
  kit.obstacleAt(cx, cz, 4.6, 3.4);
  // Lumière douce du bassin (maillage émissif, pas de lumière).
  for (let i = 0; i < 5; i++) kit.sphere(0.09, kit.glow('#8ff7ef', 1.3), cx - 3 + i * 1.5, 0.24, cz + Math.sin(i * 1.7) * 1.6, { seg: 8, cast: false });
  kit.animations.push((_dt, t) => {
    waterUniforms.uTime.value = t;
    water.position.y = 0.16 + Math.sin(t * 1.1) * 0.02;
  });

  // Phase 38 — échelle dorée au bord sud du bassin (lecture immédiate de l'entrée) et
  // point d'interaction « Entrer dans le bassin ».
  for (const dx of [-0.34, 0.34]) {
    kit.cylinder(0.032, 0.032, 1.15, mats.gold, cx + dx, 0.62, cz - 3.22, { seg: 10, cast: false });
    kit.sphere(0.06, mats.goldBright, cx + dx, 1.22, cz - 3.22, { seg: 10, cast: false });
  }
  for (const y of [0.34, 0.64, 0.94]) {
    kit.cylinder(0.024, 0.024, 0.68, mats.gold, cx, y, cz - 3.22, { seg: 8, cast: false }).rotation.z = Math.PI / 2;
  }
  kit.interactable(
    { id: 'lagoon-pool-1', label: '🏊 Entrer dans le bassin du Lagon', poolEntry: true },
    cx,
    1.45,
    cz - 2.9,
  );

  // Quatre transats autour du bassin (bois clair + coussin turquoise), sur les côtés
  // pour laisser l'allée centrale et la vue sur le bassin dégagées depuis l'entrée.
  // Chacun est un siège : E y allonge le joueur (même invite que les tabourets).
  const wood = kit.mat({ color: 0x9a7a55, roughness: 0.8 });
  const cushion = kit.mat({ color: 0x1f8f8a, roughness: 0.9 });
  const half = Math.PI / 2;
  SUNBED_SPOTS.forEach((spot, i) => {
    const dx = spot.x - cx;
    const rot = dx < 0 ? half : -half;
    const g = new THREE.Group();
    g.position.set(spot.x, 0, spot.z);
    g.rotation.y = rot;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 1.7), wood);
    seat.position.y = 0.42; g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.7), wood);
    back.position.set(0, 0.68, -0.85); back.rotation.x = -0.5; g.add(back);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 1.55), cushion);
    pad.position.y = 0.49; g.add(pad);
    g.traverse((o) => { o.userData.static = true; });
    kit.add(g);
    kit.obstacleAt(spot.x, spot.z, 0.5, 0.95);
    kit.interactable({ id: `lagoon-sunbed-${i}`, label: '🛋️ S’allonger sur le transat', seatSunbed: i }, spot.x, 0.78, spot.z - 0.15);
  });

  // Bar à cocktails : comptoir bambou, étagères et quatre tabourets.
  const bx = b.maxX - 3.2;
  kit.box(1.3, 1.0, 7.4, wood, bx, 0.5, cz);
  kit.box(1.5, 0.09, 7.6, mats.whiteMarble, bx, 1.05, cz, { cast: false });
  for (const dz of [-2.6, -0.9, 0.9, 2.6]) {
    kit.cylinder(0.22, 0.22, 0.08, cushion, bx - 1.15, 0.82, cz + dz, { seg: 14 });
    kit.cylinder(0.04, 0.05, 0.78, mats.gold, bx - 1.15, 0.4, cz + dz, { seg: 8 });
    kit.obstacleAt(bx - 1.15, cz + dz, 0.25, 0.25);
  }
  kit.obstacleAt(bx, cz, 0.9, 3.9);
  for (let i = 0; i < 6; i++) {
    const col = ['#ff7ab8', '#ffd166', '#6ee7d8', '#c4b5fd', '#ff9f43', '#7dd3fc'][i]!;
    kit.cylinder(0.06, 0.09, 0.22, kit.glow(col, 0.7), bx - 0.2, 1.24, cz - 2.4 + i * 0.95, { seg: 10, cast: false });
  }

  // Les palmiers Blender de la Phase 33 (p33_palmier) remplacent les anciennes palmes en boîte.
}
