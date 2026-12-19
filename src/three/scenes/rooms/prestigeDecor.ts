import type { SceneKit } from './kit';

/**
 * Phase 22 — Salle Prestige minimaliste : marbre noir, or et velours pourpre.
 * Les GLB d'ornements (colonnes, lustres, écus, banquettes) sont remplacés par
 * quelques volumes simples et grands : moins de triangles, lecture plus nette.
 */
const PRESTIGE = {
  ebony: 0x15121a,
  blackMarble: 0x101016,
  gold: 0xe6c15c,
  crimson: 0x5a1220,
  velvet: 0x3a1024,
};

function prestigeMats(kit: SceneKit) {
  return {
    ebony: kit.mat({ color: PRESTIGE.ebony, roughness: 0.5, metalness: 0.12, envMapIntensity: 0.6 }),
    marble: kit.mat({ color: PRESTIGE.blackMarble, roughness: 0.3, metalness: 0.25, envMapIntensity: 0.8 }),
    gold: kit.mat({ color: PRESTIGE.gold, roughness: 0.28, metalness: 1, envMapIntensity: 1.2 }),
    velvet: kit.mat({ color: PRESTIGE.velvet, roughness: 0.94, metalness: 0 }),
    crimson: kit.mat({ color: PRESTIGE.crimson, roughness: 0.9, metalness: 0 }),
  };
}

interface PrestigeBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Colonne simple : socle, fût de marbre et chapiteau doré (3 volumes). */
function prestigeColumn(kit: SceneKit, m: ReturnType<typeof prestigeMats>, x: number, z: number): void {
  kit.box(0.92, 0.32, 0.92, m.marble, x, 0.16, z);
  kit.cylinder(0.3, 0.36, 4.0, m.marble, x, 2.32, z, { seg: 18 });
  kit.box(0.84, 0.16, 0.84, m.gold, x, 4.4, z);
  kit.obstacleAt(x, z, 0.52, 0.52);
}

/** Lustre simple : tige, grand anneau doré, sphère chaude. */
function prestigeChandelier(kit: SceneKit, m: ReturnType<typeof prestigeMats>, x: number, z: number, ceiling: number): void {
  const warm = kit.mat({ color: 0xffe9c4, emissive: 0xffc98a, emissiveIntensity: 0.8, roughness: 0.4, metalness: 0 });
  kit.cylinder(0.03, 0.03, 1.4, m.gold, x, ceiling - 0.7, z, { seg: 8, cast: false });
  kit.torus(1.25, 0.05, m.gold, x, ceiling - 1.55, z, { rotX: Math.PI / 2, seg: 36, cast: false });
  kit.torus(0.72, 0.035, m.gold, x, ceiling - 2.05, z, { rotX: Math.PI / 2, seg: 28, cast: false });
  kit.sphere(0.24, warm, x, ceiling - 1.75, z, { seg: 18, cast: false });
  kit.cylinder(0.02, 0.02, 2.5, m.gold, x, ceiling - 1.55, z, { seg: 6, cast: false }).rotation.z = Math.PI / 2;
}

/** Banquette sobre en velours pourpre (volumes simples). */
function prestigeLounge(kit: SceneKit, m: ReturnType<typeof prestigeMats>, x: number, z: number): void {
  kit.box(2.6, 0.36, 0.92, m.crimson, x, 0.3, z);
  kit.box(2.6, 0.72, 0.2, m.velvet, x, 0.82, z - 0.38);
  for (const sx of [-1, 1]) kit.box(0.18, 0.5, 0.92, m.ebony, x + sx * 1.3, 0.52, z);
  kit.obstacleAt(x, z, 1.4, 0.62);
}

/** Décor fixe de la Salle Prestige (tapis, colonnes, lustre, salons, enseigne, lumières). */
export function buildPrestigeDecor(
  kit: SceneKit,
  room: { bounds: PrestigeBounds; door: { x: number; side: 'north' | 'south' } },
): void {
  const m = prestigeMats(kit);
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const ceiling = 6.5;

  // Un seul grand tapis pourpre, deux liserés d'or.
  const w = 4.2;
  kit.box(w, 0.024, 16.0, m.crimson, cx, 0.016, b.minZ + 10.6, { cast: false });
  for (const sx of [-1, 1]) {
    kit.box(0.08, 0.03, 15.9, m.gold, cx + sx * (w / 2 - 0.22), 0.02, b.minZ + 10.6, { cast: false });
  }

  // Quatre colonnes seulement, aux angles de la zone des tables.
  const columns: Array<[number, number]> = [
    [b.minX + 2.0, b.minZ + 4.2],
    [b.maxX - 2.0, b.minZ + 4.2],
    [b.minX + 2.0, b.maxZ - 3.2],
    [b.maxX - 2.0, b.maxZ - 3.2],
  ];
  for (const [px, pz] of columns) prestigeColumn(kit, m, px, pz);

  // Un seul grand lustre au centre, au-dessus de la table de roulette.
  prestigeChandelier(kit, m, 48, 13.5, ceiling);

  // Deux banquettes de velours contre le mur du fond.
  prestigeLounge(kit, m, b.minX + 4.2, b.maxZ - 1.2);
  prestigeLounge(kit, m, b.maxX - 4.2, b.maxZ - 1.2);

  // Enseigne unique, même style que les autres salles.
  kit.sign(['SALLE PRESTIGE'], 'MARBRE NOIR · VELOURS POURPRE · TABLES À HAUTES LIMITES', 8.0, 1.9, [cx, 4.7, b.maxZ - 0.34], Math.PI, {
    color: '#f1d48a',
    subColor: '#e6c15c',
    emissive: 0.78,
    frame: false,
    background: '#07060c',
  });

  // Lumière clé conique or chaud + appoint pourpre (2 lumières = budget).
  kit.spotLight(0xffe0b0, 56, 30, cx, 6.0, 12.5, cx, 14.5, { angle: 0.64, penumbra: 0.9 });
  kit.pointLight(0xffc27a, 4.6, 22, cx, 3.6, 18, { decay: 1.9 });
}
