import * as THREE from 'three';
import type { RoomDef } from '../../../data/rooms';
import { instantiateModel, tintCharacter, type ModelName } from '../../assets/ModelLibrary';
import { audio } from '../../../audio';
import { cabaretShowAt, cabaretShowScene, useCabaretStore } from '../../../games/cabaret/cabaretShow';
import { useChallengesStore } from '../../../games/challengeStore';
import { useCareerStore } from '../../../games/phase20/careerStore';
import type { SceneKit } from './kit';
import { roomArt } from './artDirection';
import { tagLowDetail } from './p32Decor';

/**
 * Phase 25 — Le Cabaret d'Or : la plus belle salle du casino, dans la
 * direction minimaliste. Scène surélevée, rideau de velours animé, trois
 * projecteurs colorés, tables rondes avec sièges et boissons, balcon, et deux
 * danseuses Blender (danseuse_1 / danseuse_2) qui dansent pendant le spectacle
 * automatique de 40 secondes mené par Léo toutes les 6 minutes.
 */

const H = 6.5;

function findPart(root: THREE.Object3D, key: string): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  root.traverse((o) => {
    if (!found && (o.name === key || o.name.startsWith(`${key}_`) || o.name === `${key}_mesh`)) found = o;
  });
  if (!found) {
    root.traverse((o) => {
      if (!found && o.name.toLowerCase().includes(key.toLowerCase())) found = o;
    });
  }
  return found;
}

function markDynamic(root: THREE.Object3D): void {
  root.traverse((o) => {
    o.userData.dynamic = true;
  });
}

/** Danseuse Blender (GLB) ou repli procédural si le modèle manque. */
function buildDancer(kit: SceneKit, name: ModelName, fallbackColor: number): { root: THREE.Group; armL: THREE.Object3D | null; armR: THREE.Object3D | null; head: THREE.Object3D | null } {
  const glb = instantiateModel(name, false);
  if (glb) {
    tintCharacter(glb, { Suit: 0x9c1830, Vest: 0xf2c14e, Skin: 0xe7b891, Hair: 0x2a1c14, Shirt: 0xfff3d6, Shoe: 0x1a1012, Gold: 0xf6c453, Hat: 0xf6c453, Tie: 0xb3203a }, new Map());
    markDynamic(glb);
    return { root: glb, armL: findPart(glb, 'ArmL'), armR: findPart(glb, 'ArmR'), head: findPart(glb, 'Head') };
  }
  const root = new THREE.Group();
  const mats = kit.mats;
  const dress = kit.track(new THREE.MeshStandardMaterial({ color: fallbackColor, roughness: 0.55, metalness: 0.12, emissive: fallbackColor, emissiveIntensity: 0.12 }));
  const skin = kit.track(new THREE.MeshStandardMaterial({ color: 0xe7b891, roughness: 0.7 }));
  const gold = mats.goldBright;
  const skirt = new THREE.Mesh(kit.geo(new THREE.ConeGeometry(0.36, 0.78, 14, 1, true)), dress);
  skirt.position.y = 0.66;
  root.add(skirt);
  const torso = new THREE.Mesh(kit.geo(new THREE.CylinderGeometry(0.15, 0.2, 0.46, 12)), dress);
  torso.position.y = 1.2;
  root.add(torso);
  const head = new THREE.Mesh(kit.geo(new THREE.SphereGeometry(0.115, 12, 10)), skin);
  head.position.y = 1.58;
  root.add(head);
  const crown = new THREE.Mesh(kit.geo(new THREE.TorusGeometry(0.1, 0.025, 6, 14)), gold);
  crown.position.y = 1.68;
  crown.rotation.x = Math.PI / 2;
  root.add(crown);
  const armL = new THREE.Group();
  armL.position.set(-0.2, 1.38, 0);
  const armLMesh = new THREE.Mesh(kit.geo(new THREE.CylinderGeometry(0.045, 0.04, 0.5, 8)), skin);
  armLMesh.position.y = -0.24;
  armL.add(armLMesh);
  root.add(armL);
  const armR = new THREE.Group();
  armR.position.set(0.2, 1.38, 0);
  const armRMesh = new THREE.Mesh(kit.geo(new THREE.CylinderGeometry(0.045, 0.04, 0.5, 8)), skin);
  armRMesh.position.y = -0.24;
  armR.add(armRMesh);
  root.add(armR);
  for (const sx of [-0.09, 0.09]) {
    const leg = new THREE.Mesh(kit.geo(new THREE.CylinderGeometry(0.045, 0.04, 0.55, 8)), skin);
    leg.position.set(sx, 0.18, 0);
    root.add(leg);
  }
  markDynamic(root);
  return { root, armL, armR, head };
}

