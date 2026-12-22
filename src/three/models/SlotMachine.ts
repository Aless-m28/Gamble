import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SlotMachineConfig } from '../../slots/types';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import { createCurvedTileGeometry, createSymbolStripAtlas } from '../materials/symbolTextures';
import { SlotPaylineOverlay, type PaylineLayout } from './SlotPaylines';
import { SlotPunter } from './slotPunter';
import { useSlotStore } from '../../slots/slotStore';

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
 * 3 variantes de couleur d'accent. Les géométries statiques sont fusionnées
 * par matière et partagées (instanciées) entre les machines de même largeur.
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
    { name: 'crown', w: width + 0.04, h: 0.38, d: 0.76, x: 0, y: 2.16, z: 0 },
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
    boxGeo(width + 0.06, 0.045, 0.8, 0, 2.36, 0),
    boxGeo(openingW + 0.08, 0.04, 0.05, 0, REEL_Y + 0.37, frameZ),
    boxGeo(openingW + 0.08, 0.04, 0.05, 0, REEL_Y - 0.37, frameZ),
    boxGeo(0.04, 0.78, 0.05, -(openingW / 2 + 0.02), REEL_Y, frameZ),
    boxGeo(0.04, 0.78, 0.05, openingW / 2 + 0.02, REEL_Y, frameZ),
    boxGeo(width - 0.18, 0.025, 0.03, 0, 2.005, 0.39),
    boxGeo(width - 0.2, 0.02, 0.02, 0, 2.005, 0.39),
  ];

  // Accent (une des 3 variantes de couleur) : deux liserés latéraux et un bandeau.
  const accentParts = [
    boxGeo(0.026, 1.5, 0.05, -(width / 2 + 0.013), 1.2, 0.3),
    boxGeo(0.026, 1.5, 0.05, width / 2 + 0.013, 1.2, 0.3),
    boxGeo(width - 0.34, 0.035, 0.03, 0, 2.335, 0.395),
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

// 3 variantes de couleur d'accent, partagées par toutes les machines (matériaux uniques).
const ACCENT_VARIANTS = ['#ff3d6e', '#9a7bff', '#ffb24a'] as const;
const accentMaterials = new Map<string, THREE.MeshStandardMaterial>();
function accentMaterial(color: string): THREE.MeshStandardMaterial {
  let mat = accentMaterials.get(color);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.6,
      metalness: 0.55,
      roughness: 0.32,
    });
    accentMaterials.set(color, mat);
  }
  return mat;
}

// Verre fumé partagé (une seule variante).
let smokedGlassMat: THREE.MeshPhysicalMaterial | null = null;
function smokedGlass(): THREE.MeshPhysicalMaterial {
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

function variantFor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return ACCENT_VARIANTS[hash % ACCENT_VARIANTS.length] as string;
}

