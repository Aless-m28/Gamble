import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SlotMachineConfig } from '../../slots/types';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import { createCurvedTileGeometry, createSymbolStripAtlas } from '../materials/symbolTextures';
import type { PaylineLayout } from './SlotPaylines';
import { SlotPunter } from './slotPunter';
import { useSlotStore } from '../../slots/slotStore';
import { ROOM_JACKPOT_KEY, sharedJackpot } from '../../data/machines/phase23';
import { useWallet } from '../../economy/walletStore';

export interface SlotPlacement {
  position: [number, number];
  rotationY: number;
  /** Conservé pour compatibilité : aucune lumière ponctuelle par machine en Phase 23. */
  light?: boolean;
}

interface ReelState {
  spinner: THREE.Group;
  phi: number;
  startPhi: number;
  targetPhi: number;
  duration: number;
  elapsed: number;
  spinning: boolean;
  stopIndex: number;
}

export const REEL_RADIUS = 0.3;
export const REEL_Y = 1.42;
export const REEL_Z = 0.08;
export const SLOT_OPENING_HEIGHT = 0.7;
/** Face avant du verre fumé et plan des lignes de paiement (devant la vitre). */
export const SLOT_GLASS_FRONT_Z = 0.406;
export const SLOT_PAYLINE_Z = 0.414;
const WIDTH_3 = 1.02;
const WIDTH_5 = 1.5;
const REEL_DURATIONS = [1.2, 1.55, 1.9, 2.2, 2.48] as const;

/**
 * Phase 23 — famille unique de meubles : marbre noir, laiton, verre fumé et
 * un accent propre à chaque machine (couleur, enseigne, ornement).
 * Les géométries statiques du corps sont partagées entre machines de même largeur.
 */
interface StaticGeometries {
  body: THREE.BufferGeometry;
  gold: THREE.BufferGeometry;
  accent: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
}

const staticGeoCache = new Map<number, StaticGeometries>();

function boxGeo(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Fusion de géométrie impossible');
  return merged;
}

