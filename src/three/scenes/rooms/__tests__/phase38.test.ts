import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ROOM_LIST, BUILDING, type RoomId } from '../../../../data/rooms';
import { MaterialLibrary } from '../../../materials/MaterialLibrary';
import { SceneKit } from '../kit';
import { buildRoom } from '../roomBuilders';
import { mergeStaticMeshes } from '../../staticMerge';
import { PLAYER } from '../../../../config/settings';
import type { AABB } from '../../../../game/systems/CollisionSystem';
import type { Interactable } from '../types';
import { createNpcDefs } from '../npcDefs';
import { findInteractable } from '../../../../game/systems/InteractionSystem';

/** Stub DOM minimal pour générer les textures procédurales en Node. */
beforeAll(() => {
  const ctx = new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === 'measureText') return () => ({ width: 40 });
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
          return () => ({ addColorStop() {} });
        }
        if (prop === 'getImageData' || prop === 'createImageData') {
          return (_x: number, _y?: number, w = 1, h = 1) => {
            const width = _y === undefined ? _x : w;
            const height = _y === undefined ? _x : h;
            return { data: new Uint8ClampedArray(width * height * 4), width, height };
          };
        }
        return () => {};
      },
      set() {
        return true;
      },
    },
  );
  (globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx }),
  };
});

interface RoomPlan {
  obstacles: AABB[];
  interactables: Interactable[];
}

