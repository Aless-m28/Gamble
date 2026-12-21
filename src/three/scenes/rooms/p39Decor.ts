import * as THREE from 'three';
import { createSignTexture } from '../../materials/proceduralTextures';
import { buildSegmentedCharacter } from '../../models/SegmentedCharacter';
import { shop39Item, type OutfitLook } from '../../../games/phase39/shop39';
import type { BoutiqueHallState } from '../../../games/phase39/shop39Store';
import { useShop39Store } from '../../../games/phase39/shop39Store';
import type { SceneKit } from './kit';
import type { RoomDef } from '../../../data/rooms';

/**
 * Phase 39 — décors des trois nouvelles salles (Néon 80, Terrasse Vista, Club High-Roller)
 * et construction 3D des objets achetés à la boutique (hall, salles, avatar, luxe).
 * Tous les shaders sont animés par uTime ; budgets : ~2 lumières et < 55 maillages par salle.
 */

// ============================================================ SHADERS DES NOUVELLES SALLES

const NEON_FLOOR_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NEON_FLOOR_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uBeat;
  varying vec2 vUv;
  float line(vec2 p, float w) {
    vec2 q = abs(fract(p - 0.5) - 0.5);
    return smoothstep(0.5 - w, 0.5, max(q.x, q.y));
  }
  void main() {
    vec2 uv = vUv * 6.0;
    // Damier de la piste : cases magenta et cyan qui pulsent en alternance.
    vec2 cell = floor(uv);
    float checker = mod(cell.x + cell.y, 2.0);
    vec3 colA = vec3(1.0, 0.17, 0.84);
    vec3 colB = vec3(0.13, 0.9, 1.0);
    vec3 base = mix(colA, colB, checker);
    float pulse = 0.55 + 0.35 * sin(uTime * 3.2 + (cell.x + cell.y) * 1.3);
    float grid = line(uv, 0.07);
    vec3 col = base * (0.35 + pulse) + vec3(1.0, 0.85, 1.0) * grid * 0.9;
    // Reflet de boule à facettes : éclat rotatif doux.
    float sweep = 0.5 + 0.5 * sin(uTime * 1.4 + vUv.x * 8.0 + vUv.y * 5.0);
    col += vec3(0.5, 0.3, 0.6) * sweep * 0.25 * uBeat;
    gl_FragColor = vec4(col, 0.94);
  }
`;

const VISTA_SKY_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const VISTA_SKY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uZoom;
  varying vec2 vUv;
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  void main() {
    vec2 uv = vUv;
    // Dégradé nuit : bleu profond en haut, lueur orangée de ville à l'horizon.
    vec3 top = vec3(0.02, 0.04, 0.12);
    vec3 mid = vec3(0.05, 0.12, 0.28);
    vec3 horizon = vec3(0.42, 0.26, 0.32);
    vec3 col = mix(horizon, mid, smoothstep(0.18, 0.5, uv.y));
    col = mix(col, top, smoothstep(0.45, 1.0, uv.y));
    // Étoiles scintillantes.
    vec2 starUv = uv * vec2(46.0, 26.0);
    vec2 id = floor(starUv);
    vec2 f = fract(starUv) - 0.5;
    float rnd = hash(id);
    if (rnd > 0.82) {
      float tw = 0.55 + 0.45 * sin(uTime * (1.2 + rnd * 2.2) + rnd * 40.0);
      float d = length(f);
      float s = smoothstep(0.12 + uZoom * 0.06, 0.02, d) * tw;
      col += vec3(0.85, 0.92, 1.0) * s;
    }
    // Skyline : deux rangs d'immeubles avec fenêtres allumées.
    float row = 0.0;
    float sky = 0.0;
    vec3 lights = vec3(0.0);
    for (int k = 0; k < 2; k++) {
      float scale = k == 0 ? 14.0 : 22.0;
      float baseY = k == 0 ? 0.30 : 0.18;
      float bx = uv.x * scale + float(k) * 3.7;
      float bid = floor(bx);
      float h = baseY + hash(vec2(bid, float(k) + 1.0)) * (k == 0 ? 0.22 : 0.16);
      if (uv.y < h) {
        sky = 1.0;
        row = float(k);
        vec2 wuv = vec2((fract(bx) * 4.0), (uv.y / h) * 9.0);
        vec2 wid = floor(wuv);
        float lit = step(0.52, hash(wid + vec2(bid, float(k) * 7.0)));
        float wf = step(0.25, fract(wuv.x)) * step(fract(wuv.x), 0.75) * step(0.3, fract(wuv.y)) * step(fract(wuv.y), 0.8);
        float warm = hash(wid + 9.1) > 0.5 ? 1.0 : 0.0;
        vec3 wc = mix(vec3(0.45, 0.85, 1.0), vec3(1.0, 0.82, 0.42), warm);
        lights += wc * lit * wf * (0.6 + 0.25 * uZoom);
      }
    }
    vec3 dark = mix(vec3(0.015, 0.02, 0.05), vec3(0.03, 0.05, 0.11), row);
    col = mix(col, dark, sky * 0.94);
    col += lights * (0.85 + uZoom * 0.35);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const GOLD_PANEL_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    // Panneau d'or ondulé : reflets qui glissent lentement.
    float wave = sin(vUv.x * 9.0 + uTime * 0.8) * 0.5 + 0.5;
    float wave2 = sin(vUv.y * 14.0 - uTime * 0.55 + vUv.x * 4.0) * 0.5 + 0.5;
    vec3 deep = vec3(0.28, 0.18, 0.06);
    vec3 bright = vec3(1.0, 0.84, 0.42);
    vec3 col = mix(deep, bright, clamp(wave * 0.55 + wave2 * 0.45, 0.0, 1.0));
    float border = smoothstep(0.06, 0.02, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
    col = mix(col * 0.55, col + vec3(0.25, 0.2, 0.08), border);
    gl_FragColor = vec4(col, 1.0);
  }
`;

