import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RoomZone } from '../../data/rooms';
import type { SceneKit } from '../scenes/rooms/kit';
import { animCounters } from '../../game/perf/animCounters';
import {
  buildSegmentedCharacter,
  SEGMENTED_HIP_Y,
  SEGMENTED_LOOKS,
  type SegmentedCharacter,
  type SegmentedParts,
} from './SegmentedCharacter';

/**
 * PNJ décoratifs du casino.
 * Phase 47 (lot 12) : tous les PNJ décoratifs utilisent le personnage segmenté
 * en version allégée (`low: true`, 4 ou 6 segments, un seul matériau partagé).
 * Les PNJ fixes (assis, debout, boisson) sont fusionnés par matériau dans
 * `NpcStatic_<salle>` : un seul appel de dessin pour toute la salle, hors
 * parties animées (torse/bras des personnages debout ou qui boivent).
 * Les marcheurs sont masqués et mis en pause au-delà de `WALKER_VIEW_DISTANCE`.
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
  /** Variante de visiteur (coiffure, accessoire) ; par défaut dérivée de la palette. */
  variant?: number;
  /** Phase 28 — membre de la foule supplémentaire (affiché selon l'affluence). */
  crowd?: boolean;
}

/** Au-delà de cette distance au joueur, un marcheur n'est ni dessiné ni animé. */
const WALKER_VIEW_DISTANCE = 22;

interface CharacterParts {
  torso: THREE.Object3D | null;
  head: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
}

function toParts(p: SegmentedParts | undefined): CharacterParts {
  return { torso: p?.torso ?? null, head: p?.head ?? null, armL: p?.armL ?? null, armR: p?.armR ?? null };
}

function markDynamic(part: THREE.Object3D | null): void {
  if (!part) return;
  part.traverse((obj) => {
    obj.userData.dynamic = true;
  });
}

/**
 * Étape 4 — budget de draw calls : pour les PNJ fixes debout, on fusionne tête, torse
 * et bras gauche en un seul maillage animé (le bras droit reste articulé pour les
 * gestes de discussion). Trois appels par PNJ au lieu de quatre.
 */
function compactStandingRig(rig: SegmentedCharacter): void {
  const torso = rig.parts.torso;
  const head = rig.parts.head;
  const armL = rig.parts.armL;
  if (!head || !armL) return;
  const findMesh = (parent: THREE.Object3D): THREE.Mesh | null => (parent.children.find((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh | undefined) ?? null;
  const torsoMesh = findMesh(torso);
  const headMesh = findMesh(head);
  const armLMesh = findMesh(armL);
  if (!torsoMesh || !headMesh || !armLMesh) return;
  const cloneAt = (mesh: THREE.Mesh, ox: number, oy: number, oz: number): THREE.BufferGeometry | null => {
    const geo = mesh.geometry.clone();
    const keep = ['position', 'normal', 'uv', 'color'];
    for (const name of Object.keys(geo.attributes)) if (!keep.includes(name)) geo.deleteAttribute(name);
    geo.applyMatrix4(new THREE.Matrix4().makeTranslation(ox, oy, oz));
    if (geo.index) {
      const ni = geo.toNonIndexed();
      geo.dispose();
      return ni;
    }
    return geo;
  };
  const parts = [
    cloneAt(torsoMesh, torsoMesh.position.x, torsoMesh.position.y, torsoMesh.position.z),
    cloneAt(headMesh, head.position.x, head.position.y, head.position.z),
    cloneAt(armLMesh, armL.position.x, armL.position.y, armL.position.z),
  ].filter(Boolean) as THREE.BufferGeometry[];
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  if (!merged) return;
  torsoMesh.geometry.dispose();
  torso.remove(torsoMesh);
  head.removeFromParent();
  armL.removeFromParent();
  const mesh = new THREE.Mesh(merged, torsoMesh.material);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  torso.add(mesh);
}

function disableShadows(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) mesh.castShadow = false;
  });
}

