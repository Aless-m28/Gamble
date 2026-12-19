import * as THREE from 'three';
import type { QualityPreset, QualityRuntime } from '../../config/settings';
import { ROOM_LIST, getZoneAt } from '../../data/rooms';
import { NpcSystem } from '../models/Npc';
import type { SlotMachine } from '../models/SlotMachine';
import { TableGames3D } from '../models/TableGames3D';
import type { AABB } from '../../game/systems/CollisionSystem';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import { SceneKit } from './rooms/kit';
import { createNpcDefs } from './rooms/npcDefs';
import { buildRoom } from './rooms/roomBuilders';
import { buildShell } from './rooms/shell';
import { mergeStaticMeshes } from './staticMerge';
import type { HallBuild, Interactable } from './rooms/types';

export type { HallBuild, Interactable, TableInfo } from './rooms/types';
export { getZoneAt };

interface RoomGroup {
  id: string;
  group: THREE.Group;
  lights: THREE.PointLight[];
}

/** Demi-largeur (m) de la fenêtre de salles visibles autour du joueur dans le couloir. */
const CORRIDOR_VIEW_RANGE = 12;

/**
 * Scène complète du Royale Casino : les 12 salles reliées par l'Avenue Royale,
 * le hall, la salle des machines (10 machines jouables), les tables et objets
 * interactifs, les PNJ, les néons et les animations.
 *
 * La scène est construite UNE seule fois avec tout ce que la qualité Élevée
 * peut afficher (reflets, projecteur à ombres, lumières). Changer de qualité
 * ne fait qu'activer/désactiver ces éléments, sans reconstruction ni freeze.
 */
