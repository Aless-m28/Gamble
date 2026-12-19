import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SlotMachineConfig } from '../../slots/types';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import { instantiateModel, type ModelName } from '../assets/ModelLibrary';
import { createCurvedTileGeometry, createSymbolStripAtlas } from '../materials/symbolTextures';
import { createSignTexture } from '../materials/proceduralTextures';
import { createMachineCrest } from './MachineCrest';
import { SlotPaylineOverlay } from './SlotPaylines';

export interface SlotPlacement {
  position: [number, number];
  rotationY: number;
  /** Lumière ponctuelle de la machine (désactivée en qualité Faible / Moyenne). */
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

const REEL_RADIUS = 0.3;
const REEL_WIDTH = 0.235;
const REEL_Z = 0.02;
const REEL_BANK_Y = 1.6;
const REEL_CENTERS = [-0.285, 0, 0.285] as const;
const OPENING_W = 0.86;
const OPENING_H = 0.54;
const FRAME_Z = 0.36;
const FRAME_DEPTH = 0.12;
const REEL_DURATIONS = [1.55, 1.95, 2.38] as const;

/**
 * Machine à sous 3D : armoire laquée aux couleurs de sa configuration, trois rouleaux
 * cylindriques portant des tuiles de symboles détaillées, cinq lignes lumineuses,
 * bandeau LED, écran de crédits dynamique, boutons et levier.
 * Le groupe est exportable en GLB via `exportObjectToGLB` (voir utils/glbExport.ts).
 */
export class SlotMachine {
  readonly group = new THREE.Group();
  readonly id: string;
  readonly displayName: string;
  readonly config: SlotMachineConfig;

  private readonly reels: ReelState[] = [];
  private readonly segAngle: number;
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly headerMat: THREE.MeshStandardMaterial;
  private readonly sideGlowMat: THREE.MeshStandardMaterial;
  private readonly light: THREE.PointLight | null;
  private readonly paylines: SlotPaylineOverlay;
  private readonly lcdCanvas: HTMLCanvasElement;
  private readonly lcdCtx: CanvasRenderingContext2D;
  private readonly lcdTexture: THREE.CanvasTexture;
  private readonly disposables: Array<{ dispose(): void }> = [];

  private activeLines = 1;
  private animating = false;
  private winFlash = 0;
  private jackpotFlash = false;

  private onReelStopped: ((reel: number) => void) | null = null;
  private onAllStopped: (() => void) | null = null;

