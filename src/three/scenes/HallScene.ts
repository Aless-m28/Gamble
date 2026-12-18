import * as THREE from 'three';
import type { QualityPreset } from '../../config/settings';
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
import type { HallBuild, Interactable } from './rooms/types';

export type { HallBuild, Interactable, TableInfo } from './rooms/types';
export { getZoneAt };

interface RoomGroup {
  id: string;
  group: THREE.Group;
}

/** Demi-largeur (m) de la fenêtre de salles visibles autour du joueur dans le couloir. */
const CORRIDOR_VIEW_RANGE = 12;

/**
 * Scène complète du Royale Casino (Phase 3) : les 10 salles reliées par
 * l'Avenue Royale, le hall, la salle des machines (10 machines jouables),
 * les tables et objets interactifs, les PNJ, les néons et les animations.
 */
export function buildHall(mats: MaterialLibrary, renderer: THREE.WebGLRenderer, preset: QualityPreset): HallBuild {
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
  const shellKit = new SceneKit({ ...shared, root: shellGroup });
  buildShell(shellKit, renderer);
  const corridorLights = shellKit.corridorLights;
  const reflectorsByZone = shellKit.reflectorsByZone;

  // ---------------------------------------------------------------- SALLES
  const roomGroups: RoomGroup[] = [];
  const roulettes: Array<{ rotor: THREE.Object3D; ball: THREE.Object3D; speed: number; tableId?: string; group?: THREE.Group; wheel?: THREE.Group; radius?: number }> = [];
  const fountains: Array<{ water: THREE.Object3D; jet: THREE.Object3D }> = [];
  for (const room of ROOM_LIST) {
    const group = new THREE.Group();
    group.name = `Room_${room.id}`;
    root.add(group);
    const kit = new SceneKit({ ...shared, root: group });
    buildRoom(kit, room);
    machines.push(...kit.machines);
    roulettes.push(...kit.roulettes);
    fountains.push(...kit.fountains);
    roomGroups.push({ id: room.id, group });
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

  /**
   * N'affiche que la salle du joueur (ou, dans le couloir, les salles dont la
   * porte est proche) : économie GPU et de lumières sur mobile.
   */
  const updateVisibility = (x: number, z: number) => {
    const zone = getZoneAt(x, z);
    for (const r of roomGroups) {
      if (zone === 'corridor') {
        const doorX = ROOM_LIST.find((room) => room.id === r.id)?.door.x ?? 0;
        r.group.visible = Math.abs(doorX - x) <= CORRIDOR_VIEW_RANGE;
      } else {
        r.group.visible = r.id === zone;
      }
    }
    for (const ref of reflectorsByZone) {
      ref.object.visible = zone !== null && ref.zones.includes(zone);
    }
  };
  // Au chargement, toutes les salles restent visibles pour que le moteur
  // pré-compile leurs shaders ; la première image applique le filtrage par zone.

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
    // Fontaine : le jet pulse et l'eau ondule.
    for (let i = 0; i < fountains.length; i++) {
      const f = fountains[i]!;
      const pulse = 0.92 + Math.sin(elapsed * 2.2 + i) * 0.08;
      f.jet.scale.y = pulse;
      f.water.position.y = 0.58 + Math.sin(elapsed * 1.6 + i) * 0.012;
    }
    // Lumières du couloir : légère respiration.
    corridorLights.forEach((l, i) => {
      l.intensity = 5.4 + Math.sin(elapsed * 1.1 + i * 1.5) * 0.45;
    });
    npcs.update(dt, elapsed);
  };

  const dispose = () => {
    tableGames.dispose();
    for (const m of machines) m.dispose();
    for (const e of extras) e.dispose();
    for (const g of geos) g.dispose();
    root.clear();
  };

  return { root, obstacles, interactables, machines, tableGames, roulettes, update, dispose };
}