function addShaderPanel(
  kit: SceneKit,
  w: number,
  h: number,
  frag: string,
  uniforms: Record<string, { value: number }>,
  x: number,
  y: number,
  z: number,
  rotX = 0,
  rotY = 0,
  update?: (mat: THREE.ShaderMaterial) => void,
): THREE.ShaderMaterial {
  const mat = kit.track(
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, ...uniforms },
      vertexShader: frag === VISTA_SKY_FRAG ? VISTA_SKY_VERT : NEON_FLOOR_VERT,
      fragmentShader: frag,
      transparent: frag === NEON_FLOOR_FRAG,
      depthWrite: frag !== NEON_FLOOR_FRAG,
      side: THREE.DoubleSide,
    }),
  );
  const mesh = kit.plane(w, h, mat, x, y, z, rotX, rotY);
  mesh.userData.dynamic = true;
  kit.animations.push((_dt, elapsed) => {
    mat.uniforms.uTime!.value = elapsed;
    update?.(mat);
  });
  return mat;
}

// ============================================================ NÉON 80

export function buildNeon80Decor(kit: SceneKit, room: RoomDef): void {
  const art = kit.mats;
  void room;
  // Piste de danse : shader damier néon animé (1 maillage).
  addShaderPanel(kit, 5.6, 5.4, NEON_FLOOR_FRAG, { uBeat: { value: 1 } }, 102, 0.045, -13.8, -Math.PI / 2, 0, (mat) => {
    const on = useShop39Store.getState().jukeOn;
    mat.uniforms.uBeat!.value = on ? 1.65 + 0.35 * Math.sin((globalThis.performance?.now() ?? 0) * 0.012) : 0.9;
  });

  // Console DJ + platines + enceintes (mur nord).
  const dark = kit.mat({ color: 0x15101f, roughness: 0.6, metalness: 0.35 });
  const magenta = kit.glow('#ff2bd6', 1.5);
  const cyan = kit.glow('#22e6ff', 1.4);
  const booth = kit.group(102, 0, -25.5, 0);
  kit.box(3.4, 1.05, 0.85, dark, 0, 0.525, 0, { parent: booth });
  kit.box(3.6, 0.08, 0.95, art.gold, 0, 1.08, 0, { parent: booth, cast: false });
  for (const sx of [-0.75, 0.75]) {
    kit.cylinder(0.34, 0.34, 0.05, art.blackMarble, sx, 1.16, 0, { seg: 20, parent: booth, cast: false });
    kit.torus(0.22, 0.03, sx < 0 ? magenta : cyan, sx, 1.21, 0, { rotX: Math.PI / 2, seg: 20, parent: booth, cast: false });
  }
  for (const sx of [-2.1, 2.1]) {
    kit.box(0.7, 1.55, 0.6, dark, sx, 0.78, -0.1, { parent: booth });
    kit.cylinder(0.2, 0.2, 0.05, sx < 0 ? cyan : magenta, sx, 1.05, 0.22, { seg: 14, parent: booth, cast: false }).rotation.x = Math.PI / 2;
  }
  kit.obstacleAt(102, -25.5, 2.45, 0.6);

  // Tubes néon muraux (2 maillages fusionnés).
  kit.box(0.08, 3.2, 0.14, magenta, room.bounds.minX + 0.32, 2.4, -9.5, { cast: false });
  kit.box(0.08, 3.2, 0.14, cyan, room.bounds.minX + 0.32, 2.4, -17.2, { cast: false });
  kit.box(0.08, 3.2, 0.14, cyan, room.bounds.maxX - 0.32, 2.4, -9.5, { cast: false });
  kit.box(0.08, 3.2, 0.14, magenta, room.bounds.maxX - 0.32, 2.4, -17.2, { cast: false });

  // Jukebox néon (mur ouest) : interaction propre à la salle.
  const juke = kit.group(97.25, 0, -8.6, Math.PI / 2);
  kit.box(0.9, 1.5, 0.55, dark, 0, 0.75, 0, { parent: juke });
  kit.box(0.72, 0.5, 0.06, magenta, 0, 1.08, 0.3, { parent: juke, cast: false });
  kit.cylinder(0.2, 0.2, 0.05, cyan, 0, 0.68, 0.3, { seg: 16, parent: juke, cast: false }).rotation.x = Math.PI / 2;
  kit.box(0.9, 0.12, 0.6, art.gold, 0, 0.06, 0, { parent: juke, cast: false });
  kit.obstacleAt(97.25, -8.6, 0.42, 0.55);
  kit.interactable({ id: 'neon80-juke', label: '🎵 Lancer le jukebox néon', p39Action: 'juke' }, 97.25, 1.2, -8.6);

  // Banquettes le long de la piste.
  const velvet = kit.mat({ color: 0x3a1030, roughness: 0.9, metalness: 0.02 });
  for (const sx of [98.0, 106.0]) {
    const sofa = kit.group(sx, 0, -14.2, sx < 102 ? Math.PI / 2 : -Math.PI / 2);
    kit.box(2.2, 0.38, 0.8, velvet, 0, 0.28, 0, { parent: sofa });
    kit.box(2.2, 0.6, 0.16, velvet, 0, 0.74, -0.34, { parent: sofa });
    kit.obstacleAt(sx, -14.2, 0.5, 1.2);
  }

}

// ============================================================ TERRASSE VISTA

