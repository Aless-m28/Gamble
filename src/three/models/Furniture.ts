import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import { instantiateModel } from '../assets/ModelLibrary';

export interface FurniturePiece {
  group: THREE.Group;
  disposables: Array<{ dispose(): void }>;
}

/** Poteau doré avec corde de velours (cordons de sécurité). */
export function createStanchionPair(mats: MaterialLibrary, distance: number): FurniturePiece {
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];

  const baseGeo = new THREE.CylinderGeometry(0.19, 0.22, 0.05, 24);
  const poleGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.9, 14);
  const collarGeo = new THREE.TorusGeometry(0.05, 0.018, 10, 20);
  const topGeo = new THREE.SphereGeometry(0.07, 20, 14);
  disposables.push(baseGeo, poleGeo, collarGeo, topGeo);

  for (const sx of [-distance / 2, distance / 2]) {
    const base = new THREE.Mesh(baseGeo, mats.gold);
    base.position.set(sx, 0.025, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);
    const pole = new THREE.Mesh(poleGeo, mats.gold);
    pole.position.set(sx, 0.5, 0);
    pole.castShadow = true;
    group.add(pole);
    const collar = new THREE.Mesh(collarGeo, mats.gold);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(sx, 0.9, 0);
    group.add(collar);
    const top = new THREE.Mesh(topGeo, mats.goldBright);
    top.position.set(sx, 0.99, 0);
    top.castShadow = true;
    group.add(top);
  }

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-distance / 2, 0.9, 0),
    new THREE.Vector3(-distance / 4, 0.62, 0),
    new THREE.Vector3(0, 0.54, 0),
    new THREE.Vector3(distance / 4, 0.62, 0),
    new THREE.Vector3(distance / 2, 0.9, 0),
  ]);
  const ropeGeo = new THREE.TubeGeometry(curve, 32, 0.045, 10, false);
  disposables.push(ropeGeo);
  const rope = new THREE.Mesh(ropeGeo, mats.velvet);
  rope.castShadow = true;
  group.add(rope);

  return { group, disposables };
}

/** Banquette de velours avec piètement doré. */
export function createSofa(mats: MaterialLibrary): FurniturePiece {
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];
  const glbSofa = instantiateModel('sofa');
  if (glbSofa) {
    // Le GLB est centré sur son origine : on le pose sur le sol (assise à 0,37 m).
    glbSofa.position.y = 0.37;
    group.add(glbSofa);
    return { group, disposables };
  }
  const seatGeo = new RoundedBoxGeometry(2.4, 0.42, 0.95, 2, 0.1);
  const backGeo = new RoundedBoxGeometry(2.4, 0.75, 0.3, 2, 0.1);
  const armGeo = new RoundedBoxGeometry(0.28, 0.68, 0.95, 2, 0.09);
  const legGeo = new THREE.CylinderGeometry(0.035, 0.025, 0.2, 12);
  disposables.push(seatGeo, backGeo, armGeo, legGeo);

  const seat = new THREE.Mesh(seatGeo, mats.velvet);
  seat.position.set(0, 0.42, 0);
  seat.castShadow = true;
  seat.receiveShadow = true;
  group.add(seat);

  const back = new THREE.Mesh(backGeo, mats.velvet);
  back.position.set(0, 0.9, -0.35);
  back.castShadow = true;
  group.add(back);

  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, mats.velvet);
    arm.position.set(sx * 1.2, 0.66, 0);
    arm.castShadow = true;
    group.add(arm);
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, mats.gold);
      leg.position.set(sx * 1.05, 0.1, sz * 0.35);
      group.add(leg);
    }
  }

  // Coussin décoratif doré
  const pillowGeo = new RoundedBoxGeometry(0.5, 0.4, 0.16, 1, 0.07);
  disposables.push(pillowGeo);
  const pillow = new THREE.Mesh(pillowGeo, mats.gold);
  pillow.position.set(-0.6, 0.72, -0.12);
  pillow.rotation.x = -0.3;
  group.add(pillow);

  return { group, disposables };
}

