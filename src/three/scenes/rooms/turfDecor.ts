import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RoomDef } from '../../../data/rooms';
import { TURF_DISTANCE_METERS, TURF_RUNNERS } from '../../../games/turf/turf';
import { TURF_ROOM_SEED, TurfRoomCycle, turfLaneOf } from '../../../games/turf/turfRoom';
import {
  publishTurfLive,
  registerTurfBetHost,
  type TurfLeaderPose,
  type TurfSettlementView,
  type TurfTicketView,
} from '../../../games/turf/turfRoomStore';
import { turfBetOnCycle, turfCancelOnCycle, turfSettleCycle, type TurfWallet } from '../../../games/turf/turfBetting';
import { recordTurfSettlement } from '../../../games/turf/turfCareer';
import { readTurfSession, writeTurfSession } from '../../../games/sessionPersist';
import { useGameStore } from '../../../game/store';
import { bankBalance, bankCredit, bankRefund, bankStake } from '../../../economy/bank';
import { useProfile } from '../../../progression/profileStore';
import type { SceneKit } from './kit';

/**
 * Étape 2 — Le Turf : hippodrome couvert Art déco (nuit, vert profond et or).
 * Piste en terre en stade avec 8 couloirs, barrières blanches, tribunes de velours,
 * guichet des paris, tableau des cotes, tableau des positions en direct et
 * 8 chevaux low-poly animés par leurs jambes.
 *
 * Les chevaux sont 3 InstancedMesh seulement (corps + selles + 32 jambes) :
 * 3 appels de rendu pour tout le peloton. Les deux tableaux sont des textures canvas
 * mises à jour à 4 Hz. Le cycle de course (60 s) n'avance que si la salle est visible
 * (animation de salle exécutée par HallScene pour les salles visibles uniquement).
 */

/** Géométrie de la piste (stade : deux lignes droites et deux demi-tours). */
export const TURF_TRACK = {
  /** Centre de la piste dans la salle. */
  cx: 125.0,
  cz: -17.8,
  /** Rayon extérieur et rayon intérieur (bord du pré central). */
  outerR: 4.4,
  innerR: 1.2,
  /** Demi-longueur des lignes droites. */
  straightHalf: 4.0,
  lanes: TURF_RUNNERS,
  /** Ligne de départ / d'arrivée sur la ligne droite est (côté tribunes). */
  startZ: -15.8,
  /** Nombre de tours visuels pour les 1000 m de la course. */
  laps: 2,
} as const;

/** Rayon du couloir `lane` (0 = corde, 7 = extérieur). */
export function turfLaneRadius(lane: number): number {
  const { innerR, outerR, lanes } = TURF_TRACK;
  const k = Math.min(lanes - 1, Math.max(0, Math.round(Number.isFinite(lane) ? lane : 0)));
  return innerR + ((k + 0.5) * (outerR - innerR)) / lanes;
}

/** Longueur d'un tour de piste pour un couloir (m). */
export function turfLapLength(lane: number): number {
  return 4 * TURF_TRACK.straightHalf + 2 * Math.PI * turfLaneRadius(lane);
}

/**
 * Point de la piste pour un couloir et une distance moteur (0 à 1000 m) :
 * position monde et vecteur avant (fx, fz). Les 1000 m font 2 tours de piste.
 */
export function turfTrackPoint(
  lane: number,
  distanceMeters: number,
): { x: number; z: number; fx: number; fz: number } {
  const { cx, cz, straightHalf, startZ: sz } = TURF_TRACK;
  const r = turfLaneRadius(lane);
  const lap = 4 * straightHalf + 2 * Math.PI * r;
  const d = Number.isFinite(distanceMeters)
    ? Math.max(0, Math.min(TURF_DISTANCE_METERS, distanceMeters))
    : 0;
  const raw = (d / TURF_DISTANCE_METERS) * TURF_TRACK.laps * lap;
  const s = ((raw % lap) + lap) % lap;
  const northEndZ = cz - straightHalf;
  const southEndZ = cz + straightHalf;
  const sA = sz - northEndZ;
  const sB = sA + Math.PI * r;
  const sC = sB + 2 * straightHalf;
  const sD = sC + Math.PI * r;
  if (s < sA) return { x: cx + r, z: sz - s, fx: 0, fz: -1 };
  if (s < sB) {
    const a = (s - sA) / r;
    return { x: cx + r * Math.cos(a), z: northEndZ - r * Math.sin(a), fx: -Math.sin(a), fz: -Math.cos(a) };
  }
  if (s < sC) {
    const dd = s - sB;
    return { x: cx - r, z: northEndZ + dd, fx: 0, fz: 1 };
  }
  if (s < sD) {
    const a = Math.PI + (s - sC) / r;
    return { x: cx + r * Math.cos(a), z: southEndZ - r * Math.sin(a), fx: -Math.sin(a), fz: -Math.cos(a) };
  }
  const dd = s - sD;
  return { x: cx + r, z: southEndZ - dd, fx: 0, fz: -1 };
}