export function buildHall(
  mats: MaterialLibrary,
  renderer: THREE.WebGLRenderer,
  preset: QualityPreset,
  runtime: QualityRuntime,
): HallBuild {
  const root = new THREE.Group();
  root.name = 'CasinoScene';

  const obstacles: AABB[] = [];
  const interactables: Interactable[] = [];
  const machines: SlotMachine[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const extras: Array<{ dispose(): void }> = [];

  const shared = { mats, preset, obstacles, interactables, geos, extras };

  // ---------------------------------------------------------------- STRUCTURE + COULOIR
  const shellGroup = new THREE.Group();
  shellGroup.name = 'Shell';
  root.add(shellGroup);
  const shellKit = new SceneKit({ ...shared, root: shellGroup, lightBudget: 4 });
  buildShell(shellKit, renderer);
  const corridorLights = shellKit.corridorLights;
  const reflectorsByZone = shellKit.reflectorsByZone;
  mergeStaticMeshes(shellGroup, geos);

  // ---------------------------------------------------------------- SALLES
  const roomGroups: RoomGroup[] = [];
  const roulettes: Array<{ rotor: THREE.Object3D; ball: THREE.Object3D; speed: number; tableId?: string; group?: THREE.Group; wheel?: THREE.Group; radius?: number }> = [];
  const fountains: Array<{ water: THREE.Object3D; jet: THREE.Object3D }> = [];
  const roomAnimations: Array<{ roomId: string; fn: (dt: number, elapsed: number) => void }> = [];
  for (const room of ROOM_LIST) {
    const group = new THREE.Group();
    group.name = `Room_${room.id}`;
    root.add(group);
    const kit = new SceneKit({ ...shared, root: group, lightBudget: 2 });
    buildRoom(kit, room);
    for (const fn of kit.animations) roomAnimations.push({ roomId: room.id, fn });
    // Fusions : mobilier/décor statiques par matériau, puis parties statiques de chaque machine.
    mergeStaticMeshes(group, geos);
    for (const machine of kit.machines) mergeStaticMeshes(machine.group, geos);
    machines.push(...kit.machines);
    roulettes.push(...kit.roulettes);
    fountains.push(...kit.fountains);
    roomGroups.push({ id: room.id, group, lights: kit.lights });
  }

  // ---------------------------------------------------------------- JEUX DE TABLE (Phase 4a)
  const tableGames = new TableGames3D(roulettes);
  root.add(tableGames.group);
  tableGames.findTableRoot = (tableId: string) => {
    let found: THREE.Object3D | null = null;
    root.traverse((obj) => {
      if (!found && obj.userData && obj.userData.tableId === tableId) found = obj;
    });
    return found;
  };

  // ---------------------------------------------------------------- PNJ
  const npcKit = new SceneKit({ ...shared, root });
  const npcs = new NpcSystem(npcKit, createNpcDefs());
  const npcGroups = root.children.filter((child) => child.name.startsWith('Npc_'));
  for (const npcGroup of npcGroups) mergeStaticMeshes(npcGroup, geos);

  // ---------------------------------------------------------------- DIAGNOSTIC (maillages par zone)
  const countMeshes = (obj: THREE.Object3D): number => {
    let count = 0;
    obj.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) count += 1;
    });
    return count;
  };
  const meshCounts: Record<string, number> = { shell: countMeshes(shellGroup) };
  for (const r of roomGroups) meshCounts[r.id] = countMeshes(r.group);

  const shadowLight = (root.getObjectByName('HallShadowSpot') as THREE.SpotLight | null) ?? null;

  // ---------------------------------------------------------------- REFLETS : throttling
  // Le miroir du sol n'est rérendu qu'une frame sur N (`reflectionInterval`) et
  // pas du tout quand la caméra ne bouge pas : l'image précédente reste affichée.
  for (const ref of reflectorsByZone) {
    const reflector = ref.object as unknown as {
      onBeforeRender: (r: THREE.WebGLRenderer, s: THREE.Scene, c: THREE.Camera, g: THREE.BufferGeometry, m: THREE.Material, gr: THREE.Group) => void;
    };
    const original = reflector.onBeforeRender.bind(ref.object);
    const lastPos = new THREE.Vector3(Infinity, Infinity, Infinity);
    const lastQuat = new THREE.Quaternion();
    let frame = 0;
    reflector.onBeforeRender = (r, s, c, g, m, gr) => {
      frame += 1;
      const interval = Math.max(1, Math.round(runtime.reflectionInterval));
      const cam = c as THREE.PerspectiveCamera;
      const moved = lastPos.distanceToSquared(cam.position) > 1e-7 || Math.abs(lastQuat.dot(cam.quaternion)) < 0.999999;
      if (!moved && frame % interval !== 0) return;
      lastPos.copy(cam.position);
      lastQuat.copy(cam.quaternion);
      original(r, s, c, g, m, gr);
    };
  }

  // ---------------------------------------------------------------- VISIBILITÉ
  const visibleRooms = new Set<string>();
  let lastX = 0;
  let lastZ = 0;
  // Cache de visibilité (Phase 7) : on ne recalcule les groupes et lumières que
  // quand la salle change (ou, dans le couloir, tous les 25 cm).
  let visZone: string | null = null;
  let visX = Infinity;
  let visZ = Infinity;

  /**
   * N'affiche que la salle du joueur (ou, dans le couloir, les salles dont la
   * porte est proche) et n'allume que ses lumières : budget constant, shaders
   * uniformes.
   */
  const updateVisibility = (x: number, z: number, force = false) => {
    const zone = getZoneAt(x, z);
    if (!force && zone === visZone && (zone !== 'corridor' || (Math.abs(x - visX) < 0.25 && Math.abs(z - visZ) < 0.25))) {
      lastX = x;
      lastZ = z;
      return;
    }
    lastX = x;
    lastZ = z;
    visZone = zone;
    visX = x;
    visZ = z;
    visibleRooms.clear();
    for (const r of roomGroups) {
      let visible: boolean;
      if (zone === 'corridor') {
        const doorX = ROOM_LIST.find((room) => room.id === r.id)?.door.x ?? 0;
        visible = Math.abs(doorX - x) <= CORRIDOR_VIEW_RANGE;
      } else {
        visible = r.id === zone;
      }
      r.group.visible = visible;
      if (visible) visibleRooms.add(r.id);
      for (const light of r.lights) light.visible = zone === r.id;
    }
    for (const light of corridorLights) light.visible = zone === 'corridor';
    for (const ref of reflectorsByZone) {
      ref.object.visible = runtime.floorReflection && zone !== null && ref.zones.includes(zone);
    }
  };

  const setQuality = (next: QualityRuntime) => {
    runtime.floorReflection = next.floorReflection;
    runtime.reflectionInterval = next.reflectionInterval;
    updateVisibility(lastX, lastZ, true);
  };

  const update = (dt: number, elapsed: number, playerX?: number, playerZ?: number) => {
    if (playerX !== undefined && playerZ !== undefined) updateVisibility(playerX, playerZ);
    for (const m of machines) m.update(dt, elapsed);
    // Roues de roulette : le rotor tourne, la bille orbite en sens inverse.
    // La roulette de la table active est pilotée par TableGames3D (jeu en cours).
    for (let i = 0; i < roulettes.length; i++) {
      const r = roulettes[i]!;
      if (tableGames.handlesRoulette(r.tableId)) continue;
      r.rotor.rotation.y += dt * r.speed * (i % 2 === 0 ? 1 : -1);
      const a = elapsed * (1.7 + i * 0.2);
      r.ball.position.x = Math.cos(a) * 0.4;
      r.ball.position.z = Math.sin(a) * 0.4;
    }
    tableGames.update(dt);
    // Animations propres aux salles (Phase 13 : roue astrale, rouleaux en cascade, dés du Kraken).
    for (const anim of roomAnimations) {
      if (visibleRooms.has(anim.roomId)) anim.fn(dt, elapsed);
    }
    // Fontaine : le jet pulse et l'eau ondule (seulement si l'espace social est visible).
    for (let i = 0; i < fountains.length; i++) {
      const f = fountains[i]!;
      const pulse = 0.92 + Math.sin(elapsed * 2.2 + i) * 0.08;
      f.jet.scale.y = pulse;
      f.water.position.y = 0.58 + Math.sin(elapsed * 1.6 + i) * 0.012;
    }
    // Lumières du couloir : légère respiration.
    if (corridorLights[0]?.visible) {
      corridorLights.forEach((l, i) => {
        l.intensity = 5.4 + Math.sin(elapsed * 1.1 + i * 1.5) * 0.45;
      });
    }
    npcs.update(dt, elapsed);
  };

  const dispose = () => {
    tableGames.dispose();
    for (const m of machines) m.dispose();
    for (const e of extras) e.dispose();
    for (const g of geos) g.dispose();
    root.clear();
  };

  // Première application : la salle d'apparition (hall) est filtrée dès la construction.
  updateVisibility(0, 12, true);

  return { root, obstacles, interactables, machines, tableGames, roulettes, shadowLight, meshCounts, setQuality, update, dispose };
}
