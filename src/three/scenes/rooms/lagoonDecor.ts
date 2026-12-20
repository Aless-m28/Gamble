import * as THREE from 'three';
import type { RoomDef } from '../../../data/rooms';
import type { SceneKit } from './kit';

/**
 * Phase 29 — Le Lagon (16e salle) : bassin animé, transats, palmiers et bar à
 * cocktails. Lumière basse bleu-vert, une seule palette, pas de nouvelle lumière.
 */
export function buildLagoonDecor(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2; // 76
  const cz = (b.minZ + b.maxZ) / 2; // 12.5
  const mats = kit.mats;

  // Bassin central : eau émissive bleu-vert animée (vaguelette douce).
  const waterMat = kit.track(new THREE.MeshStandardMaterial({
    color: 0x0e6b78, emissive: 0x19c7c0, emissiveIntensity: 0.65, roughness: 0.18, metalness: 0.35, transparent: true, opacity: 0.9,
  }));
  const water = kit.box(8.6, 0.08, 6.2, waterMat, cx, 0.16, cz, { cast: false });
  water.name = 'lagoon-water';
  const rim = kit.mat({ color: 0x2b4a52, roughness: 0.35, metalness: 0.2 });
  for (const dx of [-4.5, 4.5]) kit.box(0.34, 0.34, 6.7, rim, cx + dx, 0.17, cz);
  for (const dz of [-3.3, 3.3]) kit.box(9.3, 0.34, 0.34, rim, cx, 0.17, cz + dz);
  kit.obstacleAt(cx, cz, 4.6, 3.4);
  // Lumière douce du bassin (maillage émissif, pas de lumière).
  for (let i = 0; i < 5; i++) kit.sphere(0.09, kit.glow('#8ff7ef', 1.3), cx - 3 + i * 1.5, 0.24, cz + Math.sin(i * 1.7) * 1.6, { seg: 8, cast: false });
  kit.animations.push((_dt, t) => {
    waterMat.emissiveIntensity = 0.55 + Math.sin(t * 1.4) * 0.18;
    water.position.y = 0.16 + Math.sin(t * 1.1) * 0.025;
  });

  // Quatre transats autour du bassin (bois clair + coussin turquoise).
  const wood = kit.mat({ color: 0x9a7a55, roughness: 0.8 });
  const cushion = kit.mat({ color: 0x1f8f8a, roughness: 0.9 });
  for (const [dx, dz, rot] of [[-3.2, -4.6, 0], [-1.0, -4.6, 0], [1.0, -4.6, 0], [3.2, -4.6, 0]] as Array<[number, number, number]>) {
    const g = new THREE.Group();
    g.position.set(cx + dx, 0, cz + dz);
    g.rotation.y = rot;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 1.7), wood);
    seat.position.y = 0.42; g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.7), wood);
    back.position.set(0, 0.68, -0.85); back.rotation.x = -0.5; g.add(back);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 1.55), cushion);
    pad.position.y = 0.49; g.add(pad);
    g.traverse((o) => { o.userData.static = true; });
    kit.add(g);
    kit.obstacleAt(cx + dx, cz + dz, 0.5, 0.95);
  }

  // Bar à cocktails : comptoir bambou, étagères et quatre tabourets.
  const bx = b.maxX - 3.2;
  kit.box(1.3, 1.0, 7.4, wood, bx, 0.5, cz);
  kit.box(1.5, 0.09, 7.6, mats.whiteMarble, bx, 1.05, cz, { cast: false });
  for (const dz of [-2.6, -0.9, 0.9, 2.6]) {
    kit.cylinder(0.22, 0.22, 0.08, cushion, bx - 1.15, 0.82, cz + dz, { seg: 14 });
    kit.cylinder(0.04, 0.05, 0.78, mats.gold, bx - 1.15, 0.4, cz + dz, { seg: 8 });
    kit.obstacleAt(bx - 1.15, cz + dz, 0.25, 0.25);
  }
  kit.obstacleAt(bx, cz, 0.9, 3.9);
  for (let i = 0; i < 6; i++) {
    const col = ['#ff7ab8', '#ffd166', '#6ee7d8', '#c4b5fd', '#ff9f43', '#7dd3fc'][i]!;
    kit.cylinder(0.06, 0.09, 0.22, kit.glow(col, 0.7), bx - 0.2, 1.24, cz - 2.4 + i * 0.95, { seg: 10, cast: false });
  }

  // Trois palmiers stylisés (tronc + palmes tombantes) dans les coins.
  const trunk = kit.mat({ color: 0x6b5338, roughness: 0.9 });
  const leaf = kit.mat({ color: 0x1f7a5a, roughness: 0.85 });
  for (const [dx, dz] of [[-5.6, -1.8], [-5.4, 2.6], [4.9, -2.8]] as Array<[number, number]>) {
    const px = cx + dx;
    const pz = cz + dz;
    kit.cylinder(0.14, 0.2, 3.4, trunk, px, 1.7, pz, { seg: 10 });
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      const palm = kit.box(2.0, 0.06, 0.42, leaf, px + Math.cos(a) * 0.85, 3.35, pz + Math.sin(a) * 0.85, { cast: false });
      palm.rotation.y = -a;
      palm.rotation.z = 0.32;
    }
    kit.sphere(0.16, mats.goldBright, px, 3.42, pz, { seg: 10, cast: false });
    kit.obstacleAt(px, pz, 0.32, 0.32);
  }
}
