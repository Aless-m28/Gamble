import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { QualityPreset } from '../../config/settings';
import { HALL_MACHINES, HALL_SIZE } from '../../data/hall';
import { getSlotConfig } from '../../data/machines';
import type { AABB } from '../../game/systems/CollisionSystem';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import { createSignTexture } from '../materials/proceduralTextures';
import { createChandelier } from '../models/Chandelier';
import { createPlanter, createReceptionDesk, createSofa, createStanchionPair } from '../models/Furniture';
import { SlotMachine } from '../models/SlotMachine';

export interface Interactable {
  id: string;
  label: string;
  machineId?: string;
  /** Point visé (monde) pour la visée et la distance d'interaction. */
  anchor: THREE.Object3D;
  anchorOffset: THREE.Vector3;
}

export interface HallBuild {
  root: THREE.Group;
  obstacles: AABB[];
  interactables: Interactable[];
  machines: SlotMachine[];
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

const W = HALL_SIZE.width;
const D = HALL_SIZE.depth;
const H = HALL_SIZE.height;
const HW = W / 2;
const HD = D / 2;

/**
 * Hall principal du Royale Casino : marbre noir et blanc, dorures, tapis de velours,
 * lustres monumentaux, comptoir d'accueil et bornes de machines à sous.
 */
export function buildHall(mats: MaterialLibrary, _renderer: THREE.WebGLRenderer, preset: QualityPreset): HallBuild {
  const root = new THREE.Group();
  root.name = 'HallScene';

  const obstacles: AABB[] = [];
  const interactables: Interactable[] = [];
  const machines: SlotMachine[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const extras: Array<{ dispose(): void }> = [];

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  const box = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    opts: { cast?: boolean; receive?: boolean } = {},
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.cast ?? true;
    mesh.receiveShadow = opts.receive ?? true;
    root.add(mesh);
    return mesh;
  };

  const cylinder = (
    rTop: number,
    rBottom: number,
    h: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    seg = 16,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(track(new THREE.CylinderGeometry(rTop, rBottom, h, seg)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  // ============================================================ SOL
  let reflector: Reflector | null = null;
  if (preset.floorReflection) {
    const reflectorGeo = track(new THREE.PlaneGeometry(W, D));
    reflector = new Reflector(reflectorGeo, {
      clipBias: 0.003,
      textureWidth: preset.reflectionSize,
      textureHeight: preset.reflectionSize,
      color: 0x3d4149,
      multisample: preset.antialias ? 4 : 0,
    });
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.y = 0.0;
    root.add(reflector);
  }
  // Dalle de marbre en damier, légèrement translucide pour laisser voir le reflet.
  const floorMat = mats.floor.clone();
  if (!reflector) {
    floorMat.transparent = false;
    floorMat.opacity = 1;
  }
  const floorMap = mats.floor.map?.clone() ?? null;
  if (floorMap) {
    floorMap.repeat.set(W / 4, D / 4);
    floorMap.needsUpdate = true;
    floorMat.map = floorMap;
    extras.push(floorMap);
  }
  extras.push(floorMat);
  const floorGeo = track(new THREE.PlaneGeometry(W, D));
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.012;
  floor.receiveShadow = true;
  root.add(floor);

  // Tapis central de velours (texture dédiée pour un motif non étiré sur 27 m)
  const runnerTex = mats.carpet.map?.clone() ?? null;
  if (runnerTex) {
    runnerTex.repeat.set(2.2, 13.5);
    runnerTex.needsUpdate = true;
    extras.push(runnerTex);
  }
  const runnerMat = mats.carpet.clone();
  if (runnerTex) runnerMat.map = runnerTex;
  extras.push(runnerMat);
  box(4.4, 0.02, 27, runnerMat, 0, 0.024, 4.5, { cast: false });
  for (const sx of [-1, 1]) {
    box(0.12, 0.03, 27, mats.gold, sx * 2.2, 0.03, 4.5, { cast: false });
  }

  // ============================================================ MURS
  const wallThickness = 0.6;
  // Mur nord (fond) et mur sud (entrée)
  box(W + wallThickness * 2, H, wallThickness, mats.blackMarble, 0, H / 2, -HD - wallThickness / 2, { cast: false });
  box(W + wallThickness * 2, H, wallThickness, mats.blackMarble, 0, H / 2, HD + wallThickness / 2, { cast: false });
  // Murs est et ouest
  box(wallThickness, H, D + wallThickness * 2, mats.blackMarble, -HW - wallThickness / 2, H / 2, 0, { cast: false });
  box(wallThickness, H, D + wallThickness * 2, mats.blackMarble, HW + wallThickness / 2, H / 2, 0, { cast: false });

  // Lambris de marbre blanc (bas des murs) + baguettes dorées
  const wainscotH = 1.25;
  box(W - 0.2, wainscotH, 0.08, mats.whiteMarble, 0, wainscotH / 2, -HD + 0.05, { cast: false });
  box(W - 0.2, wainscotH, 0.08, mats.whiteMarble, 0, wainscotH / 2, HD - 0.05, { cast: false });
  box(0.08, wainscotH, D - 0.2, mats.whiteMarble, -HW + 0.05, wainscotH / 2, 0, { cast: false });
  box(0.08, wainscotH, D - 0.2, mats.whiteMarble, HW - 0.05, wainscotH / 2, 0, { cast: false });

  const railY = wainscotH + 0.04;
  box(W - 0.1, 0.1, 0.14, mats.gold, 0, railY, -HD + 0.08, { cast: false });
  box(W - 0.1, 0.1, 0.14, mats.gold, 0, railY, HD - 0.08, { cast: false });
  box(0.14, 0.1, D - 0.1, mats.gold, -HW + 0.08, railY, 0, { cast: false });
  box(0.14, 0.1, D - 0.1, mats.gold, HW - 0.08, railY, 0, { cast: false });

  // Corniches dorées en haut des murs
  const corniceY = H - 0.28;
  box(W, 0.34, 0.4, mats.gold, 0, corniceY, -HD + 0.2, { cast: false });
  box(W, 0.34, 0.4, mats.gold, 0, corniceY, HD - 0.2, { cast: false });
  box(0.4, 0.34, D, mats.gold, -HW + 0.2, corniceY, 0, { cast: false });
  box(0.4, 0.34, D, mats.gold, HW - 0.2, corniceY, 0, { cast: false });

  // Piliers et appliques le long des grands murs
  const pilasterZ = [-16, -8, 0, 8, 16];
  for (const z of pilasterZ) {
    for (const sx of [-1, 1]) {
      const x = sx * (HW - 0.28);
      const pil = box(0.5, H - 0.5, 0.8, mats.blackMarble, x, (H - 0.5) / 2, z);
      pil.castShadow = true;
      box(0.62, 0.22, 0.94, mats.gold, x, 0.11, z);
      box(0.62, 0.24, 0.94, mats.gold, x, H - 0.62, z);
      // Applique murale : plaque dorée + globe lumineux
      if (Math.abs(z) === 8 || Math.abs(z) === 0) {
        box(0.1, 0.42, 0.3, mats.gold, x - sx * 0.3, 3.1, z, { cast: false });
        const globeGeo = track(new THREE.SphereGeometry(0.15, 16, 12));
        const globe = new THREE.Mesh(globeGeo, mats.warmGlow);
        globe.position.set(x - sx * 0.36, 3.42, z);
        root.add(globe);
      }
    }
  }
  const pilasterX = [-9, 0, 9];
  for (const x of pilasterX) {
    if (x !== 0) {
      for (const sz of [-1, 1]) {
        const z = sz * (HD - 0.28);
        box(0.8, H - 0.5, 0.5, mats.blackMarble, x, (H - 0.5) / 2, z);
        box(0.94, 0.22, 0.62, mats.gold, x, 0.11, z);
        box(0.94, 0.24, 0.62, mats.gold, x, H - 0.62, z);
      }
    }
  }

  // ============================================================ PLAFOND
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0x0e0c11, roughness: 0.9, metalness: 0.1 });
  extras.push(ceilingMat);
  const ceilingGeo = track(new THREE.PlaneGeometry(W, D));
  const ceiling = new THREE.Mesh(ceilingGeo, ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  root.add(ceiling);

  // Poutres dorées et caissons
  for (const z of [-16, -10, -4, 2, 8, 14]) {
    box(W, 0.22, 0.3, mats.gold, 0, H - 0.11, z, { cast: false });
  }
  for (const x of [-10, -5, 0, 5, 10]) {
    box(0.26, 0.18, D, mats.gold, x, H - 0.09, 0, { cast: false });
  }

  // ============================================================ LUSTURES
  const chandelierSpots: Array<{ z: number; radius: number; light: boolean }> = [
    { z: -9.5, radius: 1.25, light: true },
    { z: 1, radius: 1.85, light: true },
    { z: 11.5, radius: 1.25, light: true },
  ];
  const chandelierLights: THREE.PointLight[] = [];
  for (const spot of chandelierSpots) {
    const { group, disposables } = createChandelier(mats, { topRadius: spot.radius, tiers: 3 });
    group.position.set(0, H - 2.2, spot.z);
    root.add(group);
    extras.push(...disposables);
    if (spot.light) {
      const pl = new THREE.PointLight(0xfff0dc, 6.2, 24, 1.9);
      pl.position.set(0, H - 2.9, spot.z);
      root.add(pl);
      chandelierLights.push(pl);
    }
  }

  // Éclairage d'appoint : lumière hémisphérique douce + projecteur principal avec ombres.
  const hemi = new THREE.HemisphereLight(0xe9eefc, 0x1c1a22, 0.24);
  root.add(hemi);

  const spot = new THREE.SpotLight(0xfff3e2, 66, 26, 0.92, 0.85, 1.9);
  spot.position.set(0, H - 1.0, 1);
  spot.target.position.set(0, 0, 1);
  root.add(spot, spot.target);
  if (preset.shadows) {
    spot.castShadow = true;
    spot.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    spot.shadow.camera.near = 1;
    spot.shadow.camera.far = 16;
    spot.shadow.bias = -0.0012;
    spot.shadow.radius = 3;
  }

  // Second projecteur au-dessus de l'accueil (sans ombre).
  const deskSpot = new THREE.SpotLight(0xffe8cc, 38, 16, 0.7, 0.9, 2);
  deskSpot.position.set(0, H - 1.2, -13.5);
  deskSpot.target.position.set(0, 0, -17.5);
  root.add(deskSpot, deskSpot.target);

  // Lumières d'appliques (seulement en qualité élevée pour limiter le coût).
  if (preset.shadows) {
    const sconcePositions: Array<[number, number]> = [
      [-HW + 0.9, -8],
      [HW - 0.9, -8],
      [-HW + 0.9, 8],
      [HW - 0.9, 8],
    ];
    for (const [x, z] of sconcePositions) {
      const l = new THREE.PointLight(0xffc37a, 1.6, 7, 1.8);
      l.position.set(x, 3.5, z);
      root.add(l);
    }
  }

  // ============================================================ ENSEIGNES & ÉCRANS LED
  const addSign = (
    tex: THREE.CanvasTexture,
    w: number,
    h: number,
    pos: [number, number, number],
    rotY: number,
    emissive: number,
    withFrame = true,
  ) => {
    extras.push(tex);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: emissive,
      roughness: 0.4,
      metalness: 0.1,
    });
    extras.push(mat);
    const plane = new THREE.Mesh(track(new THREE.PlaneGeometry(w, h)), mat);
    plane.position.set(...pos);
    plane.rotation.y = rotY;
    root.add(plane);
    if (withFrame) {
      const frame = new THREE.Group();
      const fw = 0.1;
      const make = (bw: number, bh: number) => new THREE.Mesh(track(new THREE.BoxGeometry(bw, bh, 0.1)), mats.gold);
      const top = make(w + fw * 2, fw);
      top.position.set(0, h / 2 + fw / 2, 0);
      const bottom = make(w + fw * 2, fw);
      bottom.position.set(0, -h / 2 - fw / 2, 0);
      const left = make(fw, h);
      left.position.set(-w / 2 - fw / 2, 0, 0);
      const right = make(fw, h);
      right.position.set(w / 2 + fw / 2, 0, 0);
      frame.add(top, bottom, left, right);
      frame.position.set(...pos);
      frame.rotation.y = rotY;
      frame.translateZ(-0.04);
      root.add(frame);
    }
    return mat;
  };

  // Grand enseigne au-dessus de l'accueil (mur nord)
  const mainSignTex = createSignTexture({
    lines: ['ROYALE CASINO'],
    sub: 'HALL PRINCIPAL',
    width: 1600,
    height: 420,
    border: true,
  });
  addSign(mainSignTex, 10.5, 2.75, [0, 5.45, -HD + 0.07], 0, 0.95);

  // Enseigne côté entrée (mur sud)
  const entrySignTex = createSignTexture({
    lines: ['ROYALE CASINO'],
    sub: 'MONNAIE VIRTUELLE UNIQUEMENT',
    width: 1600,
    height: 420,
    border: true,
  });
  addSign(entrySignTex, 10.5, 2.75, [0, 5.45, HD - 0.07], Math.PI, 0.9);

  // Écrans LED latéraux
  const ledLeft = createSignTexture({
    lines: ['BONNE CHANCE'],
    sub: 'ROYAL CHIPS • 10 000 OFFERTS',
    width: 1400,
    height: 500,
    background: '#07070d',
    color: '#ffd77a',
    subColor: '#9fd0ff',
    border: true,
  });
  addSign(ledLeft, 6.4, 2.3, [-HW + 0.07, 4.35, -3.5], Math.PI / 2, 0.85);

  const ledRight = createSignTexture({
    lines: ['GRAND OPENING'],
    sub: 'HALL PRINCIPAL • SALLE DES MACHINES',
    width: 1400,
    height: 500,
    background: '#07070d',
    color: '#ffe08a',
    subColor: '#ff9fb0',
    border: true,
  });
  addSign(ledRight, 6.4, 2.3, [HW - 0.07, 4.35, -3.5], -Math.PI / 2, 0.85);

  // ============================================================ MOBILIER
  // Comptoir d'accueil
  const desk = createReceptionDesk(mats);
  desk.group.position.set(0, 0, -17.6);
  root.add(desk.group);
  extras.push(...desk.disposables);
  obstacles.push({ minX: -3.0, maxX: 3.0, minZ: -18.35, maxZ: -16.85 });

  // Banquettes de velours
  const sofaLeft = createSofa(mats);
  sofaLeft.group.position.set(-12.4, 0, 6);
  sofaLeft.group.rotation.y = Math.PI / 2;
  root.add(sofaLeft.group);
  extras.push(...sofaLeft.disposables);
  obstacles.push({ minX: -13.0, maxX: -11.8, minZ: 4.6, maxZ: 7.4 });

  const sofaRight = createSofa(mats);
  sofaRight.group.position.set(12.4, 0, 10.5);
  sofaRight.group.rotation.y = -Math.PI / 2;
  root.add(sofaRight.group);
  extras.push(...sofaRight.disposables);
  obstacles.push({ minX: 11.8, maxX: 13.0, minZ: 9.1, maxZ: 11.9 });

  // Jardinières
  const planterSpots: Array<[number, number, number]> = [
    [-12.6, 18.6, 1],
    [12.6, 18.6, 2],
    [-11.6, -13.2, 3],
    [11.6, -13.2, 4],
  ];
  for (const [x, z, seed] of planterSpots) {
    const p = createPlanter(mats, seed);
    p.group.position.set(x, 0, z);
    root.add(p.group);
    extras.push(...p.disposables);
    obstacles.push({ minX: x - 0.55, maxX: x + 0.55, minZ: z - 0.55, maxZ: z + 0.55 });
  }

  // Cordons de velours (décor, côté ouest)
  for (const z of [-6.2, -2.8]) {
    const pair = createStanchionPair(mats, 2.4);
    pair.group.position.set(-8.9, 0, z);
    pair.group.rotation.y = Math.PI / 2;
    root.add(pair.group);
    extras.push(...pair.disposables);
  }
  obstacles.push({ minX: -9.25, maxX: -8.55, minZ: -7.5, maxZ: -1.5 });

  // Colonnes dorées décoratives (de part et d'autre du tapis central)
  for (const z of [-11.5, 7.5]) {
    for (const sx of [-1, 1]) {
      const x = sx * 4.9;
      cylinder(0.36, 0.4, H - 0.9, mats.blackMarble, x, (H - 0.9) / 2, z, 28);
      cylinder(0.52, 0.56, 0.28, mats.gold, x, 0.14, z, 28);
      cylinder(0.5, 0.44, 0.34, mats.gold, x, H - 0.75, z, 28);
      obstacles.push({ minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.5, maxZ: z + 0.5 });
    }
  }

  // ============================================================ MACHINES À SOUS
  for (const placement of HALL_MACHINES) {
    const config = getSlotConfig(placement.id);
    if (!config) continue;
    const machine = new SlotMachine(config, { position: placement.position, rotationY: placement.rotationY }, mats);
    root.add(machine.group);
    machines.push(machine);
    obstacles.push({
      minX: placement.position[0] - 0.7,
      maxX: placement.position[0] + 0.7,
      minZ: placement.position[1] - 0.7,
      maxZ: placement.position[1] + 0.7,
    });
    const anchor = new THREE.Object3D();
    anchor.position.set(0, 1.6, 0);
    machine.group.add(anchor);
    interactables.push({
      id: `machine-${placement.id}`,
      label: `Jouer à « ${config.name} »`,
      machineId: placement.id,
      anchor,
      anchorOffset: new THREE.Vector3(),
    });
  }

  // ============================================================ LIMITES DE LA SALLE (collisions)
  const wallPad = 0.25;
  obstacles.push(
    { minX: -HW - 5, maxX: HW + 5, minZ: -HD - 5, maxZ: -HD + wallPad },
    { minX: -HW - 5, maxX: HW + 5, minZ: HD - wallPad, maxZ: HD + 5 },
    { minX: -HW - 5, maxX: -HW + wallPad, minZ: -HD - 5, maxZ: HD + 5 },
    { minX: HW - wallPad, maxX: HW + 5, minZ: -HD - 5, maxZ: HD + 5 },
  );

  const update = (dt: number, elapsed: number) => {
    for (const m of machines) m.update(dt, elapsed);
    // Légère variation de l'intensité des lustres pour un éclairage vivant.
    chandelierLights.forEach((l, i) => {
      l.intensity = 6.6 + Math.sin(elapsed * 1.3 + i * 1.7) * 0.6;
    });
  };

  const dispose = () => {
    for (const m of machines) m.dispose();
    for (const e of extras) e.dispose();
    for (const g of geos) g.dispose();
    reflector?.dispose();
    root.clear();
  };

  return { root, obstacles, interactables, machines, update, dispose };
}
