import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { BUILDING, CORRIDOR_RECTS, HALL_NORTH_OPENING, HUB, ROOM_LIST, type RoomDef, type RoomId } from '../../../data/rooms';
import { doorOutwardNormal, isUpperRoom, placedBounds, placementFor, transformDoor } from '../../../data/roomPlacement';
import { createFeltTexture } from '../../materials/roomTextures';
import type { SceneKit } from './kit';
import { roomArt } from './artDirection';
import { buildBuildingUpgrades } from './buildingDecor';
import { buildUpperShell } from './upperShell';
import { ENTRANCE } from '../../../data/casinoPlan';

/** Enseignes des portes (côté couloir). */
export const ROOM_SIGN: Record<RoomId, { main: string; sub: string }> = {
  hall: { main: 'ROYALE CASINO', sub: 'HALL PRINCIPAL' },
  slots: { main: 'MACHINES À SOUS', sub: '12 MACHINES · JACKPOT COMMUN' },
  blackjack: { main: 'BLACKJACK', sub: 'SALLE DE BLACKJACK' },
  poker: { main: 'POKER', sub: 'TEXAS HOLD’EM' },
  roulette: { main: 'ROULETTE', sub: 'ROULETTE EUROPÉENNE' },
  craps: { main: 'CRAPS', sub: 'SALLE DES DÉS' },
  tournaments: { main: 'TOURNOIS', sub: 'SALLE DES TOURNOIS' },
  vip: { main: 'SALON VIP', sub: 'ACCÈS PRIVÉ' },
  bar: { main: 'BAR LE ROYALE', sub: 'COCKTAILS & BOISSONS' },
  social: { main: 'ESPACE SOCIAL', sub: 'SALON & RENCONTRES' },
  astral: { main: 'SALON ASTRAL', sub: 'STATION ORBITALE · 3 TABLES' },
  taverne: { main: 'TAVERNE DU PIRATE', sub: 'RHUMERIE · 3 TABLES' },
  prestige: { main: 'SALLE PRESTIGE', sub: 'ACCÈS NIVEAU 5 · 3 TABLES' },
  cabaret: { main: "LE CABARET D'OR", sub: 'SPECTACLE TOUTES LES 6 MINUTES' },
  belvedere: { main: 'LE BELVÉDÈRE', sub: 'VUE SUR LA VILLE · 4 TABLES HAUTE LIMITE' },
  lagoon: { main: 'LE LAGON', sub: 'BASSIN · COCKTAILS · TRANATS' },
  studio: { main: 'LE STUDIO', sub: 'PLATEAU TÉLÉVISÉ · GRAND QUIZ DU ROYAL' },
  encheres: { main: 'LES ENCHÈRES', sub: 'VENTE AUX ENCHÈRES · MARTEAU · LOTS UNIQUES' },
  neon80: { main: 'NÉON 80', sub: 'SALLE ANNÉES 80 · JUKEBOX · PISTE' },
  vista: { main: 'TERRASSE VISTA', sub: 'VUE SUR LA VILLE · TÉLESCOPE · COCKTAILS' },
  highroller: { main: 'CLUB HIGH-ROLLER', sub: 'CERCLE PRIVÉ · BACCARA · SUITE DORÉE' },
  stud: { main: 'LE STUD', sub: 'ART DÉCO · THREE CARD POKER · LET IT RIDE' },
  turf: { main: 'LE TURF', sub: 'HIPPODROME · 8 PARTANTS · COURSE TOUTES LES MINUTES' },
  cercle: { main: 'LE CERCLE', sub: 'CLUB PRIVÉ · CARIBBEAN STUD · CASINO WAR' },
};

const T = BUILDING.wallThickness;
const H = BUILDING.roomHeight;
const CH = BUILDING.corridorHeight;
const DOOR_H = BUILDING.doorHeight;