  constructor(config: SlotMachineConfig, placement: SlotPlacement, mats: MaterialLibrary) {
    this.config = config;
    this.id = config.id;
    this.displayName = config.name;
    this.group.name = `SlotMachine_${config.id}`;

    const accent = new THREE.Color(config.theme.accent);
    const accentEmissive = new THREE.Color(config.theme.accentEmissive);
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.theme.body),
      metalness: 0.35,
      roughness: 0.18,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.2,
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: accent,
      metalness: 0.5,
      roughness: 0.3,
      emissive: accentEmissive,
      emissiveIntensity: 0.55,
    });
    const gold = mats.gold.clone();
    gold.envMapIntensity = 1.6;
    const chrome = mats.chrome;
    const dark = mats.darkMetal;
    const glass = mats.glass.clone();
    glass.opacity = 0.1;
    glass.transmission = 0.5;
    this.disposables.push(bodyMat, this.accentMat, gold, glass);

    const add = (mesh: THREE.Mesh, parent: THREE.Object3D = this.group): THREE.Mesh => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Modèle Blender (tools/blender/slots.py) : armoire complète. Sans lui, le
    // constructeur procédural ci-dessous sert de repli.
    const bodyModel = instantiateModel(`slot_${config.id}` as ModelName);
    if (bodyModel) this.group.add(bodyModel);

    // ============================================================ SOCLE ET ARMOIRE
    if (!bodyModel) {
    add(new THREE.Mesh(new RoundedBoxGeometry(1.04, 0.12, 0.86, 3, 0.03), gold)).position.set(0, 0.06, 0.02);
    const cabinet = add(new THREE.Mesh(new RoundedBoxGeometry(0.98, 1.0, 0.78, 4, 0.06), bodyMat));
    cabinet.position.set(0, 0.62, 0);
    const door = add(new THREE.Mesh(new RoundedBoxGeometry(0.82, 0.62, 0.05, 3, 0.02), bodyMat));
    door.position.set(0, 0.56, 0.385);
    for (const sx of [-1, 1]) {
      const strip = add(new THREE.Mesh(new THREE.BoxGeometry(0.022, 1.02, 0.86), this.accentMat));
      strip.position.set(sx * 0.496, 0.62, 0);
    }
    const tray = add(new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.1, 0.06, 2, 0.02), gold));
    tray.position.set(0, 0.94, 0.4);

    // ============================================================ CADRE DES ROULEAUX
    const topBar = add(new THREE.Mesh(new RoundedBoxGeometry(1.02, 0.14, FRAME_DEPTH, 2, 0.02), bodyMat));
    topBar.position.set(0, REEL_BANK_Y + OPENING_H / 2 + 0.07, FRAME_Z);
    const bottomBar = add(new THREE.Mesh(new RoundedBoxGeometry(1.02, 0.14, FRAME_DEPTH, 2, 0.02), bodyMat));
    bottomBar.position.set(0, REEL_BANK_Y - OPENING_H / 2 - 0.07, FRAME_Z);
    for (const sx of [-1, 1]) {
      const post = add(
        new THREE.Mesh(new RoundedBoxGeometry((1.02 - OPENING_W) / 2, OPENING_H, FRAME_DEPTH, 2, 0.02), bodyMat),
      );
      post.position.set(sx * (OPENING_W / 2 + (1.02 - OPENING_W) / 4), REEL_BANK_Y, FRAME_Z);
    }
    const trim = [
      [1.05, 0.03, 0.03, 0, REEL_BANK_Y + OPENING_H / 2 + 0.005, FRAME_Z + FRAME_DEPTH / 2],
      [1.05, 0.03, 0.03, 0, REEL_BANK_Y - OPENING_H / 2 - 0.005, FRAME_Z + FRAME_DEPTH / 2],
      [0.03, OPENING_H + 0.03, 0.03, -OPENING_W / 2 + 0.005, REEL_BANK_Y, FRAME_Z + FRAME_DEPTH / 2],
      [0.03, OPENING_H + 0.03, 0.03, OPENING_W / 2 - 0.005, REEL_BANK_Y, FRAME_Z + FRAME_DEPTH / 2],
    ] as const;
    for (const [w, h, d, x, y, z] of trim) {
      const bar = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), gold));
      bar.position.set(x, y, z);
    }
    // Coffre sombre derrière les rouleaux.
    const recess = add(new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.6, 0.06), dark));
    recess.position.set(0, REEL_BANK_Y, -0.24);
    // Masques sombres autour de l'ouverture : seuls les rouleaux dans la fenêtre sont visibles.
    const maskMat = new THREE.MeshStandardMaterial({ color: 0x050507, roughness: 0.9, metalness: 0.1 });
    this.disposables.push(maskMat);
    const maskZ = 0.338;
    const masks: Array<[number, number, number, number]> = [
      [1.0, 0.2, 0, REEL_BANK_Y + OPENING_H / 2 + 0.1],
      [1.0, 0.2, 0, REEL_BANK_Y - OPENING_H / 2 - 0.1],
      [0.14, OPENING_H, -(OPENING_W / 2 + 0.07), REEL_BANK_Y],
      [0.14, OPENING_H, OPENING_W / 2 + 0.07, REEL_BANK_Y],
    ];
    for (const [w, h, x, y] of masks) {
      const mask = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.012), maskMat));
      mask.position.set(x, y, maskZ);
      mask.castShadow = false;
      mask.receiveShadow = false;
    }
    // Toit et flancs de la niche.
    const roof = add(new THREE.Mesh(new RoundedBoxGeometry(1.02, 0.16, 0.56, 3, 0.04), bodyMat));
    roof.position.set(0, REEL_BANK_Y + OPENING_H / 2 + 0.2, 0.06);
    for (const sx of [-1, 1]) {
      const side = add(new THREE.Mesh(new THREE.BoxGeometry(0.06, OPENING_H + 0.16, 0.46), bodyMat));
      side.position.set(sx * 0.5, REEL_BANK_Y + 0.02, 0.14);
    }

    }

    // ============================================================ ROULEAUX 3D
    const stripLength = config.strips[0]?.length ?? 12;
    this.segAngle = (Math.PI * 2) / stripLength;
    const pitch = 2 * REEL_RADIUS * Math.sin(this.segAngle / 2);

    // Un atlas unique par machine (une colonne par symbole) et un seul matériau
    // pour les trois rouleaux : chaque rouleau devient un maillage unique.
    const atlas = createSymbolStripAtlas(config.symbols, config.theme.accent);
    const reelMat = new THREE.MeshStandardMaterial({
      map: atlas.texture,
      emissiveMap: atlas.texture,
      emissive: 0xffffff,
      emissiveIntensity: 0.22,
      roughness: 0.34,
      metalness: 0.2,
      envMapIntensity: 0.9,
    });
    this.disposables.push(atlas.texture, reelMat);
    const tileArc = this.segAngle * 0.95;
    const tileGeo = createCurvedTileGeometry(REEL_RADIUS + 0.004, REEL_WIDTH * 0.97, tileArc, 6);
    const drumGeo = new THREE.CylinderGeometry(REEL_RADIUS - 0.012, REEL_RADIUS - 0.012, REEL_WIDTH, 28, 1, true);
    const capGeo = new THREE.CircleGeometry(REEL_RADIUS * 0.99, 28);
    const ringGeo = new THREE.TorusGeometry(REEL_RADIUS * 0.99, 0.012, 10, 32);
    this.disposables.push(tileGeo, drumGeo, capGeo, ringGeo);
    // Phase 22 : parties fixes de chaque rouleau fusionnées par matière.
    // 1 maillage sombre (tambour + 2 flasques) + 1 maillage doré (2 anneaux)
    // au lieu de 5 : -3 draw calls par rouleau, soit -117 par salle des machines.
    const mergeParts = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null => {
      const merged = parts.length > 0 ? mergeGeometries(parts, false) : null;
      for (const p of parts) p.dispose();
      if (merged) this.disposables.push(merged);
      return merged;
    };
    const darkParts: THREE.BufferGeometry[] = [drumGeo.clone()];
    const goldParts: THREE.BufferGeometry[] = [];
    for (const sy of [-1, 1]) {
      const cap = capGeo.clone();
      cap.rotateX(sy === 1 ? -Math.PI / 2 : Math.PI / 2);
      cap.translate(0, sy * (REEL_WIDTH / 2 - 0.002), 0);
      darkParts.push(cap);
      const ring = ringGeo.clone();
      ring.rotateX(Math.PI / 2);
      ring.translate(0, sy * (REEL_WIDTH / 2 - 0.004), 0);
      goldParts.push(ring);
    }
    const darkReelGeo = mergeParts(darkParts);
    const goldReelGeo = mergeParts(goldParts);

    for (let r = 0; r < 3; r++) {
      const strip = config.strips[r] ?? [];
      const reelRoot = new THREE.Group();
      reelRoot.userData.dynamic = true;
      reelRoot.position.set(REEL_CENTERS[r] ?? 0, REEL_BANK_Y, REEL_Z);
      this.group.add(reelRoot);

      // axeZ : l'axe local Y du cylindre devient l'axe X du monde (axe du rouleau).
      const axisGroup = new THREE.Group();
      axisGroup.rotation.z = Math.PI / 2;
      reelRoot.add(axisGroup);
      const spinner = new THREE.Group();
      axisGroup.add(spinner);

      if (darkReelGeo) spinner.add(new THREE.Mesh(darkReelGeo, dark));
      if (goldReelGeo) spinner.add(new THREE.Mesh(goldReelGeo, gold));
      // Toutes les tuiles du rouleau sont fusionnées en un seul maillage :
      // leurs UV pointent vers la colonne du symbole dans l'atlas.
      const pieces: THREE.BufferGeometry[] = [];
      const rot = new THREE.Matrix4();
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
        const reelMesh = new THREE.Mesh(reelGeo, reelMat);
        reelMesh.castShadow = false;
        reelMesh.receiveShadow = true;
        spinner.add(reelMesh);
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

    // Vitre protectrice devant les rouleaux.
    const glassPane = add(new THREE.Mesh(new THREE.PlaneGeometry(OPENING_W, OPENING_H), glass));
    glassPane.position.set(0, REEL_BANK_Y, FRAME_Z + FRAME_DEPTH / 2 - 0.005);
    glassPane.castShadow = false;
    glassPane.renderOrder = 1;

    // Lignes de paiement lumineuses devant la vitre.
    this.paylines = new SlotPaylineOverlay(config, {
      reelCenters: REEL_CENTERS,
      rowPitch: pitch,
      z: FRAME_Z + FRAME_DEPTH / 2 + 0.012,
      halfWidth: 0.4,
    });
    this.paylines.group.position.y = REEL_BANK_Y;
    this.group.add(this.paylines.group);
    this.disposables.push(this.paylines);

    // ============================================================ BANDEAU SUPÉRIEUR
    const topperY = 2.26;
    if (!bodyModel) {
      const topper = add(new THREE.Mesh(new RoundedBoxGeometry(1.06, 0.5, 0.5, 4, 0.05), bodyMat));
      topper.position.set(0, topperY, 0.1);
    }
    const headerTex = createSignTexture({
      lines: [config.theme.headerText],
      width: 512,
      height: 128,
      background: config.theme.panel,
      color: '#ffe08a',
      border: true,
    });
    this.disposables.push(headerTex);
    this.headerMat = new THREE.MeshStandardMaterial({
      map: headerTex,
      emissiveMap: headerTex,
      emissive: 0xffffff,
      emissiveIntensity: 1.2,
      roughness: 0.35,
      metalness: 0.1,
    });
    this.disposables.push(this.headerMat);
    const headerPlane = add(new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.36), this.headerMat));
    headerPlane.position.set(0, topperY, 0.356);
    headerPlane.castShadow = false;
    if (!bodyModel) {
      const crown = add(new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.07, 0.54, 2, 0.02), gold));
      crown.position.set(0, topperY + 0.26, 0.1);
      for (const sx of [-1, 1]) {
        const finial = add(new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), gold));
        finial.position.set(sx * 0.52, topperY + 0.33, 0.1);
      }
    }

    // ============================================================ NÉONS LATÉRAUX
    this.sideGlowMat = new THREE.MeshStandardMaterial({
      color: accentEmissive,
      emissive: accentEmissive,
      emissiveIntensity: 2.1,
      roughness: 0.3,
    });
    this.disposables.push(this.sideGlowMat);
    if (!bodyModel) {
      for (const sx of [-1, 1]) {
        const glow = add(new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.9, 0.05), this.sideGlowMat));
        glow.position.set(sx * 0.512, 1.3, 0.32);
        glow.castShadow = false;
        const glow2 = add(new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.34, 0.04), this.sideGlowMat));
        glow2.position.set(sx * 0.548, topperY, 0.01);
        glow2.castShadow = false;
      }
    }

    // ============================================================ PUPITRE DE COMMANDES
    if (!bodyModel) {
      const shelf = add(new THREE.Mesh(new RoundedBoxGeometry(1.06, 0.09, 0.3, 3, 0.03), bodyMat));
      shelf.position.set(0, 1.2, 0.46);
      const shelfTrim = add(new THREE.Mesh(new THREE.BoxGeometry(1.07, 0.022, 0.03), gold));
      shelfTrim.position.set(0, 1.245, 0.605);

      const spinBtn = add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.05, 24), this.accentMat));
      spinBtn.position.set(0.34, 1.27, 0.47);
      const spinBtnTop = add(
        new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), this.accentMat),
      );
      spinBtnTop.position.set(0.34, 1.29, 0.47);
      spinBtnTop.scale.y = 0.5;
      for (let i = 0; i < 3; i++) {
        const b = add(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.035, 16), gold));
        b.position.set(-0.34 + i * 0.1, 1.26, 0.47);
      }
    }

    // ============================================================ ÉCRAN DE CRÉDITS DYNAMIQUE
    this.lcdCanvas = document.createElement('canvas');
    this.lcdCanvas.width = 512;
    this.lcdCanvas.height = 160;
    const lcdCtx = this.lcdCanvas.getContext('2d');
    if (!lcdCtx) throw new Error('Canvas 2D indisponible');
    this.lcdCtx = lcdCtx;
    this.lcdTexture = new THREE.CanvasTexture(this.lcdCanvas);
    this.lcdTexture.colorSpace = THREE.SRGBColorSpace;
    this.disposables.push(this.lcdTexture);
    const lcdMat = new THREE.MeshStandardMaterial({
      map: this.lcdTexture,
      emissiveMap: this.lcdTexture,
      emissive: 0xffffff,
      emissiveIntensity: 0.9,
      roughness: 0.3,
    });
    this.disposables.push(lcdMat);
    const lcd = add(new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.118), lcdMat));
    lcd.position.set(-0.16, 1.33, 0.415);
    lcd.rotation.x = -0.42;
    lcd.castShadow = false;
    this.drawLcd(0, 0, 0);

    // ============================================================ LEVIER
    if (!bodyModel) {
      const leverBase = add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.09, 20), gold));
      leverBase.rotation.z = Math.PI / 2;
      leverBase.position.set(0.55, 1.42, 0.1);
      const leverArm = add(new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.58, 14), chrome));
      leverArm.position.set(0.63, 1.67, 0.1);
      leverArm.rotation.z = -0.22;
      const leverKnob = add(new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 16), this.accentMat));
      leverKnob.position.set(0.7, 1.96, 0.1);
    }

    // ============================================================ ORNEMENT DISTINCTIF
    if (!bodyModel) {
      const crest = createMachineCrest(config, mats, this.accentMat);
      this.group.add(crest.group);
      this.disposables.push(...crest.disposables);
    }

    // Parties statiques fusionnables (le groupe reste dynamique pour les rouleaux et l'écran).
    for (const reel of this.reels) reel.spinner.parent!.userData.dynamic = true;
    this.paylines.group.userData.dynamic = true;

    // ============================================================ LUMIÈRE D'APPOINT
    if (placement.light === false) {
      this.light = null;
    } else {
      this.light = new THREE.PointLight(accentEmissive, 1.3, 5.5, 1.9);
      this.light.position.set(0, 2.15, 1.15);
      this.group.add(this.light);
    }

    // Positionnement dans le hall.
    this.group.position.set(placement.position[0], 0, placement.position[1]);
    this.group.rotation.y = placement.rotationY;
  }

  // ============================================================ API DE JEU
  /** Affiche les lignes actives sur la vitre (1 à 5). */
  setPaylines(activeCount: number): void {
    this.activeLines = Math.max(0, Math.min(this.config.paylines.length, activeCount));
    if (this.winFlash <= 0) this.paylines.setActive(this.activeLines);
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
    this.paylines.setActive(0);
    for (let i = 0; i < this.reels.length; i++) {
      const reel = this.reels[i] as ReelState;
      const stop = stops[i] ?? 0;
      // Angle courant ramené dans ]-2π, 0] pour éviter une dérive numérique.
      let base = reel.phi % twoPi;
      if (base > 0) base -= twoPi;
      reel.phi = base;
      const targetBase = -stop * this.segAngle;
      // Au moins ~3,4 tours complets avant l'arrêt.
      const turns = Math.max(3, Math.ceil((base - targetBase + twoPi * 3.4) / twoPi));
      reel.startPhi = base;
      reel.targetPhi = targetBase - twoPi * turns;
      reel.stopIndex = stop;
      reel.duration = REEL_DURATIONS[i] ?? 1.6;
      reel.elapsed = 0;
      reel.spinning = true;
      reel.spinner.rotation.y = base;
    }
  }

  /** Fait clignoter les lignes gagnantes et embrase la machine (jackpot). */
  flashWin(lineIds: number[], jackpot: boolean): void {
    this.winFlash = 2.6;
    this.jackpotFlash = jackpot;
    this.paylines.flash(lineIds, jackpot, 2.6);
  }

  /** Met à jour l'écran de crédits de la machine. */
  setDisplay(values: { balance: number; bet: number; win: number }): void {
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
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#05230f');
    bg.addColorStop(1, '#03150a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(125, 255, 176, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    const fmt = (v: number) => new Intl.NumberFormat('fr-FR').format(Math.round(v));
    ctx.textBaseline = 'middle';
    ctx.font = "700 34px 'Courier New', monospace";
    ctx.fillStyle = '#7dffb0';
    ctx.textAlign = 'left';
    ctx.fillText('SOLDE', 22, 40);
    ctx.fillText('MISE', 22, 88);
    ctx.fillText('GAIN', 22, 134);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#d8ffe6';
    ctx.fillText(fmt(balance), w - 22, 40);
    ctx.fillText(fmt(bet), w - 22, 88);
    ctx.fillStyle = win > 0 ? '#ffe08a' : '#7dffb0';
    ctx.fillText(win > 0 ? `+${fmt(win)}` : '—', w - 22, 134);
    this.lcdTexture.needsUpdate = true;
  }

  // Tableau réutilisé à chaque image (aucune allocation dans la boucle de jeu).
  private readonly finishedReels: number[] = [];

  update(dt: number, elapsed: number): void {
    // Rouleaux : décélération douce (ease-out cubique), arrêt un par un.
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

    // Lignes de paiement : clignotement de victoire puis retour aux lignes actives.
    if (this.winFlash > 0) {
      this.winFlash -= dt;
      this.paylines.update(dt);
      if (this.winFlash <= 0) {
        this.jackpotFlash = false;
        this.paylines.setActive(this.activeLines);
      }
    }

    // Animations lumineuses : respiration calme, accélérée pendant la rotation ou un gain.
    const speed = this.animating ? 7 : this.winFlash > 0 ? 9 : 2.2;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * speed + this.group.position.x);
    const boost = this.winFlash > 0 ? (this.jackpotFlash ? 2.4 : 1.3) : 0;
    this.headerMat.emissiveIntensity = 0.95 + pulse * 0.45 + boost * 0.5;
    this.sideGlowMat.emissiveIntensity = 0.95 + pulse * 0.6 + boost;
    if (this.light) this.light.intensity = 1.05 + pulse * 0.45 + boost * 0.8;
    if (this.jackpotFlash && this.winFlash > 0) {
      this.headerMat.emissiveIntensity = 2.2 + pulse * 1.8;
    }
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
    for (const reels of [this.reels]) {
      for (const reel of reels) {
        for (const child of [...reel.spinner.children]) {
          // Les géométries/matériaux partagés sont déjà libérés via `disposables`.
          reel.spinner.remove(child);
        }
      }
    }
  }
}