function buildPlan(mats: MaterialLibrary, roomId: RoomId): RoomPlan {
  const room = ROOM_LIST.find((r) => r.id === roomId)!;
  const root = new THREE.Group();
  const obstacles: AABB[] = [];
  const interactables: Interactable[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const extras: Array<{ dispose(): void }> = [];
  const kit = new SceneKit({
    root,
    mats,
    preset: {
      label: 'test',
      pixelRatio: 1,
      antialias: true,
      shadows: true,
      shadowMapSize: 512,
      bloom: false,
      bloomStrength: 0.1,
      bloomScale: 0.4,
      floorReflection: false,
      reflectionSize: 256,
      reflectionInterval: 4,
      envIntensity: 0.6,
      maxTouchLookSpeed: 1,
    },
    obstacles,
    interactables,
    geos,
    extras,
    lightBudget: 3,
  });
  buildRoom(kit, room);
  mergeStaticMeshes(root, geos);
  root.updateMatrixWorld(true);
  return { obstacles, interactables };
}

/** Cercle (joueur) contre rectangle : vrai si le cercle touche le rectangle. */
function circleHits(x: number, z: number, r: number, b: AABB): boolean {
  const cx = Math.max(b.minX, Math.min(x, b.maxX));
  const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
  const dx = x - cx;
  const dz = z - cz;
  return dx * dx + dz * dz < r * r - 1e-9;
}

interface PlanReport {
  room: RoomId;
  freeCells: number;
  reachable: number;
  doorReachable: boolean;
  spawnFree: boolean;
  unreachableInteractables: string[];
  farInteractables: string[];
  tinyPockets: number;
  issues: string[];
}

const STEP = 0.25;
const WALL_INSET = BUILDING.wallThickness / 2 + PLAYER.radius + 0.06;

function analyseRoom(roomId: RoomId, plan: RoomPlan): PlanReport {
  const room = ROOM_LIST.find((r) => r.id === roomId)!;
  const b = room.bounds;
  const minX = b.minX + WALL_INSET;
  const maxX = b.maxX - WALL_INSET;
  const minZ = b.minZ + WALL_INSET;
  const maxZ = b.maxZ - WALL_INSET;
  const nx = Math.floor((maxX - minX) / STEP) + 1;
  const nz = Math.floor((maxZ - minZ) / STEP) + 1;
  const free = new Uint8Array(nx * nz);
  const idx = (ix: number, iz: number) => iz * nx + ix;
  const wx = (ix: number) => minX + ix * STEP;
  const wz = (iz: number) => minZ + iz * STEP;

  // Cellules libres : dans la salle, hors obstacles (rayon du joueur), et sans
  // traverser le mur du couloir (ouverture de porte).
  const side = room.door.side;
  const wallZ = side === 'north' ? b.maxZ : b.minZ; // mur côté couloir
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const x = wx(ix);
      const z = wz(iz);
      // Le mur du couloir ne s'ouvre que sur la porte.
      const distWall = Math.abs(z - wallZ);
      const inDoorSpan = Math.abs(x - room.door.x) <= room.door.width / 2 - PLAYER.radius - 0.05;
      if (distWall < 0.2 + PLAYER.radius && !inDoorSpan) continue;
      let blocked = false;
      for (const o of plan.obstacles) {
        if (circleHits(x, z, PLAYER.radius, o)) {
          blocked = true;
          break;
        }
      }
      if (!blocked) free[idx(ix, iz)] = 1;
    }
  }
  const freeCells = free.reduce((s, v) => s + v, 0);
  const nearestFree = (x: number, z: number): number => {
    let best = -1;
    let bestD = Infinity;
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        if (!free[idx(ix, iz)]) continue;
        const dx = wx(ix) - x;
        const dz = wz(iz) - z;
        const d = dx * dx + dz * dz;
        if (d < bestD) {
          bestD = d;
          best = idx(ix, iz);
        }
      }
    }
    return best;
  };

  const start = nearestFree(room.spawn.x, room.spawn.z);
  const spawnFree = !plan.obstacles.some((o) => circleHits(room.spawn.x, room.spawn.z, PLAYER.radius, o));
  const seen = new Uint8Array(nx * nz);
  const queue: number[] = [];
  if (start >= 0) {
    seen[start] = 1;
    queue.push(start);
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi]!;
    const cx = cur % nx;
    const cz = Math.floor(cur / nx);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
    for (const [dx, dz] of dirs) {
      const ax = cx + dx;
      const az = cz + dz;
      if (ax < 0 || ax >= nx || az < 0 || az >= nz) continue;
      const ni = idx(ax, az);
      if (!free[ni] || seen[ni]) continue;
      // Interdit de traverser en diagonale implicite : on ne se déplace qu'en ligne.
      seen[ni] = 1;
      queue.push(ni);
    }
  }
  const reachable = queue.length;

  // Porte : cellules côté intérieur de la porte.
  let doorReachable = false;
  if (side === 'north') {
    for (let ix = 0; ix < nx && !doorReachable; ix++) {
      if (Math.abs(wx(ix) - room.door.x) <= room.door.width / 2 - 0.5) {
        for (let iz = nz - 1; iz >= Math.max(0, nz - 6); iz--) {
          if (seen[idx(ix, iz)]) {
            doorReachable = true;
            break;
          }
        }
      }
    }
  } else {
    for (let ix = 0; ix < nx && !doorReachable; ix++) {
      if (Math.abs(wx(ix) - room.door.x) <= room.door.width / 2 - 0.5) {
        for (let iz = 0; iz < Math.min(nz, 6); iz++) {
          if (seen[idx(ix, iz)]) {
            doorReachable = true;
            break;
          }
        }
      }
    }
  }

  // Interactables : une cellule atteignable à portée d'interaction (3,2 m) et alignée.
  const unreachableInteractables: string[] = [];
  const farInteractables: string[] = [];
  for (const it of plan.interactables) {
    const p = it.anchor.getWorldPosition(new THREE.Vector3());
    let best = Infinity;
    for (let qi = 0; qi < queue.length; qi++) {
      const cur = queue[qi]!;
      const x = wx(cur % nx);
      const z = wz(Math.floor(cur / nx));
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < best) best = d;
    }
    if (!Number.isFinite(best)) unreachableInteractables.push(it.id);
    else if (best > PLAYER.interactDistance - 0.25) farInteractables.push(`${it.id} (${best.toFixed(1)} m)`);
  }

  // Pockets : composantes libres non atteignables (coins où l'on peut se coincer).
  const seen2 = new Uint8Array(nx * nz);
  let tinyPockets = 0;
  const pockets: string[] = [];
  for (let i = 0; i < free.length; i++) {
    if (!free[i] || seen[i] || seen2[i]) continue;
    let count = 0;
    const q: number[] = [i];
    seen2[i] = 1;
    for (let qi = 0; qi < q.length; qi++) {
      const cur = q[qi]!;
      count += 1;
      const cx = cur % nx;
      const cz = Math.floor(cur / nx);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const ax = cx + dx;
        const az = cz + dz;
        if (ax < 0 || ax >= nx || az < 0 || az >= nz) continue;
        const ni = idx(ax, az);
        if (!free[ni] || seen[ni] || seen2[ni]) continue;
        seen2[ni] = 1;
        q.push(ni);
      }
    }
    if (count <= 40) tinyPockets += 1;
    else {
      const cur = q[0]!;
      pockets.push(`${count} cases vers (${wx(cur % nx).toFixed(1)}, ${wz(Math.floor(cur / nx)).toFixed(1)})`);
    }
  }

  const issues: string[] = [];
  if (!spawnFree) issues.push('spawn bloqué');
  if (!doorReachable) issues.push('porte injoignable');
  if (unreachableInteractables.length) issues.push(`interactables injoignables: ${unreachableInteractables.join(', ')}`);
  if (farInteractables.length) issues.push(`interactables trop loin: ${farInteractables.join(', ')}`);
  if (tinyPockets > 0) issues.push(`${tinyPockets} petit(s) coin(s) isolé(s)`);
  if (pockets.length) issues.push(`zones isolées: ${pockets.join(' ; ')}`);
  return { room: roomId, freeCells, reachable, doorReachable, spawnFree, unreachableInteractables, farInteractables, tinyPockets, issues };
}

