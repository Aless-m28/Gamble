import type { RoomDef, RoomDoor, RoomId, RoomBounds, RoomZone } from './rooms';

/**
 * Moteur de plan du Royale Casino (étape 1).
 *
 * Chaque salle est dessinée dans ses coordonnées d'origine (« repère local »).
 * La table `ROOM_PLACEMENT` donne, pour chaque salle, la translation `{ x, z }`
 * et la rotation (en degrés, quart de tour : 0, 90, 180 ou 270) qui l'amènent
 * dans le bâtiment. Aujourd'hui la table est l'identité : toutes les salles
 * restent à leur place actuelle. L'étape 2 changera uniquement cette table et
 * la coque ; les helpers ci-dessous feront suivre bornes, portes, spawns,
 * obstacles, objets interactifs et PNJ.
 *
 * Aucun import Three.js / React : module pur, testable et utilisable par le HUD,
 * la carte et la scène 3D.
 */

export type Rotation = 0 | 90 | 180 | 270;

export interface RoomPlacement {
  /** Translation en X (est) appliquée après la rotation. */
  x: number;
  /** Translation en Z (sud) appliquée après la rotation. */
  z: number;
  /** Rotation autour du centre de la salle, en degrés (quart de tour). */
  rotation: Rotation;
}

export interface Point2 {
  x: number;
  z: number;
}

export interface WorldDoor {
  /** Centre de la porte sur le mur, en coordonnées monde. */
  x: number;
  z: number;
  width: number;
  side: 'north' | 'south' | 'east' | 'west';
}

export interface WorldSpawn {
  x: number;
  z: number;
  yaw: number;
}

export interface TransformableNpc {
  room: RoomZone;
  path?: Array<[number, number]>;
  position?: [number, number];
  yaw?: number;
}

/* ------------------------------------------------------------------ TABLE */

/** Placement de chaque salle. Étape 1 : identité (les salles ne bougent pas encore). */
export const ROOM_PLACEMENT: Readonly<Record<RoomId, RoomPlacement>> = {
  hall: { x: 0, z: 0, rotation: 0 },
  slots: { x: -35, z: -5, rotation: 0 },
  blackjack: { x: 27, z: -5, rotation: 0 },
  poker: { x: 27, z: -5, rotation: 0 },
  roulette: { x: 27, z: -5, rotation: 0 },
  craps: { x: 27, z: -5, rotation: 0 },
  tournaments: { x: 0, z: 25, rotation: 180 },
  vip: { x: 0, z: 25, rotation: 180 },
  social: { x: -3, z: -30, rotation: 180 },
  bar: { x: -99, z: -5, rotation: 0 },
  astral: { x: -32, z: -24, rotation: 270 },
  taverne: { x: -101, z: 25, rotation: 180 },
  prestige: { x: -60.5, z: -52.5, rotation: 270 },
  cabaret: { x: -115, z: -5, rotation: 0 },
  lagoon: { x: -101, z: -5, rotation: 0 },
  belvedere: { x: -91, z: -41, rotation: 90 },
  studio: { x: -103, z: -30, rotation: 180 },
  encheres: { x: -75, z: -61, rotation: 270 },
  neon80: { x: -151, z: -5, rotation: 0 },
  vista: { x: -99, z: -37, rotation: 270 },
  highroller: { x: -120.5, z: -88.5, rotation: 270 },
  stud: { x: -80, z: -5, rotation: 0 },
  turf: { x: -111, z: -49, rotation: 270 },
  cercle: { x: -80, z: 25, rotation: 180 },
};

export const IDENTITY_PLACEMENT: RoomPlacement = { x: 0, z: 0, rotation: 0 };

/* ------------------------------------------------------------------ ÉTAGE (ÉTAPE 3) */

/** Hauteur du sol de l'étage (mezzanine, couloir d'étage et salles du haut). */
export const UPPER_Y = 4.0;

/** Salles déplacées à l'étage : elles gardent leur placement, mais changent de niveau. */
export const UPPER_ROOM_IDS = ['astral', 'vista', 'belvedere', 'highroller', 'turf'] as const;
export type UpperRoomId = (typeof UPPER_ROOM_IDS)[number];

export function isUpperRoom(roomId: RoomId): boolean {
  return (UPPER_ROOM_IDS as readonly string[]).includes(roomId);
}

export function roomLevel(roomId: RoomId): 0 | 1 {
  return isUpperRoom(roomId) ? 1 : 0;
}

export function roomFloorY(roomId: RoomId): number {
  return isUpperRoom(roomId) ? UPPER_Y : 0;
}

export function placementFor(roomId: RoomId): RoomPlacement {
  return ROOM_PLACEMENT[roomId] ?? IDENTITY_PLACEMENT;
}

/* ------------------------------------------------------------------ ROTATIONS */

function rad(rotation: number): number {
  return (rotation * Math.PI) / 180;
}

