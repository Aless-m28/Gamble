import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { SlotMachineDef } from '../../data/hall';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import { createReelTexture, createSignTexture } from '../materials/proceduralTextures';

interface ReelState {
  mesh: THREE.Mesh;
  startRot: number;
  targetRot: number;
  duration: number;
  elapsed: number;
  spinning: boolean;
  spin: () => void;
}

/**
 * Machine à sous « Classic Slots » : modèle 3D entièrement construit en meshes
 * (armoire, rouleaux cylindriques texturés, bandeau LED, boutons, levier, pièces dorées).
 * Le groupe est exportable en GLB via `exportObjectToGLB` (voir utils/glbExport.ts).
 */
export class SlotMachine {
  readonly group = new THREE.Group();
  readonly id: string;
  readonly displayName: string;

  private readonly reels: ReelState[] = [];
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly headerMat: THREE.MeshStandardMaterial;
  private readonly sideGlowMat: THREE.MeshStandardMaterial;
  private readonly light: THREE.PointLight;
  private readonly disposables: Array<{ dispose(): void }> = [];

  constructor(def: SlotMachineDef, mats: MaterialLibrary) {
    this.id = def.id;
    this.displayName = def.name;
    this.group.name = `SlotMachine_${def.id}`;

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: def.bodyColor,
      metalness: 0.35,
      roughness: 0.18,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.2,
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: def.accent,
      metalness: 0.5,
      roughness: 0.3,
      emissive: def.accentEmissive,
      emissiveIntensity: 0.55,
    });
    const gold = mats.gold.clone();
    gold.envMapIntensity = 1.6;
    const chrome = mats.chrome;
    const dark = mats.darkMetal;
    const glass = mats.glass.clone();
    glass.opacity = 0.16;
    glass.transmission = 0.6;
    this.disposables.push(bodyMat, this.accentMat, gold, glass);

    const add = (mesh: THREE.Mesh, parent: THREE.Object3D = this.group): THREE.Mesh => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // --- Socle et pièce de base dorée ---
    add(new THREE.Mesh(new RoundedBoxGeometry(1.04, 0.12, 0.86, 3, 0.03), gold)).position.set(0, 0.06, 0.02);

    // --- Armoire inférieure ---
    const cabinet = add(new THREE.Mesh(new RoundedBoxGeometry(0.98, 1.0, 0.78, 4, 0.06), bodyMat));
    cabinet.position.set(0, 0.62, 0);

    // Panneau avant incurvé (façade) avec liserés dorés
    const door = add(new THREE.Mesh(new RoundedBoxGeometry(0.82, 0.62, 0.05, 3, 0.02), bodyMat));
    door.position.set(0, 0.56, 0.385);
    for (const sx of [-1, 1]) {
      const strip = add(new THREE.Mesh(new THREE.BoxGeometry(0.022, 1.02, 0.86), this.accentMat));
      strip.position.set(sx * 0.496, 0.62, 0);
    }
    // Grille de pièces (plaque dorée)
    const tray = add(new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.1, 0.06, 2, 0.02), gold));
    tray.position.set(0, 0.94, 0.4);

    // --- Étage des rouleaux ---
    const reelBankY = 1.6;
    const openingW = 0.86;
    const openingH = 0.54;
    const frameZ = 0.36;
    const frameDepth = 0.12;
    // Montants et traverses du cadre (l'ouverture laisse voir les rouleaux)
    const frameMat = bodyMat;
    const topBar = add(new THREE.Mesh(new RoundedBoxGeometry(1.02, 0.14, frameDepth, 2, 0.02), frameMat));
    topBar.position.set(0, reelBankY + openingH / 2 + 0.07, frameZ);
    const bottomBar = add(new THREE.Mesh(new RoundedBoxGeometry(1.02, 0.14, frameDepth, 2, 0.02), frameMat));
    bottomBar.position.set(0, reelBankY - openingH / 2 - 0.07, frameZ);
    for (const sx of [-1, 1]) {
      const post = add(new THREE.Mesh(new RoundedBoxGeometry((1.02 - openingW) / 2, openingH, frameDepth, 2, 0.02), frameMat));
      post.position.set(sx * (openingW / 2 + (1.02 - openingW) / 4), reelBankY, frameZ);
    }
    // Habillage doré du cadre
    const trim = [
      [1.05, 0.03, 0.03, 0, reelBankY + openingH / 2 + 0.005, frameZ + frameDepth / 2],
      [1.05, 0.03, 0.03, 0, reelBankY - openingH / 2 - 0.005, frameZ + frameDepth / 2],
      [0.03, openingH + 0.03, 0.03, -openingW / 2 + 0.005, reelBankY, frameZ + frameDepth / 2],
      [0.03, openingH + 0.03, 0.03, openingW / 2 - 0.005, reelBankY, frameZ + frameDepth / 2],
    ] as const;
    for (const [w, h, d, x, y, z] of trim) {
      const bar = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), gold));
      bar.position.set(x, y, z);
    }

    // Coffre sombre derrière les rouleaux
    const recess = add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.58, 0.06), dark));
    recess.position.set(0, reelBankY, -0.22);

    // Toit de l'armoire (relie le cadre au bandeau)
    const roof = add(new THREE.Mesh(new RoundedBoxGeometry(1.02, 0.16, 0.76, 3, 0.04), bodyMat));
    roof.position.set(0, reelBankY + openingH / 2 + 0.2, 0.02);
    // Flancs de l'étage rouleaux
    for (const sx of [-1, 1]) {
      const side = add(new THREE.Mesh(new THREE.BoxGeometry(0.06, openingH + 0.16, 0.46), bodyMat));
      side.position.set(sx * 0.5, reelBankY + 0.02, 0.14);
    }

    // --- Rouleaux cylindriques (3) ---
    const reelRadius = 0.185;
    const symbolCount = def.symbols.length;
    const segAngle = (Math.PI * 2) / symbolCount;
    const reelTex = createReelTexture(def.symbols, '#' + def.accent.toString(16).padStart(6, '0'));
    this.disposables.push(reelTex);
    const reelMat = new THREE.MeshStandardMaterial({
      map: reelTex,
      roughness: 0.35,
      metalness: 0.1,
      envMapIntensity: 0.8,
    });
    this.disposables.push(reelMat);
    const drumMat = dark;
    const reelGeo = new THREE.CylinderGeometry(reelRadius, reelRadius, 0.24, 24, 1, true);
    const sideGeo = new THREE.CircleGeometry(reelRadius * 0.98, 24);
    this.disposables.push(reelGeo, sideGeo);

    for (let i = 0; i < 3; i++) {
      const reelGroup = new THREE.Group();
      reelGroup.position.set((i - 1) * 0.285, reelBankY, 0.13);
      const drum = new THREE.Mesh(reelGeo, reelMat);
      drum.rotation.z = Math.PI / 2;
      drum.castShadow = true;
      reelGroup.add(drum);
      for (const sx of [-1, 1]) {
        const cap = new THREE.Mesh(sideGeo, drumMat);
        cap.rotation.y = (sx * Math.PI) / 2;
        cap.position.x = sx * 0.121;
        reelGroup.add(cap);
      }
      // Ajourage doré devant chaque rouleau
      this.group.add(reelGroup);
      const state: ReelState = {
        mesh: drum,
        startRot: 0,
        targetRot: 0,
        duration: 0,
        elapsed: 0,
        spinning: false,
        spin: () => {
          state.startRot = drum.rotation.x;
          state.targetRot = drum.rotation.x - (Math.PI * 2 * (5 + i * 2 + Math.random() * 2));
          state.targetRot = Math.round(state.targetRot / segAngle) * segAngle;
          state.duration = 1.5 + i * 0.38 + Math.random() * 0.25;
          state.elapsed = 0;
          state.spinning = true;
        },
      };
      this.reels.push(state);
    }
    // Vitre protectrice
    const glassPane = add(new THREE.Mesh(new THREE.PlaneGeometry(openingW, openingH), glass));
    glassPane.position.set(0, reelBankY, frameZ + frameDepth / 2 - 0.01);
    glassPane.castShadow = false;

    // --- Bandeau supérieur lumineux ---
    const topperY = 2.26;
    const topper = add(new THREE.Mesh(new RoundedBoxGeometry(1.06, 0.5, 0.52, 4, 0.05), bodyMat));
    topper.position.set(0, topperY, 0.02);
    const headerTex = createSignTexture({
      lines: [def.headerText],
      width: 1024,
      height: 256,
      background: '#0a0508',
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
    headerPlane.position.set(0, topperY, 0.285);
    headerPlane.castShadow = false;
    const crown = add(new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.07, 0.56, 2, 0.02), gold));
    crown.position.set(0, topperY + 0.26, 0.02);
    for (const sx of [-1, 1]) {
      const finial = add(new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), gold));
      finial.position.set(sx * 0.52, topperY + 0.33, 0.02);
    }

    // --- Bandeaux lumineux latéraux ---
    this.sideGlowMat = new THREE.MeshStandardMaterial({
      color: def.accentEmissive,
      emissive: def.accentEmissive,
      emissiveIntensity: 2.1,
      roughness: 0.3,
    });
    this.disposables.push(this.sideGlowMat);
    for (const sx of [-1, 1]) {
      const glow = add(new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.9, 0.05), this.sideGlowMat));
      glow.position.set(sx * 0.512, 1.3, 0.32);
      glow.castShadow = false;
      const glow2 = add(new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.34, 0.04), this.sideGlowMat));
      glow2.position.set(sx * 0.548, topperY, 0.01);
      glow2.castShadow = false;
    }

    // --- Pupitre de commandes ---
    const shelf = add(new THREE.Mesh(new RoundedBoxGeometry(1.06, 0.09, 0.3, 3, 0.03), bodyMat));
    shelf.position.set(0, 1.2, 0.46);
    shelf.castShadow = true;
    const shelfTrim = add(new THREE.Mesh(new THREE.BoxGeometry(1.07, 0.022, 0.03), gold));
    shelfTrim.position.set(0, 1.245, 0.605);

    // Gros bouton rouge « spin » (fictif pour l'instant : il déclenche juste l'aperçu mécanique)
    const spinBtn = add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.05, 24), this.accentMat));
    spinBtn.position.set(0.34, 1.27, 0.47);
    const spinBtnTop = add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), this.accentMat));
    spinBtnTop.position.set(0.34, 1.29, 0.47);
    spinBtnTop.scale.y = 0.5;
    // Trois petits boutons dorés
    for (let i = 0; i < 3; i++) {
      const b = add(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.035, 16), gold));
      b.position.set(-0.34 + i * 0.1, 1.26, 0.47);
    }
    // Écran de crédits (LCD)
    const lcdTex = createSignTexture({
      lines: ['ROYAL CHIPS'],
      width: 512,
      height: 160,
      background: '#06210f',
      color: '#7dffb0',
      sub: '10 000',
      subColor: '#d8ffe6',
      font: "'Courier New', monospace",
    });
    this.disposables.push(lcdTex);
    const lcdMat = new THREE.MeshStandardMaterial({
      map: lcdTex,
      emissiveMap: lcdTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.85,
      roughness: 0.3,
    });
    this.disposables.push(lcdMat);
    const lcd = add(new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.1), lcdMat));
    lcd.position.set(-0.18, 1.36, 0.41);
    lcd.rotation.x = -0.32;
    lcd.castShadow = false;

    // --- Levier latéral droit ---
    const leverBase = add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.09, 20), gold));
    leverBase.rotation.z = Math.PI / 2;
    leverBase.position.set(0.55, 1.42, 0.1);
    const leverArm = add(new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.58, 14), chrome));
    leverArm.position.set(0.63, 1.67, 0.1);
    leverArm.rotation.z = -0.22;
    const leverKnob = add(new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 16), this.accentMat));
    leverKnob.position.set(0.7, 1.96, 0.1);

    // --- Lumière d'appoint colorée (sans ombre, peu coûteuse) ---
    this.light = new THREE.PointLight(def.accentEmissive, 1.3, 5.5, 1.9);
    this.light.position.set(0, 2.15, 1.15);
    this.group.add(this.light);

    // Positionnement dans le hall
    this.group.position.set(def.position[0], 0, def.position[1]);
    this.group.rotation.y = def.rotationY;
  }

  /** Lance un aperçu mécanique des rouleaux (aucune mise, aucun gain). */
  spin(): void {
    for (const reel of this.reels) reel.spin();
  }

  update(dt: number, elapsed: number): void {
    for (const reel of this.reels) {
      if (!reel.spinning) continue;
      reel.elapsed += dt;
      const t = Math.min(1, reel.elapsed / reel.duration);
      const eased = 1 - Math.pow(1 - t, 4);
      reel.mesh.rotation.x = reel.startRot + (reel.targetRot - reel.startRot) * eased;
      if (t >= 1) reel.spinning = false;
    }
    // Respiration lumineuse du bandeau et des flancs.
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.2 + this.group.position.x);
    this.headerMat.emissiveIntensity = 0.95 + pulse * 0.45;
    this.sideGlowMat.emissiveIntensity = 0.95 + pulse * 0.6;
    this.light.intensity = 1.05 + pulse * 0.45;
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
  }
}