export function buildVistaDecor(kit: SceneKit, room: RoomDef): void {
  void room;
  // Ciel de nuit shader + skyline (mur nord vitré).
  addShaderPanel(kit, 11.2, 3.7, VISTA_SKY_FRAG, { uZoom: { value: 0 } }, 114, 2.5, -26.68, 0, 0, (mat) => {
    const on = useShop39Store.getState().scopeOn;
    const cur = mat.uniforms.uZoom!.value;
    mat.uniforms.uZoom!.value = cur + ((on ? 1 : 0) - cur) * 0.08;
  });

  const wood = kit.mat({ color: 0x4a3424, roughness: 0.8, metalness: 0.08 });
  const stone = kit.mat({ color: 0x5c6470, roughness: 0.85, metalness: 0.06 });
  const leaf = kit.mat({ color: 0x1f6b4a, roughness: 0.9, metalness: 0.02, emissive: 0x0a2a1c, emissiveIntensity: 0.35 });
  const warm = kit.glow('#ffcf8a', 1.3);

  // Garde-corps vitré et parapet devant le ciel.
  kit.box(11.2, 0.22, 0.5, stone, 114, 0.11, -26.6, { cast: false });
  kit.box(11.2, 0.06, 0.08, kit.mats.gold, 114, 0.95, -26.45, { cast: false });
  kit.obstacleAt(114, -26.6, 5.6, 0.45);

  // Télescope sur trépied (interaction propre).
  const scope = kit.group(110.6, 0, -23.8, 0.5);
  const metal = kit.mat({ color: 0x2a2f3a, roughness: 0.4, metalness: 0.7 });
  for (const a of [0, 2.094, 4.188]) {
    const leg = kit.cylinder(0.035, 0.045, 1.15, metal, Math.cos(a) * 0.22, 0.55, Math.sin(a) * 0.22, { seg: 8, parent: scope });
    leg.rotation.z = Math.cos(a) * 0.2;
    leg.rotation.x = -Math.sin(a) * 0.2;
  }
  kit.cylinder(0.09, 0.11, 0.55, kit.mats.gold, 0, 1.2, 0, { seg: 14, parent: scope });
  const tube = kit.cylinder(0.11, 0.14, 1.1, metal, 0, 1.5, 0.18, { seg: 16, parent: scope });
  tube.rotation.x = 1.05;
  kit.obstacleAt(110.6, -23.8, 0.4, 0.4);
  kit.interactable({ id: 'vista-scope', label: '🔭 Observer la ville au télescope', p39Action: 'telescope' }, 110.6, 1.55, -23.8);

  // Bar à cocktails le long du mur est.
  const bar = kit.group(118.7, 0, -9.4, 0);
  kit.box(0.9, 1.05, 3.0, wood, 0, 0.525, 0, { parent: bar });
  kit.box(1.0, 0.07, 3.15, kit.mats.gold, 0, 1.09, 0, { parent: bar, cast: false });
  for (let i = 0; i < 5; i++) kit.cylinder(0.05, 0.06, 0.34, i % 2 ? warm : leaf, -0.1, 1.3, -1.1 + i * 0.55, { seg: 8, parent: bar, cast: false });
  kit.obstacleAt(118.7, -9.4, 0.55, 1.6);

  // Deux coins salon + palmiers en bac.
  const fabric = kit.mat({ color: 0xd8d2c4, roughness: 0.92, metalness: 0.02 });
  for (const sx of [110.6, 117.0]) {
    const sofa = kit.group(sx, 0, -13.5, sx < 114 ? 0 : 0);
    kit.box(2.3, 0.36, 0.85, fabric, 0, 0.27, 0, { parent: sofa });
    kit.box(2.3, 0.58, 0.16, fabric, 0, 0.72, 0.36, { parent: sofa });
    for (const ax of [-1, 1]) kit.box(0.14, 0.44, 0.85, fabric, ax * 1.12, 0.5, 0, { parent: sofa });
    kit.obstacleAt(sx, -13.5, 1.25, 0.5);
    kit.cylinder(0.32, 0.38, 0.5, kit.mats.wood, sx + 0.2, 0.25, -11.9, { seg: 12 });
    kit.cylinder(0.06, 0.09, 1.15, wood, sx + 0.2, 1.05, -11.9, { seg: 8 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const frond = kit.box(1.05, 0.05, 0.28, leaf, sx + 0.2 + Math.cos(a) * 0.5, 1.72, -11.9 + Math.sin(a) * 0.5, { cast: false });
      frond.rotation.y = -a;
      frond.rotation.z = -0.42;
    }
  }
  // Guirlande de lumignons entre les deux coins salon.
  for (let i = 0; i < 7; i++) {
    const x = 109.4 + i * (9.2 / 6);
    kit.sphere(0.09, warm, x, 3.72 - Math.sin((i / 6) * Math.PI) * 0.25, -16.2, { seg: 10, cast: false });
  }
}

// ============================================================ CLUB HIGH-ROLLER

export function buildHighrollerDecor(kit: SceneKit, room: RoomDef): void {
  // Panneau d'or ondulé derrière le salon privé (mur sud).
  addShaderPanel(kit, 6.2, 2.9, GOLD_PANEL_FRAG, {}, 114.4, 2.2, 21.65, 0, Math.PI);

  const dark = kit.mat({ color: 0x15120f, roughness: 0.55, metalness: 0.4 });
  const wood = kit.mat({ color: 0x4a2c1a, roughness: 0.75, metalness: 0.12 });
  const velvet = kit.mat({ color: 0x5a1224, roughness: 0.92, metalness: 0.02 });
  const goldSoft = kit.mat({ color: 0xd9b04a, roughness: 0.35, metalness: 0.8, emissive: 0x3a2a08, emissiveIntensity: 0.35 });
  const warm = kit.glow('#ffd88a', 1.25);

  // Colonnes dorées à l'entrée du salon.
  for (const cx of [109.6, 119.0]) {
    kit.cylinder(0.32, 0.36, 4.6, dark, cx, 2.3, 14.6, { seg: 16 });
    kit.cylinder(0.4, 0.4, 0.22, kit.mats.gold, cx, 4.62, 14.6, { seg: 16, cast: false });
    kit.cylinder(0.42, 0.42, 0.2, kit.mats.gold, cx, 0.1, 14.6, { seg: 16, cast: false });
    kit.obstacleAt(cx, 14.6, 0.45, 0.45);
  }

  // Bureau du concierge (mur sud, face à l'entrée).
  const desk = kit.group(108, 0, 20.5, 0);
  kit.box(2.4, 1.08, 0.7, wood, 0, 0.54, 0, { parent: desk });
  kit.box(2.55, 0.08, 0.82, kit.mats.gold, 0, 1.12, 0, { parent: desk, cast: false });
  kit.sphere(0.12, goldSoft, 0.75, 1.24, 0, { seg: 12, parent: desk, cast: false });
  kit.cylinder(0.04, 0.05, 0.2, kit.mats.gold, -0.85, 1.26, 0, { seg: 8, parent: desk, cast: false });
  kit.obstacleAt(108, 20.5, 1.35, 0.45);
  kit.interactable({ id: 'highroller-concierge', label: '🎩 Saluer le concierge du Cercle d’Or', p39Action: 'concierge' }, 108, 1.25, 20.2);

  // Salon privé : tapis, canapé, fauteuils, table basse et petit lustre.
  kit.box(5.0, 0.03, 3.4, kit.mat({ color: 0x3a0c18, roughness: 0.95, metalness: 0.02 }), 114.4, 0.05, 17.4, { cast: false });
  const sofa = kit.group(114.4, 0, 18.6, Math.PI);
  kit.box(2.8, 0.4, 0.95, velvet, 0, 0.3, 0, { parent: sofa });
  kit.box(2.8, 0.62, 0.18, velvet, 0, 0.78, -0.4, { parent: sofa });
  for (const ax of [-1, 1]) kit.box(0.16, 0.5, 0.95, velvet, ax * 1.36, 0.52, 0, { parent: sofa });
  kit.obstacleAt(114.4, 18.6, 1.5, 0.55);
  for (const ax of [111.3, 117.5]) {
    const seat = kit.group(ax, 0, 15.8, ax < 114 ? Math.PI / 2 : -Math.PI / 2);
    kit.box(1.0, 0.38, 0.9, velvet, 0, 0.3, 0, { parent: seat });
    kit.box(0.16, 0.66, 0.9, velvet, -0.46, 0.76, 0, { parent: seat });
    kit.obstacleAt(ax, 15.8, 0.55, 0.55);
  }
  kit.cylinder(0.7, 0.7, 0.08, goldSoft, 114.4, 0.52, 16.6, { seg: 20, cast: false });
  kit.cylinder(0.16, 0.24, 0.48, dark, 114.4, 0.26, 16.6, { seg: 12 });
  kit.obstacleAt(114.4, 16.6, 0.7, 0.7);
  const ch = kit.group(114.4, 0, 17.2, 0);
  kit.cylinder(0.02, 0.02, 1.4, kit.mats.gold, 0, 5.1, 0, { parent: ch, cast: false });
  kit.torus(0.75, 0.035, kit.mats.gold, 0, 4.3, 0, { rotX: Math.PI / 2, seg: 24, parent: ch, cast: false });
  kit.sphere(0.16, warm, 0, 4.16, 0, { seg: 12, parent: ch, cast: false });

  // Bar à champagne (mur est, côté tables).
  const bar = kit.group(119.15, 0, 10.2, 0);
  kit.box(0.85, 1.05, 3.0, wood, 0, 0.525, 0, { parent: bar });
  kit.box(0.95, 0.07, 3.15, kit.mats.gold, 0, 1.09, 0, { parent: bar, cast: false });
  for (let i = 0; i < 6; i++) {
    kit.cylinder(0.05, 0.045, 0.3, i % 2 ? warm : goldSoft, -0.12, 1.28, -1.15 + i * 0.46, { seg: 8, parent: bar, cast: false });
  }
  kit.obstacleAt(119.15, 10.2, 0.52, 1.6);

  // Tapis de passage vers les tables.
  kit.box(2.2, 0.02, 9.0, kit.mat({ color: 0x2a1a0c, roughness: 0.96, metalness: 0.02 }), 104.2, 0.04, 13.4, { cast: false });
  void room;
  void dark;
}

// ============================================================ BOUTIQUE : CONSTRUCTEURS 3D

export interface BoutiqueBuild {
  group: THREE.Group;
  materials: THREE.Material[];
  geos: THREE.BufferGeometry[];
  /** Fusionnable par mergeStaticMeshes (décors et luxe) ; l'avatar garde ses couleurs par sommet. */
  merge: boolean;
}

function makeBuilder(x: number, y: number, z: number, rotY = 0): {
  group: THREE.Group;
  materials: THREE.Material[];
  geos: THREE.BufferGeometry[];
  mat: (color: THREE.ColorRepresentation, opts?: { emissive?: THREE.ColorRepresentation; ei?: number; rough?: number; metal?: number; opacity?: number; transparent?: boolean }) => THREE.MeshStandardMaterial;
  add: (geo: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], px: number, py: number, pz: number, rx?: number, ry?: number, rz?: number, sx?: number, sy?: number, sz?: number) => THREE.Mesh;
} {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;
  const materials: THREE.Material[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mat: ReturnType<typeof makeBuilder>['mat'] = (color, opts = {}) => {
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.rough ?? 0.62,
      metalness: opts.metal ?? 0.18,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.ei ?? 0,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
    });
    materials.push(m);
    return m;
  };
  const add: ReturnType<typeof makeBuilder>['add'] = (geo, material, px, py, pz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(px, py, pz);
    mesh.rotation.set(rx, ry, rz);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  return { group, materials, geos, mat, add };
}

