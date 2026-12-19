import { instantiateModel } from '../../assets/ModelLibrary';
import type { SceneKit } from './kit';

/**
 * Phase 20 — Décor 3D de la Salle Prestige.
 * S'appuie sur les GLB p20 (tools/blender/p20.py) quand ils sont présents
 * (public/models/prestige_*.glb) et sur un repli procédural sinon.
 * Ambiance : marbre noir, ébène, or, velours pourpre, cristal et lumière chaude.
 * Les parties statiques sont fusionnées par matériau pour rester sous 70 draw calls.
 */

const PRESTIGE = {
  ebony: 0x1a1118,
  blackMarble: 0x111116,
  gold: 0xe6c15c,
  crimson: 0x5a1220,
  velvet: 0x3a1024,
  glow: '#ffd98a',
  crystal: 0xe8f0ff,
};

function prestigeMats(kit: SceneKit) {
  return {
    ebony: kit.mat({ color: PRESTIGE.ebony, roughness: 0.42, metalness: 0.18, envMapIntensity: 0.9 }),
    marble: kit.mat({ color: PRESTIGE.blackMarble, roughness: 0.2, metalness: 0.35, envMapIntensity: 1.2 }),
    gold: kit.mat({ color: PRESTIGE.gold, roughness: 0.22, metalness: 1, envMapIntensity: 1.35 }),
    velvet: kit.mat({ color: PRESTIGE.velvet, roughness: 0.9, metalness: 0 }),
    crimson: kit.mat({ color: PRESTIGE.crimson, roughness: 0.86, metalness: 0 }),
    glow: kit.glow(PRESTIGE.glow, 2.2),
    crystal: kit.mat({ color: PRESTIGE.crystal, roughness: 0.08, metalness: 0.1, envMapIntensity: 1.5 }),
  };
}

interface PrestigeBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Tapis de velours pourpre à liserés dorés (GLB prestige_carpet + repli). */
function addPrestigeCarpet(kit: SceneKit, m: ReturnType<typeof prestigeMats>, cx: number, z: number, length: number): void {
  const glb = instantiateModel('prestige_carpet');
  if (glb) {
    glb.position.set(cx, 0, z);
    glb.scale.set(1, length / 14.6, 1);
    kit.add(glb);
    return;
  }
  const w = 3.6;
  kit.box(w, 0.024, length, m.crimson, cx, 0.014, z, { cast: false });
  for (const sx of [-1, 1]) {
    kit.box(0.1, 0.03, length - 0.1, m.gold, cx + sx * (w / 2 - 0.18), 0.02, z, { cast: false });
    kit.box(0.025, 0.032, length - 0.6, kit.mats.goldBright, cx + sx * (w / 2 - 0.36), 0.022, z, { cast: false });
  }
  for (const sy of [-1, 1]) {
    kit.box(w - 0.1, 0.03, 0.1, m.gold, cx, 0.02, z + sy * (length / 2 - 0.18), { cast: false });
  }
  for (let k = 0; k < 5; k++) {
    const zz = z - length / 2 + 1.9 + k * ((length - 3.8) / 4);
    kit.torus(0.3, 0.014, m.gold, cx, 0.03, zz, { rotX: Math.PI / 2, seg: 20, cast: false });
  }
}

/** Colonne de marbre noir et or (GLB prestige_column + repli). */
function addPrestigeColumn(kit: SceneKit, m: ReturnType<typeof prestigeMats>, x: number, z: number): void {
  const glb = instantiateModel('prestige_column');
  if (glb) {
    glb.position.set(x, 0, z);
    kit.add(glb);
    kit.obstacleAt(x, z, 0.5, 0.5);
    return;
  }
  kit.box(0.86, 0.36, 0.86, m.marble, x, 0.18, z);
  kit.box(0.92, 0.08, 0.92, m.gold, x, 0.4, z);
  kit.cylinder(0.3, 0.36, 4.0, m.marble, x, 2.42, z, { seg: 18 });
  for (const y of [0.62, 2.3, 4.15]) kit.torus(0.34, 0.03, m.gold, x, y, z, { rotX: Math.PI / 2, seg: 18 });
  kit.box(0.98, 0.26, 0.98, m.ebony, x, 4.6, z);
  kit.box(1.06, 0.07, 1.06, m.gold, x, 4.76, z);
  kit.sphere(0.16, kit.mats.goldBright, x, 4.95, z, { seg: 12 });
  kit.obstacleAt(x, z, 0.5, 0.5);
}

