import type { RoomDef } from '../../../data/rooms';
import type { SceneKit } from './kit';

/**
 * Étape 2 — Le Cercle : club privé feutré des années 20.
 * Boiseries sombres, cuir vert bouteille, laiton doré, tapis à motifs
 * géométriques, lustres bas et une lampe de laiton au-dessus de chaque table.
 * Les petits ornements (baguettes, ampoules, bouteilles, motifs du tapis) sont
 * marqués `p32LowHide` pour rester sous 60 appels de rendu en qualité faible.
 */
export function buildCercleDecor(kit: SceneKit, _room: RoomDef): void {
  const gold = kit.mats.gold;
  const dark = kit.mats.darkMetal;
  const H = 6.5;

  // Matériaux de la salle (palette feutrée : noyer, cuir vert, laiton).
  const darkWood = kit.mat({ color: 0x2b1a12, roughness: 0.62, metalness: 0.12 });
  const woodPanel = kit.mat({ color: 0x3a2417, roughness: 0.55, metalness: 0.08 });
  const greenLeather = kit.mat({ color: 0x0e3a2a, roughness: 0.78, metalness: 0.04 });
  const greenFelt = kit.mat({ color: 0x0a2a1e, roughness: 0.96, metalness: 0.02 });
  const rugGreen = kit.mat({ color: 0x123b2c, roughness: 0.95, metalness: 0.02 });
  const detailGold = kit.track(gold.clone());
  detailGold.userData = { ...detailGold.userData, p32LowHide: true };
  const detailWarm = kit.glow('#ffd98a', 1.15);
  detailWarm.userData = { ...detailWarm.userData, p32LowHide: true };
  const detailCream = kit.mat({ color: 0xd8c79a, roughness: 0.9, metalness: 0.02 });
  detailCream.userData = { ...detailCream.userData, p32LowHide: true };
  const detailGreen = kit.mat({ color: 0x2f7a57, roughness: 0.7, metalness: 0.1 });
  detailGreen.userData = { ...detailGreen.userData, p32LowHide: true };

  // Tapis de passage vert bouteille à liserés dorés, de l'entrée aux tables.
  kit.box(2.6, 0.022, 7.4, greenFelt, 138, 0.04, -8.9, { cast: false });
  for (const sx of [-1.18, 1.18]) kit.box(0.06, 0.026, 7.4, detailGold, 138 + sx, 0.046, -8.9, { cast: false });

  // Grand tapis à motifs sous les deux tables : fond vert, cadre crème et losanges.
  kit.box(9.4, 0.02, 8.6, rugGreen, 138, 0.028, -16.8, { cast: false });
  for (const sz of [-21.0, -12.6]) kit.box(9.0, 0.012, 0.1, detailCream, 138, 0.044, sz, { cast: false });
  for (const sx of [133.6, 142.4]) kit.box(0.1, 0.012, 8.2, detailCream, sx, 0.044, -16.8, { cast: false });
  for (const [dx, dz] of [[0, 0], [-2.1, 0], [2.1, 0], [0, -2.1], [0, 2.1]] as const) {
    const d1 = kit.box(0.78, 0.008, 0.78, detailGreen, 138 + dx, 0.046, -16.8 + dz, { cast: false });
    d1.rotation.y = Math.PI / 4;
    const d2 = kit.box(0.34, 0.01, 0.34, detailCream, 138 + dx, 0.049, -16.8 + dz, { cast: false });
    d2.rotation.y = Math.PI / 4;
  }

  // Lambris de noyer et baguettes de laiton sur les murs est, ouest et du fond.
  for (let i = 0; i < 9; i++) {
    const pz = -5.6 - i * 2.15;
    for (const sx of [132.3, 143.7]) {
      kit.box(0.08, 2.7, 1.95, darkWood, sx, 1.55, pz, { cast: false });
      kit.box(0.11, 0.07, 1.95, detailGold, sx, 2.94, pz, { cast: false });
      kit.box(0.11, 0.05, 0.07, detailGold, sx + (sx < 138 ? 0.02 : -0.02), 1.2, pz - 0.86, { cast: false });
    }
  }
  for (let i = 0; i < 5; i++) {
    const px = 133.4 + i * 2.3;
    kit.box(2.05, 2.9, 0.08, darkWood, px, 1.65, -26.76, { cast: false });
    kit.box(0.07, 2.9, 0.11, detailGold, px - 1.05, 1.65, -26.74, { cast: false });
  }
  // Cadres muraux (motif cuir vert et laiton) de part et d'autre de la salle.
  for (const [fx, fz, rot] of [[132.36, -10.4, Math.PI / 2], [143.64, -10.4, Math.PI / 2], [134.8, -26.66, 0], [141.2, -26.66, 0]] as const) {
    const frame = kit.group(fx, 2.5, fz, rot);
    kit.box(1.3, 1.0, 0.06, gold, 0, 0, 0, { parent: frame, cast: false });
    kit.box(1.1, 0.8, 0.07, greenLeather, 0, 0, 0, { parent: frame, cast: false });
    kit.box(0.5, 0.5, 0.08, detailGreen, 0, 0, 0, { parent: frame, cast: false });
  }

  // Comptoir de noyer à plateau de laiton le long du mur du fond, avec étagère à bouteilles.
  const counter = kit.group(138, 0, -26.35, 0);
  kit.box(7.6, 1.02, 0.8, darkWood, 0, 0.51, 0, { parent: counter });
  kit.box(7.8, 0.09, 0.94, gold, 0, 1.1, 0, { parent: counter, cast: false });
  kit.box(7.6, 0.12, 0.86, greenLeather, 0, 0.06, 0, { parent: counter, cast: false });
  for (let i = 0; i < 11; i++) {
    kit.box(0.05, 0.8, 0.03, detailGold, -3.5 + i * 0.7, 0.56, 0.43, { parent: counter, cast: false });
  }
  kit.obstacleAt(138, -26.35, 3.95, 0.5);
  kit.box(7.2, 0.07, 0.32, darkWood, 138, 1.85, -26.62, { cast: false });
  kit.box(7.2, 0.07, 0.32, darkWood, 138, 2.5, -26.62, { cast: false });
  const bottleMats = [detailWarm, detailGreen, detailGold];
  for (let i = 0; i < 11; i++) {
    const bx = 134.8 + i * 0.64;
    const tall = 0.28 + (i % 3) * 0.06;
    kit.cylinder(0.05, 0.065, tall, bottleMats[i % 3]!, bx, 1.89 + tall / 2, -26.55, { seg: 8, cast: false });
    if (i % 2 === 0) kit.cylinder(0.045, 0.06, 0.24, bottleMats[(i + 1) % 3]!, bx, 2.54 + 0.12, -26.55, { seg: 8, cast: false });
  }

  // Colonnes de noyer à chapiteau de laiton encadrant l'entrée.
  for (const sx of [133.0, 143.0]) {
    kit.box(0.85, 0.3, 0.85, woodPanel, sx, 0.15, -7.6);
    kit.box(0.95, 0.08, 0.95, gold, sx, 0.34, -7.6, { cast: false });
    kit.cylinder(0.18, 0.22, 3.5, darkWood, sx, 2.14, -7.6, { seg: 14 });
    kit.box(0.72, 0.26, 0.72, woodPanel, sx, 4.0, -7.6);
    kit.box(0.82, 0.07, 0.82, gold, sx, 4.18, -7.6, { cast: false });
    kit.obstacleAt(sx, -7.6, 0.5, 0.5);
  }

  // Banquette de cuir vert bouteille contre le mur est.
  const sofa = kit.group(143.25, 0, -15.2, Math.PI / 2);
  kit.box(3.0, 0.42, 0.82, greenLeather, 0, 0.3, 0, { parent: sofa });
  kit.box(3.0, 0.64, 0.16, greenLeather, 0, 0.79, -0.34, { parent: sofa });
  for (const sx of [-1, 1]) kit.box(0.16, 0.52, 0.82, greenLeather, sx * 1.48, 0.52, 0, { parent: sofa });
  for (let i = 0; i < 4; i++) kit.box(0.04, 0.04, 0.7, detailGold, -1.05 + i * 0.7, 0.535, 0, { parent: sofa, cast: false });
  kit.obstacleAt(143.25, -15.2, 0.5, 1.62);

  // Lot 50 — lampes de laiton au-dessus de chaque table, relevées sous le plafond
  // (au-dessus de la caméra de table à 4,2 m) : leurs abat-jours masquaient le tapis
  // et les cartes en vue de dessus.
  for (const [px, pz] of [[135.4, -16.6], [140.6, -16.6]] as const) {
    kit.cylinder(0.012, 0.012, H - 5.1, dark, px, (H + 5.1) / 2, pz, { seg: 6, cast: false });
    kit.cylinder(0.1, 0.42, 0.32, greenLeather, px, 4.95, pz, { seg: 20, cast: false });
    kit.torus(0.42, 0.032, gold, px, 4.79, pz, { rotX: Math.PI / 2, seg: 24, cast: false });
    kit.sphere(0.09, detailWarm, px, 4.73, pz, { seg: 12, cast: false });
  }

  // Lustre central en laiton (anneau, second anneau et sphère chaude), lui aussi relevé
  // au-dessus de la caméra de table (4,2 m).
  kit.cylinder(0.025, 0.025, 0.95, gold, 138, 6.025, -16.6, { seg: 6, cast: false });
  kit.torus(0.78, 0.04, gold, 138, 5.5, -16.6, { rotX: Math.PI / 2, seg: 28, cast: false });
  kit.torus(0.46, 0.03, detailGold, 138, 5.3, -16.6, { rotX: Math.PI / 2, seg: 24, cast: false });
  kit.sphere(0.17, detailWarm, 138, 5.2, -16.6, { seg: 14, cast: false });

  // Appliques murales chaudes (laiton et verre) sur les murs latéraux, hors tables.
  for (const sz of [-6.0, -12.2, -20.6, -24.4] as const) {
    for (const sx of [132.38, 143.62] as const) {
      kit.box(0.06, 0.36, 0.16, detailGold, sx, 2.35, sz, { cast: false });
      kit.sphere(0.11, detailWarm, sx + (sx < 138 ? 0.08 : -0.08), 2.58, sz, { seg: 10, cast: false });
    }
  }
}
