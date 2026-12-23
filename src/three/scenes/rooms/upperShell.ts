import * as THREE from 'three';
import {
  BUILDING,
  ELEVATOR_DOOR,
  ELEVATOR_SHAFT,
  HALL_NORTH_OPENING,
  MEZZANINE,
  ROOM_LIST,
  STAIR,
  STAIR_STEPS,
  UPPER_CORRIDOR_RECTS,
  UPPER_Y,
} from '../../../data/rooms';
import {
  doorOutwardNormal,
  isUpperRoom,
  placementFor,
  placedBounds,
  transformDoor,
} from '../../../data/roomPlacement';
import { audio } from '../../../audio';
import type { SceneKit } from './kit';
import { SceneKit as Kit } from './kit';
import { roomArt } from './artDirection';

const T = BUILDING.wallThickness;
const H = BUILDING.roomHeight;
const DOOR_H = BUILDING.doorHeight;
const UPPER_CEILING = 3.8;

export interface ElevatorApi {
  /** Appel ou montée/descente selon que le joueur est dans la cabine ou dehors. */
  interact(x: number, z: number, y?: number): void;
  update(dt: number): void;
  isInside(x: number, z: number): boolean;
  cabinY(): number;
  floor(): 0 | 1;
  isMoving(): boolean;
  doorOpenFraction(): number;
}

/** Ascenseur fonctionnel : appel (E), portes animées, cabine qui monte, portes qui s'ouvrent. */
class Elevator implements ElevatorApi {
  private state: 'idle' | 'opening' | 'open' | 'closing' | 'moving' = 'idle';
  private currentFloor: 0 | 1 = 0;
  private cabin = 0;
  private open = 0;
  private targetFloor: 0 | 1 = 0;
  private rideAfterClose = false;
  private readonly leaves: THREE.Object3D[] = [];
  private readonly cabinFloorMesh: THREE.Mesh;
  private readonly indicator: THREE.Mesh;
  private readonly doorObstacle: { enabled?: boolean };