/** Lustre à trois couronnes de cristal (GLB prestige_chandelier + repli). */
function addPrestigeChandelier(kit: SceneKit, m: ReturnType<typeof prestigeMats>, x: number, z: number, ceiling: number): void {
  const glb = instantiateModel('prestige_chandelier');
  if (glb) {
    glb.position.set(x, ceiling - 2.5, z);
    kit.add(glb);
    return;
  }
  kit.cylinder(0.045, 0.045, 2.4, m.gold, x, ceiling - 1.3, z, { seg: 10, cast: false });
  kit.cylinder(0.46, 0.32, 0.16, m.gold, x, ceiling - 0.1, z, { seg: 18, cast: false });
  const tiers: Array<[number, number]> = [
    [1.3, 0.0],
    [0.92, -0.56],
    [0.56, -1.08],
  ];
  for (const [radius, dz] of tiers) {
    const y = ceiling - 2.5 + dz;
    kit.torus(radius, 0.042, m.gold, x, y, z, { rotX: Math.PI / 2, seg: 28, cast: false });
    const candles = Math.max(8, Math.round(radius * 10));
    for (let b = 0; b < candles; b++) {
      const a = (b / candles) * Math.PI * 2;
      const cx = x + Math.cos(a) * radius;
      const cz = z + Math.sin(a) * radius;
      kit.cylinder(0.032, 0.038, 0.18, m.crystal, cx, y + 0.14, cz, { seg: 8, cast: false });
      kit.sphere(0.058, m.glow, cx, y + 0.28, cz, { seg: 8, cast: false });
      kit.sphere(0.045, m.crystal, cx, y - 0.15, cz, { seg: 6, cast: false });
    }
  }
  kit.sphere(0.1, m.crystal, x, ceiling - 2.5 - 0.76, z, { seg: 10, cast: false });
}

/** Banquette de velours pourpre (GLB prestige_lounge + repli). */
function addPrestigeLounge(kit: SceneKit, m: ReturnType<typeof prestigeMats>, x: number, z: number, rotY: number): void {
  const g = kit.group(x, 0, z, rotY);
  const glb = instantiateModel('prestige_lounge');
  if (glb) {
    g.add(glb);
    kit.obstacleAt(x, z, Math.abs(Math.cos(rotY)) * 1.25 + Math.abs(Math.sin(rotY)) * 0.55, Math.abs(Math.cos(rotY)) * 0.55 + Math.abs(Math.sin(rotY)) * 1.25);
    return;
  }
  kit.box(2.3, 0.28, 0.86, m.ebony, 0, 0.28, 0, { parent: g });
  kit.box(2.36, 0.06, 0.9, m.gold, 0, 0.44, 0, { parent: g });
  for (const i of [-1, 0, 1]) kit.box(0.7, 0.18, 0.7, m.crimson, i * 0.72, 0.57, 0.02, { parent: g });
  kit.box(2.22, 0.85, 0.22, m.velvet, 0, 0.92, -0.4, { parent: g });
  kit.box(2.32, 0.94, 0.08, m.ebony, 0, 0.92, -0.5, { parent: g });
  kit.box(2.38, 0.06, 0.05, m.gold, 0, 1.4, -0.54, { parent: g });
  for (const sx of [-1, 1]) {
    kit.box(1.0, 0.2, 0.2, m.ebony, sx * 0.74, 0.72, 0.36, { parent: g });
    kit.cylinder(0.06, 0.08, 0.16, m.gold, sx * 1.0, 0.08, 0.34, { parent: g, seg: 10 });
  }
  kit.obstacleAt(x, z, Math.abs(Math.cos(rotY)) * 1.25 + Math.abs(Math.sin(rotY)) * 0.55, Math.abs(Math.cos(rotY)) * 0.55 + Math.abs(Math.sin(rotY)) * 1.25);
}

/** Écu mural Prestige doré et pourpre. */
function addPrestigeOrnament(kit: SceneKit, m: ReturnType<typeof prestigeMats>, x: number, y: number, z: number, rotY: number): void {
  const glb = instantiateModel('prestige_wall_ornament');
  if (glb) {
    glb.position.set(x, y, z);
    glb.rotation.y = rotY;
    kit.add(glb);
    return;
  }
  const g = kit.group(x, y, z, rotY);
  kit.box(1.15, 1.3, 0.12, m.velvet, 0, 0, 0, { parent: g, cast: false });
  kit.torus(0.68, 0.055, m.gold, 0, 0.05, 0.09, { parent: g, seg: 24, cast: false });
  kit.torus(0.52, 0.022, kit.mats.goldBright, 0, 0.05, 0.1, { parent: g, seg: 24, cast: false });
  kit.torus(0.36, 0.05, m.gold, 0, 0.86, 0.09, { parent: g, seg: 20, cast: false });
  for (const sx of [-1, 1]) kit.sphere(0.09, m.glow, sx * 0.78, 0.28, 0.1, { parent: g, seg: 10, cast: false });
}