/* ------------------------------------------------------------------ */
/* Petits utilitaires géométrie                                        */
/* ------------------------------------------------------------------ */

interface BoxPart {
  w: number;
  h: number;
  d: number;
  x: number;
  y: number;
  z: number;
  rx?: number;
  rz?: number;
  ry?: number;
}

/** Fusionne des boîtes (déjà positionnées/orientées) en une seule géométrie. */
function mergedBoxes(kit: SceneKit, parts: BoxPart[]): THREE.BufferGeometry {
  const list = parts.map((p) => {
    const g = new THREE.BoxGeometry(p.w, p.h, p.d);
    if (p.rx) g.rotateX(p.rx);
    if (p.rz) g.rotateZ(p.rz);
    if (p.ry) g.rotateY(p.ry);
    g.translate(p.x, p.y, p.z);
    return g;
  });
  const merged = list.length === 1 ? list[0]! : mergeGeometries(list, false) ?? list[0]!;
  for (const g of list) if (g !== merged) g.dispose();
  return kit.geo(merged);
}

/** Contour en stade (rayon + demi-longueur) dans le repère du plan (Y = nord). */
function addStadium(path: THREE.Shape | THREE.Path, radius: number, half: number): void {
  path.moveTo(radius, -half);
  path.lineTo(radius, half);
  path.absarc(0, half, radius, 0, Math.PI, false);
  path.lineTo(-radius, -half);
  path.absarc(0, -half, radius, Math.PI, Math.PI * 2, false);
  path.closePath();
}

/* ------------------------------------------------------------------ */
/* Chevaux low-poly (3 InstancedMesh)                                  */
/* ------------------------------------------------------------------ */

/** Robes des 8 partants (une couleur différente par numéro). */
const COAT_COLORS = [0x8a5a2b, 0xe6dfd2, 0x23201e, 0xa65b2a, 0xc9a26b, 0x5c4030, 0xd8d2c8, 0x9a3b2c] as const;
/** Couleurs des tapis de selle. */
const SADDLE_COLORS = [0xe6c15c, 0x1f8a5a, 0xc0392b, 0x2f6fd0, 0x8a4fd0, 0xe08a2c, 0x1fa8a0, 0xd05a8a] as const;
/** Pivots des 4 jambes dans le repère du cheval (avant G, avant D, arrière G, arrière D). */
const LEG_PIVOTS: ReadonlyArray<readonly [number, number, number]> = [
  [0.26, 0.67, 0.11],
  [0.26, 0.67, -0.11],
  [-0.28, 0.67, 0.11],
  [-0.28, 0.67, -0.11],
];
const STRIDE_LENGTH = 1.8;

interface HorseField {
  update: (cycle: TurfRoomCycle, elapsed: number) => void;
}

/**
 * Peloton des 8 chevaux : corps (tronc, poitrail, encolure, tête, oreilles, queue),
 * tapis de selle et 4 jambes par cheval. 3 InstancedMesh → 3 appels de rendu,
 * ~1 200 triangles, matrices mises à jour chaque image (32 jambes + 8 corps).
 */
