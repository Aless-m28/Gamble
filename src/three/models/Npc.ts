import * as THREE from 'three';
import type { RoomZone } from '../../data/rooms';
import { instantiateModel, tintCharacter } from '../assets/ModelLibrary';
import type { SceneKit } from '../scenes/rooms/kit';

/**
 * PNJ décoratifs (Phase 3) : personnages stylisés à faible coût.
 * - Personnages fabriqués avec Blender (patron.glb, croupier.glb) : corps,
 *   tête, mains, veste, gilet, chapeau, animés par parties (bras, jambes, tête).
 * - Repli procédural (géométries partagées) si les modèles manquent.
 * Ils déambulent dans le couloir et le hall, ou sont assis aux tables et au bar.
 * Ils ne bloquent pas le joueur et ne donnent aucun résultat de jeu.
 */

export type NpcPose = 'walk' | 'sit' | 'stand';

export interface NpcDef {
  id: string;
  room: RoomZone;
  pose: NpcPose;
  palette: number;
  /** Points de passage (marche en aller-retour le long du chemin). */
  path?: Array<[number, number]>;
  /** Position fixe pour « sit » et « stand ». */
  position?: [number, number];
  /** Hauteur du sol (ex. estrade d'une scène). */
  groundY?: number;
  yaw?: number;
  speed?: number;
  /** Décalage d'animation (radians) pour désynchroniser les PNJ. */
  phase?: number;
}

const PALETTES: Array<{ suit: number; vest: number; hair: number }> = [
  { suit: 0x1c2333, vest: 0xb3141f, hair: 0x241a14 },
  { suit: 0x3a1d2c, vest: 0xd4a53a, hair: 0x120d0a },
  { suit: 0x103b2e, vest: 0xe8dcc0, hair: 0x5a3a1c },
  { suit: 0x2b2440, vest: 0x8a6cff, hair: 0x1a1420 },
  { suit: 0x4a2a12, vest: 0xffb347, hair: 0x2c1b10 },
  { suit: 0x1a3d55, vest: 0x9fe0ff, hair: 0x0e0c0c },
];

const SKIN_TONES = [0xe7b891, 0xc99268, 0x8d5a3b, 0xf0c9a4];

/** Identifiants des personnages de service (tenue de croupier : gilet, nœud papillon). */
const DEALER_IDS = new Set(['bj-dealer', 'rl-croupier', 'bar-bartender', 'tr-speaker', 'croupier', 'prestige-dealer']);

interface CharacterParts {
  head: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
}

function findParts(root: THREE.Object3D): CharacterParts {
  return {
    head: root.getObjectByName('Head') ?? null,
    armL: root.getObjectByName('ArmL') ?? null,
    armR: root.getObjectByName('ArmR') ?? null,
    legL: root.getObjectByName('LegL') ?? null,
    legR: root.getObjectByName('LegR') ?? null,
  };
}

interface SharedNpcResources {
  legGeo: THREE.BufferGeometry;
  torsoGeo: THREE.BufferGeometry;
  armGeo: THREE.BufferGeometry;
  headGeo: THREE.BufferGeometry;
  hairGeo: THREE.BufferGeometry;
  shoeGeo: THREE.BufferGeometry;
  suits: THREE.Material[];
  vests: THREE.Material[];
  hairs: THREE.Material[];
  skins: THREE.Material[];
}

