import * as THREE from 'three';
import type { RoomZone } from '../../data/rooms';
import { instantiateModel, tintCharacter, type ModelName } from '../assets/ModelLibrary';
import type { SceneKit } from '../scenes/rooms/kit';

/**
 * PNJ décoratifs (Phase 3, enrichis Phase 24) : les gens du casino.
 * - Six visiteurs fabriqués avec Blender (tools/blender/p24.py : visiteur_1…6),
 *   un croupier (croupier.glb) et un patron (patron.glb) : silhouette, vêtements
 *   en plusieurs pièces, mains avec doigts, tête avec visage simple.
 * - Poses animées dans le code : `walk` (marche), `stand` (debout qui regarde),
 *   `sit` (joue assis), `drink` (assis qui lève son verre).
 * - Repli procédural (géométries partagées) si les modèles manquent.
 * - Les PNJ fixes d'une même salle sont fusionnés en un seul groupe statique
 *   (1 draw call par matériau) pour tenir les budgets de rendu.
 */

export type NpcPose = 'walk' | 'sit' | 'stand' | 'drink';

export interface NpcDef {
  id: string;
  room: RoomZone;
  pose: NpcPose;
  palette: number;
  /** Points de passage (marche en aller-retour le long du chemin). */
  path?: Array<[number, number]>;
  /** Position fixe pour « sit », « stand » et « drink ». */
  position?: [number, number];
  /** Hauteur du sol (ex. estrade d'une scène). */
  groundY?: number;
  yaw?: number;
  speed?: number;
  /** Décalage d'animation (radians) pour désynchroniser les PNJ. */
  phase?: number;
  /** Rôle : croupier/barman (tenue de service), visiteur ou meneur. */
  role?: 'dealer' | 'visitor' | 'host';
  /** Variante de visiteur Blender (1 à 6) ; par défaut dérivée de la palette. */
  variant?: number;
  /** Phase 28 — membre de la foule supplémentaire (affiché selon l'affluence). */
  crowd?: boolean;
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

/** Identifiants historiques de personnages de service (tenue de croupier). */
const DEALER_IDS = new Set([
  'bj-dealer', 'rl-croupier', 'bar-bartender', 'tr-speaker', 'croupier', 'prestige-dealer',
  'bj-dealer-1', 'bj-dealer-2', 'bj-dealer-3', 'rl-dealer-1', 'rl-dealer-2', 'rl-dealer-3',
  'baccarat-dealer', 'craps-dealer-1', 'craps-dealer-2', 'vip-dealer',
]);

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
  glassGeo: THREE.BufferGeometry;
  glassMat: THREE.Material;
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
    glassGeo: track(new THREE.CylinderGeometry(0.036, 0.028, 0.11, 8)),
  };
  const glassMat = track(kit.mat({ color: 0xd9b25f, roughness: 0.2, metalness: 0.2, transparent: true, opacity: 0.82 }));
  const suits = PALETTES.map((p) => kit.mat({ color: p.suit, roughness: 0.72, metalness: 0.04 }));
  const vests = PALETTES.map((p) => kit.mat({ color: p.vest, roughness: 0.62, metalness: 0.06 }));
  const hairs = PALETTES.map((p) => kit.mat({ color: p.hair, roughness: 0.85, metalness: 0 }));
  const skins = SKIN_TONES.map((c) => kit.mat({ color: c, roughness: 0.7, metalness: 0 }));
  return { ...geos, glassMat, suits, vests, hairs, skins };
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = false;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function markDynamic(part: THREE.Object3D | null, root: THREE.Object3D): void {
  if (!part) return;
  part.traverse((obj) => {
    if (obj !== root) obj.userData.dynamic = true;
  });
}