function createHorseField(kit: SceneKit): HorseField {
  const count = TURF_RUNNERS;
  const bodyGeo = mergedBoxes(kit, [
    { w: 0.78, h: 0.42, d: 0.30, x: 0, y: 0.86, z: 0 },
    { w: 0.30, h: 0.40, d: 0.40, x: 0.32, y: 0.68, z: 0 },
    { w: 0.16, h: 0.52, d: 0.18, x: 0.44, y: 1.16, z: 0, rz: -0.62 },
    { w: 0.34, h: 0.17, d: 0.16, x: 0.66, y: 1.36, z: 0, rz: -0.18 },
    { w: 0.06, h: 0.14, d: 0.05, x: 0.60, y: 1.50, z: 0.06, rz: -0.1 },
    { w: 0.06, h: 0.14, d: 0.05, x: 0.60, y: 1.50, z: -0.06, rz: -0.1 },
    { w: 0.36, h: 0.09, d: 0.09, x: -0.48, y: 0.80, z: 0, rz: 0.75 },
    { w: 0.10, h: 0.12, d: 0.10, x: -0.36, y: 0.90, z: 0, rz: 0.6 },
  ]);
  const saddleGeo = mergedBoxes(kit, [
    { w: 0.34, h: 0.05, d: 0.37, x: -0.02, y: 1.09, z: 0 },
    { w: 0.20, h: 0.08, d: 0.33, x: -0.02, y: 1.14, z: 0 },
  ]);
  const legGeo = mergedBoxes(kit, [
    { w: 0.085, h: 0.40, d: 0.085, x: 0, y: -0.20, z: 0 },
    { w: 0.06, h: 0.28, d: 0.06, x: 0.01, y: -0.50, z: 0 },
    { w: 0.085, h: 0.08, d: 0.085, x: 0.02, y: -0.64, z: 0 },
  ]);
  const coatMat = kit.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.04 }));
  const saddleMat = kit.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.12 }));
  const coats = new THREE.InstancedMesh(bodyGeo, coatMat, count);
  const saddles = new THREE.InstancedMesh(saddleGeo, saddleMat, count);
  const legs = new THREE.InstancedMesh(legGeo, coatMat, count * 4);
  const color = new THREE.Color();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const pairs: Array<[THREE.InstancedMesh, readonly number[]]> = [
    [coats, COAT_COLORS],
    [legs, COAT_COLORS],
    [saddles, SADDLE_COLORS],
  ];
  for (const [mesh, palette] of pairs) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.dynamic = true;
    for (let i = 0; i < mesh.count; i++) {
      mesh.setMatrixAt(i, zero);
      mesh.setColorAt(i, color.setHex(palette[i % palette.length]!));
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
    kit.root.add(mesh);
  }

  const dummy = new THREE.Object3D();
  const mA = new THREE.Matrix4();
  const mB = new THREE.Matrix4();
  const mM = new THREE.Matrix4();

  const update = (cycle: TurfRoomCycle, elapsed: number): void => {
    const runners = cycle.race.runners;
    const positions = cycle.framePositions(cycle.raceTime);
    const byId = new Map(positions.map((p) => [p.runnerId, p.distance]));
    const racing = cycle.phase === 'racing';
    for (let i = 0; i < count; i++) {
      const runner = runners[i];
      if (!runner) {
        coats.setMatrixAt(i, zero);
        saddles.setMatrixAt(i, zero);
        for (let l = 0; l < 4; l++) legs.setMatrixAt(i * 4 + l, zero);
        continue;
      }
      const lane = turfLaneOf(runner);
      const dist = byId.get(runner.id) ?? 0;
      const pt = turfTrackPoint(lane, dist);
      const yaw = Math.atan2(-pt.fz, pt.fx);
      const stride = dist * ((Math.PI * 2) / STRIDE_LENGTH);
      const bob = racing ? Math.abs(Math.sin(stride)) * 0.05 : Math.sin(elapsed * 1.5 + i * 1.2) * 0.008;
      const pitch = racing ? Math.sin(stride) * 0.035 : 0;
      dummy.position.set(pt.x, bob, pt.z);
      dummy.rotation.set(0, yaw, pitch);
      dummy.updateMatrix();
      coats.setMatrixAt(i, dummy.matrix);
      saddles.setMatrixAt(i, dummy.matrix);
      for (let l = 0; l < 4; l++) {
        const pivot = LEG_PIVOTS[l]!;
        const front = l < 2;
        const side = l % 2 === 0 ? 1 : -1;
        // Galop : jambes avant ensemble, jambes arrière en opposition, léger décalage latéral.
        const swing = racing
          ? Math.sin(stride + (front ? 0 : Math.PI) + (side < 0 ? 0.35 : 0)) * 0.62
          : Math.sin(elapsed * 1.5 + i * 1.1 + l) * 0.03;
        mA.makeTranslation(pivot[0], pivot[1], pivot[2]);
        mB.makeRotationZ(swing);
        mA.multiply(mB);
        mM.multiplyMatrices(dummy.matrix, mA);
        legs.setMatrixAt(i * 4 + l, mM);
      }
    }
    coats.instanceMatrix.needsUpdate = true;
    saddles.instanceMatrix.needsUpdate = true;
    legs.instanceMatrix.needsUpdate = true;
  };

  return { update };
}

/* ------------------------------------------------------------------ */
/* Tableaux canvas (cotes et positions en direct)                      */
/* ------------------------------------------------------------------ */

interface BoardHandle {
  ctx: CanvasRenderingContext2D | null;
  tex: THREE.CanvasTexture | null;
}