let cachedPlans: Array<{ id: RoomId; plan: RoomPlan; report: PlanReport }> | null = null;
function allPlans(): Array<{ id: RoomId; plan: RoomPlan; report: PlanReport }> {
  if (cachedPlans) return cachedPlans;
  const mats = new MaterialLibrary();
  cachedPlans = ROOM_LIST.map((room) => {
    const plan = buildPlan(mats, room.id);
    return { id: room.id, plan, report: analyseRoom(room.id, plan) };
  });
  return cachedPlans;
}

describe('Phase 38 — plan des salles : circulation, collisions et interactions', () => {
  it('les 18 salles : spawn libre, porte et tous les points d’interaction atteignables à pied', () => {
    for (const { id, report } of allPlans()) {
      expect(report.spawnFree, `${id} : spawn bloqué`).toBe(true);
      expect(report.doorReachable, `${id} : porte injoignable`).toBe(true);
      expect(report.unreachableInteractables, `${id} : interactables injoignables`).toEqual([]);
      expect(report.farInteractables, `${id} : interactables hors de portée`).toEqual([]);
      expect(report.issues.filter((i) => /spawn|porte|injoignable|trop loin/.test(i)), id).toEqual([]);
    }
  });

  it('aucune zone isolée : chaque espace libre de chaque salle communique avec le spawn', () => {
    const all = allPlans();
    const isolated = all.filter(({ report }) => report.issues.some((i) => i.startsWith('zones isolées')));
    expect(isolated.map(({ id, report }) => `${id}: ${report.issues.join(' ; ')}`)).toEqual([]);
    for (const { id, report } of all) {
      // Tous les espaces libres (hors micro-coins de moins de 1 m² sous un meuble) sont atteignables.
      expect(report.reachable / Math.max(1, report.freeCells), `${id} : circulation trop morcelée`).toBeGreaterThan(0.97);
    }
    // Les micro-coins résiduels (≤ 40 cases de 0,25 m, coins de meubles) restent rares.
    const tinyTotal = all.reduce((sum, { report }) => sum + report.tinyPockets, 0);
    expect(tinyTotal).toBeLessThanOrEqual(14);
  });

  it('craps : deux allées latérales nettes le long des tables (aucun obstacle de z = -24 à -10,9)', () => {
    const craps = allPlans().find((p) => p.id === 'craps')!;
    // Bandes libres : ouest x ∈ [8,53 ; 9,9], est x ∈ [15,1 ; 16,47], z ∈ [-24 ; -10,9].
    const blockers = craps.plan.obstacles.filter((o) => o.maxZ > -24.0 && o.minZ < -10.9 && ((o.minX < 9.9 && o.maxX > 8.53) || (o.minX < 16.47 && o.maxX > 15.1)));
    expect(blockers).toEqual([]);
    // Colonnes du fond reculées hors des allées (z ≤ -24,5).
    const backCols = craps.plan.obstacles.filter((o) => Math.abs((o.minX + o.maxX) / 2 - 9.15) < 0.05 && (o.minZ + o.maxZ) / 2 < -24);
    expect(backCols.length).toBe(1);
    // Aucun obstacle dans la bande de circulation entre les deux tables (z ∈ [-20,3 ; -18,4], x ∈ [8,53 ; 16,47]) hors tables.
    const passBand = craps.plan.obstacles.filter((o) => {
      const cz = (o.minZ + o.maxZ) / 2;
      const cx = (o.minX + o.maxX) / 2;
      return cz > -20.3 && cz < -18.4 && cx > 8.6 && cx < 16.4;
    });
    expect(passBand).toEqual([]);
  });

  it('bar : trois tabourets libres avec point d’interaction « s’asseoir », aucun PNJ dessus', () => {
    const bar = allPlans().find((p) => p.id === 'bar')!;
    const seats = bar.plan.interactables.filter((it) => it.seatBar !== undefined);
    expect(seats.map((s) => s.seatBar).sort()).toEqual([0, 1, 2]);
    for (const s of seats) {
      const p = s.anchor.getWorldPosition(new THREE.Vector3());
      const z = s.seatBar === 0 ? 9.2 : s.seatBar === 1 ? 12 : 14.8;
      expect(p.x).toBeCloseTo(33.15, 1);
      expect(p.z).toBeCloseTo(z, 1);
    }
    // Les PNJ fixes du bar ont quitté les tabourets : aucun à moins de 1,5 m d'un tabouret.
    const barNpc = createNpcDefs().filter((d) => d.room === 'bar' && d.position);
    for (const d of barNpc) {
      const [nx, nz] = d.position!;
      for (const z of [9.2, 12, 14.8]) {
        expect(Math.hypot(nx - 33.15, nz - z), `PNJ ${d.id} sur le tabouret z=${z}`).toBeGreaterThan(1.5);
      }
    }
  });

  it('Lagon : quatre transats avec point d’interaction « s’allonger » et E devant chacun', () => {
    const lagoon = allPlans().find((p) => p.id === 'lagoon')!;
    const beds = lagoon.plan.interactables.filter((it) => it.seatSunbed !== undefined);
    expect(beds.map((b) => b.seatSunbed).sort()).toEqual([0, 1, 2, 3]);
    const cam = new THREE.PerspectiveCamera(68, 1.6, 0.14, 88);
    cam.rotation.order = 'YXZ';
    for (const b of beds) {
      const p = b.anchor.getWorldPosition(new THREE.Vector3());
      // Joueur debout au sud du transat, regard vers le bassin (+z).
      cam.position.set(p.x, 1.68, p.z - 1.0);
      cam.rotation.set(0, Math.PI, 0);
      cam.updateMatrixWorld(true);
      const hit = findInteractable(cam, lagoon.plan.interactables);
      expect(hit?.seatSunbed, `transat ${b.seatSunbed} : ${hit?.id ?? 'aucune cible'}`).toBe(b.seatSunbed);
    }
  });

  it('bar : devant le tabouret central, E propose de s’asseoir (et non le comptoir décoratif)', () => {
    const bar = allPlans().find((p) => p.id === 'bar')!;
    const cam = new THREE.PerspectiveCamera(68, 1.6, 0.14, 88);
    cam.rotation.order = 'YXZ';
    // Joueur debout devant le tabouret central (bloqué par le tabouret vers x ≈ 32,5 ; z ≈ 12), regard vers +x.
    for (const [px, pz] of [[32.5, 12], [32.6, 12.3], [32.5, 11.5]] as const) {
      cam.position.set(px, 1.68, pz);
      cam.rotation.set(0, -Math.PI / 2, 0);
      cam.updateMatrixWorld(true);
      const hit = findInteractable(cam, bar.plan.interactables);
      expect(hit?.seatBar, `depuis (${px}, ${pz}) : ${hit?.id ?? 'aucune cible'}`).toBe(1);
    }
    // À l'inverse, devant le comptoir à côté du tabouret, le comptoir reste la cible.
    cam.position.set(32.5, 1.68, 12.9);
    cam.rotation.set(0, -Math.PI / 2, 0);
    cam.updateMatrixWorld(true);
    const counter = findInteractable(cam, bar.plan.interactables);
    expect(counter?.id, counter?.id ?? 'aucune cible').toBe('table-bar-counter');
  });

  it('Lagon : le bassin a son point d’interaction « entrer dans le bassin »', () => {
    const lagoon = allPlans().find((p) => p.id === 'lagoon')!;
    const entries = lagoon.plan.interactables.filter((it) => it.poolEntry);
    expect(entries.length).toBe(1);
    const p = entries[0]!.anchor.getWorldPosition(new THREE.Vector3());
    expect(p.x).toBeCloseTo(76, 0);
    expect(p.z).toBeGreaterThan(8.5);
    expect(p.z).toBeLessThan(10);
    // Joueur au bord sud du bassin (z ≈ 8,45), regard vers le bassin (+z) : E propose d'entrer dans le bassin.
    const cam = new THREE.PerspectiveCamera(68, 1.6, 0.14, 88);
    cam.rotation.order = 'YXZ';
    for (const pz of [8.45, 8.7, 8.72] as const) {
      cam.position.set(76, 1.68, pz);
      cam.rotation.set(0, Math.PI, 0);
      cam.updateMatrixWorld(true);
      const hit = findInteractable(cam, lagoon.plan.interactables);
      expect(hit?.poolEntry, `depuis z=${pz} : ${hit?.id ?? 'aucune cible'}`).toBe(true);
    }
  });
});
