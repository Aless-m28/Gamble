import { readFileSync, writeFileSync } from 'node:fs';
const root = process.argv[2] || '.';
const p = `${root}/src/three/scenes/rooms/p12Decor.ts`;
let s = readFileSync(p, 'utf8');
const rep = (old, neu) => {
  if (!s.includes(old)) throw new Error('Motif introuvable dans p12Decor: ' + old.slice(0, 60));
  s = s.replace(old, () => neu);
};
rep(`import { instantiateModel } from '../../assets/ModelLibrary';
import type { P12GameId } from '../../../games/p12/games';
import type { SceneKit } from './kit';
`, `import { instantiateModel } from '../../assets/ModelLibrary';
import type { P12GameId } from '../../../games/p12/games';
import { astralCosmetics3D } from '../../../games/p12/astralCosmetics';
import { tablesInRoom } from '../../../data/tables';
import { useProfile } from '../../../progression/profileStore';
import type { SceneKit } from './kit';
`);
rep(`/** Décor fixe et animations du Salon Astral. */`, `/**
 * Phase 14 — Cosmétiques de la Saison 2 « Croisière Astrale » dans les salles 3D :
 *  - tapis Nébuleuse : halo constellé posé sur les tables de la salle ;
 *  - émote Comète : comète lumineuse en orbite au-dessus de la salle ;
 *  - effet Tempête du Kraken : nuage d'orage, éclairs et pluie tropicale.
 * Les maillages sont construits une seule fois (masqués) et affichés à chaque
 * image selon l'équipement du profil : aucun coût de rendu quand rien n'est équipé.
 */
function addSeasonCosmetics(kit: SceneKit, roomId: P12RoomStyle, b: { minX: number; maxX: number; minZ: number; maxZ: number }): void {
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;

  // --- Tapis Nébuleuse : un maillage fusionné par table (3 tables par salle).
  const nebulaMat = kit.mat({ color: 0x241a5e, emissive: 0x5a3cff, emissiveIntensity: 0.85, roughness: 0.82, metalness: 0.05 });
  const nebula = new THREE.Group();
  nebula.userData.dynamic = true;
  nebula.visible = false;
  kit.add(nebula);
  const tableY = roomId === 'astral' ? 1.13 : 0.965;
  const tableHalf = roomId === 'astral' ? 0.86 : 0.68;
  for (const table of tablesInRoom(roomId)) {
    const [x, z] = table.position;
    const parts: THREE.BufferGeometry[] = [];
    const slab = new THREE.BoxGeometry(tableHalf * 2, 0.03, tableHalf * 2);
    slab.translate(x, tableY, z);
    parts.push(slab);
    for (let i = 0; i < 7; i += 1) {
      const star = new THREE.BoxGeometry(0.06, 0.035, 0.06);
      star.translate(x + Math.cos(i * 1.9 + x * 0.7) * tableHalf * 0.62, tableY + 0.022, z + Math.sin(i * 2.3 + z * 0.7) * tableHalf * 0.62);
      parts.push(star);
    }
    const geo = merged(parts);
    for (const p of parts) p.dispose();
    const mesh = new THREE.Mesh(kit.geo(geo), nebulaMat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    nebula.add(mesh);
  }

  // --- Émote Comète : tête lumineuse et traînée (1 maillage dynamique).
  const cometMat = kit.glow('#ffe9a8', 2.4);
  const cometParts: THREE.BufferGeometry[] = [];
  cometParts.push(new THREE.SphereGeometry(0.16, 12, 8));
  for (let i = 0; i < 5; i += 1) {
    const seg = new THREE.BoxGeometry(0.22 - i * 0.03, 0.06 - i * 0.008, 0.06 - i * 0.008);
    seg.translate(-0.22 - i * 0.17, 0.03 * i, 0);
    cometParts.push(seg);
  }
  const cometGeo = merged(cometParts);
  for (const p of cometParts) p.dispose();
  const comet = new THREE.Mesh(kit.geo(cometGeo), cometMat);
  comet.userData.dynamic = true;
  comet.visible = false;
  comet.castShadow = false;
  kit.add(comet);

  // --- Effet Tempête du Kraken : nuage d'orage + éclairs + pluie (3 maillages).
  const stormMat = kit.mat({ color: 0x263248, emissive: 0x1b2a44, emissiveIntensity: 0.5, roughness: 0.9, metalness: 0 });
  const storm = new THREE.Group();
  storm.userData.dynamic = true;
  storm.visible = false;
  kit.add(storm);
  const cloudParts: THREE.BufferGeometry[] = [];
  const cloudY = 4.85;
  for (let i = 0; i < 6; i += 1) {
    const puff = new THREE.SphereGeometry(0.55 - (i % 2) * 0.12, 10, 7);
    puff.scale(1.5, 0.62, 1.05);
    puff.translate(cx - 1.35 + i * 0.54, cloudY + (i % 2) * 0.12, cz + Math.sin(i * 1.7) * 0.42);
    cloudParts.push(puff);
  }
  const cloudGeo = merged(cloudParts);
  for (const p of cloudParts) p.dispose();
  const cloud = new THREE.Mesh(kit.geo(cloudGeo), stormMat);
  cloud.castShadow = false;
  cloud.receiveShadow = false;
  storm.add(cloud);
  const boltParts: THREE.BufferGeometry[] = [];
  for (const [bx, bz] of [[cx - 0.7, cz - 0.25], [cx + 0.55, cz + 0.3], [cx + 0.1, cz - 0.5]] as Array<[number, number]>) {
    for (let i = 0; i < 5; i += 1) {
      const seg = new THREE.BoxGeometry(0.07, 0.26, 0.07);
      seg.rotateZ(i % 2 === 0 ? 0.35 : -0.35);
      seg.translate(bx + (i % 2 === 0 ? 0.05 : -0.05), 4.35 - i * 0.24, bz);
      boltParts.push(seg);
    }
  }
  const boltGeo = merged(boltParts);
  for (const p of boltParts) p.dispose();
  const bolts = new THREE.Mesh(kit.geo(boltGeo), kit.glow('#bfe6ff', 2.8));
  bolts.castShadow = false;
  bolts.receiveShadow = false;
  storm.add(bolts);
  const rainParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 36; i += 1) {
    const drop = new THREE.BoxGeometry(0.022, 0.42, 0.022);
    drop.translate(cx - 2.4 + ((i * 37) % 48) / 10, 4.0 - (i % 6) * 0.42, cz - 1.6 + ((i * 53) % 32) / 10);
    rainParts.push(drop);
  }
  const rainGeo = merged(rainParts);
  for (const p of rainParts) p.dispose();
  const rain = new THREE.Mesh(
    kit.geo(rainGeo),
    kit.mat({ color: 0x9fd0ff, emissive: 0x4fa8e8, emissiveIntensity: 1.2, roughness: 0.4, metalness: 0, transparent: true, opacity: 0.75 }),
  );
  rain.castShadow = false;
  rain.receiveShadow = false;
  storm.add(rain);

  // Affichage piloté par l'équipement réel du profil (mis à jour à chaque image).
  kit.animations.push((_dt, elapsed) => {
    const cos = astralCosmetics3D(useProfile.getState().profile.equipped);
    nebula.visible = cos.nebulaFelt;
    comet.visible = cos.cometEmote;
    storm.visible = cos.krakenStorm;
    if (comet.visible) {
      const a = elapsed * 0.85;
      comet.position.set(cx + Math.cos(a) * 1.9, 2.75 + Math.sin(elapsed * 1.9) * 0.22, cz + Math.sin(a) * 1.5);
      comet.rotation.y = -a;
    }
    if (storm.visible) {
      bolts.visible = ((elapsed * 2.7) % 1) < 0.22;
      rain.position.y = -((elapsed * 3.4) % 1) * 0.9;
      cloud.position.y = Math.sin(elapsed * 0.9) * 0.06;
    }
  });
}

/** Décor fixe et animations du Salon Astral. */`);
rep(`  kit.board('ROULETTE FRANÇAISE', ['La Partage et En Prison sur le zéro', 'Blackjack Double Exposure : croupier visible'], 3.4, 1.75, [b.maxX - 0.28, 4.1, -19.5], -Math.PI / 2, { accent: '#c0b0ff', background: '#0a0c28' });
`, `  kit.board('ROULETTE FRANÇAISE', ['La Partage et En Prison sur le zéro', 'Blackjack Double Exposure : croupier visible'], 3.4, 1.75, [b.maxX - 0.28, 4.1, -19.5], -Math.PI / 2, { accent: '#c0b0ff', background: '#0a0c28' });

  // Phase 14 : cosmétiques Saison 2 visibles quand équipés (tapis Nébuleuse, comète, tempête du Kraken).
  addSeasonCosmetics(kit, 'astral', b);
`);
rep(`  kit.board('GUERRE DE CARTES', ['Une carte contre le croupier', 'Égalité : bataille ou égalité simple', 'Baccarat Banque : commission 5 %'], 3.4, 1.75, [b.maxX - 0.28, 4.0, -15.5], -Math.PI / 2, { accent: '#ffcf8f', background: '#1a0f08' });
`, `  kit.board('GUERRE DE CARTES', ['Une carte contre le croupier', 'Égalité : bataille ou égalité simple', 'Baccarat Banque : commission 5 %'], 3.4, 1.75, [b.maxX - 0.28, 4.0, -15.5], -Math.PI / 2, { accent: '#ffcf8f', background: '#1a0f08' });

  // Phase 14 : cosmétiques Saison 2 visibles quand équipés (tapis Nébuleuse, comète, tempête du Kraken).
  addSeasonCosmetics(kit, 'taverne', b);
`);
rep(`  kit.obstacleAt(slotX, slotZ, 0.72, 0.5);

  // Rouleaux en cascade`, `  kit.obstacleAt(slotX, slotZ, 0.72, 0.5);
  // Phase 14 : la machine Cascade Astrale 243 est cliquable (ouvre son jeu dédié).
  kit.interactable({ id: 'astral-cascade-slot', label: 'Jouer à Cascade Astrale 243', astralGame: 'astral-cascade' }, slotX, 1.55, slotZ + 0.55);

  // Rouleaux en cascade`);
rep(`  kit.obstacleAt(wheelX, wheelZ, 0.78, 0.5);

  // Disque animé`, `  kit.obstacleAt(wheelX, wheelZ, 0.78, 0.5);
  // Phase 14 : la roue de bonus est cliquable (ouvre le Tour de bonus Astral).
  kit.interactable({ id: 'astral-bonus-wheel', label: 'Jouer au Tour de bonus Astral', astralGame: 'astral-bonus' }, wheelX, 1.75, wheelZ + 0.5);

  // Disque animé`);
writeFileSync(p, s);
console.log('Patch appliqué : p12Decor.ts');
