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

/** Décor fixe de la Salle Prestige : tapis, enseigne, lumières. Les colonnes, lustres,
 *  banquettes, fauteuils, tentures et cadres viennent de dressP33Room (GLB p33). */
export function buildPrestigeDecor(
  kit: SceneKit,
  room: { bounds: PrestigeBounds; door: { x: number; side: 'north' | 'south' | 'east' | 'west' } },
): void {
  const m = prestigeMats(kit);
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;

  // Grand tapis pourpre, deux liserés d'or (le médaillon est ajouté en Phase 33).
  const w = 4.2;
  kit.box(w, 0.024, 16.0, m.crimson, cx, 0.018, b.minZ + 10.6, { cast: false });
  for (const sx of [-1, 1]) {
    kit.box(0.08, 0.03, 15.9, m.gold, cx + sx * (w / 2 - 0.22), 0.02, b.minZ + 10.6, { cast: false });
  }

  // Collisions de base de la salle (colonnes et banquettes, désormais habillées par
  // les GLB p33) : conservées ici pour les outils et tests qui montent ce décor seul.
  for (const [px, pz] of [[b.minX + 1.9, b.minZ + 3.4], [b.maxX - 1.9, b.minZ + 3.4], [b.minX + 1.9, b.maxZ - 2.8], [b.maxX - 1.9, b.maxZ - 2.8]] as const) {
    kit.obstacleAt(px, pz, 0.6, 0.6);
  }
  for (const px of [cx - 4.1, cx + 4.1]) kit.obstacleAt(px, b.maxZ - 1.1, 1.34, 0.55);

  // Enseigne unique, même style que les autres salles.
  kit.sign(['SALLE PRESTIGE'], 'MARBRE NOIR · VELOURS POURPRE · TABLES À HAUTES LIMITES', 8.0, 1.9, [cx, 4.7, b.maxZ - 0.34], Math.PI, {
    color: '#f1d48a',
    subColor: '#e6c15c',
    emissive: 0.78,
    frame: false,
    background: '#07060c',
  });

  // Lumière clé conique or chaud + appoint pourpre (2 lumières = budget).
  kit.spotLight(0xffe0b0, 38, 30, cx, 6.0, 12.5, cx, 14.5, { angle: 0.64, penumbra: 0.9 });
  kit.pointLight(0xffc27a, 3.0, 22, cx, 3.6, 18, { decay: 1.9 });
}