function createBoardPlane(
  kit: SceneKit,
  w: number,
  h: number,
  pxW: number,
  pxH: number,
  pos: [number, number, number],
  rotY: number,
): BoardHandle {
  let tex: THREE.CanvasTexture | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (canvas) {
    canvas.width = pxW;
    canvas.height = pxH;
    ctx = canvas.getContext('2d');
    if (ctx) {
      tex = kit.track(new THREE.CanvasTexture(canvas));
      tex.colorSpace = THREE.SRGBColorSpace;
    }
  }
  const material = kit.track(
    new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: 0.72,
      color: tex ? 0xffffff : 0x0b1a12,
      roughness: 0.5,
      metalness: 0.08,
    }),
  );
  kit.plane(w, h, material, pos[0], pos[1], pos[2], 0, rotY);
  const frame = kit.group(pos[0], pos[1], pos[2], rotY);
  frame.translateZ(-0.04);
  const fw = 0.07;
  kit.box(w + fw * 2, fw, 0.08, kit.mats.gold, 0, h / 2 + fw / 2, 0, { parent: frame, cast: false });
  kit.box(w + fw * 2, fw, 0.08, kit.mats.gold, 0, -h / 2 - fw / 2, 0, { parent: frame, cast: false });
  kit.box(fw, h, 0.08, kit.mats.gold, -w / 2 - fw / 2, 0, 0, { parent: frame, cast: false });
  kit.box(fw, h, 0.08, kit.mats.gold, w / 2 + fw / 2, 0, 0, { parent: frame, cast: false });
  return { ctx, tex };
}

function beginBoard(ctx: CanvasRenderingContext2D, w: number, h: number, title: string, sub: string): void {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#07130d';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#0d2418';
  ctx.fillRect(10, 10, w - 20, 58);
  ctx.strokeStyle = '#d9b24a';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2d27a';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText(title, 24, 40);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#a8e0bb';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText(sub, w - 24, 40);
}

function phaseLabel(cycle: TurfRoomCycle): string {
  if (cycle.phase === 'betting') return `DÉPART DANS ${Math.ceil(cycle.bettingLeft)} s`;
  if (cycle.phase === 'racing') return 'COURSE EN COURS';
  return 'ARRIVÉE';
}

function drawOddsBoard(board: BoardHandle, cycle: TurfRoomCycle): void {
  const ctx = board.ctx;
  if (!ctx) return;
  const W = 768;
  const H = 480;
  beginBoard(ctx, W, H, `COTES · COURSE N°${cycle.raceIndex + 1}`, phaseLabel(cycle));
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillStyle = '#d9b24a';
  ctx.textAlign = 'left';
  ctx.fillText('N°', 26, 80);
  ctx.fillText('CHEVAL', 74, 80);
  ctx.textAlign = 'right';
  ctx.fillText('GAGNANT', 560, 80);
  ctx.fillText('PLACÉ', 736, 80);
  const rows = cycle.oddsRows();
  rows.forEach((row, idx) => {
    const y = 98 + idx * 46;
    if (idx % 2 === 0) {
      ctx.fillStyle = 'rgba(217, 178, 74, 0.08)';
      ctx.fillRect(16, y, W - 32, 44);
    }
    ctx.fillStyle = '#1f8a5a';
    ctx.fillRect(24, y + 7, 38, 30);
    ctx.fillStyle = '#f6efd8';
    ctx.font = 'bold 22px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(row.lane + 1), 43, y + 23);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f6efd8';
    ctx.fillText(row.name, 74, y + 23);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd45e';
    ctx.font = 'bold 24px Georgia, serif';
    ctx.fillText(row.win.toFixed(1), 560, y + 23);
    ctx.fillStyle = '#a8e0bb';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.fillText(row.place.toFixed(1), 736, y + 23);
  });
  if (board.tex) board.tex.needsUpdate = true;
}

