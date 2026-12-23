import type { RoomDef } from '../../../data/rooms';
import type { SceneKit } from './kit';

/**
 * Phase 48 — Le Stud : écrin Art déco « nuit bleue et or ».
 * Comptoir à cannelures dorées, étagère à bouteilles, colonnes cannelées,
 * éventail mural, banquette de velours et suspensions au-dessus des tables.
 * Les petits ornements (bouteilles, baguettes, ampoules) sont marqués
 * `p32LowHide` pour rester sous 60 appels de rendu en qualité faible.
 */
export function buildStudDecor(kit: SceneKit, _room: RoomDef): void {
  const gold = kit.mats.gold;
  const dark = kit.mat({ color: 0x0e162b, roughness: 0.5, metalness: 0.35 });
  const navyLacquer = kit.mat({ color: 0x13213f, roughness: 0.35, metalness: 0.45, emissive: 0x0a1530, emissiveIntensity: 0.3 });
  const navyVelvet = kit.mat({ color: 0x1b2c55, roughness: 0.94, metalness: 0.02 });
  const navyFelt = kit.mat({ color: 0x0a1736, roughness: 0.96, metalness: 0.02 });
  const warm = kit.glow('#ffe2a0', 1.2);

  // Détails masqués en qualité faible (p32LowHide : voir p32Decor / HallScene).
  const detailGold = kit.track(gold.clone());
  detailGold.userData = { ...detailGold.userData, p32LowHide: true };
  const detailWarm = kit.glow('#ffd98a', 1.1);
  detailWarm.userData = { ...detailWarm.userData, p32LowHide: true };
  const detailBlue = kit.mat({ color: 0x4a6eff, roughness: 0.35, metalness: 0.3 });
  detailBlue.userData = { ...detailBlue.userData, p32LowHide: true };

  // Tapis de passage bleu nuit à liserés dorés, de l'entrée aux tables.
  kit.box(2.6, 0.022, 11.0, navyFelt, 126, 0.04, 10.2, { cast: false });
  for (const sx of [-1.18, 1.18]) kit.box(0.06, 0.026, 11.0, detailGold, 126 + sx, 0.046, 10.2, { cast: false });

  // Mur du fond : panneaux laqués bleu nuit à baguettes dorées et éventail Art déco.
  for (let i = 0; i < 5; i++) {
    const px = 121.9 + i * 2.05;
    kit.box(1.55, 3.4, 0.08, navyLacquer, px, 2.2, 21.72, { cast: false });
    kit.box(0.07, 3.4, 0.1, detailGold, px - 0.86, 2.2, 21.7, { cast: false });
  }
  const fan = kit.group(126, 4.3, 21.62, 0);
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.22;
    const ray = kit.box(0.09, 1.2, 0.06, detailGold, 0, 0, 0, { parent: fan, cast: false });
    ray.position.set(Math.sin(a) * 0.62, Math.cos(a) * 0.62, 0);
    ray.rotation.z = -a;
  }
  const hub = kit.cylinder(0.16, 0.16, 0.1, gold, 0, 0, 0.02, { seg: 16, parent: fan });
  hub.rotation.x = Math.PI / 2;

  // Comptoir (back bar) le long du mur du fond : cannelures dorées et plateau de laiton.
  const counter = kit.group(126, 0, 20.55, 0);
  kit.box(6.4, 1.02, 0.8, navyLacquer, 0, 0.51, 0, { parent: counter });
  kit.box(6.6, 0.09, 0.94, gold, 0, 1.1, 0, { parent: counter, cast: false });
  kit.box(6.4, 0.12, 0.86, dark, 0, 0.06, 0, { parent: counter, cast: false });
  for (let i = 0; i < 9; i++) {
    kit.box(0.05, 0.78, 0.03, detailGold, -2.8 + i * 0.7, 0.55, -0.42, { parent: counter, cast: false });
  }
  kit.obstacleAt(126, 20.55, 3.3, 0.55);

  // Étagère à bouteilles derrière le comptoir : deux tablettes et des bouteilles colorées.
  kit.box(6.2, 0.07, 0.32, dark, 126, 1.75, 21.55, { cast: false });
  kit.box(6.2, 0.07, 0.32, dark, 126, 2.35, 21.55, { cast: false });
  kit.box(6.2, 0.06, 0.05, detailGold, 126, 1.78, 21.38, { cast: false });
  const bottleMats = [detailWarm, detailBlue, detailGold];
  for (let i = 0; i < 12; i++) {
    const bx = 123.1 + i * 0.52;
    const tall = 0.26 + (i % 3) * 0.06;
    kit.cylinder(0.05, 0.065, tall, bottleMats[i % 3]!, bx, 1.79 + tall / 2, 21.5, { seg: 8, cast: false });
    if (i % 2 === 0) kit.cylinder(0.045, 0.06, 0.22 + (i % 4) * 0.03, bottleMats[(i + 1) % 3]!, bx, 2.39 + 0.11, 21.5, { seg: 8, cast: false });
  }

  // Trois tabourets de bar devant le comptoir.
  for (const sx of [124.0, 126.0, 128.0]) {
    kit.cylinder(0.05, 0.06, 0.72, gold, sx, 0.36, 19.72, { seg: 10 });
    kit.cylinder(0.26, 0.3, 0.14, navyVelvet, sx, 0.8, 19.72, { seg: 14 });
    kit.obstacleAt(sx, 19.72, 0.32, 0.32);
  }

  // Deux colonnes cannelées dorées encadrant le passage vers les tables.
  for (const sx of [122.6, 129.4]) {
    kit.box(0.95, 0.34, 0.95, navyLacquer, sx, 0.17, 8.4);
    kit.box(1.05, 0.08, 1.05, gold, sx, 0.4, 8.4, { cast: false });
    kit.cylinder(0.2, 0.24, 3.6, dark, sx, 2.24, 8.4, { seg: 14 });
    for (let k = 0; k < 5; k++) kit.cylinder(0.215, 0.215, 0.035, detailGold, sx, 0.85 + k * 0.7, 8.4, { seg: 14, cast: false });
    kit.box(0.8, 0.3, 0.8, navyLacquer, sx, 4.2, 8.4);
    kit.box(0.9, 0.07, 0.9, gold, sx, 4.4, 8.4, { cast: false });
    kit.obstacleAt(sx, 8.4, 0.55, 0.55);
  }

  // Suspensions coniques au-dessus des deux tables (abat-jour bleu nuit, liseré doré, ampoule chaude).
  for (const [px, pz] of [[123.4, 13.4], [128.6, 13.4]] as const) {
    kit.cylinder(0.012, 0.012, 1.5, dark, px, 5.75, pz, { seg: 6, cast: false });
    kit.cylinder(0.12, 0.44, 0.34, navyLacquer, px, 4.95, pz, { seg: 20, cast: false });
    kit.torus(0.44, 0.03, detailGold, px, 4.78, pz, { rotX: Math.PI / 2, seg: 24, cast: false });
    kit.sphere(0.1, detailWarm, px, 4.74, pz, { seg: 12, cast: false });
  }

  // Lustre Art déco central (anneaux dorés et sphère chaude) entre les tables et le comptoir.
  kit.cylinder(0.025, 0.025, 1.1, gold, 126, 5.95, 16.8, { seg: 6, cast: false });
  kit.torus(0.9, 0.04, gold, 126, 5.35, 16.8, { rotX: Math.PI / 2, seg: 28, cast: false });
  kit.torus(0.55, 0.03, detailGold, 126, 5.12, 16.8, { rotX: Math.PI / 2, seg: 24, cast: false });
  kit.sphere(0.18, warm, 126, 5.02, 16.8, { seg: 14, cast: false });

  // Banquette de velours bleu le long du mur ouest.
  const sofa = kit.group(120.95, 0, 17.0, Math.PI / 2);
  kit.box(2.6, 0.42, 0.85, navyVelvet, 0, 0.3, 0, { parent: sofa });
  kit.box(2.6, 0.62, 0.16, navyVelvet, 0, 0.78, -0.36, { parent: sofa });
  for (const sx of [-1, 1]) kit.box(0.15, 0.5, 0.85, navyVelvet, sx * 1.28, 0.52, 0, { parent: sofa });
  kit.box(2.7, 0.04, 0.5, gold, 0, 0.53, 0.24, { parent: sofa, cast: false });
  kit.obstacleAt(120.95, 17.0, 0.52, 1.4);
}