/** Fait tourner un vecteur (x, z) autour de l'origine (rotation autour de l'axe Y, vers le haut). */
export function rotateVector(x: number, z: number, rotation: number): Point2 {
  const a = rad(rotation);
  const c = Math.round(Math.cos(a) * 1e12) / 1e12;
  const s = Math.round(Math.sin(a) * 1e12) / 1e12;
  return { x: x * c + z * s, z: -x * s + z * c };
}

/** Applique la rotation puis la translation d'un placement à un point. */
export function applyPlacement(x: number, z: number, placement: RoomPlacement): Point2 {
  const p = rotateVector(x, z, placement.rotation);
  return { x: p.x + placement.x, z: p.z + placement.z };
}

/** Transforme un point exprimé dans le repère local d'une salle vers le monde. */
export function localToWorld(room: RoomDef, x: number, z: number, placement: RoomPlacement = placementFor(room.id)): Point2 {
  return transformPointAroundCenter(room.bounds, x, z, placement);
}

/** Opération inverse : point monde → repère local d'une salle. */
export function worldToLocal(room: RoomDef, x: number, z: number, placement: RoomPlacement = placementFor(room.id)): Point2 {
  const p = placement;
  const b = room.bounds;
  const center = transformPointAroundCenter(b, (b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2, p);
  const q = rotateVector(x - center.x, z - center.z, -p.rotation);
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  return { x: q.x + cx, z: q.z + cz };
}

/** Orientation (yaw Three.js, radians) après rotation de la salle. */
export function transformYaw(yaw: number, rotation: number): number {
  return yaw + rad(rotation);
}

/* ------------------------------------------------------------------ BORNES */

/**
 * Transforme un rectangle de bornes (repère local) vers le monde.
 * La salle tourne autour de son centre local : les coins sont tournés puis
 * translatés, et on prend le rectangle englobant.
 */
export function transformBounds(bounds: RoomBounds, placement: RoomPlacement): RoomBounds {
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cz = (bounds.minZ + bounds.maxZ) / 2;
  const corners: Array<[number, number]> = [
    [bounds.minX, bounds.minZ],
    [bounds.minX, bounds.maxZ],
    [bounds.maxX, bounds.minZ],
    [bounds.maxX, bounds.maxZ],
  ];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [lx, lz] of corners) {
    // Rotation autour du centre de la salle, puis translation.
    const r = rotateVector(lx - cx, lz - cz, placement.rotation);
    const wx = r.x + cx + placement.x;
    const wz = r.z + cz + placement.z;
    minX = Math.min(minX, wx);
    maxX = Math.max(maxX, wx);
    minZ = Math.min(minZ, wz);
    maxZ = Math.max(maxZ, wz);
  }
  return { minX, maxX, minZ, maxZ };
}

/** Bornes monde d'une salle d'après la table de placement. */
export function placedBounds(room: RoomDef): RoomBounds {
  return transformBounds(room.bounds, placementFor(room.id));
}

/* ------------------------------------------------------------------ PORTES */

/** Direction, depuis le couloir, vers le côté où se trouve la salle (repère local). */
const SIDE_DIR: Record<RoomDoor['side'], [number, number]> = {
  north: [0, -1],
  south: [0, 1],
  west: [-1, 0],
  east: [1, 0],
};

/** Normale sortante d'une porte (de la salle vers le couloir), en repère local. */
export function doorOutwardNormal(side: RoomDoor['side'], rotation: number): [number, number] {
  const d = SIDE_DIR[side];
  const v = rotateVector(d[0], d[1], rotation);
  return [-v.x, -v.z];
}

function sideFromDir(dx: number, dz: number): RoomDoor['side'] {
  if (Math.abs(dx) > Math.abs(dz)) return dx > 0 ? 'east' : 'west';
  return dz > 0 ? 'south' : 'north';
}

/**
 * Transforme une porte de salle vers le monde : centre sur le mur (X local sur
 * le mur nord/sud), largeur conservée, côté tourné comme la salle.
 */
export function transformDoor(room: RoomDef, placement: RoomPlacement): WorldDoor {
  // Une salle « north » est au nord du couloir : sa porte est sur son mur sud (maxZ).
  const wallZ = room.door.side === 'north' ? room.bounds.maxZ : room.bounds.minZ;
  const world = transformPointAroundCenter(room.bounds, room.door.x, wallZ, placement);
  const [dx, dz] = SIDE_DIR[room.door.side];
  const dir = rotateVector(dx, dz, placement.rotation);
  return {
    x: world.x,
    z: world.z,
    width: room.door.width,
    side: sideFromDir(dir.x, dir.z),
  };
}

/** Applique le placement (rotation autour du centre de la salle + translation) à un point local. */
export function transformPointAroundCenter(
  bounds: RoomBounds,
  x: number,
  z: number,
  placement: RoomPlacement,
): Point2 {
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cz = (bounds.minZ + bounds.maxZ) / 2;
  const r = rotateVector(x - cx, z - cz, placement.rotation);
  return { x: r.x + cx + placement.x, z: r.z + cz + placement.z };
}