function buildBody(
  res: SharedNpcResources,
  pose: NpcPose,
  paletteIndex: number,
  dealer: boolean,
  variant: number,
  tintCache: Map<string, THREE.Material>,
): THREE.Group {
  const palette = PALETTES[paletteIndex % PALETTES.length]!;
  const skin = SKIN_TONES[(paletteIndex * 3) % SKIN_TONES.length]!;

  // ---- Personnage Blender : visiteur (6 variantes), croupier ou patron.
  const modelName = (dealer ? 'croupier' : `visiteur_${((variant - 1) % 6 + 6) % 6 + 1}`) as ModelName;
  const glb = instantiateModel(dealer ? 'croupier' : modelName, false) ?? instantiateModel(dealer ? 'croupier' : 'patron', false);
  if (glb) {
    // Teintes partagées : deux PNJ de même palette partagent leurs matériaux
    // (la fusion statique les regroupe alors en un seul draw call).
    tintCharacter(
      glb,
      {
        Suit: dealer ? 0x16161c : palette.suit,
        Vest: dealer ? 0x7a0f1e : palette.vest,
        Skin: skin,
        Hair: palette.hair,
        Hat: palette.hair,
        Shoe: 0x0d0c0e,
        Shirt: 0xf4f1ea,
      },
      tintCache,
    );
    const parts = findParts(glb);
    if (pose === 'walk') {
      // Marche : toutes les parties sont animées par image.
      glb.traverse((obj) => {
        if (obj !== glb) obj.userData.dynamic = true;
      });
      glb.userData.parts = parts;
    } else if (pose === 'sit' || pose === 'drink') {
      if (parts.legL) parts.legL.rotation.x = -1.3;
      if (parts.legR) parts.legR.rotation.x = -1.3;
      if (parts.armL) parts.armL.rotation.x = -0.55;
      if (parts.armR) parts.armR.rotation.x = -0.55;
      glb.userData.sitDrop = -0.4;
      if (pose === 'drink') {
        // Verre dans la main droite et bras droit animé (il lève son verre).
        if (parts.armR) {
          const glass = new THREE.Mesh(res.glassGeo, res.glassMat);
          glass.position.set(0, -0.68, 0.03);
          glass.castShadow = false;
          parts.armR.add(glass);
          parts.armR.rotation.x = -1.25;
          parts.armR.rotation.z = 0.22;
          markDynamic(parts.armR, glb);
        }
        glb.userData.parts = { head: null, armL: null, armR: parts.armR, legL: null, legR: null };
      } else {
        glb.userData.parts = null;
      }
    } else {
      // Debout qui regarde : seule la tête tourne (le corps reste fusionné).
      if (parts.head) markDynamic(parts.head, glb);
      glb.userData.parts = { head: parts.head, armL: null, armR: null, legL: null, legR: null };
    }
    return glb;
  }

  // ---- Repli procédural (géométries partagées).
  const g = new THREE.Group();
  const suit = res.suits[paletteIndex % PALETTES.length]!;
  const vest = res.vests[(paletteIndex + 1) % PALETTES.length]!;
  const hair = res.hairs[paletteIndex % PALETTES.length]!;
  const skinMat = res.skins[(paletteIndex * 3) % SKIN_TONES.length]!;

  if (pose === 'sit' || pose === 'drink') {
    for (const sx of [-0.11, 0.11]) {
      const thigh = mesh(res.legGeo, suit, sx, 0.52, 0.2, g);
      thigh.rotation.x = Math.PI / 2;
      thigh.position.set(sx, 0.5, 0.24);
      const shin = mesh(res.legGeo, suit, sx, 0.2, 0.54, g);
      shin.scale.set(1, 0.55, 1);
      mesh(res.shoeGeo, res.suits[0]!, sx, 0.06, 0.62, g);
    }
    mesh(res.torsoGeo, suit, 0, 0.82, 0, g);
    const bib = mesh(res.torsoGeo, vest, 0, 0.84, 0.16, g);
    bib.scale.set(0.62, 0.8, 0.25);
    for (const sx of [-0.27, 0.27]) {
      const arm = mesh(res.armGeo, suit, sx, 0.84, 0.08, g);
      arm.rotation.x = pose === 'drink' && sx > 0 ? -1.2 : -0.9;
      arm.rotation.z = sx * 0.15;
      if (pose === 'drink' && sx > 0) {
        const hand = mesh(res.headGeo, skinMat, 0, -0.38, 0.3, arm);
        hand.scale.setScalar(0.45);
        mesh(res.glassGeo, res.glassMat, 0, -0.44, 0.34, arm);
      }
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
  crowd: boolean;
  room: RoomZone;
}

interface Swayer {
  group: THREE.Group;
  baseYaw: number;
  phase: number;
  amp: number;
  pose: NpcPose;
  parts: CharacterParts | null;
  dealer: boolean;
  nodKind: 'win' | 'lose' | null;
  nodStart: number;
}

/** Système de PNJ : construit les personnages et les anime à chaque image. */
export class NpcSystem {
  private readonly walkers: Walker[] = [];
  private readonly swayers: Swayer[] = [];
  private readonly zoneUnits: Array<{ object: THREE.Object3D; room: RoomZone }> = [];
  private readonly staticRooms = new Map<RoomZone, THREE.Group>();
  private readonly tintCache = new Map<string, THREE.Material>();
  private visibleZone: RoomZone | null = null;
  private crowdFactor = 1;
  private elapsed = 0;

  constructor(kit: SceneKit, defs: NpcDef[]) {
    if (defs.length === 0) return;
    const res = createResources(kit);
    for (const def of defs) {
      const dealer = def.role === 'dealer' || DEALER_IDS.has(def.id);
      const variant = def.variant ?? ((def.palette % 6) + 1);
      const group = buildBody(res, def.pose, def.palette, dealer, variant, this.tintCache);
      const groundY = def.groundY ?? 0;
      group.name = `Npc_${def.id}`;
      const parts = getParts(group);
      const sitDrop = (group.userData.sitDrop as number | undefined) ?? 0;
      if (def.pose === 'walk' && def.path && def.path.length >= 2) {
        const waypoints = def.path.map(([x, z]) => new THREE.Vector3(x, groundY, z));
        group.position.copy(waypoints[0]!);
        group.visible = false;
        kit.add(group);
        this.zoneUnits.push({ object: group, room: def.room });
        this.walkers.push({
          group,
          waypoints,
          index: 1,
          dir: 1,
          speed: def.speed ?? 1.15,
          phase: def.phase ?? 0,
          parts,
          crowd: !!def.crowd,
          room: def.room,
        });
      } else {
        // Personnages fixes : regroupés dans un conteneur par salle, fusionné
        // en un seul maillage par matériau par HallScene.finalize().
        let container = this.staticRooms.get(def.room);
        if (!container) {
          container = new THREE.Group();
          container.name = `NpcStatic_${def.room}`;
          container.visible = false;
          kit.add(container);
          this.staticRooms.set(def.room, container);
          this.zoneUnits.push({ object: container, room: def.room });
        }
        const [x, z] = def.position ?? [0, 0];
        group.position.set(x, groundY + sitDrop, z);
        const yaw = def.yaw ?? 0;
        group.rotation.y = yaw;
        container.add(group);
        const amp = def.pose === 'sit' ? 0.07 : def.pose === 'drink' ? 0.05 : def.pose === 'stand' ? 0.12 : 0.1;
        this.swayers.push({ group, baseYaw: yaw, phase: def.phase ?? 0, amp, pose: def.pose, parts, dealer, nodKind: null, nodStart: 0 });
      }
    }
    // Matériaux teintés partagés : libérés avec la scène.
    for (const mat of this.tintCache.values()) kit.track(mat);
  }

  /**
   * N'affiche que les PNJ de la zone courante : les autres groupes (et leurs
   * draw calls) sont masqués.
   */
  setZone(zone: RoomZone | null): void {
    if (zone === this.visibleZone) return;
    this.visibleZone = zone;
    for (const entry of this.zoneUnits) entry.object.visible = entry.room === zone;
    this.applyCrowdVisibility();
  }

  /** Phase 28 — règle l'affluence (0..1) : masque une partie des marcheurs supplémentaires. */
  setCrowd(factor: number): void {
    const next = Math.max(0, Math.min(1, Number.isFinite(factor) ? factor : 1));
    if (Math.abs(next - this.crowdFactor) < 0.01) return;
    this.crowdFactor = next;
    this.applyCrowdVisibility();
  }

  private applyCrowdVisibility(): void {
    const extras = this.walkers.filter((w) => w.crowd);
    const show = Math.round(extras.length * this.crowdFactor);
    extras.forEach((w, i) => {
      if (w.room === this.visibleZone) w.group.visible = i < show;
    });
  }

  /** Phase 28 — le croupier de la salle acquiesce selon le résultat de la main. */
  nodDealers(kind: 'win' | 'lose' | 'push'): void {
    if (kind === 'push') return;
    for (const s of this.swayers) {
      if (s.dealer && s.group.visible) {
        s.nodKind = kind;
        s.nodStart = this.elapsed;
      }
    }
  }

  update(dt: number, elapsed: number): void {
    this.elapsed = elapsed;
    for (const w of this.walkers) {
      const target = w.waypoints[w.index]!;
      const pos = w.group.position;
      const dx = target.x - pos.x;
      const dz = target.z - pos.z;
      const dist = Math.hypot(dx, dz);
      const parts = w.parts;
      if (dist < 0.05) {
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
        w.group.position.y = (w.waypoints[0]?.y ?? 0) + Math.abs(Math.sin(elapsed * 6.5 + w.phase)) * 0.035;
      }
    }
    for (const s of this.swayers) {
      const parts = s.parts;
      if (s.dealer && s.nodKind && parts?.head) {
        const t = elapsed - s.nodStart;
        if (t < 0.9) {
          const p = t / 0.9;
          const waves = s.nodKind === 'win' ? 2 : 1;
          const env = Math.sin(Math.PI * p);
          parts.head.rotation.x = Math.sin(p * Math.PI * 2 * waves) * 0.22 * env;
          parts.head.rotation.y = s.nodKind === 'win' ? Math.sin(p * Math.PI * 2) * 0.1 : 0;
          continue;
        }
        s.nodKind = null;
        parts.head.rotation.x = 0;
      }
      if (s.pose === 'stand') {
        // Debout qui regarde : la tête tourne autour du cou (le corps est fusionné).
        if (parts?.head) {
          parts.head.rotation.y = Math.sin(elapsed * 0.55 + s.phase * 1.7) * 0.38;
          parts.head.rotation.x = Math.sin(elapsed * 0.4 + s.phase) * 0.06;
        }
        continue;
      }
      // Assis : léger balancement du buste (le maillage statique reste en place).
      s.group.rotation.y = s.baseYaw + Math.sin(elapsed * 0.65 + s.phase) * s.amp;
      if (s.pose === 'drink' && parts?.armR) {
        // Assis au bar : lève son verre par intermittence.
        parts.armR.rotation.x = -1.22 + Math.sin(elapsed * 0.85 + s.phase) * 0.32;
        parts.armR.rotation.z = 0.22;
      }
    }
  }
}
