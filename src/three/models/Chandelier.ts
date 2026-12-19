import * as THREE from 'three';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import { instantiateVariant } from '../assets/ModelLibrary';

interface ChandelierOptions {
  tiers?: number;
  topRadius?: number;
  candleLights?: boolean;
}

/**
 * Lustre monumental : couronnes dorées, chaînes, bougies lumineuses et
 * centaines de cristaux (InstancedMesh pour les performances).
 * Retourne le groupe et la position monde des bougies (pour placer les lumières).
 */
export function createChandelier(
  mats: MaterialLibrary,
  options: ChandelierOptions = {},
): { group: THREE.Group; disposables: Array<{ dispose(): void }> } {
  const tiers = options.tiers ?? 3;
  const topRadius = options.topRadius ?? 1.7;
  const group = new THREE.Group();
  group.name = 'Chandelier';
  const disposables: Array<{ dispose(): void }> = [];

  // Modèle Blender (lustre à trois couronnes) mis à l'échelle du rayon demandé.
  const glb = instantiateVariant('chandelier', options.tiers ?? 3);
  if (glb) {
    glb.scale.setScalar(topRadius / 1.7);
    group.add(glb);
    return { group, disposables };
  }

  // Tige centrale et chaîne
  const rodGeo = new THREE.CylinderGeometry(0.035, 0.035, 2.2, 12);
  disposables.push(rodGeo);
  const rod = new THREE.Mesh(rodGeo, mats.gold);
  rod.position.y = 1.1;
  group.add(rod);
  const canopyGeo = new THREE.CylinderGeometry(0.32, 0.42, 0.14, 24);
  disposables.push(canopyGeo);
  const canopy = new THREE.Mesh(canopyGeo, mats.gold);
  canopy.position.y = 2.2;
  group.add(canopy);
  const finialGeo = new THREE.SphereGeometry(0.2, 24, 16);
  disposables.push(finialGeo);
  const finial = new THREE.Mesh(finialGeo, mats.goldBright);
  finial.position.y = -0.35;
  finial.scale.set(1, 1.35, 1);
  group.add(finial);

  const ringGeo = new THREE.TorusGeometry(1, 0.045, 12, 64);
  disposables.push(ringGeo);
  const candleGeo = new THREE.CylinderGeometry(0.035, 0.04, 0.2, 10);
  const bulbGeo = new THREE.SphereGeometry(0.062, 12, 10);
  disposables.push(candleGeo, bulbGeo);
  const bulbMat = mats.warmGlow;

  const crystalPositions: THREE.Matrix4[] = [];

  for (let t = 0; t < tiers; t++) {
    const radius = topRadius * (1 - t * 0.3);
    const y = -t * 0.62;

    // Couronne dorée
    const ring = new THREE.Mesh(ringGeo, mats.gold);
    ring.scale.setScalar(radius);
    ring.position.y = y;
    ring.castShadow = true;
    group.add(ring);

    // Rayons reliant la couronne à la tige
    const spokes = 8;
    for (let s = 0; s < spokes; s++) {
      const a = (s / spokes) * Math.PI * 2 + t * 0.35;
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, radius, 8), mats.gold);
      disposables.push(spoke.geometry);
      spoke.position.set(Math.cos(a) * radius * 0.5, y + 0.18, Math.sin(a) * radius * 0.5);
      spoke.rotation.z = Math.PI / 2;
      spoke.rotation.y = -a;
      group.add(spoke);
    }

    // Bougies + bulbes
    const candles = Math.max(8, Math.round(radius * 11));
    for (let c = 0; c < candles; c++) {
      const a = (c / candles) * Math.PI * 2;
      const cx = Math.cos(a) * radius;
      const cz = Math.sin(a) * radius;
      const candle = new THREE.Mesh(candleGeo, mats.whiteMarble);
      candle.position.set(cx, y + 0.15, cz);
      group.add(candle);
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(cx, y + 0.31, cz);
      group.add(bulb);

      // Gouttes de cristal suspendues sous la couronne
      const dropMatrix = new THREE.Matrix4();
      dropMatrix.makeTranslation(cx, y - 0.12, cz);
      crystalPositions.push(dropMatrix);
      const dropMatrix2 = new THREE.Matrix4();
      dropMatrix2.makeTranslation(cx * 0.86, y - 0.34, cz * 0.86);
      crystalPositions.push(dropMatrix2);
    }
  }

  // Cristaux : octaèdres étirés en InstancedMesh
  const crystalGeo = new THREE.OctahedronGeometry(0.07, 0);
  disposables.push(crystalGeo);
  const crystals = new THREE.InstancedMesh(crystalGeo, mats.crystal, crystalPositions.length);
  const scaleM = new THREE.Matrix4().makeScale(0.75, 1.9, 0.75);
  crystalPositions.forEach((m, i) => {
    crystals.setMatrixAt(i, m.clone().multiply(scaleM));
  });
  crystals.instanceMatrix.needsUpdate = true;
  group.add(crystals);

  return { group, disposables };
}