const BOX = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const CYL = (rt: number, rb: number, h: number, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg);
const SPH = (r: number, seg = 12) => new THREE.SphereGeometry(r, seg, Math.max(8, Math.floor(seg * 0.75)));

/** Position et rotation des décors du hall / des salles (hors murs et allées). */
const DECOR_PLACEMENT: Record<string, { x: number; z: number; ry: number }> = {
  'hall-statue-argent': { x: 13.5, z: 4.9, ry: Math.atan2(-13.5, 8.1) },
  'hall-statue-or': { x: 13.5, z: 4.9, ry: Math.atan2(-13.5, 8.1) },
  'hall-fontaine': { x: -13.4, z: 4.9, ry: Math.atan2(13.4, 8.1) },
  'hall-fontaine-doree': { x: -13.4, z: 4.9, ry: Math.atan2(13.4, 8.1) },
  'hall-cheminee': { x: 15.25, z: 9.8, ry: -Math.PI / 2 },
  'hall-cheminee-marbre': { x: 15.25, z: 9.8, ry: -Math.PI / 2 },
  'hall-enseigne': { x: -6.5, z: 3.52, ry: 0 },
  'hall-enseigne-neon': { x: -6.5, z: 3.52, ry: 0 },
  'hall-tapis-royal': { x: 0, z: 13.2, ry: 0 },
  'hall-tapis-etoile': { x: 0, z: 13.2, ry: 0 },
  'hall-tableau-roi': { x: 6.4, z: 3.5, ry: 0 },
  'hall-tableau-nuit': { x: 6.4, z: 3.5, ry: 0 },
  'hall-lustre-cristal': { x: 0, z: 13.2, ry: 0 },
  'hall-lustre-imperial': { x: 0, z: 13.2, ry: 0 },
  'deco-neon80-totem': { x: 97.35, z: -25.2, ry: Math.PI / 2 },
  'deco-vista-lanternes': { x: 115.4, z: -25.3, ry: 0 },
  'deco-highroller-buste': { x: 97.6, z: 20.3, ry: Math.PI / 2 },
  // Luxe
  'luxe-buste': { x: -13.8, z: 8.4, ry: Math.PI / 2 },
  'luxe-voiture': { x: -12.9, z: 13.2, ry: 0 },
  'luxe-diamant': { x: -3.2, z: 19.2, ry: 0 },
  'luxe-jet': { x: 10.4, z: 8.2, ry: 0 },
  'luxe-suite': { x: 11.2, z: 13.6, ry: 0 },
};