/* ------------------------------------------------------------------ SPAWNS */

/** Transforme le point d'arrivée d'une salle (position + orientation du regard). */
export function transformSpawn(spawn: WorldSpawn, bounds: RoomBounds, placement: RoomPlacement): WorldSpawn {
  const p = transformPointAroundCenter(bounds, spawn.x, spawn.z, placement);
  return {
    x: p.x,
    z: p.z,
    yaw: transformYaw(spawn.yaw, placement.rotation),
  };
}

/** Spawn monde d'une salle d'après la table de placement. */
export function placedSpawn(room: RoomDef): WorldSpawn {
  return transformSpawn(room.spawn, room.bounds, placementFor(room.id));
}

/* ------------------------------------------------------------------ OBSTACLES / INTERACTIFS */

export interface WorldAabb {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Transforme une boîte de collision d'une salle (coins tournés autour du centre de la salle). */
export function transformObstacle(obstacle: WorldAabb, bounds: RoomBounds, placement: RoomPlacement): WorldAabb {
  const a = transformPointAroundCenter(bounds, obstacle.minX, obstacle.minZ, placement);
  const b = transformPointAroundCenter(bounds, obstacle.maxX, obstacle.minZ, placement);
  const c = transformPointAroundCenter(bounds, obstacle.minX, obstacle.maxZ, placement);
  const d = transformPointAroundCenter(bounds, obstacle.maxX, obstacle.maxZ, placement);
  return {
    minX: Math.min(a.x, b.x, c.x, d.x),
    maxX: Math.max(a.x, b.x, c.x, d.x),
    minZ: Math.min(a.z, b.z, c.z, d.z),
    maxZ: Math.max(a.z, b.z, c.z, d.z),
  };
}

export function transformObstacles(
  obstacles: WorldAabb[],
  bounds: RoomBounds,
  placement: RoomPlacement,
): WorldAabb[] {
  return obstacles.map((o) => transformObstacle(o, bounds, placement));
}

export interface TransformableAnchor {
  position: { x: number; y: number; z: number; set(x: number, y: number, z: number): void };
}

export interface TransformableInteractable {
  anchor: TransformableAnchor;
  anchorOffset: { x: number; y: number; z: number; set(x: number, y: number, z: number): void };
}

/**
 * Transforme un objet interactif d'une salle. L'ancre appartient au groupe de
 * la salle ; on tourne son décalage et on applique le placement à sa position.
 */
export function transformInteractable<T extends TransformableInteractable>(
  item: T,
  bounds: RoomBounds,
  placement: RoomPlacement,
): T {
  const p = item.anchor.position;
  const world = transformPointAroundCenter(bounds, p.x, p.z, placement);
  item.anchor.position.set(world.x, p.y, world.z);
  const off = item.anchorOffset;
  const ro = rotateVector(off.x, off.z, placement.rotation);
  item.anchorOffset.set(ro.x, off.y, ro.z);
  return item;
}

export function transformInteractables<T extends TransformableInteractable>(
  items: T[],
  bounds: RoomBounds,
  placement: RoomPlacement,
): T[] {
  return items.map((item) => transformInteractable(item, bounds, placement));
}

/* ------------------------------------------------------------------ PNJ */

/** Transforme la définition d'un PNJ (chemin, position, orientation) selon le placement de sa salle. */
export function transformNpcDef<T extends TransformableNpc>(
  def: T,
  bounds: RoomBounds,
  placement: RoomPlacement,
): T {
  const out: T = { ...def };
  const map = (x: number, z: number): [number, number] => {
    const p = transformPointAroundCenter(bounds, x, z, placement);
    return [p.x, p.z];
  };
  if (def.path) out.path = def.path.map(([x, z]) => map(x, z));
  if (def.position) out.position = map(def.position[0], def.position[1]);
  if (def.yaw !== undefined) out.yaw = transformYaw(def.yaw, placement.rotation);
  return out;
}

/** Transforme une liste de PNJ : chaque PNJ suit le placement de sa salle (couloir = identité). */
export function transformNpcDefs<T extends TransformableNpc>(
  defs: T[],
  boundsFor: (room: RoomId) => RoomBounds | undefined,
): T[] {
  return defs.map((def) => {
    if (def.room === 'corridor') return def;
    const bounds = boundsFor(def.room);
    if (!bounds) return def;
    return transformNpcDef(def, bounds, placementFor(def.room));
  });
}

/* ------------------------------------------------------------------ SALLE COMPLÈTE */

export interface WorldRoomState {
  bounds: RoomBounds;
  door: WorldDoor;
  spawn: WorldSpawn;
}

/** État monde d'une salle : bornes, porte et spawn transformés par la table. */
export function worldRoomState(room: RoomDef): WorldRoomState {
  const placement = placementFor(room.id);
  return {
    bounds: transformBounds(room.bounds, placement),
    door: transformDoor(room, placement),
    spawn: transformSpawn(room.spawn, room.bounds, placement),
  };
}