interface Walker {
  group: THREE.Group;
  waypoints: THREE.Vector3[];
  index: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
  rig: SegmentedCharacter;
  crowd: boolean;
  room: RoomZone;
  /** Temps d'arrêt restant au point de passage (secondes). */
  pause: number;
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
  room: RoomZone;
  /** Index du partenaire de discussion (personnages debout proches), -1 sinon. */
  chatPartner: number;
  /** Orientation locale de la tête vers le partenaire. */
  chatYaw: number;
  /** Appui au bar (personnage debout dans la salle du bar). */
  barLean: boolean;
}

/** Cycle de marche du personnage segmenté : hanches, genoux qui se plient, coudes, tête. */
function animateWalkerRig(p: SegmentedParts, elapsed: number, phase: number, speed: number): void {
  const t = elapsed * (6.4 * (speed / 1.1)) + phase;
  const swing = Math.sin(t);
  const stride = Math.cos(t);
  const breath = Math.sin(elapsed * 1.7 + phase);
  // Étape 4 : démarche plus naturelle — bassin qui oscille, buste qui contre-tourne,
  // épaules relâchées, légers coups de tête au rythme des pas.
  p.torso.position.y = SEGMENTED_HIP_Y + Math.abs(swing) * 0.016 - 0.006 + breath * 0.003;
  p.torso.rotation.set(0.055 + breath * 0.008, swing * 0.09, Math.sin(t * 0.5) * 0.032);
  if (p.legL) {
    p.legL.rotation.x = -swing * 0.58;
    p.legL.rotation.z = -0.025 + Math.abs(stride) * 0.015;
  }
  if (p.legR) {
    p.legR.rotation.x = swing * 0.58;
    p.legR.rotation.z = 0.025 - Math.abs(stride) * 0.015;
  }
  if (p.armL) p.armL.rotation.set(swing * 0.46 + 0.03, 0.05, -0.075 - Math.abs(swing) * 0.03);
  if (p.armR) p.armR.rotation.set(-swing * 0.46 + 0.03, -0.05, 0.075 + Math.abs(swing) * 0.03);
  if (p.foreL) p.foreL.rotation.x = -0.18 - Math.max(0, swing) * 0.16;
  if (p.foreR) p.foreR.rotation.x = -0.18 - Math.max(0, -swing) * 0.16;
  if (p.head) p.head.rotation.set(0.05 + Math.sin(t * 2) * 0.022, Math.sin(elapsed * 0.6 + phase) * 0.2, Math.sin(t) * 0.018);
}

/** Arrêt debout : jambes tendues, respiration et regard qui balaye la salle. */
function poseWalkerIdle(p: SegmentedParts | null, elapsed: number, phase: number): void {
  if (!p) return;
  const breath = Math.sin(elapsed * 1.7 + phase);
  p.torso.position.y = SEGMENTED_HIP_Y + breath * 0.004;
  p.torso.rotation.set(0.02, 0, Math.sin(elapsed * 0.45 + phase) * 0.035);
  if (p.legL) p.legL.rotation.x = 0.02;
  if (p.legR) p.legR.rotation.x = -0.02;
  if (p.armL) p.armL.rotation.set(0.02 + breath * 0.02, 0, -0.06);
  if (p.armR) p.armR.rotation.set(0.02 + breath * 0.02, 0, 0.06);
  if (p.head) p.head.rotation.set(0.03, Math.sin(elapsed * 0.8 + phase) * 0.42, Math.sin(elapsed * 0.5 + phase) * 0.025);
}

/** Système de PNJ : construit les personnages et les anime à chaque image. */
export class NpcSystem {
  private readonly walkers: Walker[] = [];
  private readonly swayers: Swayer[] = [];
  private readonly zoneUnits: Array<{ object: THREE.Object3D; room: RoomZone }> = [];
  private readonly staticRooms = new Map<RoomZone, THREE.Group>();
  private visibleZone: RoomZone | null = null;
  private crowdFactor = 1;
  private elapsed = 0;
  private playerX = Infinity;
  private playerZ = Infinity;