function createResources(kit: SceneKit): SharedNpcResources {
  const track = <T extends { dispose(): void }>(x: T): T => kit.track(x);
  const geos = {
    legGeo: track(new THREE.BoxGeometry(0.13, 0.78, 0.15)),
    torsoGeo: track(new THREE.CylinderGeometry(0.2, 0.23, 0.62, 10)),
    armGeo: track(new THREE.CylinderGeometry(0.05, 0.045, 0.56, 8)),
    headGeo: track(new THREE.SphereGeometry(0.145, 14, 10)),
    hairGeo: track(new THREE.SphereGeometry(0.152, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)),
    shoeGeo: track(new THREE.BoxGeometry(0.15, 0.08, 0.26)),
  };
  const suits = PALETTES.map((p) => kit.mat({ color: p.suit, roughness: 0.72, metalness: 0.04 }));
  const vests = PALETTES.map((p) => kit.mat({ color: p.vest, roughness: 0.62, metalness: 0.06 }));
  const hairs = PALETTES.map((p) => kit.mat({ color: p.hair, roughness: 0.85, metalness: 0 }));
  const skins = SKIN_TONES.map((c) => kit.mat({ color: c, roughness: 0.7, metalness: 0 }));
  return { ...geos, suits, vests, hairs, skins };
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  // Les PNJ ne projettent pas d'ombre (économie de la shadow map statique).
  m.castShadow = false;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function buildBody(res: SharedNpcResources, pose: NpcPose, paletteIndex: number, dealer = false): THREE.Group {
  const palette = PALETTES[paletteIndex % PALETTES.length]!;
  const skin = SKIN_TONES[(paletteIndex * 3) % SKIN_TONES.length]!;

  // ---- Personnage Blender (corps, visage, mains, vêtements, chapeau/visière).
  const glb = instantiateModel(dealer ? 'croupier' : 'patron', false);
  if (glb) {
    tintCharacter(glb, {
      Suit: dealer ? 0x16161c : palette.suit,
      Vest: dealer ? 0x7a0f1e : palette.vest,
      Skin: skin,
      Hair: palette.hair,
      Hat: palette.hair,
      Shoe: 0x0d0c0e,
      Shirt: 0xf4f1ea,
    });
    const parts = findParts(glb);
    // Marche : parties animées par image, exclues de la fusion statique.
    // Assis / debout : pose fixe, fusionnés avec le décor (moins de draw calls).
    if (pose === 'walk') {
      glb.traverse((obj) => {
        if (obj !== glb) obj.userData.dynamic = true;
      });
    }
    if (pose === 'sit') {
      // Assis : bassin abaissé à hauteur de siège, cuisses vers l'avant, bras posés.
      if (parts.legL) parts.legL.rotation.x = -1.3;
      if (parts.legR) parts.legR.rotation.x = -1.3;
      if (parts.armL) parts.armL.rotation.x = -0.55;
      if (parts.armR) parts.armR.rotation.x = -0.55;
      glb.userData.sitDrop = -0.4;
    }
    glb.userData.parts = pose === 'walk' ? parts : null;
    return glb;
  }

  // ---- Repli procédural (géométries partagées).
  const g = new THREE.Group();
  const suit = res.suits[paletteIndex % PALETTES.length]!;
  const vest = res.vests[(paletteIndex + 1) % PALETTES.length]!;
  const hair = res.hairs[paletteIndex % PALETTES.length]!;
  const skinMat = res.skins[(paletteIndex * 3) % SKIN_TONES.length]!;

  if (pose === 'sit') {
    for (const sx of [-0.11, 0.11]) {
      const thigh = mesh(res.legGeo, suit, sx, 0.52, 0.2, g);
      thigh.scale.set(1, 1, 1);
      thigh.rotation.x = Math.PI / 2;
      thigh.position.set(sx, 0.5, 0.24);
      const shin = mesh(res.legGeo, suit, sx, 0.2, 0.54, g);
      shin.scale.set(1, 0.55, 1);
      const shoe = mesh(res.shoeGeo, res.suits[0]!, sx, 0.06, 0.62, g);
      shoe.scale.set(1, 1, 1);
    }
    mesh(res.torsoGeo, suit, 0, 0.82, 0, g);
    const bib = mesh(res.torsoGeo, vest, 0, 0.84, 0.16, g);
    bib.scale.set(0.62, 0.8, 0.25);
    for (const sx of [-0.27, 0.27]) {
      const arm = mesh(res.armGeo, suit, sx, 0.84, 0.08, g);
      arm.rotation.x = -0.9;
      arm.rotation.z = sx * 0.15;
    }
    mesh(res.headGeo, skinMat, 0, 1.3, 0, g);
    const h = mesh(res.hairGeo, hair, 0, 1.31, -0.005, g);
    h.rotation.x = -0.12;
    return g;
  }

  for (const sx of [-0.11, 0.11]) {
    const leg = mesh(res.legGeo, suit, sx, 0.42, 0, g);
    leg.scale.set(1, 1.04, 1);
    mesh(res.shoeGeo, res.suits[0]!, sx, 0.05, 0.04, g);
  }
  mesh(res.torsoGeo, suit, 0, 1.12, 0, g);
  const bib = mesh(res.torsoGeo, vest, 0, 1.14, 0.15, g);
  bib.scale.set(0.62, 0.8, 0.25);
  for (const sx of [-0.27, 0.27]) {
    const arm = mesh(res.armGeo, suit, sx, 1.06, 0, g);
    arm.rotation.z = sx * 0.12;
    const hand = mesh(res.headGeo, skinMat, sx * 0.29, 0.76, 0, g);
    hand.scale.setScalar(0.45);
  }
  mesh(res.headGeo, skinMat, 0, 1.6, 0, g);
  mesh(res.hairGeo, hair, 0, 1.61, -0.005, g);
  return g;
}

function getParts(group: THREE.Object3D): CharacterParts | null {
  return (group.userData.parts as CharacterParts | undefined) ?? null;
}

interface Walker {
  group: THREE.Group;
  waypoints: THREE.Vector3[];
  index: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
  parts: CharacterParts | null;
}

interface Swayer {
  group: THREE.Group;
  baseYaw: number;
  phase: number;
  amp: number;
  parts: CharacterParts | null;
}

/** Système de PNJ : construit les personnages et les anime à chaque image. */
export class NpcSystem {
  private readonly walkers: Walker[] = [];
  private readonly swayers: Swayer[] = [];
  private readonly zoneGroups: Array<{ group: THREE.Group; room: RoomZone }> = [];
  private visibleZone: RoomZone | null = null;

  constructor(kit: SceneKit, defs: NpcDef[]) {
    if (defs.length === 0) return;
    const res = createResources(kit);
    for (const def of defs) {
      const dealer = DEALER_IDS.has(def.id);
      const group = buildBody(res, def.pose, def.palette, dealer);
      const groundY = def.groundY ?? 0;
      group.name = `Npc_${def.id}`;
      this.zoneGroups.push({ group, room: def.room });
      group.visible = false;
      const parts = getParts(group);
      const sitDrop = (group.userData.sitDrop as number | undefined) ?? 0;
      if (def.pose === 'walk' && def.path && def.path.length >= 2) {
        const waypoints = def.path.map(([x, z]) => new THREE.Vector3(x, groundY, z));
        group.position.copy(waypoints[0]!);
        kit.add(group);
        this.walkers.push({
          group,
          waypoints,
          index: 1,
          dir: 1,
          speed: def.speed ?? 1.15,
          phase: def.phase ?? 0,
          parts,
        });
      } else {
        const [x, z] = def.position ?? [0, 0];
        group.position.set(x, groundY + sitDrop, z);
        const yaw = def.yaw ?? 0;
        group.rotation.y = yaw;
        kit.add(group);
        this.swayers.push({ group, baseYaw: yaw, phase: def.phase ?? 0, amp: def.pose === 'sit' ? 0.07 : 0.16, parts });
      }
    }
  }

  /**
   * N'affiche que les PNJ de la zone courante (salle ou couloir) : les autres
   * groupes sont masqués, ce qui retire leurs draw calls du rendu.
   */
  setZone(zone: RoomZone | null): void {
    if (zone === this.visibleZone) return;
    this.visibleZone = zone;
    for (const entry of this.zoneGroups) entry.group.visible = entry.room === zone;
  }

  update(dt: number, elapsed: number): void {
    for (const w of this.walkers) {
      const target = w.waypoints[w.index]!;
      const pos = w.group.position;
      const dx = target.x - pos.x;
      const dz = target.z - pos.z;
      const dist = Math.hypot(dx, dz);
      const parts = w.parts;
      if (dist < 0.05) {
        // Aller-retour le long du chemin.
        let next = w.index + w.dir;
        if (next >= w.waypoints.length || next < 0) {
          w.dir = (w.dir === 1 ? -1 : 1) as 1 | -1;
          next = w.index + w.dir;
        }
        w.index = next;
        continue;
      }
      const step = Math.min(dist, w.speed * dt);
      pos.x += (dx / dist) * step;
      pos.z += (dz / dist) * step;
      // Orientation douce vers la direction de marche (modèle tourné vers +Z).
      const desired = Math.atan2(dx, dz);
      let diff = desired - w.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      w.group.rotation.y += diff * Math.min(1, dt * 6);
      if (parts) {
        // Marche animée par parties : jambes et bras en opposition, buste stable.
        const t = elapsed * 7.2 + w.phase;
        const swing = Math.sin(t);
        if (parts.legL) parts.legL.rotation.x = swing * 0.55;
        if (parts.legR) parts.legR.rotation.x = -swing * 0.55;
        if (parts.armL) parts.armL.rotation.x = -swing * 0.42;
        if (parts.armR) parts.armR.rotation.x = swing * 0.42;
        if (parts.head) {
          parts.head.rotation.y = Math.sin(t * 0.5) * 0.12;
          parts.head.rotation.z = Math.sin(t) * 0.025;
        }
        w.group.position.y = (w.waypoints[0]?.y ?? 0) + Math.abs(swing) * 0.025;
      } else {
        // Petit rebond de marche (repli procédural).
        w.group.position.y = (w.waypoints[0]?.y ?? 0) + Math.abs(Math.sin(elapsed * 6.5 + w.phase)) * 0.035;
      }
    }
    for (const s of this.swayers) {
      s.group.rotation.y = s.baseYaw + Math.sin(elapsed * 0.65 + s.phase) * s.amp;
      const parts = s.parts;
      if (!parts) continue;
      // Personnages immobiles : tête qui tourne lentement, bras qui respirent.
      if (parts.head) {
        parts.head.rotation.y = Math.sin(elapsed * 0.55 + s.phase * 1.7) * 0.28;
        parts.head.rotation.x = Math.sin(elapsed * 0.4 + s.phase) * 0.05;
      }
      if (parts.armR) parts.armR.rotation.x = Math.sin(elapsed * 0.8 + s.phase) * 0.06;
    }
  }
}