/** Sol minimalist par salle : une seule matière, teintée par la palette de la salle. */
function createFloorMaterial(kit: SceneKit, room: RoomDef): THREE.Material {
  const { minX, maxX, minZ, maxZ } = room.bounds;
  const w = maxX - minX;
  const d = maxZ - minZ;
  const mats = kit.mats;
  const art = roomArt(room.id);

  if (room.id === 'hall') {
    const mat = kit.track(mats.floor.clone());
    const map = mat.map?.clone() ?? null;
    if (map) {
      map.repeat.set(w / 5.5, d / 5.5);
      map.needsUpdate = true;
      mat.map = map;
      kit.track(map);
    }
    mat.color.set(0x8a8278);
    mat.roughness = 0.96;
    mat.roughnessMap = null;
    mat.metalness = 0;
    mat.clearcoat = 0;
    mat.envMapIntensity = 0.25;
    mat.opacity = 1;
    return mat;
  }
  if (art.floor.kind === 'marble') {
    // Phase 33 : marbre mat (vernis quasi nul) — mêmes réglages que le sol du hall
    // pour éviter le voile rose/blanc sous les projecteurs chauds.
    const mat = kit.track(mats.blackMarble.clone());
    mat.color.set(art.floor.color);
    mat.roughness = 0.92;
    mat.roughnessMap = null;
    mat.clearcoat = 0;
    mat.metalness = 0.05;
    mat.envMapIntensity = 0.25;
    return mat;
  }
  if (art.floor.kind === 'wood') {
    const mat = kit.track(mats.wood.clone());
    mat.color.set(art.floor.color);
    mat.roughness = 0.82;
    const map = mat.map?.clone() ?? null;
    if (map) {
      map.repeat.set(w / 3.2, d / 3.2);
      map.needsUpdate = true;
      mat.map = map;
      kit.track(map);
    }
    return mat;
  }
  const tex = kit.track(createFeltTexture(art.floor.color, 'rgba(255,255,255,0.025)'));
  tex.repeat.set(w / 3.5, d / 3.5);
  return kit.mat({ map: tex, roughness: 0.96, metalness: 0, envMapIntensity: 0.2 });
}