  constructor(
    kit: SceneKit,
    group: THREE.Group,
    mats: SceneKit['mats'],
    doorObstacle: { enabled?: boolean },
  ) {
    this.doorObstacle = doorObstacle;
    const B = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(kit.geo(new THREE.BoxGeometry(w, h, d)), mat);
      m.position.set(x, y, z);
      m.castShadow = false;
      m.receiveShadow = true;
      group.add(m);
      return m;
    };
    const S = ELEVATOR_SHAFT;
    const facade = kit.mat({ color: 0x1d1a26, roughness: 0.65, metalness: 0.25 });
    const gold = mats.gold;
    // Parois de la cage (ouverture sur le mur est, entre z 7.9 et 8.9).
    B(T, H, S.maxZ - S.minZ, facade, S.minX - T / 2, H / 2, (S.minZ + S.maxZ) / 2);
    B(S.maxX - S.minX, H, T, facade, (S.minX + S.maxX) / 2, H / 2, S.minZ - T / 2);
    B(S.maxX - S.minX, H, T, facade, (S.minX + S.maxX) / 2, H / 2, S.maxZ + T / 2);
    // Montants est de part et d'autre de la porte, aux deux niveaux.
    const doorH = 2.5;
    for (const level of [0, 1]) {
      const y0 = level * UPPER_Y;
      const sideZ = S.maxZ - ELEVATOR_DOOR.maxZ;
      const sideZ2 = ELEVATOR_DOOR.minZ - S.minZ;
      B(T, doorH + 0.5, sideZ, facade, S.maxX + T / 2, y0 + (doorH + 0.5) / 2, ELEVATOR_DOOR.maxZ + sideZ / 2);
      B(T, doorH + 0.5, sideZ2, facade, S.maxX + T / 2, y0 + (doorH + 0.5) / 2, S.minZ + sideZ2 / 2);
      B(T + 0.12, 0.22, S.maxZ - S.minZ + 0.2, gold, S.maxX + T / 2, y0 + doorH + 0.42, (S.minZ + S.maxZ) / 2);
      for (const z of [ELEVATOR_DOOR.minZ - 0.06, ELEVATOR_DOOR.maxZ + 0.06]) {
        B(0.14, doorH + 0.3, 0.14, gold, S.maxX + 0.06, y0 + (doorH + 0.3) / 2, z);
      }
    }
    // Portes coulissantes vitrées (groupe dynamique, animées).
    for (const level of [0, 1]) {
      const y0 = level * UPPER_Y;
      const g = new THREE.Group();
      g.name = `ElevatorDoors_${level}`;
      g.userData.dynamic = true;
      group.add(g);
      const leafW = (ELEVATOR_DOOR.maxZ - ELEVATOR_DOOR.minZ) / 2;
      for (const side of [-1, 1]) {
        const hinge = new THREE.Group();
        hinge.position.set(S.maxX + 0.05, y0 + doorH / 2, (ELEVATOR_DOOR.minZ + ELEVATOR_DOOR.maxZ) / 2 + side * leafW / 2);
        g.add(hinge);
        const leaf = new THREE.Mesh(
          kit.geo(new THREE.BoxGeometry(0.08, doorH - 0.08, leafW - 0.05)),
          kit.mat({ color: 0xc9a24b, roughness: 0.32, metalness: 0.75, emissive: 0x3a2508, emissiveIntensity: 0.25 }),
        );
        leaf.userData.dynamic = true;
        hinge.add(leaf);
        const pane = new THREE.Mesh(
          kit.geo(new THREE.BoxGeometry(0.1, doorH - 0.9, leafW - 0.34)),
          mats.glass,
        );
        pane.userData.dynamic = true;
        hinge.add(pane);
        hinge.userData.side = side;
        hinge.userData.openZ = side * 0.46;
        this.leaves.push(hinge);
      }
      // Indicateur lumineux au-dessus de la porte.
      const ind = new THREE.Mesh(
        kit.geo(new THREE.BoxGeometry(0.12, 0.22, 1.0)),
        kit.mat({ color: 0xffe9a8, emissive: 0xffcf6a, emissiveIntensity: 0.9, roughness: 0.4 }),
      );
      ind.position.set(S.maxX + 0.12, y0 + doorH + 0.45, (S.minZ + S.maxZ) / 2);
      group.add(ind);
      if (level === 0) {
        const anchor = this as unknown as { indicator?: THREE.Mesh };
        anchor.indicator = ind;
      }
    }
    // Cabine mobile : plancher et plafond, déplacés avec la hauteur `cabin`.
    const cab = new THREE.Mesh(
      kit.geo(new THREE.BoxGeometry(S.maxX - S.minX - 0.3, 0.12, S.maxZ - S.minZ - 0.3)),
      kit.mat({ color: 0x2a2632, roughness: 0.55, metalness: 0.35 }),
    );
    cab.position.set((S.minX + S.maxX) / 2, 0.02, (S.minZ + S.maxZ) / 2);
    cab.receiveShadow = true;
    group.add(cab);
    this.cabinFloorMesh = cab;
    const cabLight = new THREE.Mesh(
      kit.geo(new THREE.BoxGeometry(0.8, 0.06, 0.8)),
      kit.mat({ color: 0xfff0c8, emissive: 0xffe3a0, emissiveIntensity: 0.85, roughness: 0.4 }),
    );
    cabLight.position.set((S.minX + S.maxX) / 2, UPPER_Y - 0.3, (S.minZ + S.maxZ) / 2);
    const lightHolder = new THREE.Group();
    lightHolder.userData.dynamic = true;
    group.add(lightHolder);
    lightHolder.add(cabLight);
    this.indicator = lightHolder as unknown as THREE.Mesh;
    // Interrupteurs / interactables aux deux niveaux.
    const labelCall = '🛗 Appeler l’ascenseur';
    kit.interactable({ id: 'elevator-call-ground', label: labelCall, elevatorAction: 'call' }, S.maxX + 0.55, 1.3, (S.minZ + S.maxZ) / 2);
    kit.interactable({ id: 'elevator-call-upper', label: labelCall, elevatorAction: 'call' }, S.maxX + 0.55, UPPER_Y + 1.3, (S.minZ + S.maxZ) / 2);
    kit.interactable({ id: 'elevator-go-ground', label: '🛗 Monter à l’étage', elevatorAction: 'go' }, (S.minX + S.maxX) / 2, 1.3, (S.minZ + S.maxZ) / 2);
    kit.interactable({ id: 'elevator-go-upper', label: '🛗 Descendre au rez-de-chaussée', elevatorAction: 'go' }, (S.minX + S.maxX) / 2, UPPER_Y + 1.3, (S.minZ + S.maxZ) / 2);
  }

  isInside(x: number, z: number): boolean {
    const S = ELEVATOR_SHAFT;
    return x >= S.minX + 0.18 && x <= S.maxX - 0.18 && z >= S.minZ + 0.22 && z <= S.maxZ - 0.22;
  }

  cabinY(): number {
    return this.cabin;
  }

  floor(): 0 | 1 {
    return this.currentFloor;
  }

  isMoving(): boolean {
    return this.state === 'moving';
  }

  doorOpenFraction(): number {
    return this.open;
  }

  interact(x: number, z: number, y = 0): void {
    const inside = this.isInside(x, z);
    if (!inside) {
      // Appel depuis le palier : la cabine vient au besoin, puis les portes s'ouvrent.
      if (this.state !== 'idle' && this.state !== 'open') return;
      const playerFloor: 0 | 1 = y > UPPER_Y * 0.5 ? 1 : 0;
      audio.click();
      if (this.currentFloor !== playerFloor) {
        this.targetFloor = playerFloor;
        this.rideAfterClose = false;
        this.state = 'closing';
        this.open = 0.2;
      } else {
        this.state = 'opening';
      }
      return;
    }
    // Dans la cabine : fermeture puis montée ou descente.
    if (this.state !== 'open') return;
    this.targetFloor = this.currentFloor === 0 ? 1 : 0;
    this.rideAfterClose = true;
    this.state = 'closing';
    audio.click();
  }

  update(dt: number): void {
    const speed = dt > 0 ? dt : 0.016;
    if (this.state === 'opening') {
      this.open = Math.min(1, this.open + speed / 0.65);
      if (this.open >= 1) {
        this.state = 'open';
        if (!this.rideAfterClose) audio.relaxChime();
      }
    } else if (this.state === 'closing') {
      this.open = Math.max(0, this.open - speed / 0.55);
      if (this.open <= 0) {
        if (this.rideAfterClose) {
          this.rideAfterClose = false;
          this.state = 'moving';
          audio.click();
        } else if (this.targetFloor !== this.currentFloor) {
          this.state = 'moving';
        } else {
          this.state = 'idle';
        }
      }
    } else if (this.state === 'moving') {
      const targetY = this.targetFloor * UPPER_Y;
      const dir = Math.sign(targetY - this.cabin);
      const nextY = this.cabin + dir * (UPPER_Y / 1.6) * speed;
      this.cabin = dir > 0 ? Math.min(targetY, nextY) : Math.max(targetY, nextY);
      if (Math.abs(this.cabin - targetY) < 1e-3) {
        this.cabin = targetY;
        this.currentFloor = this.targetFloor;
        this.state = 'opening';
        audio.relaxChime();
      }
    }
    // Position des portes (deux niveaux) et plancher de cabine.
    const zc = (ELEVATOR_DOOR.minZ + ELEVATOR_DOOR.maxZ) / 2;
    for (const leaf of this.leaves) {
      const side = leaf.userData.side as number;
      const leafW = (ELEVATOR_DOOR.maxZ - ELEVATOR_DOOR.minZ) / 2;
      leaf.position.z = zc + side * (leafW / 2 + this.open * 0.46);
    }
    this.cabinFloorMesh.position.y = this.cabin + 0.02;
    this.indicator.position.y = this.cabin - (this.currentFloor === 1 ? 0.3 : UPPER_Y - 0.3) + (this.currentFloor === 1 ? 0 : 0);
    this.doorObstacle.enabled = this.open < 0.5;
  }
}