/** Construit un décor ou une pièce de luxe acheté (hall ou salle). */
export function buildBoutiqueHallItem(itemId: string): BoutiqueBuild | null {
  const item = shop39Item(itemId);
  const place = DECOR_PLACEMENT[itemId];
  if (!item || !place) return null;
  const color = item.decor?.color ?? '#d4af37';
  const accent = item.decor?.accent ?? '#f6d77a';
  const b = makeBuilder(place.x, 0, place.z, place.ry);
  const { mat, add } = b;
  const marble = mat('#d9d2c4', { rough: 0.45, metal: 0.08 });
  const darkStone = mat('#23202a', { rough: 0.55, metal: 0.2 });
  const main = mat(color, { emissive: color, ei: 0.12, rough: 0.42, metal: 0.55 });
  const glowAccent = mat(accent, { emissive: accent, ei: 1.05, rough: 0.4, metal: 0.1 });
  const gold = mat('#d4af37', { rough: 0.32, metal: 0.85, emissive: '#3a2a08', ei: 0.4 });
  const velvetRed = mat('#7a1024', { rough: 0.92, metal: 0.02 });
  const water = mat('#3f9cff', { emissive: '#3f9cff', ei: 0.6, rough: 0.2, metal: 0.3, transparent: true, opacity: 0.85 });

  switch (itemId) {
    // ---------------------------------------------------------------- Décors du hall
    case 'hall-statue-argent':
    case 'hall-statue-or': {
      add(CYL(0.62, 0.72, 0.34, 20), darkStone, 0, 0.17, 0);
      add(CYL(0.54, 0.58, 0.14, 20), gold, 0, 0.41, 0);
      add(CYL(0.34, 0.46, 1.35, 18), main, 0, 1.16, 0);
      add(BOX(0.86, 0.3, 0.34), main, 0, 1.72, 0);
      add(SPH(0.25, 16), main, 0, 2.16, 0);
      add(CYL(0.3, 0.36, 0.12, 16), main, 0, 1.92, 0);
      add(CYL(0.06, 0.08, 0.55, 10), main, -0.5, 1.22, 0.08).rotation.z = 0.35;
      add(CYL(0.09, 0.09, 0.22, 12), glowAccent, 0.32, 1.68, 0.42);
      break;
    }
    case 'hall-fontaine':
    case 'hall-fontaine-doree': {
      add(CYL(1.0, 1.12, 0.42, 24), marble, 0, 0.21, 0);
      add(CYL(0.9, 0.96, 0.12, 24), water, 0, 0.46, 0);
      add(CYL(0.22, 0.3, 0.95, 16), marble, 0, 0.95, 0);
      add(CYL(0.56, 0.24, 0.16, 20), marble, 0, 1.48, 0);
      add(CYL(0.5, 0.54, 0.05, 20), water, 0, 1.55, 0);
      add(CYL(0.09, 0.2, 0.95, 12), glowAccent, 0, 1.98, 0);
      add(SPH(0.2, 14), glowAccent, 0, 2.52, 0);
      break;
    }
    case 'hall-cheminee':
    case 'hall-cheminee-marbre': {
      add(BOX(2.9, 2.4, 0.36), main, 0, 1.2, 0);
      add(BOX(1.9, 1.35, 0.16), darkStone, 0, 0.7, 0.2);
      add(BOX(3.15, 0.24, 0.62), marble, 0, 2.52, 0.16);
      add(BOX(3.0, 0.12, 0.5), gold, 0, 2.72, 0.12);
      add(CYL(0.14, 0.1, 0.62, 10), glowAccent, -0.34, 0.5, 0.18);
      add(CYL(0.13, 0.09, 0.7, 10), glowAccent, 0.28, 0.55, 0.2);
      add(SPH(0.2, 12), glowAccent, 0, 0.34, 0.2);
      break;
    }
    case 'hall-enseigne':
    case 'hall-enseigne-neon': {
      add(BOX(4.2, 1.25, 0.14), darkStone, 0, 0, 0);
      const tex = createSignTexture({
        lines: [itemId === 'hall-enseigne-neon' ? 'JACKPOT' : 'ROYALE'],
        sub: itemId === 'hall-enseigne-neon' ? 'NÉON 80 · SALLE DES JEUX' : 'CASINO · HALL PRINCIPAL',
        width: 768,
        height: 288,
        background: itemId === 'hall-enseigne-neon' ? '#12041c' : '#0b060c',
        color,
        subColor: accent,
        border: true,
      });
      const signMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 1.15, roughness: 0.4, metalness: 0.1 });
      b.materials.push(signMat);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 1.12), signMat);
      plane.position.set(0, 0, 0.08);
      b.geos.push(plane.geometry);
      b.group.add(plane);
      break;
    }
    case 'hall-tapis-royal':
    case 'hall-tapis-etoile': {
      add(BOX(5.2, 0.025, 7.6), main, 0, 0.055, 0);
      add(BOX(4.4, 0.03, 1.1), gold, 0, 0.062, 0);
      add(BOX(1.1, 0.03, 6.4), gold, 0, 0.062, 0);
      add(CYL(0.9, 0.9, 0.028, 24), glowAccent, 0, 0.064, 0);
      break;
    }
    case 'hall-tableau-roi':
    case 'hall-tableau-nuit': {
      add(BOX(2.7, 1.8, 0.12), gold, 0, 0, 0);
      add(BOX(2.35, 1.45, 0.05), main, 0, 0, 0.07);
      add(SPH(0.34, 14), glowAccent, 0.4, 0.2, 0.1, 0, 0, 0, 1, 1, 0.2);
      add(CYL(0.5, 0.5, 0.03, 18), darkStone, -0.5, -0.3, 0.1, Math.PI / 2, 0, 0);
      break;
    }
    case 'hall-lustre-cristal':
    case 'hall-lustre-imperial': {
      add(CYL(0.035, 0.035, 1.5, 8), gold, 0, 5.0, 0);
      const big = itemId === 'hall-lustre-imperial';
      add(new THREE.TorusGeometry(big ? 1.35 : 1.05, 0.06, 8, 28), gold, 0, 4.05, 0, Math.PI / 2, 0, 0);
      add(new THREE.TorusGeometry(big ? 0.8 : 0.62, 0.045, 8, 24), gold, 0, 4.32, 0, Math.PI / 2, 0, 0);
      add(SPH(big ? 0.3 : 0.24, 14), glowAccent, 0, 4.16, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = big ? 1.35 : 1.05;
        add(SPH(0.09, 8), glowAccent, Math.cos(a) * r, 3.92, Math.sin(a) * r);
      }
      break;
    }
    // ---------------------------------------------------------------- Décors de salle
    case 'deco-neon80-totem': {
      add(BOX(0.55, 2.9, 0.5), darkStone, 0, 1.45, 0);
      add(BOX(0.4, 2.2, 0.08), glowAccent, 0, 1.55, 0.28);
      add(BOX(0.16, 2.2, 0.1), main, 0, 1.55, 0.32);
      add(BOX(0.7, 0.16, 0.62), gold, 0, 0.08, 0);
      add(BOX(0.7, 0.16, 0.62), gold, 0, 2.92, 0);
      break;
    }
    case 'deco-vista-lanternes': {
      add(BOX(5.2, 0.05, 0.05), darkStone, 0, 3.95, 0);
      for (let i = 0; i < 5; i++) {
        const x = -2.2 + i * 1.1;
        add(SPH(0.15, 12), glowAccent, x, 3.78 - Math.sin((i / 4) * Math.PI) * 0.22, 0);
        add(CYL(0.05, 0.05, 0.16, 6), gold, x, 3.94, 0);
      }
      break;
    }
    case 'deco-highroller-buste': {
      add(CYL(0.55, 0.65, 1.15, 18), darkStone, 0, 0.575, 0);
      add(CYL(0.6, 0.6, 0.12, 18), gold, 0, 1.21, 0);
      add(BOX(0.8, 0.34, 0.36), main, 0, 1.5, 0);
      add(CYL(0.22, 0.32, 0.34, 14), main, 0, 1.82, 0);
      add(SPH(0.24, 14), main, 0, 2.2, 0);
      add(BOX(0.2, 0.06, 0.06), glowAccent, 0, 1.52, 0.2);
      break;
    }
    // ---------------------------------------------------------------- Luxe
    case 'luxe-buste': {
      add(CYL(0.85, 0.95, 1.25, 20), darkStone, 0, 0.625, 0);
      add(CYL(0.9, 0.9, 0.14, 20), gold, 0, 1.32, 0);
      add(BOX(1.3, 0.55, 0.55), gold, 0, 1.82, 0);
      add(CYL(0.36, 0.56, 0.55, 18), gold, 0, 2.36, 0);
      add(SPH(0.4, 18), gold, 0, 3.02, 0);
      add(BOX(0.5, 0.12, 0.16), glowAccent, 0.72, 1.7, 0);
      break;
    }
    case 'luxe-voiture': {
      add(BOX(2.5, 0.12, 4.7), darkStone, 0, 0.06, 0);
      add(BOX(2.35, 0.06, 1.2), glowAccent, 0, 0.13, -2.05, 0, 0, 0);
      const body = mat('#c8102e', { rough: 0.25, metal: 0.75, emissive: '#3a0308', ei: 0.4 });
      const glass = mat('#0b0e16', { rough: 0.15, metal: 0.6, emissive: '#38cfff', ei: 0.12 });
      add(BOX(1.72, 0.46, 3.8), body, 0, 0.56, 0);
      add(BOX(1.44, 0.46, 1.9), glass, 0, 1.0, -0.1);
      add(BOX(1.5, 0.08, 1.6), body, 0, 1.25, -0.15);
      add(BOX(1.8, 0.12, 0.5), body, 0, 0.42, 1.95);
      add(BOX(1.8, 0.12, 0.5), body, 0, 0.42, -1.95);
      for (const sx of [-0.92, 0.92]) {
        for (const sz of [-1.25, 1.25]) {
          add(CYL(0.34, 0.34, 0.24, 16), mat('#111114', { rough: 0.8, metal: 0.1 }), sx, 0.34, sz, 0, 0, Math.PI / 2);
          add(CYL(0.18, 0.18, 0.26, 12), gold, sx, 0.34, sz, 0, 0, Math.PI / 2);
        }
      }
      add(SPH(0.09, 10), glowAccent, -0.55, 0.62, 1.92);
      add(SPH(0.09, 10), glowAccent, 0.55, 0.62, 1.92);
      break;
    }
    case 'luxe-diamant': {
      add(CYL(0.72, 0.82, 0.95, 18), darkStone, 0, 0.475, 0);
      add(CYL(0.78, 0.78, 0.1, 18), gold, 0, 1.0, 0);
      add(SPH(0.5, 16), water, 0, 1.48, 0, 0, 0, 0, 1, 1.05, 1);
      add(new THREE.SphereGeometry(0.27, 4, 2), glowAccent, 0, 1.48, 0, 0, Math.PI / 4, 0);
      add(SPH(0.08, 8), glowAccent, 0.6, 2.0, 0.1);
      break;
    }
    case 'luxe-jet': {
      add(BOX(4.8, 0.14, 3.2), darkStone, 0, 0.07, 0);
      add(BOX(4.2, 0.05, 2.4), glowAccent, 0, 0.145, 0);
      const hull = mat('#f4f7fb', { rough: 0.3, metal: 0.55, emissive: '#1a2a3a', ei: 0.15 });
      const stripe = mat('#38cfff', { emissive: '#38cfff', ei: 0.7, rough: 0.35, metal: 0.2 });
      add(CYL(0.44, 0.44, 3.1, 18), hull, -0.1, 1.0, 0, 0, 0, Math.PI / 2);
      add(CYL(0.07, 0.44, 0.95, 18), hull, 1.9, 1.0, 0, 0, 0, -Math.PI / 2);
      add(CYL(0.36, 0.2, 0.7, 16), hull, -1.95, 1.12, 0, 0, 0, Math.PI / 2);
      add(BOX(1.05, 0.07, 2.9), hull, -0.2, 1.0, 0);
      add(BOX(0.5, 0.75, 0.08), hull, -1.75, 1.55, 0);
      add(BOX(0.14, 0.1, 2.6), stripe, 0.25, 1.0, 0);
      add(CYL(0.2, 0.22, 0.7, 14), darkStone, -0.7, 0.72, 1.05, 0, 0, Math.PI / 2);
      add(CYL(0.2, 0.22, 0.7, 14), darkStone, -0.7, 0.72, -1.05, 0, 0, Math.PI / 2);
      for (let i = 0; i < 5; i++) add(SPH(0.07, 8), glowAccent, 0.5 + i * 0.24, 1.14, 0.44);
      for (let i = 0; i < 5; i++) add(SPH(0.07, 8), glowAccent, 0.5 + i * 0.24, 1.14, -0.44);
      break;
    }
    case 'luxe-suite': {
      add(BOX(3.6, 0.1, 2.8), darkStone, 0, 0.06, 0);
      add(BOX(3.1, 2.3, 0.16), main, 0, 1.4, -1.25);
      add(BOX(3.3, 0.16, 0.24), gold, 0, 2.62, -1.2);
      add(BOX(3.3, 0.2, 0.24), gold, 0, 0.2, -1.2);
      add(BOX(2.2, 0.42, 0.85), velvetRed, -0.35, 0.42, 0.35);
      add(BOX(2.2, 0.62, 0.18), velvetRed, -0.35, 0.9, 0.02);
      add(BOX(0.18, 0.52, 0.85), velvetRed, -1.4, 0.66, 0.35);
      add(BOX(0.18, 0.52, 0.85), velvetRed, 0.7, 0.66, 0.35);
      add(CYL(0.45, 0.45, 0.08, 18), gold, -0.35, 0.62, 0.95);
      add(CYL(0.12, 0.18, 0.5, 12), darkStone, -0.35, 0.36, 0.95);
      add(CYL(0.5, 0.5, 0.04, 18), glowAccent, 1.1, 1.55, 0.0, 0, 0, 0, 1, 1, 1);
      add(SPH(0.12, 10), glowAccent, -0.35, 2.45, 0.2);
      add(CYL(0.025, 0.025, 0.5, 8), gold, -0.35, 2.72, 0.2);
      break;
    }
    default:
      return null;
  }
  return { group: b.group, materials: b.materials, geos: b.geos, merge: true };
}

