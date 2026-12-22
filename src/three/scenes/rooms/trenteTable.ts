import * as THREE from 'three';
import type { SceneKit } from './kit';

/**
 * Phase 42 — table de Trente & Quarante Royal (Salle des Tournois).
 * Construction économe : ≤ 20 maillages, aucune lumière ni texture
 * supplémentaire (couleurs unies de la bibliothèque de matériaux), mobilier
 * fusionné ensuite par MaterialLibrary/mergeStaticMeshes.
 */
export function buildTrenteTable(kit: SceneKit, x: number, z: number): void {
  const mats = kit.mats;
  const g = kit.group(x, 0, z);
  const green = kit.mat({ color: 0x0e5b3a, roughness: 0.92, metalness: 0.02 });
  const bordeaux = kit.mat({ color: 0x5e1726, roughness: 0.62, metalness: 0.08 });
  const ivory = kit.mat({ color: 0xf4efe2, roughness: 0.7, metalness: 0.02 });
  const ink = kit.mat({ color: 0x131318, roughness: 0.55, metalness: 0.25 });
  const crimson = kit.mat({ color: 0xc22a3a, roughness: 0.5, metalness: 0.15 });

  // Socle et piètement.
  kit.box(1.9, 0.78, 1.15, mats.wood, 0, 0.39, 0, { parent: g });
  kit.box(1.7, 0.1, 0.95, mats.blackMarble, 0, 0.02, 0, { parent: g, cast: false });

  // Bordure bordeaux, tapis vert et liseré or.
  kit.box(3.1, 0.16, 1.9, bordeaux, 0, 0.86, 0, { parent: g });
  kit.box(2.86, 0.05, 1.66, green, 0, 0.96, 0, { parent: g, cast: false });
  kit.box(2.9, 0.03, 0.06, mats.gold, 0, 0.995, 0, { parent: g, cast: false });

  // Deux rangées de cartes factices : NOIR (sombre) à gauche, ROUGE (cramoisi) à droite.
  for (let i = 0; i < 3; i += 1) {
    const px = -0.85 + i * 0.3;
    kit.box(0.22, 0.018, 0.32, ivory, px, 0.995, -0.32, { parent: g, cast: false });
    kit.box(0.22, 0.02, 0.08, ink, px, 1.0, -0.44, { parent: g, cast: false });
    twoTone(kit, g, crimson, ivory, px + 1.7, -0.32);
  }
  // Sabot et plaque dorée.
  kit.box(0.42, 0.26, 0.34, mats.darkMetal, -1.25, 1.07, 0.48, { parent: g });
  kit.box(0.5, 0.05, 0.4, mats.goldBright, 1.2, 1.0, 0.5, { parent: g, cast: false });

  kit.obstacleAt(x, z, 1.72, 1.12);
  const anchor = new THREE.Object3D();
  anchor.position.set(x, 1.08, z + 1.08);
  kit.root.add(anchor);
  kit.interactables.push({
    id: 'trente-1',
    label: '🃏 Trente & Quarante — jouer (10 à 500 RC)',
    p42Game: 'trente',
    anchor,
    anchorOffset: new THREE.Vector3(),
  });
}

function twoTone(
  kit: SceneKit,
  parent: THREE.Object3D,
  stripe: THREE.Material,
  ivory: THREE.Material,
  x: number,
  z: number,
): void {
  // Carte rouge : moitié supérieure colorée, moitié inférieure ivoire (2 maillages).
  kit.box(0.22, 0.018, 0.16, ivory, x, 0.995, z + 0.08, { parent, cast: false });
  kit.box(0.22, 0.02, 0.16, stripe, x, 1.0, z - 0.08, { parent, cast: false });
}
