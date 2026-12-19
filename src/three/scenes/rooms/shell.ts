import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { BUILDING, CORRIDOR, ROOM_LIST, type RoomDef, type RoomId } from '../../../data/rooms';
import { createFeltTexture } from '../../materials/roomTextures';
import { createChandelier } from '../../models/Chandelier';
import type { SceneKit } from './kit';
import { addBench } from './props';

/** Enseignes des portes (côté couloir). */
export const ROOM_SIGN: Record<RoomId, { main: string; sub: string }> = {
  hall: { main: 'ROYALE CASINO', sub: 'HALL PRINCIPAL' },
  slots: { main: 'MACHINES À SOUS', sub: '10 MACHINES · JACKPOTS' },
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
};

const T = BUILDING.wallThickness;
const H = BUILDING.roomHeight;
const CH = BUILDING.corridorHeight;
const DOOR_H = BUILDING.doorHeight;

/** Matériau de sol propre à chaque salle. */
function createFloorMaterial(kit: SceneKit, room: RoomDef): { mat: THREE.Material; transparent: boolean } {
  const { minX, maxX, minZ, maxZ } = room.bounds;
  const w = maxX - minX;
  const d = maxZ - minZ;
  const mats = kit.mats;

  if (room.id === 'hall') {
    const mat = kit.track(mats.floor.clone());
    const map = mat.map?.clone() ?? null;
    if (map) {
      map.repeat.set(w / 4, d / 4);
      map.needsUpdate = true;
      mat.map = map;
      kit.track(map);
    }
    if (!kit.preset.floorReflection) {
      mat.transparent = false;
      mat.opacity = 1;
    }
    return { mat, transparent: mat.transparent };
  }
  if (room.id === 'vip' || room.id === 'prestige') {
    const mat = kit.track(mats.blackMarble.clone());
    return { mat, transparent: false };
  }
  if (room.id === 'bar') {
    const mat = kit.track(mats.wood.clone());
    mat.color.set(0xc79a6b);
    const map = mat.map?.clone() ?? null;
    if (map) {
      map.repeat.set(w / 2.2, d / 2.2);
      map.needsUpdate = true;
      mat.map = map;
      kit.track(map);
    }
    return { mat, transparent: false };
  }
  if (room.id === 'social') {
    const mat = kit.track(mats.whiteMarble.clone());
    mat.color.set(0xf2dcc0);
    const map = mat.map?.clone() ?? null;
    if (map) {
      map.repeat.set(w / 4, d / 4);
      map.needsUpdate = true;
      mat.map = map;
      kit.track(map);
    }
    return { mat, transparent: false };
  }
  const colors: Partial<Record<RoomId, string>> = {
    slots: '#241a3d',
    blackjack: '#0b4a30',
    poker: '#123a6b',
    roulette: '#5a1218',
    craps: '#0c5150',
    tournaments: '#1c1840',
    astral: '#0a0d2a',
    taverne: '#2a160c',
    prestige: '#2a1f2d',
  };
  const base = colors[room.id] ?? '#222028';
  const tex = kit.track(createFeltTexture(base));
  tex.repeat.set(w / 2.6, d / 2.6);
  const mat = kit.mat({ map: tex, roughness: 0.92, metalness: 0, envMapIntensity: 0.35 });
  return { mat, transparent: false };
}