function drawLiveBoard(board: BoardHandle, cycle: TurfRoomCycle): void {
  const ctx = board.ctx;
  if (!ctx) return;
  const W = 768;
  const H = 384;
  let title: string;
  let sub: string;
  if (cycle.phase === 'betting') {
    title = 'PROCHAINE COURSE';
    sub = `DÉPART DANS ${Math.ceil(cycle.bettingLeft)} s`;
  } else if (cycle.phase === 'racing') {
    title = 'COURSE EN COURS';
    sub = `${Math.round(cycle.raceTime)} s / 60 s`;
  } else {
    title = 'ARRIVÉE';
    sub = 'RÉSULTAT OFFICIEL';
  }
  beginBoard(ctx, W, H, title, sub);
  let entries: Array<{ rank: number; lane: number; name: string; value: string }>;
  if (cycle.phase === 'result') {
    entries = cycle.finishRows().map((r) => ({ rank: r.rank, lane: r.lane, name: r.name, value: `${r.time.toFixed(2)} s` }));
  } else if (cycle.phase === 'racing') {
    const standings = cycle.standings();
    const lead = standings[0]?.distance ?? 0;
    entries = standings.map((s) => ({
      rank: s.rank,
      lane: s.lane,
      name: s.name,
      value: s.rank === 1 ? 'en tête' : `-${Math.max(0, lead - s.distance).toFixed(1)} m`,
    }));
  } else {
    entries = cycle.oddsRows().map((o, i) => ({ rank: i + 1, lane: o.lane, name: o.name, value: `cote ${o.win.toFixed(1)}` }));
  }
  ctx.textBaseline = 'middle';
  entries.forEach((row, idx) => {
    const y = 88 + idx * 36;
    if (idx % 2 === 0) {
      ctx.fillStyle = 'rgba(217, 178, 74, 0.08)';
      ctx.fillRect(16, y, W - 32, 34);
    }
    ctx.fillStyle = row.rank === 1 ? '#d9b24a' : '#0f3a22';
    ctx.fillRect(22, y + 3, 34, 28);
    ctx.fillStyle = row.rank === 1 ? '#07130d' : '#f6efd8';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(row.rank), 39, y + 18);
    ctx.fillStyle = '#1f8a5a';
    ctx.fillRect(62, y + 5, 30, 24);
    ctx.fillStyle = '#f6efd8';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(String(row.lane + 1), 77, y + 18);
    ctx.textAlign = 'left';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.fillStyle = '#f6efd8';
    ctx.fillText(row.name, 104, y + 18);
    ctx.textAlign = 'right';
    ctx.fillStyle = row.rank === 1 ? '#ffd45e' : '#a8e0bb';
    ctx.fillText(row.value, W - 24, y + 18);
  });
  if (board.tex) board.tex.needsUpdate = true;
}

/* ------------------------------------------------------------------ */
/* Décor de la salle                                                   */
/* ------------------------------------------------------------------ */