/** Fusionne des géométries de tout type en géométries non indexées (mélange sûr). */
function mergeFlat(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = parts.map((p) => {
    const f = p.index ? p.toNonIndexed() : p.clone();
    if (!f.getAttribute('uv')) {
      const count = f.getAttribute('position').count;
      f.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (!f.getAttribute('normal')) f.computeVertexNormals();
    return f;
  });
  if (!flat.every((g) => g.getAttribute('uv'))) {
    for (const g of flat) g.dispose();
    throw new Error('Attribut UV manquant');
  }
  const merged = mergeGeometries(flat, false);
  for (const g of flat) g.dispose();
  if (!merged) throw new Error('Fusion de géométrie impossible');
  return merged;
}

function reelCountOf(config: SlotMachineConfig): number {
  return config.reels === 5 ? 5 : 3;
}

export interface SlotBox {
  name: string;
  w: number;
  h: number;
  d: number;
  x: number;
  y: number;
  z: number;
}

/**
 * Coffre évidé de la machine : une niche ouverte devant les rouleaux (montants
 * latéraux, linteau, caisson bas, fond derrière les rouleaux) pour que les trois
 * rangées de symboles soient visibles à travers la vitre.
 */
export function slotBodyParts(reels: number): { width: number; openingW: number; spacing: number; boxes: SlotBox[] } {
  const width = reels === 5 ? WIDTH_5 : WIDTH_3;
  const openingW = width - 0.26;
  const sideW = (width - openingW) / 2;
  const depth = 0.72;
  const boxes: SlotBox[] = [
    // Fond de niche : avant à z = -0,24, derrière les rouleaux (dos des rouleaux à z = -0,22).
    { name: 'back', w: openingW, h: 1.84, d: 0.12, x: 0, y: 1.04, z: -0.3 },
    { name: 'left', w: sideW, h: 1.84, d: depth, x: -(openingW / 2 + sideW / 2), y: 1.04, z: 0 },
    { name: 'right', w: sideW, h: 1.84, d: depth, x: openingW / 2 + sideW / 2, y: 1.04, z: 0 },
    // Couronnement plus haut : il porte le grand panneau-enseigne encadré d'or.
    { name: 'crown', w: width + 0.04, h: 0.56, d: 0.76, x: 0, y: 2.25, z: 0 },
    // Linteau au-dessus de l'ouverture (haut de niche à 1,77 m).
    { name: 'lintel', w: openingW, h: 0.19, d: depth, x: 0, y: REEL_Y + SLOT_OPENING_HEIGHT / 2 + 0.095, z: 0 },
    // Caisson bas sous l'ouverture (bas de niche à 1,07 m).
    { name: 'base', w: openingW, h: 0.95, d: depth, x: 0, y: REEL_Y - SLOT_OPENING_HEIGHT / 2 - 0.475, z: 0 },
  ];
  return { width, openingW, spacing: openingW / reels, boxes };
}

function staticGeometries(reels: number): StaticGeometries {
  const cached = staticGeoCache.get(reels);
  if (cached) return cached;
  const { width, openingW, boxes } = slotBodyParts(reels);
  const frameZ = 0.375;

  // Marbre noir : armoire évidée autour de la niche des rouleaux.
  const bodyParts = boxes.map((b) => boxGeo(b.w, b.h, b.d, b.x, b.y, b.z));

  // Laiton : plinthe, bandeaux, cadre de la fenêtre et encadrement d'écran.
  const goldParts = [
    boxGeo(width + 0.1, 0.1, 0.86, 0, 0.05, 0),
    boxGeo(width + 0.02, 0.04, 0.76, 0, 0.12, 0),
    boxGeo(width + 0.06, 0.045, 0.8, 0, 2.545, 0),
    boxGeo(openingW + 0.08, 0.04, 0.05, 0, REEL_Y + 0.37, frameZ),
    boxGeo(openingW + 0.08, 0.04, 0.05, 0, REEL_Y - 0.37, frameZ),
    boxGeo(0.04, 0.78, 0.05, -(openingW / 2 + 0.02), REEL_Y, frameZ),
    boxGeo(0.04, 0.78, 0.05, openingW / 2 + 0.02, REEL_Y, frameZ),
    boxGeo(width - 0.18, 0.025, 0.03, 0, 1.99, 0.39),
    boxGeo(width - 0.2, 0.02, 0.02, 0, 1.99, 0.39),
  ];

  // Accent : deux liserés latéraux et un bandeau (teinte propre à chaque machine).
  const accentParts = [
    boxGeo(0.026, 1.5, 0.05, -(width / 2 + 0.013), 1.2, 0.3),
    boxGeo(0.026, 1.5, 0.05, width / 2 + 0.013, 1.2, 0.3),
    boxGeo(width - 0.34, 0.035, 0.03, 0, 2.575, 0.405),
  ];

  // Verre fumé : une seule vitre devant les rouleaux (avant à z = 0,406).
  const glassParts = [boxGeo(openingW, 0.68, 0.016, 0, REEL_Y, 0.398)];

  const geo: StaticGeometries = {
    body: mergeParts(bodyParts),
    gold: mergeParts(goldParts),
    accent: mergeParts(accentParts),
    glass: mergeParts(glassParts),
  };
  staticGeoCache.set(reels, geo);
  return geo;
}

/**
 * Ornement de sommet propre à chaque machine (couronne, pièce, 7, planète…).
 * Fusionné dans la géométrie d'accent de la machine : identité visuelle
 * immédiatement reconnaissable sans aucun appel de dessin supplémentaire.
 */
function crestGeometry(id: string): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const baseY = 2.74;
  const z = 0.08;
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const add = (geo: THREE.BufferGeometry, x: number, y: number, zz: number, rx = 0, ry = 0, rz = 0): void => {
    euler.set(rx, ry, rz);
    quat.setFromEuler(euler);
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, zz), quat, new THREE.Vector3(1, 1, 1)));
    parts.push(geo);
  };
  const sphere = (r: number) => new THREE.SphereGeometry(r, 10, 8);
  const cone = (r: number, h: number, seg = 8) => new THREE.ConeGeometry(r, h, seg);
  switch (id) {
    case 'classic-slots':
      for (const sx of [-1, 0, 1]) add(sphere(sx === 0 ? 0.1 : 0.075), sx * 0.22, baseY + (sx === 0 ? 0.07 : 0), z);
      break;
    case 'golden-fortune':
      add(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 16), 0, baseY + 0.06, z, Math.PI / 2, 0, 0);
      add(cone(0.07, 0.2, 4), -0.27, baseY + 0.04, z, 0, 0, 0.35);
      add(cone(0.07, 0.2, 4), 0.27, baseY + 0.04, z, 0, 0, -0.35);
      break;
    case 'lucky-seven':
      add(new THREE.BoxGeometry(0.34, 0.07, 0.07), 0, baseY + 0.17, z);
      add(new THREE.BoxGeometry(0.09, 0.34, 0.07), 0.02, baseY + 0.04, z, 0, 0, 0.5);
      break;
    case 'royal-diamonds':
      add(new THREE.OctahedronGeometry(0.16, 0), 0, baseY + 0.09, z);
      add(cone(0.045, 0.22, 6), -0.27, baseY + 0.03, z);
      add(cone(0.045, 0.22, 6), 0.27, baseY + 0.03, z);
      break;
    case 'neon-nights':
      add(new THREE.TorusGeometry(0.16, 0.03, 6, 20), 0, baseY + 0.07, z);
      add(new THREE.TorusGeometry(0.09, 0.022, 6, 14, Math.PI * 1.3), 0, baseY + 0.07, z + 0.03, 0, 0, 0.6);
      break;
    case 'cosmic-jackpot':
      add(sphere(0.12), 0, baseY + 0.08, z);
      add(new THREE.TorusGeometry(0.22, 0.025, 6, 22), 0, baseY + 0.08, z, Math.PI / 2.4, 0, 0);
      break;
    case 'royal-five':
      for (let i = 0; i < 5; i++) {
        const x = (i - 2) * 0.25;
        add(new THREE.OctahedronGeometry(0.07, 0), x, baseY + 0.06 + (i === 2 ? 0.06 : 0), z);
      }
      break;
    case 'double-bonus':
      add(new THREE.OctahedronGeometry(0.11, 0), -0.15, baseY + 0.08, z);
      add(new THREE.OctahedronGeometry(0.11, 0), 0.15, baseY + 0.08, z);
      break;
    case 'pirate-gold':
      add(sphere(0.12), 0, baseY + 0.08, z);
      add(cone(0.24, 0.12, 3), 0, baseY + 0.25, z);
      break;
    case 'las-vegas-retro':
      add(new THREE.TorusGeometry(0.17, 0.035, 6, 20), 0, baseY + 0.08, z);
      add(sphere(0.07), 0, baseY + 0.08, z);
      break;
    case 'expanding-crown':
      for (const sx of [-1, 0, 1]) add(cone(0.07, 0.22, 6), sx * 0.2, baseY + 0.08 + (sx === 0 ? 0.05 : 0), z);
      add(new THREE.BoxGeometry(0.46, 0.05, 0.08), 0, baseY - 0.02, z);
      break;
    case 'shared-jackpot':
      add(new THREE.TorusGeometry(0.17, 0.035, 6, 20), 0, baseY + 0.08, z);
      add(sphere(0.08), 0, baseY + 0.08, z);
      break;
    default:
      add(new THREE.OctahedronGeometry(0.14, 0), 0, baseY + 0.08, z);
      break;
  }
  const merged = mergeFlat(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/** Point UV blanc réservé dans le coin de la texture basse qualité. */
const WHITE_UV: [number, number] = [0.004, 0.004];

/** Copie une géométrie avec couleur par sommet et UV fixe (texture unie). */
function colorize(src: THREE.BufferGeometry, color: THREE.Color, uvPoint: [number, number] | null = WHITE_UV): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  if (uvPoint) {
    const uv = g.getAttribute('uv');
    if (!uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    const uva = g.getAttribute('uv');
    for (let i = 0; i < count; i++) uva.setXY(i, uvPoint[0], uvPoint[1]);
  }
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  return g;
}

function fmtChips(v: number): string {
  return new Intl.NumberFormat('fr-FR').format(Math.max(0, Math.round(v)));
}

/** Bornage utilitaire d'un texte pour qu'il tienne dans la largeur donnée. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, family: string, size: number, maxWidth: number, minSize = 18): number {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (s > minSize && ctx.measureText(text).width > maxWidth) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

/**
 * Machine à sous 3D légère (Phase 23, corrigée) : marbre noir, laiton, verre
 * fumé, accent propre à chaque machine, ornement de sommet, panneau-enseigne
 * lumineux (nom + jackpot progressif + clignotants animés) et 3 ou 5 rouleaux.
 * En qualité faible, un panneau unique fusionné (1 maillage, 1 appel) remplace
 * la machine détaillée, sans jamais la faire disparaître.
 */
export class SlotMachine {
  readonly group = new THREE.Group();
  readonly id: string;
  readonly displayName: string;
  readonly config: SlotMachineConfig;

  private readonly reels: ReelState[] = [];
  private readonly segAngle: number;
  private readonly lcdCanvas: HTMLCanvasElement;
  private readonly lcdCtx: CanvasRenderingContext2D;
  private readonly lcdTexture: THREE.CanvasTexture;
  private readonly lcdMat: THREE.MeshStandardMaterial;
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly phaseOffset: number;
  /** Lignes de paiement créées à la demande (à l'entrée dans la machine) pour ne pas alourdir la salle. */
  /** Étape 4 : la mise et les lignes se règlent au panneau 2D ; plus de barres 3D sur le meuble. */
  private readonly paylineLayout: PaylineLayout;
  private readonly disposables: Array<{ dispose(): void }> = [];

  /** Panneau basse qualité (1 maillage / 1 appel) et enfants détaillés associés. */
  private readonly lowGroup: THREE.Group;
  private readonly lowCanvas: HTMLCanvasElement;
  private readonly lowCtx: CanvasRenderingContext2D;
  private readonly lowTexture: THREE.CanvasTexture;
  private readonly lowReelCanvas: HTMLCanvasElement;
  private readonly lowCanvasW: number;
  private readonly lowCanvasH = 560;
  private readonly lowPanelW: number;
  private readonly lowPanelH: number;
  /** Régions de la texture basse qualité (coordonnées canevas). */
  private static readonly LOW_PANEL_Y0 = 8;
  private static readonly LOW_PANEL_H = 216;
  private static readonly LOW_REELS_Y0 = 232;
  private readonly detailChildren: THREE.Object3D[];
  private lowQuality = false;

  private activeLines = 1;
  private animating = false;
  private winFlash = 0;
  private jackpotFlash = false;
  private lastBalance = 0;
  private lastBet = 0;
  private lastWin = 0;
  private marqueePhase = 0;
  private lcdAccum = 0;

  private onReelStopped: ((reel: number) => void) | null = null;
  private onAllStopped: (() => void) | null = null;
  /** Phase 47 (lot 2) : joueur devant la machine quand elle est jouée (tire le bras, réagit). */
  private punter: SlotPunter | null = null;
  private lastSlotPhase: string = 'idle';

  constructor(config: SlotMachineConfig, placement: SlotPlacement, mats: MaterialLibrary) {
    this.config = config;
    this.id = config.id;
    this.displayName = config.name;
    this.group.name = `SlotMachine_${config.id}`;
    let h = 0;
    for (let i = 0; i < config.id.length; i++) h = (h * 31 + config.id.charCodeAt(i)) >>> 0;
    this.phaseOffset = (h % 1000) * 0.01;

    const reels = reelCountOf(config);
    const geo = staticGeometries(reels);
    const { openingW, spacing } = slotBodyParts(reels);
    const accentHex = config.theme.accentEmissive || config.theme.accent;
    const accentColor = new THREE.Color(accentHex);

    // Accent propre à chaque machine : liserés latéraux + ornement de sommet fusionnés.
    const crest = crestGeometry(config.id);
    const accentGeo = mergeFlat([geo.accent, crest]);
    crest.dispose();
    this.disposables.push(accentGeo);
    this.accentMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 0.65,
      metalness: 0.45,
      roughness: 0.3,
    });
    this.disposables.push(this.accentMat);

    const addStatic = (geometry: THREE.BufferGeometry, material: THREE.Material, cast = true): THREE.Mesh => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    addStatic(geo.body, mats.blackMarble);
    addStatic(geo.gold, mats.gold);
    addStatic(accentGeo, this.accentMat);
    const glass = addStatic(geo.glass, getSmokedGlass(), false);
    glass.renderOrder = 1;

    // ============================================================ ROULEAUX (1 maillage par rouleau)
    const stripLength = config.strips[0]?.length ?? 12;
    this.segAngle = (Math.PI * 2) / stripLength;
    const tileWidth = Math.max(0.1, spacing * 0.94);
    const atlas = createSymbolStripAtlas(config.symbols, config.theme.accent);
    const reelMat = new THREE.MeshStandardMaterial({
      map: atlas.texture,
      emissiveMap: atlas.texture,
      emissive: 0xffffff,
      emissiveIntensity: 0.5,
      roughness: 0.36,
      metalness: 0.15,
      envMapIntensity: 0.9,
    });
    this.disposables.push(atlas.texture, reelMat);

    const tileGeo = createCurvedTileGeometry(REEL_RADIUS + 0.004, tileWidth, this.segAngle * 0.94, 4);
    const rot = new THREE.Matrix4();
    for (let r = 0; r < reels; r++) {
      const strip = config.strips[r] ?? [];
      const root = new THREE.Group();
      root.userData.dynamic = true;
      root.position.set((r - (reels - 1) / 2) * spacing, REEL_Y, REEL_Z);
      this.group.add(root);

      const axisGroup = new THREE.Group();
      axisGroup.rotation.z = Math.PI / 2;
      root.add(axisGroup);
      const spinner = new THREE.Group();
      axisGroup.add(spinner);

      const pieces: THREE.BufferGeometry[] = [];
      for (let j = 0; j < strip.length; j++) {
        const symbolId = strip[j] as string;
        const column = atlas.indexById.get(symbolId);
        if (column === undefined) continue;
        const piece = tileGeo.clone();
        const uv = piece.getAttribute('uv');
        for (let k = 0; k < uv.count; k++) {
          uv.setX(k, (uv.getX(k) + column) / atlas.count);
        }
        uv.needsUpdate = true;
        rot.makeRotationY(j * this.segAngle);
        piece.applyMatrix4(rot);
        pieces.push(piece);
      }
      const reelGeo = pieces.length > 0 ? mergeGeometries(pieces, false) : null;
      for (const piece of pieces) piece.dispose();
      if (reelGeo) {
        this.disposables.push(reelGeo);
        const mesh = new THREE.Mesh(reelGeo, reelMat);
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        spinner.add(mesh);
      }
      this.reels.push({
        spinner,
        phi: 0,
        startPhi: 0,
        targetPhi: 0,
        duration: 0,
        elapsed: 0,
        spinning: false,
        stopIndex: 0,
      });
    }
    // La géométrie de tuile de base n'est plus nécessaire après fusion.
    tileGeo.dispose();

    // Disposition des lignes de paiement devant la vitre (maillage créé à l'entrée dans la machine).
    const reelCenters = Array.from({ length: reels }, (_, r) => (r - (reels - 1) / 2) * spacing);
    this.paylineLayout = {
      reelCenters,
      rowPitch: REEL_RADIUS * this.segAngle,
      z: SLOT_PAYLINE_Z,
      halfWidth: openingW / 2 - 0.02,
    };

    // ============================================================ PANNEAU-ENSEIGNE (nom + jackpot + clignotants)
    const panelW = reels === 5 ? WIDTH_5 : WIDTH_3;
    const panelH = 0.52;
    this.lcdCanvas = document.createElement('canvas');
    this.lcdCanvas.width = reels === 5 ? 960 : 640;
    this.lcdCanvas.height = 320;
    const lcdCtx = this.lcdCanvas.getContext('2d');
    if (!lcdCtx) throw new Error('Canvas 2D indisponible');
    this.lcdCtx = lcdCtx;
    this.lcdTexture = new THREE.CanvasTexture(this.lcdCanvas);
    this.lcdTexture.colorSpace = THREE.SRGBColorSpace;
    this.disposables.push(this.lcdTexture);
    this.lcdMat = new THREE.MeshStandardMaterial({
      map: this.lcdTexture,
      emissiveMap: this.lcdTexture,
      emissive: 0xffffff,
      emissiveIntensity: 1.15,
      roughness: 0.3,
      metalness: 0.1,
    });
    this.disposables.push(this.lcdMat);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(panelW, panelH), this.lcdMat);
    screen.position.set(0, 2.25, 0.386);
    screen.castShadow = false;
    screen.userData.dynamic = true;
    this.group.add(screen);

    this.drawLcd(0, 0, 0);

    // ============================================================ QUALITÉ FAIBLE : panneau unique fusionné
    this.lowCanvasW = reels === 5 ? 600 : 440;
    this.lowCanvas = document.createElement('canvas');
    this.lowCanvas.width = this.lowCanvasW;
    this.lowCanvas.height = this.lowCanvasH;
    this.lowPanelW = panelW;
    this.lowPanelH = panelH;
    const lowCtx = this.lowCanvas.getContext('2d');
    if (!lowCtx) throw new Error('Canvas 2D indisponible');
    this.lowCtx = lowCtx;
    this.lowReelCanvas = document.createElement('canvas');
    this.lowReelCanvas.width = this.lowCanvasW;
    this.lowReelCanvas.height = 300;
    this.drawLowReels(atlas, reels);
    this.lowTexture = new THREE.CanvasTexture(this.lowCanvas);
    this.lowTexture.colorSpace = THREE.SRGBColorSpace;
    this.lowTexture.anisotropy = 4;
    this.disposables.push(this.lowTexture);
    this.drawLowPanel();

    const lowMat = new THREE.MeshBasicMaterial({
      map: this.lowTexture,
      vertexColors: true,
      toneMapped: false,
    });
    this.disposables.push(lowMat);

    const dark = new THREE.Color(0x1a1626);
    const goldCol = new THREE.Color(0xd9b04a);
    const white = new THREE.Color(1, 1, 1);
    const piecesLow: THREE.BufferGeometry[] = [
      colorize(geo.body, dark),
      colorize(geo.gold, goldCol),
      colorize(accentGeo, accentColor),
    ];
    // Panneau (enseigne + jackpot) et fenêtre des rouleaux, mappés dans la même texture.
    const panelPlane = new THREE.PlaneGeometry(this.lowPanelW, this.lowPanelH);
    const pY0 = SlotMachine.LOW_PANEL_Y0;
    const pY1 = pY0 + SlotMachine.LOW_PANEL_H;
    const rY0 = SlotMachine.LOW_REELS_Y0;
    const rY1 = rY0 + 300;
    remapPlaneUV(panelPlane, this.lowVTop(pY0), this.lowVBot(pY1), 0, 1);
    panelPlane.translate(0, 2.25, 0.388);
    piecesLow.push(colorize(panelPlane, white, null));
    panelPlane.dispose();
    const reelPlane = new THREE.PlaneGeometry(openingW, 0.68);
    remapPlaneUV(reelPlane, this.lowVTop(rY0), this.lowVBot(rY1), 0, 1);
    reelPlane.translate(0, REEL_Y, 0.395);
    piecesLow.push(colorize(reelPlane, white, null));
    reelPlane.dispose();
    // Les UV des plans sont déjà remappées : colorize(..., null) les conserve.
    const lowGeo = mergeGeometries(piecesLow, false);
    for (const p of piecesLow) p.dispose();
    if (!lowGeo) throw new Error('Fusion de la machine basse qualité impossible');
    this.disposables.push(lowGeo);
    const lowMesh = new THREE.Mesh(lowGeo, lowMat);
    lowMesh.name = `SlotMachineLowMesh_${config.id}`;
    lowMesh.castShadow = false;
    lowMesh.receiveShadow = false;
    this.lowGroup = new THREE.Group();
    this.lowGroup.name = `SlotMachineLow_${config.id}`;
    this.lowGroup.userData.dynamic = true;
    this.lowGroup.visible = false;
    // geometry colorize processes uv: for planes, remap before colorize is lost if uvPoint null keeps them.
    this.lowGroup.add(lowMesh);
    this.detailChildren = [...this.group.children];
    this.group.add(this.lowGroup);

    // Positionnement dans la salle.
    this.group.position.set(placement.position[0], 0, placement.position[1]);
    this.group.rotation.y = placement.rotationY;
  }

  /**
   * Lot 54 — position et orientation de la machine dans le monde (la salle peut
   * être tournée / décalée par `ROOM_PLACEMENT`) : la caméra doit viser ce repère.
   */
  worldPose(): { x: number; z: number; rotationY: number } {
    this.group.updateWorldMatrix(true, false);
    const e = this.group.matrixWorld.elements;
    return {
      x: e[12] ?? this.group.position.x,
      z: e[14] ?? this.group.position.z,
      rotationY: Math.atan2(e[8] ?? 0, e[0] ?? 1),
    };
  }

  private lowVTop(y: number): number {
    return 1 - y / this.lowCanvasH;
  }
  private lowVBot(y: number): number {
    return 1 - y / this.lowCanvasH;
  }

  /** Remplit le canevas des rouleaux fixes (copie des tuiles de symboles de la machine). */
  private drawLowReels(atlas: ReturnType<typeof createSymbolStripAtlas>, reels: number): void {
    const ctx = this.lowReelCanvas.getContext('2d');
    if (!ctx) return;
    const W = this.lowReelCanvas.width;
    const H = this.lowReelCanvas.height;
    const cw = W / reels;
    const rh = H / 3;
    const img = atlas.texture.image as CanvasImageSource | undefined;
    ctx.fillStyle = '#120d18';
    ctx.fillRect(0, 0, W, H);
    for (let c = 0; c < reels; c++) {
      for (let r = 0; r < 3; r++) {
        const strip = this.config.strips[c] ?? [];
        const symId = strip[(r * 2 + c) % Math.max(1, strip.length)] ?? this.config.symbols[0]?.id;
        const col = symId !== undefined ? atlas.indexById.get(symId) : undefined;
        if (img && col !== undefined) {
          try {
            ctx.drawImage(img, col * 256, 0, 256, 256, c * cw + 2, r * rh + 2, cw - 4, rh - 4);
          } catch {
            // Image non exploitable (environnement sans canvas réel) : fond uni.
          }
        } else {
          ctx.fillStyle = '#2a2033';
          ctx.fillRect(c * cw + 2, r * rh + 2, cw - 4, rh - 4);
        }
      }
    }
  }

  /** Dessine un panneau (enseigne + jackpot + clignotants) dans un rectangle de canevas. */
  private paintPanel(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    w: number,
    h: number,
    phase: number,
    jackpot: number,
  ): void {
    const accent = this.config.theme.glow || this.config.theme.accent;
    const bg = ctx.createLinearGradient(0, y0, 0, y0 + h);
    bg.addColorStop(0, this.config.theme.panel || '#120f0c');
    bg.addColorStop(1, '#06050a');
    ctx.fillStyle = bg;
    ctx.fillRect(x0, y0, w, h);
    ctx.lineWidth = Math.max(3, h * 0.022);
    ctx.strokeStyle = '#d4af37';
    ctx.strokeRect(x0 + 3, y0 + 3, w - 6, h - 6);
    ctx.lineWidth = Math.max(1, h * 0.01);
    ctx.strokeStyle = accent;
    ctx.strokeRect(x0 + 9, y0 + 9, w - 18, h - 18);

    // Clignotants : rangées de bulles en haut et en bas, allumées en chenillard.
    const bulbR = Math.max(3, h * 0.026);
    const spacing = Math.max(16, w / 28);
    const count = Math.max(4, Math.floor((w - 34) / spacing));
    const startX = x0 + (w - (count - 1) * spacing) / 2;
    for (const by of [y0 + h * 0.064, y0 + h - h * 0.064]) {
      for (let i = 0; i < count; i++) {
        const lit = (i + phase) % 3 === 0;
        ctx.beginPath();
        ctx.arc(startX + i * spacing, by, bulbR, 0, Math.PI * 2);
        if (lit) {
          ctx.fillStyle = '#fff0b8';
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(255,224,138,0.22)';
          ctx.fill();
        }
      }
    }

    // Nom de la machine, en gros et lisible de loin.
    const title = this.config.name.toUpperCase();
    const titleSize = fitFont(ctx, title, 700, "Georgia, 'Times New Roman', serif", h * 0.23, w - 40, h * 0.12);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#fff3d6';
    ctx.fillText(title, x0 + w / 2, y0 + h * 0.27);
    ctx.restore();
    void titleSize;

    // Filet doré.
    ctx.fillStyle = 'rgba(212, 175, 55, 0.6)';
    ctx.fillRect(x0 + 26, y0 + h * 0.43, w - 52, Math.max(1, h * 0.01));

    // Jackpot progressif (la cagnotte qui monte).
    ctx.font = `700 ${Math.round(h * 0.115)}px 'Courier New', monospace`;
    ctx.fillStyle = accent;
    ctx.fillText('JACKPOT PROGRESSIF', x0 + w / 2, y0 + h * 0.56);
    ctx.font = `700 ${Math.round(h * 0.235)}px 'Courier New', monospace`;
    ctx.fillStyle = '#ffe08a';
    ctx.fillText(`${fmtChips(jackpot)} RC`, x0 + w / 2, y0 + h * 0.8);
  }

  /** Canvas basse qualité : marge blanche + rouleaux fixes + panneau à jour. */
  private drawLowPanel(): void {
    const ctx = this.lowCtx;
    const W = this.lowCanvasW;
    const H = this.lowCanvasH;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    try {
      ctx.drawImage(this.lowReelCanvas, 0, SlotMachine.LOW_REELS_Y0);
    } catch {
      // Environnement sans canvas réel : rien à copier.
    }
    this.paintPanel(ctx, 0, SlotMachine.LOW_PANEL_Y0, W, SlotMachine.LOW_PANEL_H, this.marqueePhase, this.currentJackpotPool());
    this.lowTexture.needsUpdate = true;
  }

  /** Couche 3D d'affichage détaillée / basse qualité (jamais masquer la machine entière). */
  private applyDisplayMode(active: boolean): void {
    const showLow = this.lowQuality && !active;
    if (this.lowGroup.visible !== showLow) this.lowGroup.visible = showLow;
    for (const child of this.detailChildren) {
      if (child.visible !== !showLow) child.visible = !showLow;
    }
  }

  /** Appelé par la scène lors d'un changement de qualité (aucune reconstruction). */
  setLowQuality(low: boolean): void {
    this.lowQuality = low;
    this.applyDisplayMode(useSlotStore.getState().machineId === this.id);
  }

  /** Cagnotte progressive affichée sur la machine (celle de la machine, ou la cagnotte commune). */
  private currentJackpotPool(): number {
    const wallet = useWallet.getState();
    if (this.config.id === sharedJackpot.id) {
      return wallet.jackpots[ROOM_JACKPOT_KEY] ?? sharedJackpot.jackpot.seed;
    }
    return wallet.jackpots[this.id] ?? this.config.jackpot.seed;
  }

  private isShown(): boolean {
    let o: THREE.Object3D | null = this.group;
    while (o) {
      if (!o.visible) return false;
      o = o.parent;
    }
    return true;
  }

  // ============================================================ API DE JEU
  /** Étape 4 : plus aucune barre lumineuse n'est posée en 3D sur la machine. */
  releasePaylines(): void {
    // Sans objet : aucune barre 3D n'est créée sur le meuble.
  }

  /** Mémorise seulement les lignes actives (affichées par le panneau 2D du pupitre). */
  setPaylines(activeCount: number): void {
    this.activeLines = Math.max(0, Math.min(this.config.paylines.length, activeCount));
  }

  /** Disposition des rouleaux (diagnostic / tests de géométrie). */
  getPaylineLayout(): PaylineLayout {
    return this.paylineLayout;
  }

  /** Nombre de lignes actives mémorisé pour le panneau 2D. */
  getActiveLines(): number {
    return this.activeLines;
  }

  /**
   * Lance les rouleaux vers les positions d'arrêt fournies par la logique de jeu.
   * Chaque rouleau s'arrête l'un après l'autre (`onReelStopped`), puis `onAllStopped`.
   */
  spinTo(stops: number[], onReelStopped: (reel: number) => void, onAllStopped?: () => void): void {
    const twoPi = Math.PI * 2;
    this.onReelStopped = onReelStopped;
    this.onAllStopped = onAllStopped ?? null;
    this.animating = true;
    this.winFlash = 0;
    this.jackpotFlash = false;
    for (let i = 0; i < this.reels.length; i++) {
      const reel = this.reels[i] as ReelState;
      const stop = stops[i] ?? 0;
      let base = reel.phi % twoPi;
      if (base > 0) base -= twoPi;
      reel.phi = base;
      const targetBase = -stop * this.segAngle;
      const turns = Math.max(3, Math.ceil((base - targetBase + twoPi * 3.4) / twoPi));
      reel.startPhi = base;
      reel.targetPhi = targetBase - twoPi * turns;
      reel.stopIndex = stop;
      reel.duration = REEL_DURATIONS[i] ?? 1.7;
      reel.elapsed = 0;
      reel.spinning = true;
      reel.spinner.rotation.y = base;
    }
  }

  /** Embrase l'écran et la machine après un gain (jackpot = flash doré). */
  flashWin(_lineIds: number[], jackpot: boolean): void {
    this.winFlash = 2.4;
    this.jackpotFlash = jackpot;
  }

  /** Met à jour l'écran de la machine (solde, mise, gain affiché dans la scène). */
  setDisplay(values: { balance: number; bet: number; win: number }): void {
    this.lastBalance = values.balance;
    this.lastBet = values.bet;
    this.lastWin = values.win;
    this.drawLcd(values.balance, values.bet, values.win);
  }

  get isSpinning(): boolean {
    return this.animating;
  }

  /** État interne des rouleaux (diagnostic). */
  debugState(): { animating: boolean; reels: Array<{ spinning: boolean; elapsed: number; duration: number }> } {
    return {
      animating: this.animating,
      reels: this.reels.map((r) => ({ spinning: r.spinning, elapsed: r.elapsed, duration: r.duration })),
    };
  }

  private drawLcd(
    balance: number,
    bet: number,
    win: number,
    jackpot = this.currentJackpotPool(),
    phase = this.marqueePhase,
  ): void {
    const ctx = this.lcdCtx;
    const w = this.lcdCanvas.width;
    const h = this.lcdCanvas.height;
    const accent = this.config.theme.glow || this.config.theme.accent;

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, this.config.theme.panel || '#120f0c');
    bg.addColorStop(1, '#060508');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.8)';
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.lineWidth = 2;
    ctx.strokeStyle = accent;
    ctx.strokeRect(11, 11, w - 22, h - 22);

    // Clignotants : bulles en haut et en bas, en chenillard.
    const bulbR = 6;
    const spacing = 26;
    const count = Math.max(6, Math.floor((w - 44) / spacing));
    const startX = (w - (count - 1) * spacing) / 2;
    for (const by of [18, h - 18]) {
      for (let i = 0; i < count; i++) {
        const lit = (i + phase) % 3 === 0;
        ctx.beginPath();
        ctx.arc(startX + i * spacing, by, bulbR, 0, Math.PI * 2);
        ctx.fillStyle = lit ? '#fff0b8' : 'rgba(255,224,138,0.22)';
        ctx.fill();
      }
    }

    // Enseigne : nom de la machine, en très gros et lisible de loin.
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    const title = this.config.name.toUpperCase();
    fitFont(ctx, title, 700, "Georgia, 'Times New Roman', serif", 80, w - 60, 30);
    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#fff3d6';
    ctx.fillText(title, w / 2, 70);
    ctx.restore();
    ctx.fillStyle = 'rgba(212, 175, 55, 0.6)';
    ctx.fillRect(36, 112, w - 72, 3);

    // Jackpot progressif de la machine (cagnotte qui monte à chaque mise).
    ctx.font = "700 24px 'Courier New', monospace";
    ctx.fillStyle = accent;
    ctx.fillText('JACKPOT PROGRESSIF', w / 2, 144);
    ctx.font = "700 62px 'Courier New', monospace";
    ctx.fillStyle = '#ffe08a';
    ctx.fillText(`${fmtChips(jackpot)} RC`, w / 2, 204);

    // Solde, mise et gain du joueur.
    const fmt = fmtChips;
    ctx.font = "700 24px 'Courier New', monospace";
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(244, 238, 226, 0.82)';
    ctx.fillText(`SOLDE ${fmt(balance)}`, 36, 268);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(244, 238, 226, 0.7)';
    ctx.fillText(`MISE ${fmt(bet)}`, w / 2, 268);
    ctx.textAlign = 'right';
    ctx.fillStyle = win > 0 ? (this.jackpotFlash ? '#fff3c4' : '#ffe08a') : 'rgba(125, 255, 176, 0.65)';
    ctx.fillText(`GAIN ${win > 0 ? `+${fmt(win)}` : '—'}`, w - 36, 268);
    this.lcdTexture.needsUpdate = true;
  }

  // Tableau réutilisé à chaque image (aucune allocation dans la boucle de jeu).
  private readonly finishedReels: number[] = [];

  update(dt: number, _elapsed?: number): void {
    // Phase 47 (lot 2) : un seul joueur animé, devant la machine active uniquement.
    const slot = useSlotStore.getState();
    const active = slot.machineId === this.id;
    this.applyDisplayMode(active);
    if (active) {
      const elapsed = _elapsed ?? 0;
      if (!this.punter) this.punter = new SlotPunter(this, this.lowQuality);
      if (slot.phase === 'spinning' && this.lastSlotPhase !== 'spinning') this.punter.pull();
      else if (slot.phase === 'result' && this.lastSlotPhase !== 'result' && slot.outcome) this.punter.react(slot.outcome.totalWin > 0);
      this.punter.update(dt, elapsed);
    } else if (this.punter) {
      this.punter.dispose();
      this.punter = null;
    }
    this.lastSlotPhase = slot.phase;
    const finished = this.finishedReels;
    finished.length = 0;
    for (let i = 0; i < this.reels.length; i++) {
      const reel = this.reels[i] as ReelState;
      if (!reel.spinning) continue;
      reel.elapsed += dt;
      const t = Math.min(1, reel.elapsed / reel.duration);
      const eased = 1 - Math.pow(1 - t, 3);
      reel.phi = reel.startPhi + (reel.targetPhi - reel.startPhi) * eased;
      reel.spinner.rotation.y = reel.phi;
      if (t >= 1) {
        reel.phi = reel.targetPhi;
        reel.spinner.rotation.y = reel.phi;
        reel.spinning = false;
        finished.push(i);
      }
    }
    for (const i of finished) this.onReelStopped?.(i);

    if (this.animating && this.reels.every((r) => !r.spinning)) {
      this.animating = false;
      const cb = this.onAllStopped;
      this.onAllStopped = null;
      this.onReelStopped = null;
      cb?.();
    }

    if (this.winFlash > 0) {
      this.winFlash -= dt;
      if (this.winFlash <= 0) this.jackpotFlash = false;
    }
    const now = performance.now();
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.0032 + this.phaseOffset);
    const boost = this.winFlash > 0 ? (this.jackpotFlash ? 1.2 : 0.5) : 0;
    this.lcdMat.emissiveIntensity = 1.0 + pulse * 0.2 + boost;
    // Clignotants des liserés d'accent, décalés d'une machine à l'autre.
    this.accentMat.emissiveIntensity = 0.55 + pulse * 0.45 + boost;
    // Chenillard du panneau + cagnotte qui monte : redessiné à cadence réduite, seulement si visible.
    this.lcdAccum += dt;
    if (this.lcdAccum >= 0.18) {
      this.lcdAccum = 0;
      this.marqueePhase = (this.marqueePhase + 1) % 3;
      if (this.isShown()) {
        if (this.lowGroup.visible) this.drawLowPanel();
        else this.drawLcd(this.lastBalance, this.lastBet, this.lastWin);
      }
    }
  }

  dispose(): void {
    if (this.punter) {
      this.punter.dispose();
      this.punter = null;
    }
    this.releasePaylines();
    for (const item of this.disposables) item.dispose();
    for (const reel of this.reels) {
      for (const child of [...reel.spinner.children]) reel.spinner.remove(child);
    }
  }
}

// Verre fumé partagé (une seule variante).
let smokedGlassMat: THREE.MeshPhysicalMaterial | null = null;
function getSmokedGlass(): THREE.MeshPhysicalMaterial {
  if (!smokedGlassMat) {
    smokedGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x30303a,
      transparent: true,
      opacity: 0.24,
      roughness: 0.12,
      metalness: 0.25,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.1,
      depthWrite: false,
    });
  }
  return smokedGlassMat;
}

/** Remappe les UV d'un plan (0..1) sur une sous-région verticale de la texture. */
function remapPlaneUV(geo: THREE.BufferGeometry, vTop: number, vBottom: number, uMin: number, uMax: number): void {
  const uv = geo.getAttribute('uv');
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, uMin + u * (uMax - uMin), vBottom + v * (vTop - vBottom));
  }
  uv.needsUpdate = true;
}
