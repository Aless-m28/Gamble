import * as THREE from 'three';

/**
 * Phase 37 — personnages en corps segmentés (croupiers et bots).
 *
 * Chaque personnage est un squelette de pivots articulés :
 *   root ─┬─ torse (bassin → épaules) ─┬─ tête (cou → visage, cheveux, yeux…)
 *         │                             ├─ épaule G → coude G → main G
 *         │                             └─ épaule D → coude D → main D
 *         ├─ hanche G → genou G (jambe + chaussure)
 *         └─ hanche D → genou D
 *
 * Les sous-parties rigides d'un même segment (veste, gilet, chemise, nœud
 * papillon, boutons, visage, doigts…) sont fusionnées en UN maillage à couleurs
 * par sommet : un segment = un draw call (12 debout en version détaillée,
 * 10 assis, 6 en qualité faible). Les géométries sont mises en cache et
 * partagées entre personnages identiques. Étape 6 : les personnages assis ont
 * désormais des jambes complètes (cuisses sur l'assise, tibias verticaux,
 * pieds au sol) et les jambes debout sont ancrées à hauteur de hanche.
 *
 * Phase 47 : volumes galbés (LatheGeometry), visage sculpté et six looks de tenue.
 * Les volumes sont dans SegmentedCharacterParts/Heads/Limbs.
 */

export type SegmentedRole = 'dealer' | 'walker' | 'bot-sit';

/** Six looks : costume noir, bleu nuit, bordeaux, croupier à gilet, robe, chemise. */
export type { SegmentedLook, SegmentedPalette } from './SegmentedCharacterParts';

/** Les six looks disponibles (cycle par défaut des bots et des croupiers). */
export const SEGMENTED_LOOKS: readonly SegmentedLook[] = ['black', 'navy', 'burgundy', 'vest', 'dress', 'shirt'];

/** Plafond de segments (maillages) d'un personnage : 12 debout, 10 assis, 6 en faible. */
export const SEGMENTED_MAX_SEGMENTS = 12;

/** Palettes variées (peaux, cheveux, yeux, tenues) pour des visages et des costumes différents. */
export const SEGMENTED_PALETTES: readonly SegmentedPalette[] = [
  { skin: 0xf0c9a4, hair: 0x2a1a12, eyes: 0x4a6fa5, suit: 0x1c2333, vest: 0xb3141f, shirt: 0xf4f1ea, tie: 0xe0b84a },
  { skin: 0xc99268, hair: 0x120d0a, eyes: 0x3b2a1a, suit: 0x3a1d2c, vest: 0xd4a53a, shirt: 0xf4f1ea, tie: 0x7a1f2b },
  { skin: 0x8d5a3b, hair: 0x0e0c0c, eyes: 0x2e1b10, suit: 0x103b2e, vest: 0x1f6b52, shirt: 0xe8dcc0, tie: 0x0f4a38 },
  { skin: 0xe7b891, hair: 0x5a3a1c, eyes: 0x3d7a4f, suit: 0x2b2440, vest: 0x8a6cff, shirt: 0xf4f1ea, tie: 0x8a6cff },
  { skin: 0xf3d3b3, hair: 0xb8863f, eyes: 0x4a6fa5, suit: 0x4a2a12, vest: 0xffb347, shirt: 0xf4f1ea, tie: 0x20160e },
  { skin: 0xc99268, hair: 0x9a9a9a, eyes: 0x3b2a1a, suit: 0x1a3d55, vest: 0x9fe0ff, shirt: 0xf4f1ea, tie: 0x123246 },
  { skin: 0x6f452b, hair: 0x1a1210, eyes: 0x2e1b10, suit: 0x26262e, vest: 0xe8e2d2, shirt: 0xffffff, tie: 0xb3141f },
  { skin: 0xf0c9a4, hair: 0xc0392b, eyes: 0x3d7a4f, suit: 0x2e1a12, vest: 0xb3141f, shirt: 0xf4f1ea, tie: 0xd4a53a },
];

/** Tenue de croupier : smoking noir, gilet bordeaux, nœud papillon doré. */
const DEALER_OVERRIDE: Partial<SegmentedPalette> = { suit: 0x16161c, vest: 0x7a0f1e, shirt: 0xf4f1ea, tie: 0xe0b84a };

