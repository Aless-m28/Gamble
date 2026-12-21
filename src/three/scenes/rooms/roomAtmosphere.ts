import * as THREE from 'three';
import type { RoomDef } from '../../../data/rooms';

/**
 * Phase 38 — poussière dorée et fines étincelles en suspension dans chaque salle.
 * Un seul `THREE.Points` + `ShaderMaterial` par salle : 1 draw call, aucun impact sur
 * la fusion statique ni sur les budgets des tests de salle. Masqué en qualité faible.
 */
export interface DustMotes {
  points: THREE.Points;
  material: THREE.ShaderMaterial;
  geometry: THREE.BufferGeometry;
}

const DUST_VERTEX = /* glsl */ `
  uniform float uTime;
  attribute float aSeed;
  varying float vTwinkle;
  void main() {
    vec3 p = position;
    // Dérive lente et indépendante de chaque grain (aucun calcul côté CPU).
    p.x += sin(uTime * 0.21 + aSeed * 31.0) * 0.32;
    p.y += sin(uTime * 0.16 + aSeed * 17.0) * 0.22;
    p.z += cos(uTime * 0.19 + aSeed * 23.0) * 0.32;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float dist = max(1.0, -mv.z);
    gl_PointSize = clamp((2.2 + aSeed * 3.4) * (4.2 / dist) * 2.2, 1.0, 7.0);
    gl_Position = projectionMatrix * mv;
    // Scintillement doux : certaines particules s'allument brièvement (étincelles).
    float tw = sin(uTime * (0.5 + aSeed * 0.9) + aSeed * 41.0);
    vTwinkle = 0.35 + 0.35 * tw + (aSeed > 0.86 ? 0.55 * max(0.0, sin(uTime * 1.7 + aSeed * 90.0)) : 0.0);
  }
`;

const DUST_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vTwinkle;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    float a = smoothstep(0.5, 0.05, d);
    if (a < 0.01) discard;
    gl_FragColor = vec4(uColor, a * clamp(vTwinkle, 0.0, 1.0) * 0.62);
  }
`;

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry(seed: number): () => number {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createDustMotes(room: RoomDef): DustMotes {
  const b = room.bounds;
  const rng = mulberry(hashString(room.id));
  const count = room.id === 'hall' ? 96 : 60;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const inset = 0.9;
  const maxY = room.id === 'hall' || room.id === 'lagoon' ? 5.4 : 4.2;
  for (let i = 0; i < count; i++) {
    positions[i * 3] = b.minX + inset + rng() * Math.max(0.5, b.maxX - b.minX - inset * 2);
    positions[i * 3 + 1] = 0.55 + rng() * (maxY - 0.55);
    positions[i * 3 + 2] = b.minZ + inset + rng() * Math.max(0.5, b.maxZ - b.minZ - inset * 2);
    seeds[i] = rng();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  // Teinte : or chaud mêlé à la couleur d'accent de la salle (Pirate, Astral, Lagon…).
  const accent = new THREE.Color(room.accent);
  const warm = new THREE.Color(0xffe2a8);
  const color = warm.clone().lerp(accent, 0.42);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: color },
    },
    vertexShader: DUST_VERTEX,
    fragmentShader: DUST_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.name = `Dust_${room.id}`;
  points.frustumCulled = false;
  points.renderOrder = 2;
  // Jamais projetée dans la shadow map statique ni fusionnée par mergeStaticMeshes.
  points.userData.dynamic = true;
  return { points, material, geometry };
}
