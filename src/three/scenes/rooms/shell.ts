import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { BUILDING, CORRIDOR, ROOM_LIST, type RoomDef, type RoomId } from '../../../data/rooms';
import { createFeltTexture } from '../../materials/roomTextures';
import { createChandelier } from '../../models/Chandelier';
import type { SceneKit } from './kit';
import { roomArt } from './artDirection';
import { buildBuildingUpgrades } from './buildingDecor';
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

/** Construit le bâtiment : sols, murs, plafonds, portes, couloir central et collisions. */
export function buildShell(kit: SceneKit, renderer: THREE.WebGLRenderer): void {
  const mats = kit.mats;
  const B = BUILDING;
  const wallMat = mats.blackMarble;
  const ceilingMat = kit.mat({ color: 0x08070c, roughness: 0.96, metalness: 0.02 });

  // ---------------------------------------------------------------- SOLS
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
  addReflector(CORRIDOR.maxX - CORRIDOR.minX, CORRIDOR.maxZ - CORRIDOR.minZ, 0, 0, ['corridor']);
  // Reflet du hall uniquement (les chambres gardent un sol mat : moins de passes, plus de contraste).
  {
    const hall = ROOM_LIST.find((r) => r.id === 'hall')!;
    const b = hall.bounds;
    addReflector(b.maxX - b.minX - 1.4, b.maxZ - b.minZ - 1.4, (b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2, [
      'hall',
    ]);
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

  for (const room of ROOM_LIST) {
    const b = room.bounds;
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    // Coque de la salle (sol, plafond, caissons) isolée dans son propre groupe :
    // elle reste visible en entrant dans la salle, même en qualité faible où le
    // reste de la coque (couloir, murs porteurs) est masqué.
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

    // Phase 32 : cadre de marbre et filets d'or au sol, corniche de plafond à caissons.
    const cxr = (b.minX + b.maxX) / 2;
    const czr = (b.minZ + b.maxZ) / 2;
    const i1 = 0.62;
    kit.box(w - i1 * 2, 0.024, 0.08, mats.gold, cxr, 0.033, b.minZ + i1, { cast: false, parent: roomShell });
    kit.box(w - i1 * 2, 0.024, 0.08, mats.gold, cxr, 0.033, b.maxZ - i1, { cast: false, parent: roomShell });
    kit.box(0.08, 0.024, d - i1 * 2, mats.gold, b.minX + i1, 0.033, czr, { cast: false, parent: roomShell });
    kit.box(0.08, 0.024, d - i1 * 2, mats.gold, b.maxX - i1, 0.033, czr, { cast: false, parent: roomShell });
    kit.box(w - i1 * 2 - 0.3, 0.022, 0.035, mats.blackMarble, cxr, 0.034, b.minZ + i1 + 0.22, { cast: false, parent: roomShell });
    kit.box(w - i1 * 2 - 0.3, 0.022, 0.035, mats.blackMarble, cxr, 0.034, b.maxZ - i1 - 0.22, { cast: false, parent: roomShell });
    // Caissons lumineux du plafond : double cadre doré et quatre spots discrets.
    for (const inset of [1.25, 2.45]) {
      const cw = w - inset * 2;
      const cd = d - inset * 2;
      if (cw <= 1 || cd <= 1) continue;
      const bar = inset === 1.25 ? 0.1 : 0.055;
      const mat = inset === 1.25 ? mats.blackMarble : mats.gold;
      kit.box(cw, 0.07, bar, mat, cxr, H - 0.055, b.minZ + inset, { cast: false, parent: roomShell });
      kit.box(cw, 0.07, bar, mat, cxr, H - 0.055, b.maxZ - inset, { cast: false, parent: roomShell });
      kit.box(bar, 0.07, cd, mat, b.minX + inset, H - 0.055, czr, { cast: false, parent: roomShell });
      kit.box(bar, 0.07, cd, mat, b.maxX - inset, H - 0.055, czr, { cast: false, parent: roomShell });
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        kit.cylinder(0.16, 0.16, 0.04, mats.warmGlow, cxr + sx * Math.min(w * 0.28, 4), H - 0.08, czr + sz * Math.min(d * 0.3, 5), { seg: 16, cast: false, parent: roomShell });
      }
    }
    kit.plane(w, d, ceilingMat, cxr, H, czr, Math.PI / 2, 0, { parent: roomShell });
  }

  // Sol du couloir : marbre noir uni, tapis central sobre.
  {
    const corridorFloorMat = kit.track(mats.blackMarble.clone());
    corridorFloorMat.color.set(0x77757e);
    corridorFloorMat.opacity = 0.9;
    corridorFloorMat.transparent = true;
    const len = CORRIDOR.maxX - CORRIDOR.minX;
    const mid = (CORRIDOR.minX + CORRIDOR.maxX) / 2;
    const geo = kit.geo(new THREE.PlaneGeometry(len, CORRIDOR.maxZ - CORRIDOR.minZ));
    const corridorFloor = new THREE.Mesh(geo, corridorFloorMat);
    corridorFloor.rotation.x = -Math.PI / 2;
    corridorFloor.position.set(mid, 0.012, 0);
    corridorFloor.receiveShadow = true;
    kit.add(corridorFloor);

    const runnerMat = kit.track(mats.carpet.clone());
    const runnerMap = mats.carpet.map?.clone() ?? null;
    if (runnerMap) {
      runnerMap.repeat.set(len / 5, 1.05);
      runnerMap.needsUpdate = true;
      runnerMat.map = runnerMap;
      runnerMat.color.set(0x4c4652);
      kit.track(runnerMap);
    }
    kit.box(len - 3, 0.02, 2.6, runnerMat, mid, 0.026, 0, { cast: false });
    for (const sz of [-1, 1]) {
      kit.box(len - 3, 0.025, 0.06, mats.gold, mid, 0.03, sz * 1.34, { cast: false });
    }
  }

  // ---------------------------------------------------------------- MURS STRUCTURELS
  kit.box(T, H, B.maxZ - B.minZ + T * 2, wallMat, B.minX, H / 2, (B.minZ + B.maxZ) / 2, { cast: false });
  kit.box(T, H, B.maxZ - B.minZ + T * 2, wallMat, B.maxX, H / 2, (B.minZ + B.maxZ) / 2, { cast: false });
  kit.box(B.maxX - B.minX + T * 2, H, T, wallMat, 0, H / 2, B.minZ, { cast: false });
  // Mur sud : ouvert au niveau du portail d'entrée du hall (façade + parvis).
  const doorMinX = ENTRANCE.x - ENTRANCE.width / 2;
  const doorMaxX = ENTRANCE.x + ENTRANCE.width / 2;
  {
    const leftW = doorMinX - (B.minX - T);
    kit.box(leftW, H, T, wallMat, B.minX - T + leftW / 2, H / 2, B.maxZ, { cast: false });
    const rightW = B.maxX + T - doorMaxX;
    kit.box(rightW, H, T, wallMat, doorMaxX + rightW / 2, H / 2, B.maxZ, { cast: false });
    kit.box(ENTRANCE.width, H - ENTRANCE.height, T, wallMat, ENTRANCE.x, ENTRANCE.height + (H - ENTRANCE.height) / 2, B.maxZ, { cast: false });
  }
  kit.obstacle(B.minX - 1, B.minX, B.minZ - 1, B.maxZ + 1);
  kit.obstacle(B.maxX, B.maxX + 1, B.minZ - 1, B.maxZ + 1);
  kit.obstacle(B.minX - 1, B.maxX + 1, B.minZ - 1, B.minZ);
  kit.obstacle(B.minX - 1, doorMinX, B.maxZ, B.maxZ + 1);
  kit.obstacle(doorMaxX, B.maxX + 1, B.maxZ, B.maxZ + 1);

  const buildCorridorWall = (side: 'north' | 'south') => {
    const wallZ = side === 'north' ? CORRIDOR.minZ : CORRIDOR.maxZ;
    const doors = ROOM_LIST.filter((r) => r.door.side === side).sort((a, b) => a.door.x - b.door.x);
    let cursor: number = B.minX;
    for (const room of doors) {
      const gapMin = room.door.x - room.door.width / 2;
      const gapMax = room.door.x + room.door.width / 2;
      if (gapMin > cursor + 0.01) {
        const len = gapMin - cursor;
        kit.box(len, H, T, wallMat, (cursor + gapMin) / 2, H / 2, wallZ, { cast: false });
        kit.obstacle(cursor, gapMin, wallZ - T / 2, wallZ + T / 2);
      }
      kit.box(gapMax - gapMin, H - DOOR_H, T, wallMat, room.door.x, DOOR_H + (H - DOOR_H) / 2, wallZ, { cast: false });
      cursor = gapMax;
    }
    if (B.maxX > cursor + 0.01) {
      const len = B.maxX - cursor;
      kit.box(len, H, T, wallMat, (cursor + B.maxX) / 2, H / 2, wallZ, { cast: false });
      kit.obstacle(cursor, B.maxX, wallZ - T / 2, wallZ + T / 2);
    }
  };
  buildCorridorWall('north');
  buildCorridorWall('south');

  for (const x of [-20, -11, -2, 8, 17, 30, 40, 54, 68, 96, 108, 132]) {
    kit.box(T, H, 24, wallMat, x, H / 2, -15, { cast: false });
    // Bornes croissantes en Z (minZ < maxZ) : un rectangle inversé ne bloquerait rien.
    kit.obstacle(x - T / 2, x + T / 2, B.minZ, CORRIDOR.minZ);
  }
  for (const x of [-16, 16, 40, 56, 96, 120]) {
    kit.box(T, H, 19, wallMat, x, H / 2, 12.5, { cast: false });
    kit.obstacle(x - T / 2, x + T / 2, CORRIDOR.maxZ, B.maxZ);
  }

  // ---------------------------------------------------------------- PORTES & ENSEIGNES
  for (const room of ROOM_LIST) {
    const wallZ = room.door.side === 'north' ? CORRIDOR.minZ : CORRIDOR.maxZ;
    const sideSign = room.door.side === 'north' ? 1 : -1;
    const half = room.door.width / 2;
    for (const sx of [-1, 1]) {
      const px = room.door.x + sx * (half + 0.09);
      kit.box(0.16, DOOR_H + 0.12, 0.62, mats.gold, px, (DOOR_H + 0.12) / 2, wallZ);
      kit.obstacle(px - 0.1, px + 0.1, wallZ - 0.3, wallZ + 0.3);
    }
    kit.box(room.door.width + 0.42, 0.14, 0.68, mats.gold, room.door.x, DOOR_H + 0.1, wallZ, { cast: false });
    const sign = ROOM_SIGN[room.id];
    const signW = Math.min(3.8, room.bounds.maxX - room.bounds.minX - 3);
    const signH = signW * 0.28;
    const signZ = wallZ + sideSign * (T / 2 + 0.035);
    const art = roomArt(room.id);
    kit.sign([sign.main], sign.sub, signW, signH, [room.door.x, 3.86, signZ], sideSign === 1 ? 0 : Math.PI, {
      emissive: 0.72,
      color: art.signColor,
      subColor: art.signSubColor,
      frame: false,
    });
  }

  // ---------------------------------------------------------------- PLAFONDS
  const corridorLen = B.maxX - B.minX;
  const corridorMid = (B.minX + B.maxX) / 2;
  kit.plane(corridorLen, 6, ceilingMat, corridorMid, CH, 0, Math.PI / 2);
  // Une seule corniche continue et discrète (plus de poutres répétées).
  for (const sz of [-1, 1]) {
    kit.box(corridorLen, 0.3, 0.42, mats.blackMarble, corridorMid, CH - 0.16, sz * 2.76, { cast: false });
    kit.box(corridorLen, 0.035, 0.05, mats.gold, corridorMid, 2.58, sz * 2.9, { cast: false });
  }

  // ---------------------------------------------------------------- DÉCOR DU COULOIR (minimal)
  const pilasterX = [-38, -26, -6, 4, 24, 44, 58, 70, 82, 98, 112];
  for (const side of ['north', 'south'] as const) {
    const wallZ = side === 'north' ? CORRIDOR.minZ : CORRIDOR.maxZ;
    const inZ = wallZ + (side === 'north' ? T / 2 + 0.16 : -(T / 2 + 0.16));
    for (const x of pilasterX) {
      if (ROOM_LIST.some((r) => r.door.side === side && Math.abs(r.door.x - x) < r.door.width / 2 + 1.4)) continue;
      kit.box(0.42, CH - 0.5, 0.3, mats.blackMarble, x, (CH - 0.5) / 2, inZ);
      kit.box(0.5, 0.12, 0.38, mats.gold, x, 0.06, inZ, { cast: false });
      kit.box(0.2, 0.035, 0.2, mats.warmGlow, x, 2.78, inZ + (side === 'north' ? 0.16 : -0.16), { cast: false });
      kit.obstacle(x - 0.26, x + 0.26, inZ - 0.2, inZ + 0.2);
    }
  }
  // Lustres sobres dans le couloir (6 lumières pour couvrir l'extension est, phase 39).
  const corridorLights: THREE.PointLight[] = [];
  for (const x of [-33, -9, 17, 47, 74, 100, 125]) {
    const ch = createChandelier(mats, { topRadius: 0.68, tiers: 2 });
    ch.group.position.set(x, CH - 1.25, 0);
    kit.add(ch.group);
    kit.extras.push(...ch.disposables);
    const light = kit.pointLight(0xffe4c0, 5.6, 15, x, CH - 1.55, 0);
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
  const hemi = new THREE.HemisphereLight(0xffe9d2, 0x1c141a, 0.3);
  kit.add(hemi);
}