type PieceBuild = { materials: THREE.Material[]; geos: THREE.BufferGeometry[] };

/** Accessoire construit dans le repère local de son parent (tête, bras droit ou torse du personnage). */
function addOutfitPiece(
  parent: THREE.Object3D,
  look: OutfitLook | undefined,
  slot: 'chapeau' | 'lunettes' | 'montre' | 'bijou',
): PieceBuild | null {
  if (!look) return null;
  const b = makeBuilder(0, 0, 0, 0);
  b.group.name = `Boutique_accessoire_${slot}`;
  const { mat, add } = b;
  const c1 = look.color ?? 0xd4af37;
  const c2 = look.color2 ?? 0xffffff;
  const main = mat(c1, { rough: 0.45, metal: 0.45, emissive: c1, ei: 0.08 });
  const acc = mat(c2, { rough: 0.35, metal: 0.6, emissive: c2, ei: 0.22 });
  // Repères locaux : tête (pivot du cou à l'origine : yeux y ≈ 0,19, sommet du crâne y ≈ 0,31),
  // bras droit (épaule à l'origine, poignet y ≈ −0,40), torse (hanches à l'origine : poitrine y ≈ 0,43–0,55).
  if (slot === 'chapeau') {
    const isCrown = look.color === 0xf2c14e && (look.color2 === 0xb0182e || look.color2 === 0x7a1c2c);
    if (look.color === 0xff2bd6) {
      // Casquette néon : calotte + visière.
      add(new THREE.SphereGeometry(0.165, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), main, 0, 0.225, 0);
      add(BOX(0.24, 0.025, 0.16), acc, 0, 0.24, 0.19);
    } else if (look.color === 0x0b0b0e) {
      // Haut-de-forme.
      add(CYL(0.28, 0.29, 0.035, 18), main, 0, 0.3, 0);
      add(CYL(0.19, 0.16, 0.36, 18), main, 0, 0.495, 0);
      add(CYL(0.195, 0.195, 0.05, 18), acc, 0, 0.345, 0);
    } else if (isCrown) {
      // Couronne : anneau + pointes + rubis.
      add(new THREE.TorusGeometry(0.16, 0.032, 8, 18), main, 0, 0.305, 0, Math.PI / 2, 0, 0);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        add(new THREE.ConeGeometry(0.045, 0.16, 8), main, Math.cos(a) * 0.16, 0.395, Math.sin(a) * 0.16);
        add(SPH(0.03, 8), acc, Math.cos(a) * 0.16, 0.495, Math.sin(a) * 0.16);
      }
    } else {
      // Fedora : bord large + calotte + ruban.
      add(CYL(0.28, 0.3, 0.03, 18), main, 0, 0.3, 0);
      add(CYL(0.16, 0.19, 0.17, 16), main, 0, 0.405, 0);
      add(CYL(0.195, 0.195, 0.045, 16), acc, 0, 0.335, 0);
    }
  } else if (slot === 'lunettes') {
    for (const sx of [-0.07, 0.07]) {
      add(BOX(0.105, 0.06, 0.03), main, sx, 0.19, 0.158);
      add(BOX(0.08, 0.04, 0.012), acc, sx, 0.19, 0.176);
      add(BOX(0.02, 0.02, 0.15), main, sx * 1.72, 0.2, 0.08);
    }
    add(BOX(0.04, 0.02, 0.02), main, 0, 0.2, 0.17);
  } else if (slot === 'montre') {
    // Poignet droit : bracelet + cadran (bras vers -Y, cadran côté extérieur +X).
    add(new THREE.TorusGeometry(0.06, 0.018, 8, 14), main, 0, -0.405, 0, Math.PI / 2, 0, 0);
    add(CYL(0.04, 0.04, 0.022, 12), acc, 0.064, -0.405, 0, 0, 0, Math.PI / 2);
  } else {
    if (look.color === 0xb0182e) {
      // Broche rubis au revers gauche.
      add(SPH(0.045, 10), main, -0.11, 0.49, 0.176, 0, 0, 0, 1, 1, 0.5);
      add(new THREE.TorusGeometry(0.055, 0.012, 6, 12), acc, -0.11, 0.49, 0.172);
    } else {
      // Chaîne en or autour du cou.
      add(new THREE.TorusGeometry(0.115, 0.018, 8, 16), main, 0, 0.52, 0.04, -1.05, 0, 0);
      add(SPH(0.035, 8), acc, 0, 0.425, 0.16);
    }
  }
  parent.add(b.group);
  return { materials: b.materials, geos: b.geos };
}