/** Jardinière en marbre noir avec palmier stylisé. */
export function createPlanter(mats: MaterialLibrary, seed = 1): FurniturePiece {
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];

  const potGeo = new RoundedBoxGeometry(0.9, 0.7, 0.9, 3, 0.06);
  const rimGeo = new THREE.BoxGeometry(1.0, 0.07, 1.0);
  const soilGeo = new THREE.BoxGeometry(0.8, 0.04, 0.8);
  const trunkGeo = new THREE.CylinderGeometry(0.07, 0.1, 1.5, 10, 4);
  const leafGeo = new THREE.ConeGeometry(0.5, 1.5, 7, 1, true);
  disposables.push(potGeo, rimGeo, soilGeo, trunkGeo, leafGeo);

  const pot = new THREE.Mesh(potGeo, mats.blackMarble);
  pot.position.y = 0.35;
  pot.castShadow = true;
  pot.receiveShadow = true;
  group.add(pot);
  const rim = new THREE.Mesh(rimGeo, mats.gold);
  rim.position.y = 0.71;
  group.add(rim);
  const soil = new THREE.Mesh(soilGeo, mats.leather);
  soil.position.y = 0.73;
  group.add(soil);

  const trunk = new THREE.Mesh(trunkGeo, mats.wood);
  trunk.position.y = 1.5;
  trunk.rotation.z = 0.04 * (seed % 2 === 0 ? 1 : -1);
  trunk.castShadow = true;
  group.add(trunk);

  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + seed;
    const leaf = new THREE.Mesh(leafGeo, mats.foliage);
    leaf.position.set(Math.cos(a) * 0.32, 2.4, Math.sin(a) * 0.32);
    leaf.rotation.z = Math.cos(a) * 1.05;
    leaf.rotation.x = -Math.sin(a) * 1.05;
    leaf.castShadow = true;
    group.add(leaf);
  }

  return { group, disposables };
}

/** Comptoir d'accueil : marbre noir, plateau et façade dorés. */
export function createReceptionDesk(mats: MaterialLibrary): FurniturePiece {
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];

  const glbDesk = instantiateModel('reception_desk');
  if (glbDesk) {
    // GLB centré : plateau à 1,05 m au-dessus du sol.
    glbDesk.position.y = 0.52;
    group.add(glbDesk);
    return { group, disposables };
  }
  const bodyGeo = new RoundedBoxGeometry(5.2, 1.05, 1.1, 2, 0.05);
  const topGeo = new RoundedBoxGeometry(5.6, 0.1, 1.4, 1, 0.04);
  const panelGeo = new THREE.BoxGeometry(1.0, 0.62, 0.04);
  const lampBaseGeo = new THREE.CylinderGeometry(0.09, 0.13, 0.08, 20);
  const lampStemGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.5, 12);
  const shadeGeo = new THREE.CylinderGeometry(0.16, 0.26, 0.28, 24, 1, true);
  disposables.push(bodyGeo, topGeo, panelGeo, lampBaseGeo, lampStemGeo, shadeGeo);

  const body = new THREE.Mesh(bodyGeo, mats.blackMarble);
  body.position.y = 0.525;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const top = new THREE.Mesh(topGeo, mats.gold);
  top.position.y = 1.1;
  top.castShadow = true;
  top.receiveShadow = true;
  group.add(top);

  for (let i = -2; i <= 2; i++) {
    const panel = new THREE.Mesh(panelGeo, mats.gold);
    panel.position.set(i * 1.02, 0.55, 0.56);
    group.add(panel);
  }

  // Deux lampes de comptoir
  const shadeMat = new THREE.MeshStandardMaterial({
    color: 0xffe6b8,
    emissive: 0xffc36b,
    emissiveIntensity: 1.6,
    side: THREE.DoubleSide,
    roughness: 0.6,
  });
  disposables.push(shadeMat);
  for (const sx of [-1.9, 1.9]) {
    const base = new THREE.Mesh(lampBaseGeo, mats.gold);
    base.position.set(sx, 1.19, -0.2);
    group.add(base);
    const stem = new THREE.Mesh(lampStemGeo, mats.gold);
    stem.position.set(sx, 1.45, -0.2);
    group.add(stem);
    const shade = new THREE.Mesh(shadeGeo, shadeMat);
    shade.position.set(sx, 1.78, -0.2);
    group.add(shade);
  }

  return { group, disposables };
}