export interface SegmentedParts {
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  foreL: THREE.Group | null;
  foreR: THREE.Group | null;
  handL: THREE.Group | null;
  handR: THREE.Group | null;
  legL: THREE.Group | null;
  legR: THREE.Group | null;
  shinL: THREE.Group | null;
  shinR: THREE.Group | null;
}

export interface SegmentedCharacter {
  group: THREE.Group;
  parts: SegmentedParts;
  role: SegmentedRole;
  low: boolean;
  /** Nombre de segments (maillages) du personnage. */
  segments: number;
}

/** Hauteur de hanche (m) du personnage debout (1,74 m au total). */
export const SEGMENTED_HIP_Y = 0.855;

/** Étape 6 — hauteur du pivot de bassin d'un personnage assis (assise ≈ 0,515 m). */
export const SEGMENTED_SEAT_Y = 0.56;

import { torsoGeometry, mix } from './SegmentedCharacterParts';
import { headGeometry, lowHeadGeometry, lowTorsoGeometry } from './SegmentedCharacterHeads';
import {
  upperArmGeometry, foreArmGeometry, handGeometry, thighGeometry, shinGeometry,
  simpleArmGeometry, simpleLegGeometry, seatedLegGeometry,
} from './SegmentedCharacterLimbs';
import type { SegmentedPalette, SegmentedLook } from './SegmentedCharacterParts';
import { createReliefNormalMap } from '../materials/phase32Textures';

/** Look par défaut : gilet pour un croupier, cycle des six looks pour les autres rôles. */
function resolveLook(role: SegmentedRole, paletteIndex: number, variant: number, look?: SegmentedLook): SegmentedLook {
  if (look) return role === 'bot-sit' && look === 'dress' ? 'shirt' : look;
  if (role === 'dealer') return 'vest';
  const seq = SEGMENTED_LOOKS;
  const i = (((variant + paletteIndex) % seq.length) + seq.length) % seq.length;
  const chosen = seq[i]!;
  // Étape 6 : une robe longue traverserait l'assise et le sol une fois assise → tenue sans jupe au sol.
  if (role === 'bot-sit' && chosen === 'dress') return 'shirt';
  return chosen;
}

/** Couleurs effectives d'un look (appliquées à la palette avant l'éventuel paletteOverride). */
function applyLook(pal: SegmentedPalette, look: SegmentedLook, role: SegmentedRole): SegmentedPalette {
  switch (look) {
    case 'black':
      return { ...pal, suit: 0x15161c, vest: mix(pal.vest, 0x23252d, 0.4), shirt: 0xf4f1ea, tie: pal.tie };
    case 'navy':
      return { ...pal, suit: 0x16294b, vest: 0x1e3a66, shirt: 0xf2f0ea, tie: pal.tie };
    case 'burgundy':
      return { ...pal, suit: 0x4d1826, vest: 0x6a2131, shirt: 0xf4eee4, tie: pal.tie };
    case 'vest':
      return { ...pal, suit: 0x16161c, vest: role === 'dealer' ? pal.vest : mix(pal.vest, 0x2a2a30, 0.2), shirt: 0xf5f2ea, tie: 0xe0b84a };
    case 'dress':
      return { ...pal, suit: pal.vest, vest: pal.vest, shirt: pal.skin, tie: 0xe7c15a };
    case 'shirt':
    default:
      return { ...pal, suit: 0x1b1d27, vest: pal.shirt, shirt: pal.shirt, tie: pal.skin };
  }
}

// ---------------------------------------------------------------- cache

const geoCache = new Map<string, Record<string, THREE.BufferGeometry>>();

function geometriesFor(role: SegmentedRole, look: SegmentedLook, pal: SegmentedPalette, paletteIndex: number, variant: number, low: boolean, overrideTag = ''): Record<string, THREE.BufferGeometry> {
  const hairStyle = ((variant % 4) + 4) % 4;
  const facialHair = role !== 'dealer' && variant % 5 === 4;
  const key = `${role}|${look}|${paletteIndex}|${variant % 10}|${low ? 'l' : 'd'}${overrideTag ? `|${overrideTag}` : ''}`;
  const hit = geoCache.get(key);
  if (hit) return hit;
  const bowTie = look !== 'dress' && look !== 'shirt' && (role === 'dealer' || variant % 3 === 0);
  const pocket = look === 'dress' ? 0xe7c15a : mix(pal.vest, 0xffffff, 0.55);
  const sit = role === 'bot-sit';
  const g: Record<string, THREE.BufferGeometry> = {
    torso: low ? lowTorsoGeometry(pal, look, bowTie, pocket) : torsoGeometry(pal, look, bowTie, pocket),
    head: low ? lowHeadGeometry(pal, hairStyle, facialHair) : headGeometry(pal, hairStyle, facialHair),
  };
  if (low) {
    g.simpleArm = simpleArmGeometry(pal, look);
  } else {
    g.upperArm = upperArmGeometry(pal, look);
    g.foreArm = foreArmGeometry(pal, look);
    g.handL = handGeometry(pal, -1);
    g.handR = handGeometry(pal, 1);
  }
  if (sit) {
    g.seatedLeg = seatedLegGeometry(pal, look, low);
  } else if (low) {
    g.simpleLeg = simpleLegGeometry(pal, look);
  } else {
    g.thigh = thighGeometry(pal, look);
    g.shin = shinGeometry(pal, look);
  }
  geoCache.set(key, g);
  return g;
}