/** Construit l'avatar exposé au hall avec sa tenue et ses accessoires équipés. */
export function buildBoutiqueAvatar(avatar: BoutiqueHallState['avatar']): BoutiqueBuild | null {
  const place = { x: 14.4, z: 12.8, ry: -Math.PI / 2 };
  const tenue = shop39Item(avatar.tenue)?.outfit;
  const b = makeBuilder(place.x, 0, place.z, place.ry);
  // Estrade du mannequin.
  const baseMat = b.mat('#1a1622', { rough: 0.5, metal: 0.3 });
  const trimMat = b.mat('#d4af37', { rough: 0.32, metal: 0.85, emissive: '#3a2a08', ei: 0.5 });
  b.add(CYL(0.72, 0.8, 0.16, 24), baseMat, 0, 0.08, 0);
  b.add(CYL(0.6, 0.62, 0.08, 24), trimMat, 0, 0.2, 0);
  b.add(new THREE.TorusGeometry(0.45, 0.03, 8, 24), trimMat, 0, 1.75, 0, Math.PI / 2, 0, 0);

  // Personnage segmenté en qualité faible (6 maillages, matériau partagé) avec la palette de la tenue.
  const override: Record<string, number> = {};
  if (tenue?.suit !== undefined) override.suit = tenue.suit;
  if (tenue?.vest !== undefined) override.vest = tenue.vest;
  if (tenue?.shirt !== undefined) override.shirt = tenue.shirt;
  if (tenue?.tie !== undefined) override.tie = tenue.tie;
  const char = buildSegmentedCharacter('walker', {
    palette: 0,
    variant: 2,
    low: true,
    paletteOverride: Object.keys(override).length ? override : undefined,
  });
  char.group.position.set(0, 0.24, 0);
  char.group.rotation.y = 0.12;
  b.group.add(char.group);

  const pieces: Array<PieceBuild | null> = [
    addOutfitPiece(char.parts.head, avatar.chapeau ? shop39Item(avatar.chapeau)?.outfit : undefined, 'chapeau'),
    addOutfitPiece(char.parts.head, avatar.lunettes ? shop39Item(avatar.lunettes)?.outfit : undefined, 'lunettes'),
    addOutfitPiece(char.parts.armR, avatar.montre ? shop39Item(avatar.montre)?.outfit : undefined, 'montre'),
    addOutfitPiece(char.parts.torso, avatar.bijou ? shop39Item(avatar.bijou)?.outfit : undefined, 'bijou'),
  ];
  for (const p of pieces) {
    if (!p) continue;
    b.materials.push(...p.materials);
    b.geos.push(...p.geos);
  }

  // Les accessoires sont fusionnés entre eux (mêmes matériaux) mais l'avatar reste non fusionné.
  return { group: b.group, materials: b.materials, geos: b.geos, merge: false };
}