  constructor(kit: SceneKit, defs: NpcDef[]) {
    if (defs.length === 0) return;
    for (const def of defs) {
      const dealer = def.role === 'dealer' || def.role === 'host';
      const variant = def.variant ?? ((def.palette % 6) + 1);
      const groundY = def.groundY ?? 0;
      const isWalker = def.pose === 'walk' && !!def.path && def.path.length >= 2;
      const li = (((def.palette + variant) % SEGMENTED_LOOKS.length) + SEGMENTED_LOOKS.length) % SEGMENTED_LOOKS.length;
      const look = dealer ? 'vest' : SEGMENTED_LOOKS[li]!;
      const role = def.pose === 'sit' || def.pose === 'drink' ? 'bot-sit' : 'walker';
      // Étape 6 — silhouettes variées (taille, corpulence) sans sortir du style du casino.
      const girth = 0.93 + ((variant * 3 + def.palette * 5) % 5) * 0.035;
      const height = 0.96 + ((variant * 7 + def.palette * 2) % 5) * 0.02;
      const rig = buildSegmentedCharacter(role, { palette: def.palette, variant, look, low: true, girth, height });
      const group = rig.group;
      group.name = `Npc_${def.id}`;
      disableShadows(group);

      if (isWalker) {
        const waypoints = def.path!.map(([x, z]) => new THREE.Vector3(x, groundY, z));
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
          rig,
          crowd: !!def.crowd,
          room: def.room,
          pause: (def.phase ?? 0) % 0.9,
        });
        continue;
      }