/**
 * Machine à sous 3D légère (Phase 23) : une seule famille de meuble en marbre
 * noir, laiton et verre fumé, géométries fusionnées et partagées, écran en
 * texture canvas (titre, solde, mise et gain) et 3 ou 5 rouleaux animés.
 * API publique conservée pour le moteur de jeu (`Game.ts`) et l'export GLB.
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
  /** Lignes de paiement créées à la demande (à l'entrée dans la machine) pour ne pas alourdir la salle. */
  private paylines: SlotPaylineOverlay | null = null;
  private readonly paylineLayout: PaylineLayout;
  private readonly disposables: Array<{ dispose(): void }> = [];

  private activeLines = 1;
  private animating = false;
  private winFlash = 0;
  private jackpotFlash = false;
  private lastBalance = 0;
  private lastBet = 0;
  private lastWin = 0;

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

    const reels = reelCountOf(config);
    const geo = staticGeometries(reels);
    const width = reels === 5 ? WIDTH_5 : WIDTH_3;
    const { openingW, spacing } = slotBodyParts(reels);

    const addStatic = (geometry: THREE.BufferGeometry, material: THREE.Material, cast = true): THREE.Mesh => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    addStatic(geo.body, mats.blackMarble);
    addStatic(geo.gold, mats.gold);
    addStatic(geo.accent, accentMaterial(variantFor(config.id)));
    const glass = addStatic(geo.glass, smokedGlass(), false);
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
      emissiveIntensity: 0.32,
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

    // ============================================================ ÉCRAN EN TEXTURE (titre + solde/mise/gain)
    this.lcdCanvas = document.createElement('canvas');
    this.lcdCanvas.width = 512;
    this.lcdCanvas.height = 192;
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
      emissiveIntensity: 1.05,
      roughness: 0.3,
      metalness: 0.1,
    });
    this.disposables.push(this.lcdMat);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.22, 0.3), this.lcdMat);
    screen.position.set(0, 2.16, 0.386);
    screen.castShadow = false;
    screen.userData.dynamic = true;
    this.group.add(screen);

    this.drawLcd(0, 0, 0);

    // Positionnement dans la salle.
    this.group.position.set(placement.position[0], 0, placement.position[1]);
    this.group.rotation.y = placement.rotationY;
  }

  // ============================================================ API DE JEU
  /** Crée (une seule fois) les barres lumineuses des lignes de paiement devant les rouleaux. */
  private ensurePaylines(): SlotPaylineOverlay {
    if (!this.paylines) {
      const overlay = new SlotPaylineOverlay(this.config, this.paylineLayout);
      overlay.group.position.set(0, REEL_Y, 0);
      this.group.add(overlay.group);
      this.paylines = overlay;
    }
    return this.paylines;
  }

  /** Libère les barres lumineuses quand le joueur quitte la machine (aucune fuite de maillages). */
  releasePaylines(): void {
    if (!this.paylines) return;
    this.group.remove(this.paylines.group);
    this.paylines.dispose();
    this.paylines = null;
  }

  /** Mémorise les lignes actives et les met en évidence devant les rouleaux. */
  setPaylines(activeCount: number): void {
    this.activeLines = Math.max(0, Math.min(this.config.paylines.length, activeCount));
    this.ensurePaylines().setActive(this.activeLines);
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
  flashWin(lineIds: number[], jackpot: boolean): void {
    this.winFlash = 2.4;
    this.jackpotFlash = jackpot;
    if (lineIds.length > 0 || jackpot) this.ensurePaylines().flash(lineIds, jackpot);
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

  private drawLcd(balance: number, bet: number, win: number): void {
    const ctx = this.lcdCtx;
    const w = this.lcdCanvas.width;
    const h = this.lcdCanvas.height;
    const accent = this.config.theme.glow;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#120f0c');
    bg.addColorStop(1, '#060508');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(212, 175, 55, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    // Titre de la machine sur le bandeau supérieur.
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = "700 28px Georgia, 'Times New Roman', serif";
    ctx.fillStyle = accent;
    ctx.fillText(this.config.theme.headerText.slice(0, 1) + this.config.theme.headerText.slice(1).toLowerCase(), w / 2, 34);
    ctx.fillStyle = 'rgba(212, 175, 55, 0.5)';
    ctx.fillRect(40, 56, w - 80, 2);

    const fmt = (v: number) => new Intl.NumberFormat('fr-FR').format(Math.round(v));
    // Solde et mise à gauche, gain en très gros à droite.
    ctx.textAlign = 'left';
    ctx.font = "700 18px 'Courier New', monospace";
    ctx.fillStyle = 'rgba(244, 238, 226, 0.55)';
    ctx.fillText('SOLDE', 24, 86);
    ctx.fillText('MISE', 24, 146);
    ctx.font = "700 26px 'Courier New', monospace";
    ctx.fillStyle = '#efe7d6';
    ctx.fillText(fmt(balance), 24, 114);
    ctx.fillStyle = '#c9c2b6';
    ctx.fillText(fmt(bet), 24, 170);

    ctx.textAlign = 'right';
    ctx.font = "700 18px 'Courier New', monospace";
    ctx.fillStyle = 'rgba(244, 238, 226, 0.55)';
    ctx.fillText('GAIN', w - 24, 80);
    ctx.font = "700 58px 'Courier New', monospace";
    ctx.fillStyle = win > 0 ? (this.jackpotFlash ? '#fff3c4' : '#ffe08a') : 'rgba(125, 255, 176, 0.55)';
    ctx.fillText(win > 0 ? `+${fmt(win)}` : '—', w - 24, 138);
    this.lcdTexture.needsUpdate = true;
  }

  // Tableau réutilisé à chaque image (aucune allocation dans la boucle de jeu).
  private readonly finishedReels: number[] = [];

  update(dt: number, _elapsed?: number): void {
    // Phase 47 (lot 2) : un seul joueur animé, devant la machine active uniquement.
    const slot = useSlotStore.getState();
    if (slot.machineId === this.id) {
      const elapsed = _elapsed ?? 0;
      if (!this.punter) this.punter = new SlotPunter(this, false);
      if (slot.phase === 'spinning' && this.lastSlotPhase !== 'spinning') this.punter.pull();
      else if (slot.phase === 'result' && this.lastSlotPhase !== 'result' && slot.outcome) this.punter.react(slot.outcome.totalWin > 0);
      this.punter.update(dt, elapsed);
    } else if (this.punter) {
      this.punter.dispose();
      this.punter = null;
    }
    this.lastSlotPhase = slot.phase;
    this.paylines?.update(dt);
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
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.0018 + this.group.position.x);
    const boost = this.winFlash > 0 ? (this.jackpotFlash ? 2.2 : 1.1) : 0;
    this.lcdMat.emissiveIntensity = 0.95 + pulse * 0.2 + boost;
    // Redessine l'écran seulement au changement d'état de gain (pas de travail inutile).
    if (this.winFlash > 0 && !this.animating) this.drawLcd(this.lastBalance, this.lastBet, this.lastWin);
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