/** Construit la coque : sols, plafonds, coque des salles, murs et portes de la rotonde et des trois ailes. */
export function buildShell(kit: SceneKit, renderer: THREE.WebGLRenderer): void {
  const mats = kit.mats;
  const B = BUILDING;
  const wallMat = mats.blackMarble;
  const ceilingMat = kit.mat({ color: 0x08070c, roughness: 0.96, metalness: 0.02 });

  // ---------------------------------------------------------------- SOLS / REFLETS
  const reflectors: Reflector[] = [];
  const addReflector = (w: number, d: number, x: number, z: number, zones: string[]) => {
    const geo = kit.geo(new THREE.PlaneGeometry(w, d));
    const r = new Reflector(geo, {
      clipBias: 0.003,
      textureWidth: kit.preset.reflectionSize,
      textureHeight: kit.preset.reflectionSize,
      color: 0x1c1d24,
      multisample: 0,
    });
    r.rotation.x = -Math.PI / 2;
    r.position.set(x, 0.002, z);
    r.userData.dynamic = true;
    r.visible = false;
    kit.add(r);
    reflectors.push(r);
    kit.reflectorsByZone.push({ zones, object: r });
  };
  // Reflet de la rotonde d'accueil uniquement pour le réseau de couloirs.
  addReflector(HUB.maxX - HUB.minX - 1.2, HUB.maxZ - HUB.minZ - 1.2, (HUB.minX + HUB.maxX) / 2, (HUB.minZ + HUB.maxZ) / 2, ['corridor']);
  // Reflet du hall uniquement (les chambres gardent un sol mat : moins de passes, plus de contraste).
  {
    const hall = ROOM_LIST.find((r) => r.id === 'hall')!;
    const b = hall.bounds;
    addReflector(b.maxX - b.minX - 1.4, b.maxZ - b.minZ - 1.4, (b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2, ['hall']);
  }

  // Une seule shadow map dans tout le casino : le projecteur du hall.
  const hallSpot = new THREE.SpotLight(0xfff3e2, 22, 26, 0.78, 0.9, 1.8);
  hallSpot.name = 'HallShadowSpot';
  hallSpot.position.set(0, H - 0.9, 9);
  hallSpot.target.position.set(0, 0, 10.5);
  hallSpot.castShadow = true;
  hallSpot.shadow.mapSize.set(kit.preset.shadowMapSize, kit.preset.shadowMapSize);
  hallSpot.shadow.camera.near = 1;
  hallSpot.shadow.camera.far = 18;
  hallSpot.shadow.bias = -0.0012;
  hallSpot.shadow.radius = 3;
  kit.add(hallSpot);
  kit.add(hallSpot.target);
  kit.extras.push({ dispose: () => hallSpot.dispose() });

  // Coque propre à chaque salle (repère local, puis transformée avec la salle par HallScene).
  for (const room of ROOM_LIST) {
    const b = room.bounds;
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    const roomShell = new THREE.Group();
    roomShell.name = `RoomShell_${room.id}`;
    (kit.root.parent ?? kit.root).add(roomShell);
    kit.roomShells.push({ id: room.id, group: roomShell });
    const mat = createFloorMaterial(kit, room);
    const geo = kit.geo(new THREE.PlaneGeometry(w, d));
    const floor = new THREE.Mesh(geo, mat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((b.minX + b.maxX) / 2, 0.012, (b.minZ + b.maxZ) / 2);
    floor.receiveShadow = true;
    roomShell.add(floor);

    // Cadre de marbre et filets d'or au sol, corniche de plafond à caissons.
    const cxr = (b.minX + b.maxX) / 2;
    const czr = (b.minZ + b.maxZ) / 2;
    const i1 = 0.62;
    kit.box(w - i1 * 2, 0.024, 0.08, mats.gold, cxr, 0.033, b.minZ + i1, { cast: false, parent: roomShell });
    kit.box(w - i1 * 2, 0.024, 0.08, mats.gold, cxr, 0.033, b.maxZ - i1, { cast: false, parent: roomShell });
    kit.box(0.08, 0.024, d - i1 * 2, mats.gold, b.minX + i1, 0.033, czr, { cast: false, parent: roomShell });
    kit.box(0.08, 0.024, d - i1 * 2, mats.gold, b.maxX - i1, 0.033, czr, { cast: false, parent: roomShell });
    kit.box(w - i1 * 2 - 0.3, 0.022, 0.035, mats.blackMarble, cxr, 0.034, b.minZ + i1 + 0.22, { cast: false, parent: roomShell });
    kit.box(w - i1 * 2 - 0.3, 0.022, 0.035, mats.blackMarble, cxr, 0.034, b.maxZ - i1 - 0.22, { cast: false, parent: roomShell });
    for (const inset of [1.25, 2.45]) {
      const cw = w - inset * 2;
      const cd = d - inset * 2;
      if (cw <= 1 || cd <= 1) continue;
      const bar = inset === 1.25 ? 0.1 : 0.055;
      const mat2 = inset === 1.25 ? mats.blackMarble : mats.gold;
      kit.box(cw, 0.07, bar, mat2, cxr, H - 0.055, b.minZ + inset, { cast: false, parent: roomShell });
      kit.box(cw, 0.07, bar, mat2, cxr, H - 0.055, b.maxZ - inset, { cast: false, parent: roomShell });
      kit.box(bar, 0.07, cd, mat2, b.minX + inset, H - 0.055, czr, { cast: false, parent: roomShell });
      kit.box(bar, 0.07, cd, mat2, b.maxX - inset, H - 0.055, czr, { cast: false, parent: roomShell });
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        kit.cylinder(0.16, 0.16, 0.04, mats.warmGlow, cxr + sx * Math.min(w * 0.28, 4), H - 0.08, czr + sz * Math.min(d * 0.3, 5), { seg: 16, cast: false, parent: roomShell });
      }
    }
    kit.plane(w, d, ceilingMat, cxr, H, czr, Math.PI / 2, 0, { parent: roomShell });
  }

  // ---------------------------------------------------------------- SOLS & PLAFONDS DES COULOIRS
  {
    const corridorFloorMat = kit.track(mats.blackMarble.clone());
    corridorFloorMat.color.set(0x77757e);
    corridorFloorMat.opacity = 0.9;
    corridorFloorMat.transparent = true;
    const runnerMat = kit.track(mats.carpet.clone());
    const runnerMap = mats.carpet.map?.clone() ?? null;
    if (runnerMap) {
      runnerMap.repeat.set(1, 1);
      runnerMap.needsUpdate = true;
      runnerMat.map = runnerMap;
      runnerMat.color.set(0x4c4652);
      kit.track(runnerMap);
    }
    for (const rect of CORRIDOR_RECTS) {
      const w = rect.maxX - rect.minX;
      const d = rect.maxZ - rect.minZ;
      const cx = (rect.minX + rect.maxX) / 2;
      const cz = (rect.minZ + rect.maxZ) / 2;
      const floor = new THREE.Mesh(kit.geo(new THREE.PlaneGeometry(w, d)), corridorFloorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(cx, 0.012, cz);
      floor.receiveShadow = true;
      kit.add(floor);
      kit.plane(w, d, ceilingMat, cx, CH, cz, Math.PI / 2);
      if (rect.id === 'west' || rect.id === 'east') {
        const len = w - 3;
        kit.box(len, 0.02, 2.6, runnerMat, cx, 0.026, cz, { cast: false });
        for (const sz of [-1, 1]) kit.box(len, 0.025, 0.06, mats.gold, cx, 0.03, cz + sz * 1.34, { cast: false });
        for (const sz of [-1, 1]) {
          kit.box(w, 0.3, 0.42, mats.blackMarble, cx, CH - 0.16, cz + sz * (d / 2 - 0.24), { cast: false });
          kit.box(w, 0.035, 0.05, mats.gold, cx, CH - 0.36, cz + sz * (d / 2 - 0.38), { cast: false });
        }
      } else if (rect.id === 'north') {
        const len = d - 3;
        kit.box(2.6, 0.02, len, runnerMat, cx, 0.026, cz, { cast: false });
        for (const sx of [-1, 1]) kit.box(0.06, 0.025, len, mats.gold, cx + sx * 1.34, 0.03, cz, { cast: false });
        for (const sx of [-1, 1]) {
          kit.box(0.42, 0.3, d, mats.blackMarble, cx + sx * (w / 2 - 0.24), CH - 0.16, cz, { cast: false });
          kit.box(0.05, 0.035, d, mats.gold, cx + sx * (w / 2 - 0.38), CH - 0.36, cz, { cast: false });
        }
      } else {
        // Rotondes : médaillon circulaire doré au sol.
        for (const [r0, r1] of [[Math.min(w, d) * 0.42, Math.min(w, d) * 0.42 + 0.14], [Math.min(w, d) * 0.2, Math.min(w, d) * 0.2 + 0.09]]) {
          const ring = new THREE.Mesh(kit.geo(new THREE.RingGeometry(r0, r1, 48)), mats.gold);
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(cx, 0.042, cz);
          kit.add(ring);
        }
      }
    }
  }

  // ---------------------------------------------------------------- MURS (générateur par arêtes)
  const EPS = 0.02;
  const addWallX = (z: number, x1: number, x2: number) => {
    if (x2 - x1 <= EPS) return;
    kit.box(x2 - x1, H, T, wallMat, (x1 + x2) / 2, H / 2, z, { cast: false });
    kit.obstacle(x1, x2, z - T / 2, z + T / 2);
  };
  const addWallZ = (x: number, z1: number, z2: number) => {
    if (z2 - z1 <= EPS) return;
    kit.box(T, H, z2 - z1, wallMat, x, H / 2, (z1 + z2) / 2, { cast: false });
    kit.obstacle(x - T / 2, x + T / 2, z1, z2);
  };
  /** Construit des segments de mur le long de [lo, hi] en retirant les ouvertures. */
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

  // Murs des salles : chaque salle ferme ses quatre côtés, avec l'ouverture de sa porte.
  const hall = ROOM_LIST.find((r) => r.id === 'hall')!;
  for (const room of ROOM_LIST) {
    if (isUpperRoom(room.id)) continue;
    const b = placedBounds(room);
    const placement = placementFor(room.id);
    const door = transformDoor(room, placement);
    const n = doorOutwardNormal(room.door.side, placement.rotation); // de la salle vers le couloir
    const half = door.width / 2;
    const northOpen: Array<[number, number]> = [];
    const southOpen: Array<[number, number]> = [];
    const westOpen: Array<[number, number]> = [];
    const eastOpen: Array<[number, number]> = [];
    if (room.id === 'hall') {
      northOpen.push([HALL_NORTH_OPENING.minX, HALL_NORTH_OPENING.maxX]);
      southOpen.push([ENTRANCE.x - ENTRANCE.width / 2, ENTRANCE.x + ENTRANCE.width / 2]);
    } else if (Math.abs(n[0]) > Math.abs(n[1])) {
      const gap: [number, number] = [door.z - half, door.z + half];
      if (n[0] > 0) eastOpen.push(gap); else westOpen.push(gap);
    } else {
      const gap: [number, number] = [door.x - half, door.x + half];
      if (n[1] > 0) southOpen.push(gap); else northOpen.push(gap);
    }
    wallSegments(b.minX, b.maxX, northOpen, (a, c) => addWallX(b.minZ, a, c));
    wallSegments(b.minX, b.maxX, southOpen, (a, c) => addWallX(b.maxZ, a, c));
    wallSegments(b.minZ, b.maxZ, westOpen, (a, c) => addWallZ(b.minX, a, c));
    wallSegments(b.minZ, b.maxZ, eastOpen, (a, c) => addWallZ(b.maxX, a, c));
  }

  // Murs des couloirs et des rotondes : ouvertures aux jonctions et aux portes.
  const hallBounds = placedBounds(hall);
  const adjacent: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [...CORRIDOR_RECTS, hallBounds];
  const roomDoors = ROOM_LIST.filter((r) => r.id !== 'hall' && !isUpperRoom(r.id)).map((r) => {
    const placement = placementFor(r.id);
    return { door: transformDoor(r, placement), n: doorOutwardNormal(r.door.side, placement.rotation) };
  });
  for (const rect of CORRIDOR_RECTS) {
    const doorsOn = (edge: 'north' | 'south' | 'west' | 'east'): Array<[number, number]> => {
      const out: Array<[number, number]> = [];
      for (const { door, n } of roomDoors) {
        const half = door.width / 2;
        if (edge === 'north' && Math.abs(door.z - rect.minZ) < EPS && n[1] > 0) out.push([door.x - half, door.x + half]);
        if (edge === 'south' && Math.abs(door.z - rect.maxZ) < EPS && n[1] < 0) out.push([door.x - half, door.x + half]);
        if (edge === 'west' && Math.abs(door.x - rect.minX) < EPS && n[0] > 0) out.push([door.z - half, door.z + half]);
        if (edge === 'east' && Math.abs(door.x - rect.maxX) < EPS && n[0] < 0) out.push([door.z - half, door.z + half]);
      }
      // Jonctions avec une autre structure (couloir, rotonde, hall).
      for (const o of adjacent) {
        if (o === rect) continue;
        if (edge === 'north' && Math.abs(o.maxZ - rect.minZ) < EPS) out.push([Math.max(rect.minX, o.minX), Math.min(rect.maxX, o.maxX)]);
        if (edge === 'south' && Math.abs(o.minZ - rect.maxZ) < EPS) out.push([Math.max(rect.minX, o.minX), Math.min(rect.maxX, o.maxX)]);
        if (edge === 'west' && Math.abs(o.maxX - rect.minX) < EPS) out.push([Math.max(rect.minZ, o.minZ), Math.min(rect.maxZ, o.maxZ)]);
        if (edge === 'east' && Math.abs(o.minX - rect.maxX) < EPS) out.push([Math.max(rect.minZ, o.minZ), Math.min(rect.maxZ, o.maxZ)]);
      }
      return out;
    };
    wallSegments(rect.minX, rect.maxX, doorsOn('north'), (a, c) => addWallX(rect.minZ, a, c));
    wallSegments(rect.minX, rect.maxX, doorsOn('south'), (a, c) => addWallX(rect.maxZ, a, c));
    wallSegments(rect.minZ, rect.maxZ, doorsOn('west'), (a, c) => addWallZ(rect.minX, a, c));
    wallSegments(rect.minZ, rect.maxZ, doorsOn('east'), (a, c) => addWallZ(rect.maxX, a, c));
  }

  // ---------------------------------------------------------------- PORTES & ENSEIGNES (repère monde)
  for (const room of ROOM_LIST) {
    if (room.id === 'hall' || isUpperRoom(room.id)) continue;
    const placement = placementFor(room.id);
    const door = transformDoor(room, placement);
    const n = doorOutwardNormal(room.door.side, placement.rotation);
    const half = door.width / 2;
    const yaw = Math.atan2(n[0], n[1]);
    const g = new THREE.Group();
    g.position.set(door.x, 0, door.z);
    g.rotation.y = yaw;
    kit.add(g);
    for (const sx of [-1, 1]) {
      kit.box(0.16, DOOR_H + 0.12, 0.62, mats.gold, sx * (half + 0.09), (DOOR_H + 0.12) / 2, 0, { parent: g, cast: false });
      kit.box(half * 2 - 0.1, 0.1, 0.12, mats.gold, 0, DOOR_H - 0.5, 0, { parent: g, cast: false });
    }
    kit.box(door.width + 0.42, 0.14, 0.68, mats.gold, 0, DOOR_H + 0.1, 0, { parent: g, cast: false });
    const sign = ROOM_SIGN[room.id];
    const b = placedBounds(room);
    const wallSpan = Math.abs(n[0]) > Math.abs(n[1]) ? b.maxZ - b.minZ : b.maxX - b.minX;
    const signW = Math.max(1.4, Math.min(3.8, wallSpan - 3));
    const signH = signW * 0.28;
    const art = roomArt(room.id);
    kit.sign([sign.main], sign.sub, signW, signH, [door.x + n[0] * (T / 2 + 0.04), 3.86, door.z + n[1] * (T / 2 + 0.04)], yaw, {
      emissive: 0.72,
      color: art.signColor,
      subColor: art.signSubColor,
      frame: false,
    });
  }

  // ---------------------------------------------------------------- LUMIÈRES DES COULOIRS
  const corridorLights: THREE.PointLight[] = [];
  const chandelierSpots: Array<[number, number]> = [
    [0, -5],
    [-28, -5],
    [-58, -5],
    [24, -5],
    [48, -5],
    [0, -26],
    [0, -50],
    [0, -74],
    [0, -95],
  ];
  // Lustres de couloir allégés : deux couronnes dorées et des bulbes, sans le GLB
  // détaillé (12 700 triangles chacun) pour tenir le budget de triangles du bâtiment.
  // Étape 3 — géométrie encore allégée (≈ 520 tri par lustre au lieu de 1 424) :
  // les 9 lustres de couloir sont fusionnés dans la coque et comptent dans le pic du hall.
  const pendantGeo = {
    ring: new THREE.TorusGeometry(0.62, 0.05, 4, 10),
    smallRing: new THREE.TorusGeometry(0.4, 0.045, 4, 8),
    rod: new THREE.CylinderGeometry(0.035, 0.035, 1.15, 5),
    bulb: new THREE.SphereGeometry(0.085, 5, 4),
  };
  kit.extras.push({ dispose: () => Object.values(pendantGeo).forEach((g) => g.dispose()) });
  for (const [x, z] of chandelierSpots) {
    const g = new THREE.Group();
    g.name = 'CorridorPendant';
    g.position.set(x, CH - 1.25, z);
    const ring = new THREE.Mesh(pendantGeo.ring, mats.gold);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    const small = new THREE.Mesh(pendantGeo.smallRing, mats.gold);
    small.rotation.x = Math.PI / 2;
    small.position.y = -0.5;
    g.add(small);
    const rod = new THREE.Mesh(pendantGeo.rod, mats.gold);
    rod.position.y = 0.7;
    g.add(rod);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bulb = new THREE.Mesh(pendantGeo.bulb, mats.warmGlow);
      bulb.position.set(Math.cos(a) * 0.62, 0.16, Math.sin(a) * 0.62);
      g.add(bulb);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const bulb = new THREE.Mesh(pendantGeo.bulb, mats.warmGlow);
      bulb.position.set(Math.cos(a) * 0.4, -0.34, Math.sin(a) * 0.4);
      g.add(bulb);
    }
    kit.add(g);
    const light = kit.pointLight(0xffe4c0, 5.6, 16, x, CH - 1.55, z);
    if (light) corridorLights.push(light);
  }

  void renderer;

  kit.extras.push({
    dispose: () => {
      for (const r of reflectors) r.dispose();
    },
  });
  kit.corridorLights = corridorLights;
  buildBuildingUpgrades(kit);
  // Tous les obstacles de la coque du rez-de-chaussée sont au niveau 0.
  for (let i = 0; i < kit.obstacles.length; i++) {
    const o = kit.obstacles[i]!;
    if (o.level === undefined) kit.obstacles[i] = { ...o, level: 0 };
  }
  // Étage praticable : mezzanine, escalier, ascenseur, couloir et portes du haut.
  kit.elevator = buildUpperShell(kit, ROOM_SIGN);
  const hemi = new THREE.HemisphereLight(0xffe9d2, 0x1c141a, 0.3);
  kit.add(hemi);
  void B;
}