      // Personnages fixes : regroupés dans un conteneur par salle, fusionné
      // en un seul maillage par matériau par HallScene.finalize().
      let container = this.staticRooms.get(def.room);
      if (!container) {
        container = new THREE.Group();
        container.name = `NpcStatic_${def.room}`;
        // Étape 6 : les PNJ fixes ne reçoivent pas les ombres portées (ils restent éclairés par la salle).
        container.userData.noShadow = true;
        container.visible = false;
        kit.add(container);
        this.staticRooms.set(def.room, container);
        this.zoneUnits.push({ object: container, room: def.room });
      }
      const [x, z] = def.position ?? [0, 0];
      group.position.set(x, groundY, z);
      const yaw = def.yaw ?? 0;
      group.rotation.y = yaw;
      container.add(group);
      const parts = toParts(rig.parts);
      if (def.pose === 'stand') {
        compactStandingRig(rig);
        parts.head = null;
        parts.armL = null;
      }
      if (def.pose === 'drink') {
        // Bras droit animé (verre levé) ; le reste du corps est fusionné avec la salle.
        markDynamic(rig.parts.armR);
      } else if (def.pose === 'stand') {
        // Buste, tête et bras restent animés (gestes, discussion, appui au bar).
        markDynamic(rig.parts.torso);
      }
      const amp = def.pose === 'sit' ? 0.07 : def.pose === 'drink' ? 0.05 : def.pose === 'stand' ? 0.12 : 0.1;
      this.swayers.push({
        group, baseYaw: yaw, phase: def.phase ?? 0, amp, pose: def.pose,
        parts: def.pose === 'sit' ? null : parts, dealer,
        nodKind: null, nodStart: 0, room: def.room, chatPartner: -1, chatYaw: 0,
        barLean: def.room === 'bar' && def.pose === 'stand',
      });
    }
    // Paires de discussion : deux personnages debout proches (même salle) se tournent l'un vers l'autre.
    const standIdx: number[] = [];
    this.swayers.forEach((s, i) => { if (s.pose === 'stand') standIdx.push(i); });
    for (const i of standIdx) {
      const a = this.swayers[i]!;
      let best = -1;
      let bestD = 2.4;
      for (const j of standIdx) {
        if (j === i) continue;
        const b = this.swayers[j]!;
        if (b.room !== a.room) continue;
        const d = Math.hypot(a.group.position.x - b.group.position.x, a.group.position.z - b.group.position.z);
        if (d < bestD) { bestD = d; best = j; }
      }
      if (best >= 0) {
        const b = this.swayers[best]!;
        a.chatPartner = best;
        const raw = Math.atan2(b.group.position.x - a.group.position.x, b.group.position.z - a.group.position.z) - a.baseYaw;
        a.chatYaw = Math.atan2(Math.sin(raw), Math.cos(raw));
      }
    }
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

  private showCrowdWalker(index: number): boolean {
    const extras = this.walkers.filter((w) => w.crowd);
    const show = Math.round(extras.length * this.crowdFactor);
    return !extras[index] || index < show;
  }

  private applyCrowdVisibility(): void {
    let extraIndex = 0;
    for (const w of this.walkers) {
      const rule = w.crowd ? extraIndex++ < Math.round(this.walkers.filter((x) => x.crowd).length * this.crowdFactor) : true;
      if (w.room === this.visibleZone) w.group.visible = rule;
    }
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

  update(dt: number, elapsed: number, playerX?: number, playerZ?: number): void {
    this.elapsed = elapsed;
    if (playerX !== undefined && playerZ !== undefined) {
      this.playerX = playerX;
      this.playerZ = playerZ;
    }
    let activeWalkers = 0;
    let activeSwayers = 0;
    const maxDist2 = WALKER_VIEW_DISTANCE * WALKER_VIEW_DISTANCE;
    for (const w of this.walkers) {
      // Phase 47 (lot 12) : marcheur hors salle, hors affluence ou trop loin → ni dessin ni animation.
      if (w.room !== this.visibleZone) continue;
      const crowdOk = w.crowd ? this.showCrowdWalker(this.walkers.indexOf(w)) : true;
      const dxp = w.group.position.x - this.playerX;
      const dzp = w.group.position.z - this.playerZ;
      // Étape 4 — LOD : les marcheurs de foule (doublons décoratifs) n'apparaissent
      // que dans un rayon proche ; les marcheurs principaux gardent toute la portée.
      const crowdDist2 = w.crowd ? 9.5 * 9.5 : maxDist2;
      const near = !Number.isFinite(this.playerX) || dxp * dxp + dzp * dzp <= crowdDist2;
      const visible = crowdOk && near;
      if (w.group.visible !== visible) w.group.visible = visible;
      if (!visible) continue;
      activeWalkers += 1;
      const rigParts = w.rig.parts;
      const target = w.waypoints[w.index]!;
      const pos = w.group.position;
      const groundY = w.waypoints[0]?.y ?? 0;
      if (w.pause > 0) {
        w.pause -= dt;
        poseWalkerIdle(rigParts, elapsed, w.phase);
        continue;
      }
      const dx = target.x - pos.x;
      const dz = target.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.05) {
        let next = w.index + w.dir;
        if (next >= w.waypoints.length || next < 0) {
          w.dir = (w.dir === 1 ? -1 : 1) as 1 | -1;
          next = w.index + w.dir;
        }
        w.index = next;
        // Arrêt court au point de passage : il regarde autour de lui avant de repartir.
        w.pause = 1.0 + ((w.phase * 0.37 + w.index * 0.61) % 1.4);
        w.group.position.y = groundY;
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
      animateWalkerRig(rigParts, elapsed, w.phase, w.speed);
    }
    for (const s of this.swayers) {
      // Phase 47 (lot 2) : les personnages des salles masquées sont mis en pause (zéro calcul).
      if (s.room !== this.visibleZone) continue;
      activeSwayers += 1;
      const parts = s.parts;
      const ph = s.phase;
      if (s.dealer && s.nodKind && parts?.head) {
        const t = elapsed - s.nodStart;
        if (t < 0.9) {
          const p0 = t / 0.9;
          const waves = s.nodKind === 'win' ? 2 : 1;
          const env = Math.sin(Math.PI * p0);
          parts.head.rotation.x = Math.sin(p0 * Math.PI * 2 * waves) * 0.22 * env;
          parts.head.rotation.y = s.nodKind === 'win' ? Math.sin(p0 * Math.PI * 2) * 0.1 : 0;
          continue;
        }
        s.nodKind = null;
        parts.head.rotation.x = 0;
      }
      if (s.pose === 'stand') {
        // Attente debout : appui sur une jambe, tête qui balaye, bras qui respirent.
        if (parts?.torso) {
          parts.torso.rotation.z = Math.sin(elapsed * 0.5 + ph) * 0.035;
          parts.torso.rotation.x = 0.015 + Math.sin(elapsed * 1.5 + ph) * 0.012;
          parts.torso.rotation.y = Math.sin(elapsed * 0.33 + ph) * 0.04;
        }
        if (parts?.armL) {
          parts.armL.rotation.x = 0.03 + Math.sin(elapsed * 1.2 + ph) * 0.05;
          parts.armL.rotation.z = -0.06 - Math.sin(elapsed * 0.5 + ph) * 0.02;
        }
        if (parts?.armR) {
          parts.armR.rotation.x = 0.03 + Math.sin(elapsed * 1.2 + ph + 1.1) * 0.05;
          parts.armR.rotation.z = 0.06 + Math.sin(elapsed * 0.5 + ph + 1.1) * 0.02;
        }
        if (parts?.head) {
          parts.head.rotation.x = 0.02 + Math.sin(elapsed * 0.4 + ph) * 0.05;
          parts.head.rotation.z = Math.sin(elapsed * 0.35 + ph) * 0.04;
          parts.head.rotation.y = Math.sin(elapsed * 0.55 + ph * 1.7) * 0.36;
        }
        if (s.chatPartner >= 0) {
          // Discussion en petit groupe : celui qui parle gestuelle de la main, l'autre écoute et hoche.
          const style = Math.sin(elapsed * 0.6 + ph * 2.1 + (s.chatPartner > 0 ? 0.4 : 0));
          if (parts?.head) {
            parts.head.rotation.y = s.chatYaw * 0.7 + style * 0.08;
            parts.head.rotation.x = 0.02 + (style > 0 ? Math.abs(Math.sin(elapsed * 2.1 + ph)) * 0.06 : 0);
          }
          if (style > 0.05) {
            if (parts?.armR) {
              parts.armR.rotation.x = -0.5 - Math.sin(elapsed * 3.0 + ph) * 0.3;
              parts.armR.rotation.z = 0.22;
            }
            if (parts?.armL) parts.armL.rotation.x = 0.04;
          } else {
            if (parts?.armR) parts.armR.rotation.x = 0.04 + Math.sin(elapsed * 1.4 + ph) * 0.04;
            if (parts?.armL) parts.armL.rotation.x = -0.22 + Math.sin(elapsed * 2.0 + ph) * 0.08;
          }
        } else if (s.barLean) {
          // Appui au bar : buste penché, avant-bras posés sur le comptoir.
          if (parts?.torso) {
            parts.torso.rotation.x = 0.24 + Math.sin(elapsed * 1.3 + ph) * 0.02;
            parts.torso.rotation.z = Math.sin(elapsed * 0.4 + ph) * 0.025;
          }
          if (parts?.armL) {
            parts.armL.rotation.x = -0.92 + Math.sin(elapsed * 0.8 + ph) * 0.04;
            parts.armL.rotation.z = -0.26;
          }
          if (parts?.armR) {
            parts.armR.rotation.x = -0.92 + Math.sin(elapsed * 0.8 + ph + 0.6) * 0.04;
            parts.armR.rotation.z = 0.26;
          }
          if (parts?.head) {
            parts.head.rotation.x = 0.08 + Math.sin(elapsed * 0.5 + ph) * 0.04;
            parts.head.rotation.y = Math.sin(elapsed * 0.45 + ph) * 0.28;
          }
        }
        continue;
      }
      // Assis : léger balancement du buste (le maillage statique reste en place).
      s.group.rotation.y = s.baseYaw + Math.sin(elapsed * 0.65 + ph) * s.amp;
      if (s.pose === 'drink' && parts?.armR) {
        // Assis au bar : lève son verre par intermittence.
        const sip = Math.sin(elapsed * 0.85 + ph);
        parts.armR.rotation.x = -1.22 + sip * 0.32;
        parts.armR.rotation.z = 0.22;
      }
    }
    // Phase 47 (lot 8) : compteurs exposés pour vérifier la mise en pause hors salle.
    animCounters.npcWalkers = activeWalkers;
    animCounters.npcSwayers = activeSwayers;
  }
}