function addRoundTable(kit: SceneKit, x: number, z: number, seed: number): void {
  const mats = kit.mats;
  // Table ronde : marbre noir, ceinture et pied dorés.
  kit.cylinder(0.74, 0.78, 0.07, mats.blackMarble, x, 0.76, z, { seg: 24 });
  kit.torus(0.76, 0.026, mats.gold, x, 0.76, z, { rotX: Math.PI / 2, seg: 24, cast: false });
  kit.cylinder(0.08, 0.11, 0.7, mats.gold, x, 0.39, z, { seg: 12 });
  kit.cylinder(0.36, 0.42, 0.06, mats.blackMarble, x, 0.03, z, { seg: 20 });
  kit.obstacleAt(x, z, 0.82, 0.82);
  // Lampe de table chauffeuse + petite bougie.
  kit.cylinder(0.07, 0.09, 0.14, mats.gold, x, 0.86, z, { seg: 12 });
  kit.sphere(0.085, mats.warmGlow, x, 1.0, z, { seg: 12, cast: false });
  // Trois sièges en velours autour, avec boissons posées près des convives.
  for (let i = 0; i < 3; i++) {
    const angle = (Math.PI * 2 * i) / 3 + seed * 0.6;
    const sx = x + Math.cos(angle) * 1.18;
    const sz = z + Math.sin(angle) * 1.18;
    const g = kit.group(sx, 0, sz, -angle + Math.PI / 2);
    kit.cylinder(0.24, 0.24, 0.07, mats.velvet, 0, 0.52, 0, { parent: g, seg: 16 });
    kit.box(0.44, 0.5, 0.08, mats.velvet, 0, 0.82, -0.22, { parent: g });
    kit.box(0.46, 0.05, 0.46, mats.gold, 0, 0.57, 0, { parent: g, cast: false });
    kit.cylinder(0.03, 0.04, 0.5, mats.gold, 0, 0.27, 0, { parent: g, seg: 8 });
    kit.cylinder(0.22, 0.24, 0.04, mats.gold, 0, 0.02, 0, { parent: g, seg: 12 });
    kit.obstacleAt(sx, sz, 0.3, 0.3);
    // Boisson sur la table, côté convive.
    const dx = x + Math.cos(angle) * 0.52;
    const dz = z + Math.sin(angle) * 0.52;
    const drinkColor = i === seed % 3 ? '#ff8a5c' : i === 1 ? '#f6c453' : '#e0486a';
    const drink = kit.cylinder(0.032, 0.026, 0.13, kit.glow(drinkColor, 0.55), dx, 0.86, dz, { seg: 8, cast: false });
    // Verres colorés : détail masqué en qualité faible (budget < 60 draw calls).
    tagLowDetail(kit, drink);
    kit.cylinder(0.044, 0.036, 0.025, mats.whiteMarble, dx, 0.8, dz, { seg: 8, cast: false });
  }
}