/** Étape 2 — décore Le Turf : piste, barrières, tribunes, guichet, tableaux et chevaux. */
export function buildTurfDecor(kit: SceneKit, room: RoomDef): void {
  const gold = kit.mats.gold;
  const dark = kit.mat({ color: 0x0d1c14, roughness: 0.55, metalness: 0.3 });
  const earth = kit.mat({ color: 0x6b4a2c, roughness: 0.96, metalness: 0.02 });
  const grass = kit.mat({ color: 0x0f3a22, roughness: 0.92, metalness: 0.02 });
  const railMat = kit.mat({ color: 0xe9e2cf, roughness: 0.6, metalness: 0.08 });
  const velvet = kit.mat({ color: 0x12402a, roughness: 0.9, metalness: 0.03 });

  // Petits ornements masqués en qualité faible (p32LowHide).
  const detailGold = kit.track(gold.clone());
  detailGold.userData = { ...detailGold.userData, p32LowHide: true };
  const detailWarm = kit.glow('#ffd98a', 1.1);
  detailWarm.userData = { ...detailWarm.userData, p32LowHide: true };

  const { cx, cz, outerR, innerR, straightHalf, startZ } = TURF_TRACK;

  // Piste en terre : anneau en stade entre le rayon extérieur et le pré central.
  const trackShape = new THREE.Shape();
  addStadium(trackShape, outerR, straightHalf);
  trackShape.holes.push((() => {
    const hole = new THREE.Path();
    addStadium(hole, innerR - 0.02, straightHalf);
    return hole;
  })());
  const trackMesh = new THREE.Mesh(
    kit.geo(new THREE.ShapeGeometry(trackShape, 14).rotateX(-Math.PI / 2).translate(cx, 0.03, cz)),
    earth,
  );
  trackMesh.receiveShadow = true;
  kit.root.add(trackMesh);

  // Pré central et médaillon doré.
  const infieldShape = new THREE.Shape();
  addStadium(infieldShape, innerR - 0.04, straightHalf);
  const infieldMesh = new THREE.Mesh(
    kit.geo(new THREE.ShapeGeometry(infieldShape, 14).rotateX(-Math.PI / 2).translate(cx, 0.05, cz)),
    grass,
  );
  infieldMesh.receiveShadow = true;
  kit.root.add(infieldMesh);
  kit.torus(0.62, 0.035, gold, cx, 0.075, cz, { rotX: Math.PI / 2, seg: 24, cast: false });
  kit.cylinder(0.34, 0.34, 0.03, detailGold, cx, 0.08, cz, { seg: 16, cast: false });
  kit.torus(0.2, 0.025, gold, cx, 0.1, cz, { rotX: Math.PI / 2, seg: 18, cast: false });

  // Barrières blanches autour de la piste (extérieur et pré), droites puis demi-tours.
  const outerRailR = outerR + 0.1;
  const innerRailR = innerR - 0.1;
  const railY = 0.92;
  for (const sx of [-1, 1]) {
    kit.box(0.06, 0.07, straightHalf * 2, railMat, cx + sx * outerRailR, railY, cz, { cast: false });
    kit.box(0.06, 0.07, straightHalf * 2, railMat, cx + sx * innerRailR, railY, cz, { cast: false });
    for (let k = 0; k <= 4; k++) {
      const pz = cz - straightHalf + (k / 4) * straightHalf * 2;
      kit.cylinder(0.035, 0.04, 0.9, railMat, cx + sx * outerRailR, 0.45, pz, { seg: 6, cast: false });
      kit.cylinder(0.03, 0.035, 0.86, railMat, cx + sx * innerRailR, 0.43, pz, { seg: 6, cast: false });
    }
  }
  const arcs: Array<[number, number, number]> = [
    [outerRailR, 0, straightHalf],
    [outerRailR, Math.PI, -straightHalf],
    [innerRailR, 0, straightHalf],
    [innerRailR, Math.PI, -straightHalf],
  ];
  for (const [r, rotY, zOff] of arcs) {
    const arc = new THREE.Mesh(kit.geo(new THREE.TorusGeometry(r, 0.035, 6, 14, Math.PI).rotateX(Math.PI / 2)), railMat);
    arc.position.set(cx, railY, cz + zOff);
    if (rotY) arc.rotation.y = rotY;
    arc.receiveShadow = true;
    kit.root.add(arc);
    // Poteau au sommet de chaque demi-tour.
    kit.cylinder(0.035, 0.04, 0.9, railMat, cx, 0.45, cz + zOff + (rotY ? -r : r), { seg: 6, cast: false });
  }

  // Ligne de départ / d'arrivée (côté tribunes) et ses deux poteaux dorés.
  const midTrackX = cx + (innerR + outerR) / 2;
  kit.box(outerR - innerR, 0.02, 0.16, railMat, midTrackX, 0.045, startZ, { cast: false });
  kit.cylinder(0.05, 0.06, 1.45, gold, cx + innerR, 0.72, startZ, { seg: 8, cast: false });
  kit.cylinder(0.05, 0.06, 1.45, gold, cx + outerR, 0.72, startZ, { seg: 8, cast: false });

  // Tribunes à l'est : trois gradins de velours vert et main courante dorée.
  // Elles restent collées au mur est pour laisser une allée marchable le long de la piste.
  const standZ0 = -11.2;
  const standZ1 = -24.4;
  const standLen = standZ0 - standZ1;
  const standCz = (standZ0 + standZ1) / 2;
  const rows: Array<[number, number, number]> = [[130.98, 0.55, 0.26], [131.2, 0.85, 0.26], [131.44, 1.15, 0.3]];
  for (const [sx, h, w] of rows) {
    kit.box(w, h, standLen, velvet, sx, h / 2, standCz);
    kit.box(w + 0.02, 0.04, standLen, detailGold, sx, h + 0.02, standCz, { cast: false });
  }
  kit.box(0.05, 0.05, standLen + 0.2, gold, 130.8, 0.72, standCz, { cast: false });
  for (let k = 0; k <= 6; k++) {
    kit.cylinder(0.025, 0.03, 0.72, gold, 130.8, 0.36, standZ1 + (k / 6) * standLen, { seg: 6, cast: false });
  }
  kit.obstacleAt(131.2, standCz, 0.38, standLen / 2 + 0.15);

  // La piste et ses abords nord/ouest sont protégés : le joueur reste dans l'allée d'entrée
  // et le long des tribunes (aucune bande libre inaccessible entre la piste et les murs).
  kit.obstacle(room.bounds.minX, cx + outerR + 0.15, room.bounds.minZ, cz + straightHalf + outerR + 0.15);

  // Guichet des paris, contre le mur ouest près de l'entrée.
  const boothZ = -6.2;
  kit.box(0.72, 1.02, 3.0, dark, 120.82, 0.51, boothZ);
  kit.box(0.84, 0.08, 3.14, gold, 120.84, 1.08, boothZ, { cast: false });
  kit.box(0.06, 0.78, 3.0, detailGold, 121.0, 0.52, boothZ, { cast: false });
  kit.box(0.08, 2.6, 3.2, dark, 120.5, 2.4, boothZ, { cast: false });
  kit.box(0.1, 0.12, 3.3, gold, 120.56, 3.74, boothZ, { cast: false });
  for (let k = 0; k < 5; k++) kit.box(0.04, 2.2, 0.05, detailGold, 120.57, 2.35, boothZ - 1.2 + k * 0.6, { cast: false });
  kit.sign(['GUICHET DES PARIS'], 'LE TURF · OUVERT AU DÉPART', 2.3, 0.78, [120.62, 4.35, boothZ], Math.PI / 2, {
    color: '#f2d27a',
    subColor: '#a8e0bb',
    background: '#07120c',
  });
  kit.obstacleAt(121.0, boothZ, 0.62, 1.65);
  kit.interactable({ id: 'turf-guichet', label: 'Guichet des paris — Le Turf', turfAction: 'guichet' }, 121.3, 1.35, boothZ);

  // Deux colonnes cannelées encadrant la vue sur la piste depuis l'entrée.
  for (const sx of [122.0, 129.9]) {
    kit.box(0.72, 0.3, 0.72, dark, sx, 0.15, -8.6);
    kit.box(0.8, 0.07, 0.8, gold, sx, 0.34, -8.6, { cast: false });
    kit.cylinder(0.16, 0.2, 5.6, dark, sx, 3.2, -8.6, { seg: 12 });
    for (let k = 0; k < 4; k++) kit.cylinder(0.175, 0.175, 0.035, detailGold, sx, 0.9 + k * 1.3, -8.6, { seg: 12, cast: false });
    kit.box(0.66, 0.26, 0.66, dark, sx, 6.1, -8.6);
    kit.box(0.78, 0.07, 0.78, gold, sx, 6.28, -8.6, { cast: false });
    kit.obstacleAt(sx, -8.6, 0.42, 0.42);
  }

  // Deux lustres Art déco (anneaux dorés) au-dessus de la piste.
  for (const pz of [-14.2, -21.4]) {
    kit.cylinder(0.02, 0.02, 0.9, gold, cx, 6.05, pz, { seg: 6, cast: false });
    kit.torus(0.8, 0.035, gold, cx, 5.55, pz, { rotX: Math.PI / 2, seg: 24, cast: false });
    kit.torus(0.5, 0.025, detailGold, cx, 5.36, pz, { rotX: Math.PI / 2, seg: 20, cast: false });
    kit.sphere(0.13, detailWarm, cx, 5.28, pz, { seg: 10, cast: false });
  }

  // Tableaux : cotes sur le mur d'entrée (à gauche de la porte), positions en direct sur le mur est.
  const oddsBoard = createBoardPlane(kit, 3.3, 2.1, 768, 480, [122.2, 3.25, -3.28], Math.PI);
  const liveBoard = createBoardPlane(kit, 4.6, 2.0, 768, 384, [131.32, 3.9, standCz], -Math.PI / 2);

  // Chevalets / pupitres devant le tableau des cotes : deux bornes dorées.
  for (const sx of [120.9, 123.5]) {
    kit.box(0.2, 0.9, 0.2, dark, sx, 0.45, -3.9, { cast: false });
    kit.box(0.32, 0.06, 0.32, gold, sx, 0.93, -3.9, { cast: false });
  }

  // --- Cycle de course + peloton + tableaux + publication de l'état en direct ---
  const cycle = new TurfRoomCycle(TURF_ROOM_SEED);
  // Lot 47 — reprise locale du Turf : course, phase, minuteur et tickets en cours.
  const restoredTurf = readTurfSession();
  if (restoredTurf) {
    cycle.raceIndex = Math.max(0, Math.trunc(restoredTurf.raceIndex));
    cycle.seed = restoredTurf.seed;
    cycle.phase = restoredTurf.phase;
    cycle.phaseTime = Math.min(Math.max(0, restoredTurf.phaseTime), cycle.phaseDuration - 0.001);
    cycle.market = restoredTurf.market;
    cycle.race = restoredTurf.market.race;
    cycle.result = restoredTurf.market.result;
  }
  const horses = createHorseField(kit);

  // Étape 3 — paris du guichet : la banque existante fournit solde, débit, remboursement et gain.
  const wallet: TurfWallet = {
    balance: () => bankBalance(),
    stake: (amount) => bankStake(amount),
    refund: (amount) => bankRefund(amount),
    credit: (amount, label) => bankCredit(amount, label, 'bonus'),
  };
  let lastSettlement: TurfSettlementView | null = restoredTurf?.lastSettlement ?? null;
  let turfSaveTimer = 0;
  const saveTurfSession = (): void => {
    writeTurfSession({
      v: 1,
      kind: 'turf',
      seedBase: cycle.seedBase,
      raceIndex: cycle.raceIndex,
      seed: cycle.seed,
      phase: cycle.phase,
      phaseTime: cycle.phaseTime,
      market: cycle.market,
      lastSettlement,
    });
  };

  const runnerName = (id: number): string => cycle.race.runners.find((r) => r.id === id)?.name ?? `Cheval ${id}`;

  const publish = (): void => {
    const standings = cycle.standings();
    const first = standings[0];
    let leader: TurfLeaderPose | null = null;
    if (first) {
      const runner = cycle.race.runners.find((r) => r.id === first.runnerId);
      if (runner) {
        const pt = turfTrackPoint(turfLaneOf(runner), first.distance);
        leader = { x: pt.x, z: pt.z, fx: pt.fx, fz: pt.fz };
      }
    }
    const raceNo = cycle.raceIndex + 1;
    const tickets: TurfTicketView[] = cycle.market.tickets.map((t) => ({
      id: t.id,
      raceNo,
      type: t.type,
      runnerIds: [...t.runnerIds],
      names: t.runnerIds.map(runnerName),
      stake: t.stake,
      odds: t.odds,
      potential: Math.round(t.stake * t.odds),
    }));
    publishTurfLive({
      cycle: cycle.raceIndex,
      raceNo,
      seed: cycle.seed,
      phase: cycle.phase,
      bettingLeft: Math.ceil(cycle.bettingLeft),
      raceTime: cycle.raceTime,
      progress: cycle.progress,
      odds: cycle.oddsRows(),
      forecastOdds: { ...cycle.market.odds.forecast },
      standings,
      results: cycle.finishRows(),
      leader,
      running: cycle.phase === 'racing',
      tickets,
      settlement: lastSettlement && lastSettlement.raceNo === raceNo ? lastSettlement : null,
    });
  };

  // Passerelle du guichet : valider / annuler un pari sur la course en cours.
  registerTurfBetHost({
    place: (request) => {
      const res = turfBetOnCycle(cycle, request, wallet);
      publish();
      saveTurfSession();
      return res;
    },
    cancel: (ticketId) => {
      const res = turfCancelOnCycle(cycle, ticketId, wallet);
      publish();
      saveTurfSession();
      return res;
    },
  });

  let boardTimer = 0;
  let publishTimer = 0;
  let oddsKey = '';
  const syncOdds = (): void => {
    const key = `${cycle.raceIndex}:${cycle.phase}:${cycle.phase === 'betting' ? Math.ceil(cycle.bettingLeft) : ''}`;
    if (key === oddsKey) return;
    oddsKey = key;
    drawOddsBoard(oddsBoard, cycle);
  };

  // Premier affichage (avant la première image animée).
  syncOdds();
  drawLiveBoard(liveBoard, cycle);
  horses.update(cycle, 0);
  publish();

  kit.animations.push((dt, elapsed) => {
    // Lot 47 — pause automatique (onglet en arrière-plan) ou manuelle : le cycle
    // de course et le minuteur des paris sont gelés, la manche reste intacte.
    if (useGameStore.getState().paused) return;
    const changed = cycle.update(dt);
    // Arrivée : paiement automatique des tickets (une seule fois par course).
    if (cycle.phase === 'result') {
      const settled = turfSettleCycle(cycle, wallet);
      if (settled) {
        const raceNo = cycle.raceIndex + 1;
        lastSettlement = {
          raceNo,
          totalStaked: settled.totalStaked,
          totalReturned: settled.totalReturned,
          lines: settled.settlements.map((s) => ({
            id: s.ticket.id,
            type: s.ticket.type,
            names: s.ticket.runnerIds.map(runnerName),
            stake: s.ticket.stake,
            odds: s.ticket.odds,
            returned: s.returned,
            won: s.won,
          })),
        };
        if (settled.settlements.length > 0) {
          recordTurfSettlement(settled.settlements);
          useProfile.getState().recordGame({
            game: 'turf',
            label: 'Le Turf',
            bet: settled.totalStaked,
            win: settled.totalReturned,
            detail: `Course n°${raceNo} · ${settled.settlements.length} ticket(s)`,
            at: Date.now(),
          });
        }
        drawLiveBoard(liveBoard, cycle);
        publish();
      }
    }
    boardTimer += dt;
    publishTimer += dt;
    if (changed) boardTimer = 1;
    if (boardTimer >= 0.25) {
      boardTimer = 0;
      syncOdds();
      drawLiveBoard(liveBoard, cycle);
    }
    if (publishTimer >= 0.2 || changed) {
      publishTimer = 0;
      publish();
    }
    turfSaveTimer += dt;
    if (changed || turfSaveTimer >= 0.8) {
      turfSaveTimer = 0;
      const gs = useGameStore.getState();
      if (gs.screen === 'playing' && gs.room === 'turf') saveTurfSession();
    }
    horses.update(cycle, elapsed);
  });
}