/**
 * Étape 4 — matériaux réalistes des personnages (un seul appel par segment) :
 * grain de peau / trame de tissu par normal map, sheen sur les étoffes, clearcoat
 * léger sur les tenues, et réponse métal/poli variable selon la couleur de sommet
 * (laiton des boutons et bijoux, smoking mat, chemise satinée, peau satinée).
 */
// Générée uniquement dans le navigateur : les tests Node importent ce module sans DOM.
const characterNormal = typeof document !== 'undefined'
  ? createReliefNormalMap({ seed: 83, strength: 0.75, weave: 0.55, grain: 0.95, size: 256 })
  : null;
characterNormal?.repeat.set(2.4, 2.4);
const matDetailed = new THREE.MeshPhysicalMaterial({
  vertexColors: true,
  normalMap: characterNormal,
  normalScale: new THREE.Vector2(0.34, 0.34),
  roughness: 0.52,
  metalness: 0.06,
  clearcoat: 0.16,
  clearcoatRoughness: 0.42,
  sheen: 0.6,
  sheenColor: new THREE.Color(0xa07a62),
  sheenRoughness: 0.62,
  envMapIntensity: 1.18,
});
matDetailed.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <roughnessmap_fragment>',
    `#include <roughnessmap_fragment>
    #ifdef USE_COLOR
      float segLum = dot(vColor.rgb, vec3(0.299, 0.587, 0.114));
      float segGold = smoothstep(0.38, 0.5, vColor.r - vColor.b) * smoothstep(0.45, 0.65, vColor.r);
      float segDark = smoothstep(0.32, 0.08, segLum) * (1.0 - segGold);
      float segLight = smoothstep(0.62, 0.9, segLum) * (1.0 - segGold);
      roughnessFactor = mix(roughnessFactor, 0.84, segDark);
      roughnessFactor = mix(roughnessFactor, 0.62, segLight);
      roughnessFactor = mix(roughnessFactor, 0.2, segGold);
    #endif`,
  );
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <metalnessmap_fragment>',
    `#include <metalnessmap_fragment>
    #ifdef USE_COLOR
      float segGoldM = smoothstep(0.38, 0.5, vColor.r - vColor.b) * smoothstep(0.45, 0.65, vColor.r);
      metalnessFactor = mix(metalnessFactor, 0.95, segGoldM);
    #endif`,
  );
};
matDetailed.customProgramCacheKey = () => 'segmented-pbr-v1';

/** Qualité faible : même teinte par sommet, sans normal map ni shader dédié (coût minimal). */
const matLow = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.62, metalness: 0.02, envMapIntensity: 0.68,
  // Étape 6 : léger appoint chaud pour que les PNJ assis restent lisibles dans les salles sombres.
  emissive: 0x14110e, emissiveIntensity: 0.32,
});

/** Matériaux assombris (même rendu, couleur multipliée) pour les personnages très éclairés. */
const shadeCache = new Map<string, THREE.Material>();
function materialFor(low: boolean, shade: number): THREE.Material {
  const k = Math.max(0.1, Math.min(1, shade));
  if (k >= 0.999) return low ? matLow : matDetailed;
  const key = `${low ? 'l' : 'd'}:${k.toFixed(2)}`;
  let mat = shadeCache.get(key);
  if (!mat) {
    if (low) {
      mat = matLow.clone();
    } else {
      mat = matDetailed.clone();
      mat.onBeforeCompile = matDetailed.onBeforeCompile;
      mat.customProgramCacheKey = matDetailed.customProgramCacheKey;
    }
    (mat as THREE.MeshStandardMaterial).color.setScalar(k);
    shadeCache.set(key, mat);
  }
  return mat;
}