/** Construit le bâtiment : sols, murs, plafonds, portes, couloir central et collisions. */
export function buildShell(kit: SceneKit, renderer: THREE.WebGLRenderer): void {
  const mats = kit.mats;
  const B = BUILDING;
  const wallMat = mats.blackMarble;
  const ceilingMat = kit.mat({ color: 0x0d0b12, roughness: 0.92, metalness: 0.08 });

  // ---------------------------------------------------------------- SOLS
  // Reflets temps réel dans le couloir et le hall : toujours construits, puis
  // activés/désactivés à la volée selon la qualité (aucune reconstruction).
  const reflectors: Reflector[] = [];
  const addReflector = (w: number, d: number, x: number, z: number, zones: string[]) => {
    const geo = kit.geo(new THREE.PlaneGeometry(w, d));
    const r = new Reflector(geo, {
      clipBias: 0.003,
      textureWidth: kit.preset.reflectionSize,
      textureHeight: kit.preset.reflectionSize,
      color: 0x3a3e46,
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
  addReflector(32, 19, 0, 12.5, ['hall']);

  // Éclairage d'ensemble du hall : un projecteur qui projette les ombres.
  // Une seule shadow map dans tout le casino, mise à jour uniquement quand
  // la qualité change (ombres statiques).
  const hallSpot = new THREE.SpotLight(0xfff3e2, 62, 28, 0.95, 0.85, 1.9);
  hallSpot.name = 'HallShadowSpot';
  hallSpot.position.set(0, H - 1.0, 9);
  hallSpot.target.position.set(0, 0, 10);
  hallSpot.castShadow = true;
  hallSpot.shadow.mapSize.set(kit.preset.shadowMapSize, kit.preset.shadowMapSize);
  hallSpot.shadow.camera.near = 1;
  hallSpot.shadow.camera.far = 18;
  hallSpot.shadow.bias = -0.0012;
  hallSpot.shadow.radius = 3;
  kit.add(hallSpot);
  kit.add(hallSpot.target);
  kit.extras.push({ dispose: () => hallSpot.dispose() });

  const floorGeos: THREE.PlaneGeometry[] = [];
  for (const room of ROOM_LIST) {
    const b = room.bounds;
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    const { mat } = createFloorMaterial(kit, room);
    const geo = kit.geo(new THREE.PlaneGeometry(w, d));
    floorGeos.push(geo);
    const floor = new THREE.Mesh(geo, mat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((b.minX + b.maxX) / 2, 0.012, (b.minZ + b.maxZ) / 2);
    floor.receiveShadow = true;
    kit.add(floor);
  }
  // Sol du couloir : marbre noir, légèrement translucide au-dessus du reflet.
  {
    const corridorFloorMat = kit.track(mats.blackMarble.clone());
    corridorFloorMat.color.set(0x8a8a98);
    const map = corridorFloorMat.map?.clone() ?? null;
    if (map) {
      map.repeat.set(16, 1.4);
      map.needsUpdate = true;
      corridorFloorMat.map = map;
      kit.track(map);
    }
    corridorFloorMat.transparent = true;
    corridorFloorMat.opacity = 0.94;
    const geo = kit.geo(new THREE.PlaneGeometry(CORRIDOR.maxX - CORRIDOR.minX, CORRIDOR.maxZ - CORRIDOR.minZ));
    const corridorFloor = new THREE.Mesh(geo, corridorFloorMat);
    corridorFloor.rotation.x = -Math.PI / 2;
    corridorFloor.position.set((CORRIDOR.minX + CORRIDOR.maxX) / 2, 0.012, 0);
    corridorFloor.receiveShadow = true;
    kit.add(corridorFloor);

    // Tapis central de l'Avenue Royale.
    const corridorLen = CORRIDOR.maxX - CORRIDOR.minX;
    const corridorMid = (CORRIDOR.minX + CORRIDOR.maxX) / 2;
    const runnerMat = kit.track(mats.carpet.clone());
    const runnerMap = mats.carpet.map?.clone() ?? null;
    if (runnerMap) {
      runnerMap.repeat.set(corridorLen / 4, 1.1);
      runnerMap.needsUpdate = true;
      runnerMat.map = runnerMap;
      kit.track(runnerMap);
    }
    kit.box(corridorLen - 4, 0.02, 3.0, runnerMat, corridorMid, 0.026, 0, { cast: false });
    for (const sz of [-1, 1]) {
      kit.box(corridorLen - 4, 0.03, 0.1, mats.gold, corridorMid, 0.032, sz * 1.55, { cast: false });
    }
  }

  // ---------------------------------------------------------------- MURS STRUCTURELS
  // Enceinte extérieure.
  kit.box(T, H, B.maxZ - B.minZ + T * 2, wallMat, B.minX, H / 2, (B.minZ + B.maxZ) / 2, { cast: false });
  kit.box(T, H, B.maxZ - B.minZ + T * 2, wallMat, B.maxX, H / 2, (B.minZ + B.maxZ) / 2, { cast: false });
  kit.box(B.maxX - B.minX + T * 2, H, T, wallMat, 0, H / 2, B.minZ, { cast: false });
  kit.box(B.maxX - B.minX + T * 2, H, T, wallMat, 0, H / 2, B.maxZ, { cast: false });
  kit.obstacle(B.minX - 1, B.minX, B.minZ - 1, B.maxZ + 1);
  kit.obstacle(B.maxX, B.maxX + 1, B.minZ - 1, B.maxZ + 1);
  kit.obstacle(B.minX - 1, B.maxX + 1, B.minZ - 1, B.minZ);
  kit.obstacle(B.minX - 1, B.maxX + 1, B.maxZ, B.maxZ + 1);

  // Murs du couloir (z = ±3) avec ouvertures de portes.
  const buildCorridorWall = (side: 'north' | 'south') => {
    const wallZ = side === 'north' ? CORRIDOR.minZ : CORRIDOR.maxZ;
    const doors = ROOM_LIST.filter((r) => r.door.side === side).sort((a, b) => a.door.x - b.door.x);
    let cursor: number = B.minX;
    for (const room of doors) {
      const gapMin = room.door.x - room.door.width / 2;
      const gapMax = room.door.x + room.door.width / 2;
      // Mur avant la porte.
      if (gapMin > cursor + 0.01) {
        const len = gapMin - cursor;
        kit.box(len, H, T, wallMat, (cursor + gapMin) / 2, H / 2, wallZ, { cast: false });
        kit.obstacle(cursor, gapMin, wallZ - T / 2, wallZ + T / 2);
      }
      // Linteau au-dessus de la porte.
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

  // Cloisons entre salles.
  const northDividers = [-20, -11, -2, 8, 17, 30, 40, 54];
  for (const x of northDividers) {
    kit.box(T, H, 24, wallMat, x, H / 2, -15, { cast: false });
    kit.obstacle(x - T / 2, x + T / 2, CORRIDOR.minZ, B.minZ);
  }
  for (const x of [-16, 16, 40, 56]) {
    kit.box(T, H, 19, wallMat, x, H / 2, 12.5, { cast: false });
    kit.obstacle(x - T / 2, x + T / 2, CORRIDOR.maxZ, B.maxZ);
  }

  // ---------------------------------------------------------------- PORTES & ENSEIGNES
  for (const room of ROOM_LIST) {
    const wallZ = room.door.side === 'north' ? CORRIDOR.minZ : CORRIDOR.maxZ;
    const sideSign = room.door.side === 'north' ? 1 : -1; // direction du couloir depuis le mur
    const half = room.door.width / 2;
    for (const sx of [-1, 1]) {
      const px = room.door.x + sx * (half + 0.11);
      kit.box(0.22, DOOR_H + 0.2, 0.72, mats.gold, px, (DOOR_H + 0.2) / 2, wallZ);
      kit.box(0.32, 0.16, 0.82, mats.goldBright, px, 0.08, wallZ, { cast: false });
      kit.box(0.3, 0.2, 0.82, mats.gold, px, DOOR_H + 0.1, wallZ, { cast: false });
      kit.obstacle(px - 0.13, px + 0.13, wallZ - 0.34, wallZ + 0.34);
    }
    kit.box(room.door.width + 0.5, 0.2, 0.76, mats.gold, room.door.x, DOOR_H + 0.14, wallZ, { cast: false });
    // Enseigne lumineuse au-dessus de la porte, côté couloir.
    const sign = ROOM_SIGN[room.id];
    const signW = Math.min(4.4, room.bounds.maxX - room.bounds.minX - 2.4);
    const signH = signW * 0.3;
    const signZ = wallZ + sideSign * (T / 2 + 0.035);
    kit.sign([sign.main], sign.sub, signW, signH, [room.door.x, 4.16, signZ], sideSign === 1 ? 0 : Math.PI, {
      emissive: 1.0,
      color: room.accent,
    });
    // Seuil doré au sol.
    kit.box(room.door.width, 0.02, 0.5, mats.gold, room.door.x, 0.03, wallZ, { cast: false });
  }

  // ---------------------------------------------------------------- PLAFONDS
  // Plafond bas du couloir (longueur étendue aux salles Phase 13).
  const corridorLen = B.maxX - B.minX;
  const corridorMid = (B.minX + B.maxX) / 2;
  kit.plane(corridorLen, 6, ceilingMat, corridorMid, CH, 0, Math.PI / 2);
  // Poutres dorées et corniches du couloir.
  for (let x = B.minX + 2; x <= B.maxX - 2; x += 4) {
    kit.box(0.22, 0.16, 5.8, mats.gold, x, CH - 0.08, 0, { cast: false });
  }
  for (const sz of [-1, 1]) {
    kit.box(corridorLen, 0.26, 0.34, mats.gold, corridorMid, CH - 0.14, sz * 2.78, { cast: false });
    kit.box(corridorLen, 0.1, 0.12, mats.goldBright, corridorMid, 2.5, sz * 2.82, { cast: false });
  }
  // Plafonds des salles.
  for (const room of ROOM_LIST) {
    const b = room.bounds;
    kit.plane(b.maxX - b.minX, b.maxZ - b.minZ, ceilingMat, (b.minX + b.maxX) / 2, H, (b.minZ + b.maxZ) / 2, Math.PI / 2);
  }

  // ---------------------------------------------------------------- DÉCOR DU COULOIR
  // Pilastres de marbre noir et appliques le long des murs.
  const pilasterPositions = (side: 'north' | 'south') => {
    const doors = ROOM_LIST.filter((r) => r.door.side === side);
    const gaps = doors.map((r) => [r.door.x - r.door.width / 2 - 0.55, r.door.x + r.door.width / 2 + 0.55] as const);
    const clear = (x: number) => gaps.every(([a, b]) => x < a || x > b);
    const list: number[] = [];
    for (let x = B.minX + 1.5; x <= B.maxX - 1.5; x += 4.4) {
      const rounded = Math.round(x * 10) / 10;
      if (clear(rounded) && Math.abs(rounded - (doors[0]?.door.x ?? 0)) > 2.9) list.push(rounded);
    }
    return list;
  };
  for (const side of ['north', 'south'] as const) {
    const wallZ = side === 'north' ? CORRIDOR.minZ : CORRIDOR.maxZ;
    const inZ = wallZ + (side === 'north' ? T / 2 + 0.17 : -(T / 2 + 0.17));
    for (const x of pilasterPositions(side)) {
      kit.box(0.46, CH - 0.55, 0.34, mats.blackMarble, x, (CH - 0.55) / 2, inZ);
      kit.box(0.58, 0.18, 0.44, mats.gold, x, 0.09, inZ);
      kit.box(0.56, 0.2, 0.42, mats.gold, x, CH - 0.64, inZ);
      kit.sphere(0.13, mats.warmGlow, x, 2.72, inZ + (side === 'north' ? 0.2 : -0.2), { seg: 12, cast: false });
      kit.obstacle(x - 0.28, x + 0.28, inZ - 0.22, inZ + 0.22);
    }
  }
  // Lustres du couloir.
  const corridorLights: THREE.PointLight[] = [];
  for (const x of [-30, -10, 10, 30, 51, 63]) {
    const ch = createChandelier(mats, { topRadius: 0.82, tiers: 2 });
    ch.group.position.set(x, CH - 1.05, 0);
    kit.add(ch.group);
    kit.extras.push(...ch.disposables);
    const light = kit.pointLight(0xffe4c0, 5.4, 15, x, CH - 1.5, 0);
    if (light) corridorLights.push(light);
  }
  // Écrans LED d'information dans le couloir.
  kit.board('BIENVENUE AU ROYALE', ['13 salles à explorer', 'Plan du casino : Échap → Plan du casino'], 3.2, 1.5, [-36.4, 3.1, -2.77], 0, {
    accent: '#ffd45e',
  });
  kit.board('MACHINES À SOUS', ['10 machines · 10 univers', 'Jackpots progressifs dans la salle des machines'], 3.2, 1.5, [18.3, 3.1, -2.77], 0, {
    accent: '#ff6f8f',
  });
  kit.board('TOURNOIS ROYALE', ['Salle des tournois', 'Inscriptions et tableaux : Phase 4'], 3.2, 1.5, [-36.4, 3.1, 2.77], Math.PI, {
    accent: '#c08cff',
  });
  kit.board('BAR LE ROYALE', ['Cocktails virtuels au comptoir', 'Espace social et fontaine à deux pas'], 3.2, 1.5, [34.3, 3.1, 2.77], Math.PI, {
    accent: '#ffb066',
  });
  // Bancs le long du couloir.
  addBench(kit, -12, 2.45, Math.PI, 2.4);
  kit.obstacle(-13.2, -10.8, 2.1, 2.78);
  addBench(kit, 12, 2.45, Math.PI, 2.4);
  kit.obstacle(10.8, 13.2, 2.1, 2.78);
  addBench(kit, -22.4, -2.45, 0, 2.4);
  kit.obstacle(-23.6, -21.2, -2.78, -2.1);
  addBench(kit, 7.8, -2.45, 0, 2.4);
  kit.obstacle(6.6, 9.0, -2.78, -2.1);
  addBench(kit, 29.4, -2.45, 0, 2.4);
  kit.obstacle(28.2, 30.6, -2.78, -2.1);

  void renderer;

  // Les lumières du couloir sont rangées dans les extras pour l'animation (voir HallScene).
  kit.extras.push({
    dispose: () => {
      for (const r of reflectors) r.dispose();
    },
  });
  kit.corridorLights = corridorLights;
  const hemi = new THREE.HemisphereLight(0xe6ecff, 0x211a24, 0.36);
  kit.add(hemi);
}