const overlapX = (a: { minX: number; maxX: number }, b: { minX: number; maxX: number }) => Math.max(a.minX, b.minX) <= Math.min(a.maxX, b.maxX) + 0.01;
const overlapZ = (a: { minZ: number; maxZ: number }, b: { minZ: number; maxZ: number }) => Math.max(a.minZ, b.minZ) <= Math.min(a.maxZ, b.maxZ) + 0.01;

/**
 * Étage praticable : mezzanine, escalier, ascenseur, couloir d'étage et portes des
 * salles du haut. Retourne le contrôleur d'ascenseur.
 */
export function buildUpperShell(kit: SceneKit, ROOM_SIGN: Record<string, { main: string; sub: string }>): ElevatorApi {
  const root = kit.root;
  const mats = kit.mats;

  // ================================================================ MEZZANINE, ESCALIER, ASCENSEUR
  const mezzanine = new THREE.Group();
  mezzanine.name = 'Mezzanine';
  mezzanine.userData.dynamic = true;
  root.add(mezzanine);
  const mk = new Kit({ mats, preset: kit.preset, obstacles: kit.obstacles, interactables: kit.interactables, geos: kit.geos, extras: kit.extras, root: mezzanine, lightBudget: 4 });
  const stone = mk.mat({ color: 0x2b2530, roughness: 0.62, metalness: 0.18 });
  const gold = mats.gold;
  const railGlass = mk.mat({ color: 0xffdf9e, transparent: true, opacity: 0.16, roughness: 0.2, metalness: 0.1 });
  const addObs = (minX: number, maxX: number, minZ: number, maxZ: number, level?: 0 | 1) => {
    kit.obstacles.push({ minX: Math.min(minX, maxX), maxX: Math.max(minX, maxX), minZ: Math.min(minZ, maxZ), maxZ: Math.max(minZ, maxZ), level });
  };

  // Dalle de mezzanine (deux parties autour de la cage d'ascenseur), bord doré.
  const slabH = 0.24;
  mk.box(MEZZANINE.maxX - MEZZANINE.minX, slabH, 7.4 - MEZZANINE.minZ, stone, (MEZZANINE.minX + MEZZANINE.maxX) / 2, UPPER_Y - slabH / 2, (MEZZANINE.minZ + 7.4) / 2, { cast: false });
  mk.box(MEZZANINE.maxX - ELEVATOR_SHAFT.maxX, slabH, MEZZANINE.maxZ - 7.4, stone, (ELEVATOR_SHAFT.maxX + MEZZANINE.maxX) / 2, UPPER_Y - slabH / 2, (7.4 + MEZZANINE.maxZ) / 2, { cast: false });
  mk.box(MEZZANINE.maxX - MEZZANINE.minX, 0.03, 0.1, gold, (MEZZANINE.minX + MEZZANINE.maxX) / 2, UPPER_Y + 0.015, MEZZANINE.maxZ - 0.05, { cast: false });
  mk.box(0.1, 0.03, MEZZANINE.maxZ - MEZZANINE.minZ, gold, MEZZANINE.minX + 0.05, UPPER_Y + 0.015, (MEZZANINE.minZ + MEZZANINE.maxZ) / 2, { cast: false });
  mk.box(0.1, 0.03, MEZZANINE.maxZ - MEZZANINE.minZ, gold, MEZZANINE.maxX - 0.05, UPPER_Y + 0.015, (MEZZANINE.minZ + MEZZANINE.maxZ) / 2, { cast: false });
  // Tapis de mezzanine.
  mk.box(5.0, 0.02, 5.6, mk.mat({ color: 0x6e1526, roughness: 0.95 }), 1.2, UPPER_Y + 0.022, 6.2, { cast: false });

  // Garde-corps sur toute la longueur ouverte (bord sud), avec l'ouverture de l'escalier.
  const railSegments: Array<[number, number]> = [
    [MEZZANINE.minX, STAIR.minX - 0.12],
    [STAIR.maxX + 0.12, MEZZANINE.maxX],
  ];
  for (const [a, b] of railSegments) {
    if (b - a < 0.1) continue;
    const len = b - a;
    const cx = (a + b) / 2;
    const zr = MEZZANINE.maxZ - 0.12;
    mk.box(len, 0.07, 0.07, gold, cx, UPPER_Y + 1.08, zr, { cast: false });
    mk.box(len, 0.84, 0.05, railGlass, cx, UPPER_Y + 0.56, zr, { cast: false });
    mk.box(len, 0.08, 0.12, gold, cx, UPPER_Y + 0.1, zr, { cast: false });
    const posts = Math.max(2, Math.ceil(len / 1.5) + 1);
    for (let i = 0; i < posts; i++) {
      const px = a + (len * i) / (posts - 1);
      mk.box(0.07, 1.08, 0.07, gold, px, UPPER_Y + 0.54, zr, { cast: false });
    }
    addObs(a, b, zr - 0.12, zr + 0.12, 1);
  }

  // Escalier praticable (16 marches, du sud vers le nord).
  const steps = STAIR_STEPS;
  const rise = UPPER_Y / steps;
  const run = (STAIR.bottomZ - STAIR.topZ) / steps;
  for (let i = 0; i < steps; i++) {
    const topY = rise * (i + 1);
    const z0 = STAIR.bottomZ - (i + 1) * run;
    const zc = z0 + run / 2;
    mk.box(STAIR.maxX - STAIR.minX, topY, run + 0.02, stone, (STAIR.minX + STAIR.maxX) / 2, topY / 2, zc);
    mk.box(STAIR.maxX - STAIR.minX - 0.08, 0.025, 0.06, gold, (STAIR.minX + STAIR.maxX) / 2, topY + 0.012, z0 + 0.08, { cast: false });
  }
  // Balustrades latérales de l'escalier (collision sur les deux niveaux).
  for (const sx of [STAIR.minX, STAIR.maxX]) {
    mk.box(0.12, 0.22, STAIR.bottomZ - STAIR.topZ, stone, sx, UPPER_Y * 0.5, (STAIR.topZ + STAIR.bottomZ) / 2);
    for (let i = 0; i <= 4; i++) {
      const z = STAIR.topZ + ((STAIR.bottomZ - STAIR.topZ) * i) / 4;
      const y = UPPER_Y * (1 - i / 4);
      mk.box(0.08, 1.0, 0.08, gold, sx, y + 0.5, z, { cast: false });
    }
    // Rampe inclinée (deux tronçons pour suivre la pente).
    for (let i = 0; i < 2; i++) {
      const segLen = Math.hypot((STAIR.bottomZ - STAIR.topZ) / 2, UPPER_Y / 2);
      const rail = mk.box(0.08, 0.07, segLen, gold, sx, UPPER_Y * (1 - (i + 0.5) / 2) + 1.04, STAIR.topZ + ((STAIR.bottomZ - STAIR.topZ) * (i + 0.5)) / 2, { cast: false });
      rail.rotation.x = Math.atan2(UPPER_Y, (STAIR.bottomZ - STAIR.topZ));
    }
    addObs(sx - 0.1, sx + 0.1, STAIR.topZ, STAIR.bottomZ, undefined);
  }

  // Ascenseur : cage fixe, portes animées, cabine mobile.
  const doorObs = { minX: ELEVATOR_SHAFT.maxX - 0.06, maxX: ELEVATOR_SHAFT.maxX + 0.16, minZ: ELEVATOR_DOOR.minZ, maxZ: ELEVATOR_DOOR.maxZ, level: undefined as 0 | 1 | undefined, enabled: true };
  kit.obstacles.push(doorObs);
  const S = ELEVATOR_SHAFT;
  addObs(S.minX - 0.25, S.minX + 0.05, S.minZ, S.maxZ, undefined);
  addObs(S.minX, S.maxX, S.minZ - 0.25, S.minZ + 0.05, undefined);
  addObs(S.minX, S.maxX, S.maxZ - 0.05, S.maxZ + 0.25, undefined);
  addObs(S.maxX - 0.02, S.maxX + 0.25, S.minZ, ELEVATOR_DOOR.minZ, undefined);
  addObs(S.maxX - 0.02, S.maxX + 0.25, ELEVATOR_DOOR.maxZ, S.maxZ, undefined);
  const elevator = new Elevator(mk, mezzanine, mats, doorObs);

  // Lumières de la mezzanine.
  mk.pointLight(0xffe4c0, 5.2, 14, -4, UPPER_Y + 2.0, 6);
  mk.pointLight(0xffe4c0, 5.2, 14, 5, UPPER_Y + 2.0, 6);

  // ================================================================ ÉTAGE : COULOIR, MURS, PORTES, ENSEIGNES
  const upper = new THREE.Group();
  upper.name = 'UpperComplex';
  upper.userData.dynamic = true;
  root.add(upper);
  const uk = new Kit({ mats, preset: kit.preset, obstacles: kit.obstacles, interactables: kit.interactables, geos: kit.geos, extras: kit.extras, root: upper, lightBudget: 6 });
  const ceilingMat = uk.mat({ color: 0x08070c, roughness: 0.96, metalness: 0.02 });
  const wallMat = mats.blackMarble;
  const floorMat = uk.track(mats.blackMarble.clone());
  floorMat.color.set(0x7a7486);
  floorMat.roughness = 0.72;
  const corridorMat = uk.track(mats.carpet.clone());
  corridorMat.color.set(0x53324a);
  corridorMat.roughness = 0.92;
  const EY = UPPER_Y;

  // Sols, plafonds et tapis du couloir d'étage.
  for (const rect of UPPER_CORRIDOR_RECTS) {
    const w = rect.maxX - rect.minX;
    const d = rect.maxZ - rect.minZ;
    const cx = (rect.minX + rect.maxX) / 2;
    const cz = (rect.minZ + rect.maxZ) / 2;
    uk.plane(w, d, floorMat, cx, EY + 0.012, cz, -Math.PI / 2);
    uk.plane(w, d, ceilingMat, cx, EY + UPPER_CEILING, cz, Math.PI / 2);
    if (rect.id === 'north') uk.box(2.4, 0.02, d - 2, corridorMat, cx, EY + 0.026, cz, { cast: false });
    else uk.box(w - 2, 0.02, 2.4, corridorMat, cx, EY + 0.026, cz, { cast: false });
  }

  // Murs de l'étage : hall (enveloppe visible à l'étage), couloirs, ouvertures.
  const EPS = 0.02;
  const upperRoomDoors = ROOM_LIST.filter((r) => isUpperRoom(r.id)).map((r) => {
    const placement = placementFor(r.id);
    return { id: r.id, door: transformDoor(r, placement), n: doorOutwardNormal(r.door.side, placement.rotation) };
  });
  const addUpperWallX = (z: number, x1: number, x2: number, level: 0 | 1 = 1, yBase = 0) => {
    if (x2 - x1 <= EPS) return;
    uk.box(x2 - x1, H, T, wallMat, (x1 + x2) / 2, yBase + H / 2, z, { cast: false });
    kit.obstacles.push({ minX: x1, maxX: x2, minZ: z - T / 2, maxZ: z + T / 2, level });
  };
  const addUpperWallZ = (x: number, z1: number, z2: number, level: 0 | 1 = 1, yBase = 0) => {
    if (z2 - z1 <= EPS) return;
    uk.box(T, H, z2 - z1, wallMat, x, yBase + H / 2, (z1 + z2) / 2, { cast: false });
    kit.obstacles.push({ minX: x - T / 2, maxX: x + T / 2, minZ: z1, maxZ: z2, level });
  };
  const wallSegments = (lo: number, hi: number, openings: Array<[number, number]>, add: (a: number, b: number) => void) => {
    const sorted = openings
      .map(([a, b]) => [Math.max(lo, Math.min(a, b)), Math.min(hi, Math.max(a, b))] as [number, number])
      .filter(([a, b]) => b > a)
      .sort((a, b) => a[0] - b[0]);
    let cursor = lo;
    for (const [a, b] of sorted) {
      if (a > cursor + EPS) add(cursor, a);
      cursor = Math.max(cursor, b);
    }
    if (hi > cursor + EPS) add(cursor, hi);
  };

  // Enveloppe du hall visible à l'étage (quand la coque du rez est masquée).
  {
    const hb = { minX: -16, maxX: 16, minZ: 3, maxZ: 22 };
    wallSegments(hb.minX, hb.maxX, [[HALL_NORTH_OPENING.minX, HALL_NORTH_OPENING.maxX]], (a, b) => addUpperWallX(hb.minZ, a, b));
    addUpperWallX(hb.maxZ, hb.minX, hb.maxX);
    addUpperWallZ(hb.minX, hb.minZ, hb.maxZ);
    addUpperWallZ(hb.maxX, hb.minZ, hb.maxZ);
  }

  // Murs des couloirs d'étage.
  for (const rect of UPPER_CORRIDOR_RECTS) {
    const openings = (edge: 'north' | 'south' | 'west' | 'east'): Array<[number, number]> => {
      const out: Array<[number, number]> = [];
      for (const { door, n } of upperRoomDoors) {
        const half = door.width / 2;
        if (edge === 'north' && Math.abs(door.z - rect.minZ) < EPS && n[1] > 0) out.push([door.x - half, door.x + half]);
        if (edge === 'south' && Math.abs(door.z - rect.maxZ) < EPS && n[1] < 0) out.push([door.x - half, door.x + half]);
        if (edge === 'west' && Math.abs(door.x - rect.minX) < EPS && n[0] > 0) out.push([door.z - half, door.z + half]);
        if (edge === 'east' && Math.abs(door.x - rect.maxX) < EPS && n[0] < 0) out.push([door.z - half, door.z + half]);
      }
      // Jonctions internes à l'étage.
      for (const o of UPPER_CORRIDOR_RECTS) {
        if (o === rect) continue;
        if (edge === 'north' && Math.abs(o.maxZ - rect.minZ) < EPS && overlapX(rect, o)) out.push([Math.max(rect.minX, o.minX), Math.min(rect.maxX, o.maxX)]);
        if (edge === 'south' && Math.abs(o.minZ - rect.maxZ) < EPS && overlapX(rect, o)) out.push([Math.max(rect.minX, o.minX), Math.min(rect.maxX, o.maxX)]);
        if (edge === 'west' && Math.abs(o.maxX - rect.minX) < EPS && overlapZ(rect, o)) out.push([Math.max(rect.minZ, o.minZ), Math.min(rect.maxZ, o.maxZ)]);
        if (edge === 'east' && Math.abs(o.minX - rect.maxX) < EPS && overlapZ(rect, o)) out.push([Math.max(rect.minZ, o.minZ), Math.min(rect.maxZ, o.maxZ)]);
      }
      // Ouverture sud de la rotonde d'étage vers la mezzanine (alignée sur la porte du hall).
      if (rect.id === 'hub' && edge === 'south') out.push([HALL_NORTH_OPENING.minX, HALL_NORTH_OPENING.maxX]);
      return out;
    };
    wallSegments(rect.minX, rect.maxX, openings('north'), (a, b) => addUpperWallX(rect.minZ, a, b));
    wallSegments(rect.minX, rect.maxX, openings('south'), (a, b) => addUpperWallX(rect.maxZ, a, b));
    wallSegments(rect.minZ, rect.maxZ, openings('west'), (a, b) => addUpperWallZ(rect.minX, a, b));
    wallSegments(rect.minZ, rect.maxZ, openings('east'), (a, b) => addUpperWallZ(rect.maxX, a, b));
  }

  // Portes et enseignes des salles de l'étage.
  for (const room of ROOM_LIST) {
    if (!isUpperRoom(room.id)) continue;
    const placement = placementFor(room.id);
    const door = transformDoor(room, placement);
    const n = doorOutwardNormal(room.door.side, placement.rotation);
    const half = door.width / 2;
    const yaw = Math.atan2(n[0], n[1]);
    const g = uk.group(door.x, EY, door.z, yaw);
    for (const sx of [-1, 1]) {
      uk.box(0.16, DOOR_H + 0.12, 0.62, gold, sx * (half + 0.09), (DOOR_H + 0.12) / 2, 0, { parent: g, cast: false });
      uk.box(half * 2 - 0.1, 0.1, 0.12, gold, 0, DOOR_H - 0.5, 0, { parent: g, cast: false });
    }
    uk.box(door.width + 0.42, 0.14, 0.68, gold, 0, DOOR_H + 0.1, 0, { parent: g, cast: false });
    const sign = ROOM_SIGN[room.id];
    if (!sign) continue;
    const b = placedBounds(room);
    const wallSpan = Math.abs(n[0]) > Math.abs(n[1]) ? b.maxZ - b.minZ : b.maxX - b.minX;
    const signW = Math.max(1.4, Math.min(3.8, wallSpan - 3));
    const signH = signW * 0.28;
    const art = roomArt(room.id);
    uk.sign([sign.main], sign.sub, signW, signH, [door.x + n[0] * (T / 2 + 0.04), EY + 3.86, door.z + n[1] * (T / 2 + 0.04)], yaw, {
      emissive: 0.72,
      color: art.signColor,
      subColor: art.signSubColor,
      frame: false,
    });
  }

  // Repères de l'escalier et de l'ascenseur.
  uk.sign(['ÉTAGE'], 'MEZZANINE · SALLES 15, 19, 20, 21, 22', 2.4, 0.7, [0, EY + 4.15, 2.82], Math.PI, { emissive: 0.7, color: '#ffe9a8', subColor: '#e8d8b0', frame: false });
  uk.pointLight(0xffe4c0, 5.0, 14, 0, EY + 3.2, -5);
  uk.pointLight(0xffe4c0, 5.0, 14, 0, EY + 3.2, -30);
  uk.pointLight(0xffe4c0, 5.0, 14, 0, EY + 3.2, -55);
  uk.pointLight(0xffe4c0, 5.0, 14, 0, EY + 3.2, -78);

  return elevator;
}
