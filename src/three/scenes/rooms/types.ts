import type * as THREE from 'three';
import type { AABB } from '../../../game/systems/CollisionSystem';
import type { PlayableGameKind } from '../../../data/tables';
import type { RouletteSpin } from './props';
import type { SlotMachine } from '../../models/SlotMachine';
import type { TableGames3D } from '../../models/TableGames3D';

/** Informations d'une table / objet interactif dont le jeu arrive à la Phase 4. */
export interface TableInfo {
  title: string;
  rules: string;
  roomName: string;
  kind: string;
}

export interface Interactable {
  id: string;
  label: string;
  machineId?: string;
  /** Présent pour les tables jouables (Phase 4a) : ouvre le jeu de table. */
  game?: PlayableGameKind;
  gameId?: string;
  /** Présent pour les tables et objets : ouvre la fiche « disponible à la Phase 4 ». */
  table?: TableInfo;
  /** Point visé (monde) pour la visée et la distance d'interaction. */
  anchor: THREE.Object3D;
  anchorOffset: THREE.Vector3;
}

export interface HallBuild {
  root: THREE.Group;
  obstacles: AABB[];
  interactables: Interactable[];
  machines: SlotMachine[];
  tableGames: TableGames3D;
  roulettes: Array<RouletteSpin & { tableId?: string }>;
  update: (dt: number, elapsed: number, playerX?: number, playerZ?: number) => void;
  dispose: () => void;
}