/** Décor fixe de la Salle Prestige (tapis, colonnes, lustres, salon, écus, enseignes, lumières). */
export function buildPrestigeDecor(kit: SceneKit, room: { bounds: PrestigeBounds; door: { x: number; side: 'north' | 'south' } }): void {
  const m = prestigeMats(kit);
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const ceiling = 6.5;

  // Tapis central de l'entrée jusqu'à la table de roulette.
  addPrestigeCarpet(kit, m, cx, b.minZ + 10.2, 15.2);

  // Bandeau de marbre noir et filets dorés au sol, le long des murs.
  kit.box(0.5, 0.02, b.maxZ - b.minZ - 1.2, m.marble, b.minX + 0.55, 0.03, cz, { cast: false });
  kit.box(0.5, 0.02, b.maxZ - b.minZ - 1.2, m.marble, b.maxX - 0.55, 0.03, cz, { cast: false });
  for (const sx of [-1, 1]) {
    kit.box(0.05, 0.026, b.maxZ - b.minZ - 1.2, m.gold, cx + sx * 13.2, 0.036, cz, { cast: false });
  }

  // Colonnes de marbre noir dans les angles et le long des murs latéraux.
  const columns: Array<[number, number]> = [
    [b.minX + 1.5, b.minZ + 3.4],
    [b.maxX - 1.5, b.minZ + 3.4],
    [b.minX + 1.5, b.maxZ - 2.2],
    [b.maxX - 1.5, b.maxZ - 2.2],
    [b.minX + 1.5, 18.6],
    [b.maxX - 1.5, 18.6],
  ];
  for (const [px, pz] of columns) addPrestigeColumn(kit, m, px, pz);

  // Trois lustres de cristal au-dessus des tables.
  addPrestigeChandelier(kit, m, 43.8, 12.5, ceiling);
  addPrestigeChandelier(kit, m, 52.3, 12.5, ceiling);
  addPrestigeChandelier(kit, m, 48, 17, ceiling);

  // Deux banquettes de velours contre le mur du fond.
  addPrestigeLounge(kit, m, b.minX + 3.3, b.maxZ - 1.0, Math.PI);
  addPrestigeLounge(kit, m, b.maxX - 3.3, b.maxZ - 1.0, Math.PI);

  // Écus muraux : mur du fond de part et d'autre de l'enseigne, murs latéraux.
  addPrestigeOrnament(kit, m, cx - 5.2, 3.4, b.maxZ - 0.28, Math.PI);
  addPrestigeOrnament(kit, m, cx + 5.2, 3.4, b.maxZ - 0.28, Math.PI);
  addPrestigeOrnament(kit, m, b.minX + 0.28, 3.4, 14.2, Math.PI / 2);
  addPrestigeOrnament(kit, m, b.maxX - 0.28, 3.4, 14.2, -Math.PI / 2);

  // Enseigne principale (mur du fond) et écrans latéraux.
  kit.sign(['SALLE PRESTIGE'], 'MARBRE NOIR · VELOURS POURPRE · TABLES À HAUTES LIMITES', 8.4, 1.9, [cx, 5.25, b.maxZ - 0.26], Math.PI, {
    color: '#f1d48a',
    subColor: '#e6c15c',
    emissive: 1.15,
    background: '#0b0a12',
  });
  kit.board(
    'TABLES PRESTIGE',
    ['Blackjack privé · 50 à 2 500 RC', 'Roulette du Prestige · 25 à 5 000 RC', 'Poker privé · 25 à 500 000 RC'],
    3.6,
    1.85,
    [b.minX + 0.28, 4.0, 17.4],
    Math.PI / 2,
    { accent: '#e6c15c', background: '#120d16' },
  );
  kit.board(
    'ACCÈS PRESTIGE',
    ['Niveau 5 ou 2 chapitres de carrière', 'Croupier privé · service de salon', 'Budget de session appliqué'],
    3.6,
    1.85,
    [b.maxX - 0.28, 4.0, 17.4],
    -Math.PI / 2,
    { accent: '#e6c15c', background: '#120d16' },
  );

  // Rideaux de velours pourpre de part et d'autre de la porte d'entrée (mur nord).
  for (const sx of [-1, 1]) {
    kit.box(1.1, 4.6, 0.16, m.velvet, room.door.x + sx * 3.0, 2.7, b.minZ + 0.45, { cast: false });
    kit.box(1.2, 0.14, 0.22, m.gold, room.door.x + sx * 3.0, 5.04, b.minZ + 0.45, { cast: false });
  }

  // Lumières : or chaud au centre, pourpre en appoint vers le fond (2 lumières = budget).
  kit.pointLight(0xffd9a0, 8.0, 32, cx, 5.0, 11.0);
  kit.pointLight(0xffc27a, 5.4, 26, cx, 4.8, 18.5);
}