function addMesh(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, cast: boolean): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = false;
  m.frustumCulled = true;
  parent.add(m);
  return m;
}

export interface SegmentedOptions {
  /** Index de palette (0..7). */
  palette?: number;
  /** Variante (coiffure, nœud papillon/cravate, moustache). */
  variant?: number;
  /** Version simplifiée (qualité faible) : 6 segments au lieu de 12. */
  low?: boolean;
  /** Phase 39 — tenue personnalisée (avatar de la boutique) : remplace des couleurs de la palette. */
  paletteOverride?: Partial<SegmentedPalette>;
  /** Phase 47 — look de tenue (costume noir, bleu nuit, bordeaux, gilet, robe, chemise). Optionnel. */
  look?: SegmentedLook;
  /** Étape 6 — silhouette : corpulence (largeur, échelle 1 = référence) et hauteur (échelle 1 = référence). */
  girth?: number;
  height?: number;
  /** Étape 7 — assombrissement de la tenue (0..1) pour rester sous le seuil de bloom des salles très éclairées. */
  shade?: number;
}

/**
 * Construit un personnage segmenté prêt à animer. `role: 'bot-sit'` donne un
 * personnage assis complet : torse, tête, bras posés vers la table et jambes
 * pliées (cuisses sur l'assise, tibias verticaux, pieds au sol) ; le pivot du
 * torse et des hanches est à 0,56 m (hauteur d'assise).
 */