/** Construit tout le décor et les animations du Cabaret d'Or. */
export function buildCabaretDecor(kit: SceneKit, room: RoomDef): void {
  const mats = kit.mats;
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2; // 62
  const art = roomArt('cabaret');

  // ---------------------------------------------------------------- TAPIS & ALLÉE
  const runnerMat = kit.track(mats.carpet.clone());
  const runnerMap = mats.carpet.map?.clone() ?? null;
  if (runnerMap) {
    runnerMap.repeat.set(2.4, 8.0);
    runnerMap.needsUpdate = true;
    runnerMat.map = runnerMap;
    runnerMat.color.set(0x561a28);
    kit.track(runnerMap);
  }
  kit.box(3.2, 0.02, 14.2, runnerMat, cx, 0.03, 12.1, { cast: false });
  for (const sx of [-1, 1]) kit.box(0.07, 0.028, 14.2, mats.gold, cx + sx * 1.64, 0.034, 12.1, { cast: false });
  // Étoile dorée au sol devant la scène (motif minimaliste).
  kit.torus(1.25, 0.028, mats.goldBright, cx, 0.04, 16.1, { rotX: Math.PI / 2, seg: 32, cast: false });

  // ---------------------------------------------------------------- SCÈNE
  const stageZ = 19.25;
  const stageY = 0.56;
  kit.box(9.2, stageY, 3.4, mats.blackMarble, cx, stageY / 2, stageZ);
  kit.box(9.3, 0.06, 0.12, mats.gold, cx, stageY, 17.52, { cast: false });
  kit.box(8.6, 0.03, 3.0, kit.glow('#3a0b18', 0.35), cx, stageY + 0.032, stageZ + 0.05, { cast: false });
  // Marches centrales.
  for (let i = 0; i < 2; i++) {
    kit.box(2.6 - i * 0.5, 0.18, 0.42, mats.blackMarble, cx, 0.1 + i * 0.18, 17.34 - i * 0.38);
    kit.box(2.62 - i * 0.5, 0.025, 0.44, mats.gold, cx, 0.2 + i * 0.18, 17.34 - i * 0.38, { cast: false });
  }
  kit.obstacleAt(cx, stageZ, 4.65, 1.75);
  // Rampe de footlights (petites sphères chaudes) le long du devant de scène.
  for (let i = 0; i < 9; i++) {
    const fx = cx - 3.8 + i * 0.95;
    kit.sphere(0.075, mats.warmGlow, fx, stageY + 0.12, 17.58, { seg: 10, cast: false });
    kit.cylinder(0.09, 0.1, 0.08, mats.gold, fx, stageY + 0.04, 17.58, { seg: 10, cast: false });
  }

  // ---------------------------------------------------------------- RIDEAU & FOND DE SCÈNE
  const backCurtainMat = kit.track(new THREE.MeshStandardMaterial({ color: 0x5c0b1e, roughness: 0.88, metalness: 0.04, emissive: 0x2a030b, emissiveIntensity: 0.25 }));
  kit.box(9.2, 4.6, 0.16, backCurtainMat, cx, stageY + 2.3, 20.86);
  for (let i = 0; i < 6; i++) {
    kit.box(0.12, 4.5, 0.06, mats.gold, cx - 3.8 + i * 1.52, stageY + 2.3, 20.76, { cast: false });
  }
  kit.box(9.5, 0.22, 0.42, mats.gold, cx, stageY + 4.7, 20.8);
  kit.sign(['LE CABARET D’OR'], 'LÉO · LES DANSEUSES DE L’OR · 40 SECONDES', 6.8, 1.15, [cx, 5.55, 20.7], Math.PI, {
    color: '#ffe08a',
    subColor: '#f6c453',
    emissive: 0.9,
    frame: false,
    background: '#0b0607',
  });
  // Rideaux latéraux mobiles (deux panneaux de velours qui s'ouvrent au spectacle).
  const sideCurtainMat = kit.track(new THREE.MeshStandardMaterial({ color: 0x8a1028, roughness: 0.9, metalness: 0.03, emissive: 0x3a0511, emissiveIntensity: 0.35 }));
  const curtainL = kit.group(cx - 4.1, 0, 20.6, 0);
  const curtainR = kit.group(cx + 4.1, 0, 20.6, 0);
  for (const [curtain, sx] of [[curtainL, -1], [curtainR, 1]] as const) {
    kit.box(1.35, 4.55, 0.14, sideCurtainMat, sx * 0.68, stageY + 2.28, 0, { parent: curtain });
    for (let i = 0; i < 3; i++) kit.box(0.06, 4.4, 0.05, mats.gold, sx * (0.1 + i * 0.45), stageY + 2.28, 0.1, { parent: curtain, cast: false });
    kit.box(1.45, 0.18, 0.24, mats.gold, sx * 0.68, stageY + 4.6, 0, { parent: curtain, cast: false });
  }

  // ---------------------------------------------------------------- PROJECTEURS (3 lumières de salle)
  // La direction artistique donne déjà la clé + l'appoint ; le troisième
  // projecteur est réservé à la scène et change de couleur pendant le show.
  const stageSpot = kit.spotLight(0xffe4b8, 62, 24, cx, H - 0.55, 18.6, cx, 19.2, { angle: 0.42, penumbra: 0.85 });
  const stageMats = [
    kit.glow('#ffd77a', 1.1),
    kit.glow('#ff5c8a', 1.0),
    kit.glow('#6fd8ff', 1.0),
  ];
  // Les cônes visuels et leur source restent statiques : seule la couleur
  // des matières émissives et l'intensité du projecteur changent.
  for (let i = 0; i < 3; i++) {
    const px = cx + (i - 1) * 2.5;
    const g = kit.group(px, H - 0.25, 21.0, 0);
    kit.cylinder(0.11, 0.16, 0.35, mats.darkMetal, 0, 0, 0, { parent: g, seg: 12 });
    const bulb = kit.sphere(0.12, stageMats[i]!, 0, -0.12, -0.16, { parent: g, seg: 10, cast: false });
    // Ampoules des projecteurs : détail masqué en qualité faible, les cônes colorés restent.
    tagLowDetail(kit, bulb);
    const coneMat = kit.track(new THREE.MeshBasicMaterial({ color: i === 0 ? 0xffd77a : i === 1 ? 0xff5c8a : 0x6fd8ff, transparent: true, opacity: 0.055, depthWrite: false, side: THREE.DoubleSide }));
    const cone = new THREE.Mesh(kit.geo(new THREE.ConeGeometry(1.15, 3.8, 18, 1, true)), coneMat);
    cone.position.set(0, -2.05, -0.75);
    cone.rotation.x = -0.32;
    g.add(cone);
    g.userData.dynamic = true;
  }

  // ---------------------------------------------------------------- BALCON
  // Balcon en U sur les deux côtés, au-dessus des tables, avec garde-corps doré.
  for (const sx of [-1, 1]) {
    const bx = cx + sx * 5.55;
    kit.box(1.15, 0.14, 10.6, mats.blackMarble, bx, 3.35, 15.0, { cast: false });
    kit.box(1.18, 0.07, 10.6, mats.gold, bx, 3.42, 15.0, { cast: false });
    kit.box(0.1, 0.95, 10.6, mats.velvet, cx + sx * 6.08, 3.92, 15.0, { cast: false });
    kit.box(0.14, 0.08, 10.6, mats.gold, cx + sx * 6.08, 4.44, 15.0, { cast: false });
    for (let i = 0; i < 7; i++) {
      kit.box(0.08, 1.0, 0.08, mats.gold, cx + sx * 5.0, 3.85, 9.9 + i * 1.7, { cast: false });
    }
    // Support du balcon (deux colonnes fines).
    for (const z of [10.4, 19.6]) kit.cylinder(0.12, 0.14, 3.3, mats.gold, cx + sx * 5.95, 1.66, z, { seg: 12 });
  }
  kit.obstacle(cx - 6.1, cx - 4.95, 9.6, 20.4);
  kit.obstacle(cx + 4.95, cx + 6.1, 9.6, 20.4);

  // ---------------------------------------------------------------- TABLES RONDES
  addRoundTable(kit, 58.9, 10.2, 0);
  addRoundTable(kit, 65.1, 10.2, 1);
  addRoundTable(kit, 58.7, 14.1, 2);
  addRoundTable(kit, 65.3, 14.1, 3);
  addRoundTable(kit, cx, 15.2, 4);

  // ---------------------------------------------------------------- DANSEUSES
  const dancerL = buildDancer(kit, 'danseuse_1', 0xb3203a);
  const dancerR = buildDancer(kit, 'danseuse_2', 0xf6c453);
  dancerL.root.position.set(cx - 1.55, stageY, 19.35);
  dancerR.root.position.set(cx + 1.55, stageY, 19.35);
  dancerL.root.rotation.y = Math.PI;
  dancerR.root.rotation.y = Math.PI;
  kit.add(dancerL.root);
  kit.add(dancerR.root);

  // Un piano à queue stylisé au fond à gauche et un micro doré au centre.
  kit.box(1.7, 0.86, 1.15, mats.lacquer, cx - 3.3, stageY + 0.45, 19.7);
  kit.box(1.8, 0.08, 1.2, mats.gold, cx - 3.3, stageY + 0.9, 19.7, { cast: false });
  kit.cylinder(0.025, 0.03, 1.25, mats.gold, cx, stageY + 0.63, 18.0, { seg: 8 });
  kit.sphere(0.055, mats.goldBright, cx, stageY + 1.28, 18.0, { seg: 8, cast: false });

  // Léo est un PNJ (npcDefs) ; les visiteurs assis aussi.

  // ---------------------------------------------------------------- ANIMATION DU SPECTACLE
  let lastShowIndex = 0;
  let prevActive = false;
  const spotBase = 62;
  kit.animations.push((dt: number, elapsed: number) => {
    const anchor = useCabaretStore.getState().anchor;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const show = anchor === null ? { active: false, elapsed: 0, progress: 0, index: 0, untilNext: 0 } : cabaretShowAt(now, anchor);
    if (show.active && (!prevActive || show.index !== lastShowIndex)) {
      audio.cabaretShow();
      lastShowIndex = show.index;
      useChallengesStore.getState().record('cabaret-show', 1);
      useCareerStore.getState().recordCabaretShow();
    }
    prevActive = show.active;
    const scene = show.active ? cabaretShowScene(show.progress) : -1;
    const intensity = show.active ? (scene === 2 ? 78 : 66) : 46;
    if (stageSpot) {
      const base = new THREE.Color(0xffe4b8);
      const pulse = show.active ? new THREE.Color().setHSL((elapsed * 0.09) % 1, 0.85, 0.62) : base;
      stageSpot.color.lerp(pulse, Math.min(1, dt * 2.5));
      stageSpot.intensity += (intensity - stageSpot.intensity) * Math.min(1, dt * 3);
    }
    // Couleurs des projecteurs visuels : cyclent pendant le spectacle.
    for (let i = 0; i < 3; i++) {
      const mat = stageMats[i]!;
      const hue = show.active ? (elapsed * 0.11 + i / 3) % 1 : 0.11 + i * 0.02;
      mat.emissive.setHSL(hue, show.active ? 0.9 : 0.45, show.active ? 0.6 : 0.35);
      mat.emissiveIntensity = show.active ? 1.3 : 0.5;
    }
    // Rideaux : ouverts pendant le spectacle, refermés au repos.
    const open = show.active ? Math.min(1, show.progress * 8) * Math.min(1, (1 - show.progress) * 8) : 0;
    const targetL = cx - 4.1 - open * 1.15;
    const targetR = cx + 4.1 + open * 1.15;
    curtainL.position.x += (targetL - curtainL.position.x) * Math.min(1, dt * 2.6);
    curtainR.position.x += (targetR - curtainR.position.x) * Math.min(1, dt * 2.6);
    // Danseuses : sway + bras pendant le show, respiration douce au repos.
    const beat = show.active ? 2.2 : 0.45;
    const amp = show.active ? (scene === 2 ? 1.25 : 1) : 0.22;
    const applyDancer = (
      d: { root: THREE.Group; armL: THREE.Object3D | null; armR: THREE.Object3D | null; head: THREE.Object3D | null },
      phase: number,
      homeX: number,
    ) => {
      const t = elapsed * beat + phase;
      d.root.rotation.y = Math.PI + Math.sin(t * 0.5) * 0.36 * amp;
      d.root.rotation.z = Math.sin(t) * 0.09 * amp;
      d.root.position.x = homeX + Math.sin(t * 0.32) * (show.active ? 0.5 : 0.08);
      d.root.position.y = stageY + Math.abs(Math.sin(t)) * 0.055 * amp;
      if (d.armL) {
        d.armL.rotation.x = -0.35 - (0.55 + Math.sin(t * 0.9) * 0.55) * amp;
        d.armL.rotation.z = 0.25 + Math.sin(t) * 0.35 * amp;
      }
      if (d.armR) {
        d.armR.rotation.x = -0.35 - (0.55 - Math.sin(t * 0.9) * 0.55) * amp;
        d.armR.rotation.z = -0.25 + Math.sin(t + 0.7) * 0.35 * amp;
      }
      if (d.head) {
        d.head.rotation.y = Math.sin(t * 0.45) * 0.28 * amp;
        d.head.rotation.z = Math.sin(t * 0.8) * 0.1 * amp;
      }
    };
    applyDancer(dancerL, 0, spotBase - 1.55);
    applyDancer(dancerR, Math.PI * 0.8, spotBase + 1.55);
  });

  void art;
}