export function buildSegmentedCharacter(role: SegmentedRole, opts: SegmentedOptions = {}): SegmentedCharacter {
  const paletteIndex = Math.max(0, Math.min(SEGMENTED_PALETTES.length - 1, opts.palette ?? 0));
  const variant = opts.variant ?? paletteIndex;
  const low = !!opts.low;
  const look = resolveLook(role, paletteIndex, variant, opts.look);
  const basePal = SEGMENTED_PALETTES[paletteIndex]!;
  const dealerBase: SegmentedPalette = role === 'dealer' ? { ...basePal, ...DEALER_OVERRIDE } : { ...basePal };
  let pal: SegmentedPalette = applyLook(dealerBase, look, role);
  if (opts.paletteOverride) pal = { ...pal, ...opts.paletteOverride };
  const overrideTag = opts.paletteOverride ? Object.entries(opts.paletteOverride).map(([k, v]) => `${k}${v}`).join('') : '';
  const geo = geometriesFor(role, look, pal, paletteIndex, variant, low, overrideTag);
  const mat = materialFor(low, opts.shade ?? 1);
  const cast = role !== 'bot-sit';
  const sit = role === 'bot-sit';
  let segments = 0;

  const group = new THREE.Group();
  group.name = `Segmented_${role}`;

  const torsoPivot = new THREE.Group();
  torsoPivot.name = 'hips';
  torsoPivot.position.set(0, sit ? SEGMENTED_SEAT_Y : SEGMENTED_HIP_Y, 0);
  group.add(torsoPivot);
  addMesh(geo.torso!, mat, torsoPivot, cast);
  segments += 1;

  const headPivot = new THREE.Group();
  headPivot.name = 'neck';
  headPivot.position.set(0, 0.585, 0.012);
  torsoPivot.add(headPivot);
  addMesh(geo.head!, mat, headPivot, cast);
  segments += 1;

  const makeArm = (side: 'L' | 'R'): { shoulder: THREE.Group; elbow: THREE.Group | null; hand: THREE.Group | null } => {
    const sx = side === 'L' ? -1 : 1;
    const shoulder = new THREE.Group();
    shoulder.name = `shoulder${side}`;
    shoulder.position.set(sx * 0.245, 0.497, 0);
    torsoPivot.add(shoulder);
    if (low) {
      addMesh(geo.simpleArm!, mat, shoulder, cast);
      segments += 1;
      return { shoulder, elbow: null, hand: null };
    }
    addMesh(geo.upperArm!, mat, shoulder, cast);
    segments += 1;
    const elbow = new THREE.Group();
    elbow.name = `elbow${side}`;
    elbow.position.set(0, -0.27, 0);
    shoulder.add(elbow);
    addMesh(geo.foreArm!, mat, elbow, cast);
    segments += 1;
    const hand = new THREE.Group();
    hand.name = `hand${side}`;
    hand.position.set(0, -0.25, 0);
    elbow.add(hand);
    addMesh(side === 'L' ? geo.handL! : geo.handR!, mat, hand, cast);
    segments += 1;
    return { shoulder, elbow, hand };
  };
  const armL = makeArm('L');
  const armR = makeArm('R');
  if (sit) {
    // Étape 6 — pose d'assise par défaut : avant-bras posés sur le tapis, coudes légèrement rentrés
    // (les appelants — tables de jeu, multi — peuvent ensuite les animer).
    armL.shoulder.rotation.set(-1.22, 0.1, 0.16);
    armR.shoulder.rotation.set(-1.22, -0.1, -0.16);
    if (armL.elbow) armL.elbow.rotation.x = -1.05;
    if (armR.elbow) armR.elbow.rotation.x = -1.05;
  }

  let legL: THREE.Group;
  let legR: THREE.Group;
  let shinL: THREE.Group | null = null;
  let shinR: THREE.Group | null = null;
  if (sit) {
    // Étape 6 : jambes assises complètes (une pièce fusionnée par jambe, pieds au sol).
    const makeSeated = (side: 'L' | 'R'): THREE.Group => {
      const sx = side === 'L' ? -1 : 1;
      const hip = new THREE.Group();
      hip.name = `hip${side}`;
      hip.position.set(sx * 0.095, SEGMENTED_SEAT_Y, 0);
      group.add(hip);
      addMesh(geo.seatedLeg!, mat, hip, false);
      segments += 1;
      return hip;
    };
    legL = makeSeated('L');
    legR = makeSeated('R');
  } else {
    const makeLeg = (side: 'L' | 'R'): { hip: THREE.Group; knee: THREE.Group | null } => {
      const sx = side === 'L' ? -1 : 1;
      const hip = new THREE.Group();
      hip.name = `hip${side}`;
      // Étape 6 : les jambes debout s'ancrent à hauteur de hanche (et non au sol), sinon elles passaient sous le plancher.
      hip.position.set(sx * 0.098, SEGMENTED_HIP_Y, 0);
      group.add(hip);
      if (low) {
        addMesh(geo.simpleLeg!, mat, hip, cast);
        segments += 1;
        return { hip, knee: null };
      }
      addMesh(geo.thigh!, mat, hip, cast);
      segments += 1;
      const knee = new THREE.Group();
      knee.name = `knee${side}`;
      knee.position.set(0, -0.43, 0);
      hip.add(knee);
      addMesh(geo.shin!, mat, knee, cast);
      segments += 1;
      return { hip, knee };
    };
    const l = makeLeg('L');
    const r = makeLeg('R');
    legL = l.hip;
    legR = r.hip;
    shinL = l.knee;
    shinR = r.knee;
  }

  // Étape 6 — silhouettes variées : taille et corpulence (échelle douce, pieds toujours au sol).
  const girth = Math.max(0.86, Math.min(1.12, opts.girth ?? 1));
  const height = Math.max(0.9, Math.min(1.1, opts.height ?? 1));
  if (girth !== 1 || height !== 1) group.scale.set(girth, height, girth);

  return {
    group,
    role,
    low,
    segments,
    parts: {
      torso: torsoPivot,
      head: headPivot,
      armL: armL.shoulder,
      armR: armR.shoulder,
      foreL: armL.elbow,
      foreR: armR.elbow,
      handL: armL.hand,
      handR: armR.hand,
      legL,
      legR,
      shinL,
      shinR,
    },
  };
}

/** Nombre de segments attendu (pour les tests et le budget). */
export function segmentedSegmentCount(role: SegmentedRole, low: boolean): number {
  if (low) return 6;
  return role === 'bot-sit' ? 10 : 12;
}

/** Remet un personnage debout dans sa pose de repos (bras le long du corps). */
export function resetStandingPose(parts: SegmentedParts): void {
  for (const a of [parts.armL, parts.armR]) a.rotation.set(0, 0, 0);
  for (const f of [parts.foreL, parts.foreR]) if (f) f.rotation.set(0, 0, 0);
  for (const h of [parts.handL, parts.handR]) if (h) h.rotation.set(0, 0, 0);
  for (const l of [parts.legL, parts.legR]) if (l) l.rotation.set(0, 0, 0);
  for (const s of [parts.shinL, parts.shinR]) if (s) s.rotation.set(0, 0, 0);
  parts.torso.rotation.set(0, 0, 0);
  parts.head.rotation.set(0, 0, 0);
}
