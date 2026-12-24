import * as THREE from 'three';
import { BUILDING, ROOM_LIST, getRoom, type RoomDef, type RoomId } from '../../../data/rooms';
import { getSlotConfig, ROOM_JACKPOT_KEY, sharedJackpot } from '../../../data/machines';
import { ALL_SLOT_ROOM_PLACEMENTS } from '../../../data/machines/placements';
import { useWallet } from '../../../economy/walletStore';
import { instantiateModel } from '../../assets/ModelLibrary';
import { tablesInRoom } from '../../../data/tables';
import { SlotMachine } from '../../models/SlotMachine';
import type { SceneKit } from './kit';
import { addBench } from './props';
import { placeTable } from './propsDecor';
import { decorateWalls } from './walls';
import { buildAstralDecor, buildPirateDecor } from './p12Decor';
import { buildPrestigeDecor } from './prestigeDecor';
import { buildCabaretDecor } from './cabaretDecor';
import { buildBelvedereDecor } from './belvedereDecor';
import { buildLagoonDecor } from './lagoonDecor';
import { roomArt } from './artDirection';
import {
  addP32Chandelier,
  addP32TablePendant,
  dressP32Hall,
  dressP32Lounge,
  dressP32TableRoom,
} from './p32Decor';
import { dressP33Room } from './p33Decor';
import { addPersonalJackpotBoard, buildStudioDecor } from './studioDecor';
import { buildEncheresDecor } from './p35Decor';
import { buildHighrollerDecor, buildNeon80Decor, buildVistaDecor } from './p39Decor';
import { buildStudDecor } from './studDecor';
import { BAR_STOOL_X, BAR_STOOL_ZS } from '../../../game/seatSpots';
import { buildTurfDecor } from './turfDecor';
import { buildCercleDecor } from './cercleDecor';
import { useFortuneWheelStore } from '../../../games/fortunewheel/fortuneWheelStore';
import {
  FORTUNE_SECTORS,
  FORTUNE_SECTORS_COUNT,
  FORTUNE_SPIN_MS,
  targetWheelAngle,
} from '../../../games/fortunewheel/fortuneWheel';

const H = BUILDING.roomHeight;

/**
 * Phase 22 — Direction artistique minimaliste.
 * Chaque salle garde uniquement ce qui raconte son jeu : ses tables, une pièce
 * signature et une lumière conique. Les petits objets, répétitions et panneaux
 * multiples sont retirés. Les palettes et l'éclairage viennent de ROOM_ART.
 */
const ROOM_BUILDERS: Record<RoomId, (kit: SceneKit, room: RoomDef) => void> = {
  hall: buildHallRoom,
  slots: buildSlotsRoom,
  blackjack: buildBlackjackRoom,
  poker: buildPokerRoom,
  roulette: buildRouletteRoom,
  craps: buildCrapsRoom,
  tournaments: buildTournamentsRoom,
  vip: buildVipRoom,
  bar: buildBarRoom,
  social: buildSocialRoom,
  astral: buildAstralRoom,
  taverne: buildPirateRoom,
  prestige: buildPrestigeRoom,
  cabaret: buildCabaretRoom,
  belvedere: buildBelvedereRoom,
  lagoon: buildLagoonRoom,
  studio: buildStudioRoom,
  encheres: buildEncheresRoom,
  // Phase 39 — trois nouvelles salles thématiques.
  neon80: buildNeon80Room,
  vista: buildVistaRoom,
  highroller: buildHighrollerRoom,
  stud: buildStudRoom,
  turf: buildTurfRoom,
  // Étape 2 — Le Cercle : club privé années 20, Caribbean Stud et Casino War.
  cercle: buildCercleRoom,
};

/** Phase 39 — Néon 80 : piste shader, DJ, jukebox interactif et tables roulette + High Card. */
function buildNeon80Room(kit: SceneKit, room: RoomDef): void {
  artLights(kit, room, -15);
  roomSign(kit, room, 'NÉON 80', 'SALLE ANNÉES 80 · JUKEBOX · PISTE', undefined, 4.6);
  buildNeon80Decor(kit, room);
}

/** Phase 39 — Terrasse Vista : ciel shader, skyline, télescope interactif, bar et blackjack/roulette. */
function buildVistaRoom(kit: SceneKit, room: RoomDef): void {
  artLights(kit, room, -14);
  roomSign(kit, room, 'TERRASSE VISTA', 'VUE SUR LA VILLE · TÉLESCOPE · COCKTAILS', -26.62, 4.4);
  buildVistaDecor(kit, room);
}

/** Phase 39 — Club High-Roller : panneau d'or shader, concierge interactif, baccara, roulette et salon privé. */
function buildHighrollerRoom(kit: SceneKit, room: RoomDef): void {
  artLights(kit, room, 12.5);
  roomSign(kit, room, 'CLUB HIGH-ROLLER', 'CERCLE PRIVÉ · BACCARA · SUITE DORÉE', undefined, 5.2);
  buildHighrollerDecor(kit, room);
}

/** Phase 48 — Le Stud : écrin Art déco nuit bleue et or, comptoir, enseigne et deux tables jouables. */
function buildStudRoom(kit: SceneKit, room: RoomDef): void {
  artLights(kit, room, 11.5);
  roomSign(kit, room, 'LE STUD', 'ART DÉCO · THREE CARD POKER · LET IT RIDE', undefined, 5.2);
  buildStudDecor(kit, room);
}

/** Étape 2 — Le Turf : hippodrome couvert Art déco nuit, vert profond et or, piste 3D et course animée. */
function buildTurfRoom(kit: SceneKit, room: RoomDef): void {
  artLights(kit, room, -17.8);
  roomSign(kit, room, 'LE TURF', 'HIPPODROME · 8 PARTANTS · DÉPART CHAQUE MINUTE', undefined, 5.2);
  buildTurfDecor(kit, room);
}

/** Étape 2 — Le Cercle : club feutré années 20, boiseries, cuir vert, laiton et deux tables jouables. */
function buildCercleRoom(kit: SceneKit, room: RoomDef): void {
  artLights(kit, room, -16.6);
  roomSign(kit, room, 'LE CERCLE', 'CLUB PRIVÉ · CARIBBEAN STUD · CASINO WAR', undefined, 5.2);
  buildCercleDecor(kit, room);
}

/** Construit la salle demandée (tables jouables, pièce signature, lumière). */
export function buildRoom(kit: SceneKit, room: RoomDef): void {
  for (const table of tablesInRoom(room.id)) placeTable(kit, table, room);
  ROOM_BUILDERS[room.id](kit, room);
  // Phase 33 : colonnes, lustres, cadres, velours, laiton et palmiers Blender p33.
  dressP33Room(kit, room);
  // Phase 34 — jackpot personnel affiché dans le hall (mur nord, à droite de l'entrée).
  if (room.id === 'hall') addPersonalJackpotBoard(kit, 9.5, 3.15, 3.42, 2.4, 1.2, 0);
}

/** Lumière clé conique + appoint doux : exactement 2 lumières par salle. */
function artLights(kit: SceneKit, room: RoomDef, z?: number, scale = 1): void {
  const art = roomArt(room.id);
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const cz = z ?? (b.minZ + b.maxZ) / 2;
  kit.spotLight(art.keyLight, 40 * scale, 28, cx, H - 0.7, cz, cx, cz + 1.2, { angle: 0.62, penumbra: 0.9 });
  kit.pointLight(art.fillLight, 3.2 * scale, 19, cx, 3.4, cz + 4.2, { decay: 1.85 });
}

/** Lustre minimal : une tige, un anneau en laiton et une sphère chaude. */
function addMinimalChandelier(kit: SceneKit, x: number, z: number, radius = 1.1): void {
  const mats = kit.mats;
  kit.cylinder(0.03, 0.03, 1.3, mats.darkMetal, x, H - 0.65, z, { seg: 8, cast: false });
  kit.torus(radius, 0.045, mats.gold, x, H - 1.45, z, { rotX: Math.PI / 2, seg: 32, cast: false });
  kit.sphere(0.22, mats.warmGlow, x, H - 1.62, z, { seg: 16, cast: false });
  kit.cylinder(0.02, 0.02, radius * 2, mats.gold, x, H - 1.45, z, { seg: 6, cast: false }).rotation.z = Math.PI / 2;
}

/** Suspension conique simple au-dessus d'une table (abat-jour + ampoule). */
function addConePendant(kit: SceneKit, x: number, z: number, radius = 0.46, color = 0x2b2b33): void {
  const mats = kit.mats;
  kit.cylinder(0.012, 0.012, 1.8, mats.darkMetal, x, H - 0.9, z, { seg: 6, cast: false });
  const shade = kit.track(new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.25 }));
  kit.cylinder(0.1, radius, 0.34, shade, x, H - 1.95, z, { seg: 24, cast: false });
  kit.sphere(0.09, mats.warmGlow, x, H - 2.12, z, { seg: 12, cast: false });
}

/** Grande enseigne unifiée de la salle : un seul texte 3D, même style partout. */
function roomSign(kit: SceneKit, room: RoomDef, main: string, sub: string, z?: number, w = 5.6): void {
  const art = roomArt(room.id);
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const sz = z ?? b.minZ + 0.34;
  // Les enseignes posées sur le mur du fond (z max) regardent vers l'intérieur.
  const facing = sz > (b.minZ + b.maxZ) / 2 ? Math.PI : 0;
  kit.sign([main], sub, w, w * 0.34, [cx, 4.62, sz], facing, {
    color: art.signColor,
    subColor: art.signSubColor,
    emissive: 0.95,
    frame: true,
    background: '#0b060c',
  });
}

/** Canapé minimal : une assise, un dossier, deux accoudoirs (volumes simples). */
function addMinimalSofa(kit: SceneKit, x: number, z: number, rotY: number, mat: THREE.Material, len = 2.4): void {
  const g = kit.group(x, 0, z, rotY);
  kit.box(len, 0.36, 0.86, mat, 0, 0.28, 0, { parent: g });
  kit.box(len, 0.62, 0.18, mat, 0, 0.76, -0.36, { parent: g });
  for (const sx of [-1, 1]) {
    kit.box(0.16, 0.46, 0.86, mat, sx * (len / 2 - 0.08), 0.5, 0, { parent: g });
  }
  const alongZ = Math.abs(Math.sin(rotY)) > 0.5;
  if (alongZ) kit.obstacleAt(x, z, 0.52, len / 2 + 0.1);
  else kit.obstacleAt(x, z, len / 2 + 0.1, 0.52);
}

// ============================================================ ROUE DE LA FORTUNE (Phase 24)
/** Texture canvas de la Roue de la Fortune (54 secteurs dessinés depuis les données du moteur). */
function createFortuneWheelTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const size = 1024;
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.48;
  const step = (Math.PI * 2) / FORTUNE_SECTORS_COUNT;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#0b0810';
  ctx.beginPath();
  ctx.arc(cx, cy, R + 8, 0, Math.PI * 2);
  ctx.fill();
  for (const sector of FORTUNE_SECTORS) {
    // Le secteur 0 est centré en haut (angle -PI/2) : même repère que targetWheelAngle.
    const a = -Math.PI / 2 + sector.index * step;
    const start = a - step / 2;
    const end = a + step / 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, R, start, end);
    ctx.closePath();
    ctx.fillStyle = sector.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(247, 220, 138, 0.75)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Libellé du multiplicateur, orienté radialement vers l'extérieur.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a + Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = sector.multiplier >= 5 ? '#2a1a04' : '#fff4d6';
    ctx.font = `700 ${sector.label.length >= 4 ? 18 : 22}px Georgia, 'Times New Roman', serif`;
    ctx.fillText(sector.label, 0, -R * 0.66);
    ctx.restore();
  }
  // Lisérés dorés intérieur et extérieur, moyeu décoratif.
  ctx.strokeStyle = '#d4a53a';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, R - 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 236, 170, 0.6)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#1a1220';
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f6d77a';
  ctx.font = "700 46px Georgia, 'Times New Roman', serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ROYALE', cx, cy - 16);
  ctx.font = "700 28px 'Courier New', monospace";
  ctx.fillText('54 SECTEURS', cx, cy + 26);
  tex.needsUpdate = true;
  return tex;
}

/** Grande Roue de la Fortune 3D du hall : 54 secteurs, décor, pointeur et animation de lancer. */
function addFortuneWheel(kit: SceneKit): void {
  const mats = kit.mats;
  // Étape 3 : déplacée dans l'angle sud-ouest pour libérer l'accès de l'ascenseur.
  const x = -11.8;
  const z = 18.4;
  const yaw = 2.08; // tournée vers le centre du hall et l'arrivée des visiteurs
  const g = kit.group(x, 0, z, yaw);
  const hubY = 2.75;
  const wheelR = 2.12;

  // Socle en marbre noir, ceinture et pieds dorés.
  kit.box(2.5, 0.26, 0.95, mats.blackMarble, 0, 0.13, 0, { parent: g });
  kit.box(2.62, 0.07, 1.05, mats.gold, 0, 0.3, 0, { parent: g, cast: false });
  for (const sx of [-1, 1]) {
    kit.box(0.16, 2.3, 0.28, mats.gold, sx * 1.06, 1.36, -0.04, { parent: g });
    kit.box(0.34, 0.12, 0.42, mats.blackMarble, sx * 0.9, 0.43, 0, { parent: g });
  }
  kit.box(2.2, 0.12, 0.2, mats.gold, 0, 2.52, -0.05, { parent: g, cast: false });

  // Jante et anneau intérieur.
  kit.torus(wheelR + 0.22, 0.14, mats.gold, 0, hubY, 0, { parent: g, seg: 40 });
  kit.torus(wheelR + 0.02, 0.055, mats.goldBright, 0, hubY, 0.04, { parent: g, seg: 36, cast: false });

  // Disque texturé : les 54 secteurs viennent des mêmes données que le calcul du RTP.
  const tex = kit.track(createFortuneWheelTexture() ?? new THREE.CanvasTexture(document.createElement('canvas')));
  const rotorMat = kit.track(
    new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: 0.32,
      roughness: 0.42,
      metalness: 0.08,
    }),
  );
  const rotor = new THREE.Mesh(kit.geo(new THREE.CircleGeometry(wheelR, 64)), rotorMat);
  rotor.name = 'FortuneWheelRotor';
  rotor.position.set(0, hubY, 0.08);
  rotor.receiveShadow = true;
  rotor.userData.dynamic = true;
  g.add(rotor);

  // Moyeu doré et pointeur en forme de flèche.
  const hub = kit.cylinder(0.36, 0.36, 0.2, mats.goldBright, 0, hubY, 0.16, { seg: 24, parent: g });
  hub.rotation.x = Math.PI / 2;
  const hubCap = kit.sphere(0.2, mats.gold, 0, hubY, 0.28, { parent: g, seg: 16 });
  hubCap.scale.z = 0.7;
  const pointer = new THREE.Mesh(
    kit.geo(new THREE.ConeGeometry(0.18, 0.52, 3)),
    kit.glow('#ffd166', 1.1),
  );
  pointer.position.set(0, hubY + wheelR - 0.02, 0.24);
  pointer.rotation.z = Math.PI;
  pointer.scale.z = 0.5;
  g.add(pointer);

  // Enseigne au-dessus de la roue : nom et RTP mathématique (même calcul que le moteur).
  const nx = Math.sin(yaw);
  const nz = Math.cos(yaw);
  kit.sign(
    ['ROUE DE LA FORTUNE'],
    '54 SECTEURS · RTP 97,22 %',
    4.4,
    0.78,
    [x + nx * 0.42, 5.55, z + nz * 0.42],
    yaw,
    { color: '#ffe9a8', subColor: '#f6d77a' },
  );

  // Collision de la roue (socle et jante) : le joueur et les PNJ ne la traversent pas.
  kit.obstacleAt(x, z, 1.55, 1.25);
  kit.interactable(
    {
      id: 'hall-fortune-wheel',
      label: 'Jouer à la Roue de la Fortune',
      fortuneWheel: true,
    },
    x + nx * 1.65,
    2.3,
    z + nz * 1.65,
  );

  // Animation : rotation avec décélération crédible (easeOutQuart) vers le secteur tiré.
  let current = 0;
  let from = 0;
  let target = 0;
  let spinStart = 0;
  let lastToken = 0;
  kit.animations.push((_dt: number, _elapsed: number) => {
    const s = useFortuneWheelStore.getState();
    if (s.spinning && s.outcome && s.spinToken !== lastToken) {
      lastToken = s.spinToken;
      from = current;
      const base = targetWheelAngle(s.outcome.index, 0);
      const tau = Math.PI * 2;
      const curMod = ((current % tau) + tau) % tau;
      const targetMod = ((base % tau) + tau) % tau;
      let delta = targetMod - curMod;
      if (delta < 0) delta += tau;
      target = current + tau * 7 + delta;
      spinStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    }
    if (!s.spinning) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const t = Math.min(1, Math.max(0, (now - spinStart) / FORTUNE_SPIN_MS));
    const ease = 1 - Math.pow(1 - t, 4);
    current = from + (target - from) * ease;
    rotor.rotation.z = current;
    // Le pointeur tressaute légèrement au passage des secteurs en fin de course.
    const speed = (1 - t) ** 3;
    pointer.position.y = hubY + wheelR - 0.02 + Math.abs(Math.sin(current * 9)) * 0.035 * speed;
  });
}

// ============================================================ HALL PRINCIPAL
/** Phase 31 — Banque Royale du hall : comptoir, banquier GLB et guichet interactif. */
function addRoyalBank(kit: SceneKit): void {
  const mats = kit.mats;
  const x = 13.0;
  const z = 18.8;
  const rotY = -Math.PI / 2;
  const g = kit.group(x, 0, z, rotY);
  const counter = instantiateModel('banque_comptoir');
  if (counter) {
    g.add(counter);
  } else {
    // Repli procédural (sans Blender) : marbre noir, laiton, vitre et caisse.
    const marble = mats.blackMarble;
    const gold = mats.gold;
    const wood = mats.wood ?? kit.mat({ color: 0x3a2116, roughness: 0.55, metalness: 0.05 });
    const glow = kit.glow('#ffd98a', 1.9);
    kit.box(3.4, 0.92, 0.9, marble, 0, 0.46, 0, { parent: g });
    kit.box(3.6, 0.1, 1.04, wood, 0, 0.99, 0, { parent: g });
    kit.box(3.62, 0.035, 1.06, gold, 0, 0.93, 0, { parent: g, cast: false });
    for (let i = 0; i < 5; i++) kit.box(0.05, 0.74, 0.03, gold, -1.3 + i * 0.65, 0.5, 0.465, { parent: g, cast: false });
    for (const sx of [-1, 1]) kit.cylinder(0.04, 0.04, 1.15, gold, sx * 1.55, 1.56, 0.34, { parent: g, seg: 12 });
    const glass = kit.track(new THREE.MeshStandardMaterial({ color: 0xbfe3d8, transparent: true, opacity: 0.22, roughness: 0.08, metalness: 0.1 }));
    kit.box(3.0, 0.86, 0.03, glass, 0, 1.5, 0.34, { parent: g, cast: false });
    for (let i = 0; i < 7; i++) kit.box(0.025, 0.86, 0.025, gold, -1.2 + i * 0.4, 1.5, 0.36, { parent: g, cast: false });
    kit.box(3.1, 0.05, 0.04, gold, 0, 1.94, 0.36, { parent: g, cast: false });
    kit.box(3.2, 0.1, 0.08, glow, 0, 2.42, 0.36, { parent: g, cast: false });
    kit.sign(['BANQUE'], 'EMPRUNT SANS PLAFOND', 2.2, 0.66, [x - 0.42, 2.18, z], rotY, { color: '#e6c15c', emissive: 0.8, frame: false, background: '#07060a' });
    kit.box(0.62, 0.18, 0.46, marble, 0.95, 1.13, -0.05, { parent: g });
    const screen = kit.box(0.5, 0.34, 0.05, kit.glow('#123f3a', 0.8), 0.95, 1.46, -0.02, { parent: g, cast: false });
    screen.rotation.x = -0.25;
    for (let i = 0; i < 3; i++) kit.cylinder(0.09, 0.09, 0.16 + i * 0.04, gold, -1.1 + i * 0.28, 1.16 + i * 0.02, -0.05, { parent: g, seg: 14 });
  }
  // Banquier : GLB Blender derrière le comptoir, sinon silhouette procédurale.
  const bx = x + 0.95;
  const banker = instantiateModel('banquier');
  if (banker) {
    banker.position.set(bx, 0, z);
    banker.rotation.y = rotY;
    kit.add(banker);
  } else {
    const suit = kit.mat({ color: 0x103a2e, roughness: 0.6, metalness: 0.08 });
    const skin = kit.mat({ color: 0xe7b891, roughness: 0.65 });
    const gold = mats.gold;
    const bg = kit.group(bx, 0, z, rotY);
    kit.cylinder(0.21, 0.25, 0.95, suit, 0, 1.0, 0, { parent: bg, seg: 14 });
    kit.cylinder(0.18, 0.18, 0.3, gold, 0, 1.25, 0.12, { parent: bg, seg: 12, cast: false });
    kit.sphere(0.14, skin, 0, 1.64, 0, { parent: bg, seg: 14 });
    kit.sphere(0.145, kit.mat({ color: 0x2a211a, roughness: 0.8 }), 0, 1.68, 0.02, { parent: bg, seg: 12 });
    for (const sx of [-1, 1]) kit.torus(0.04, 0.008, gold, sx * 0.05, 1.66, 0.125, { parent: bg, seg: 12, cast: false });
  }
  kit.interactable(
    {
      id: 'hall-banque',
      label: '🏦 Banque Royale — emprunter des Royal Chips, sans plafond ni condition',
      bank: true,
    },
    x - 3.2,
    1.35,
    z,
  );
  // Comptoir : 3,4 m le long de Z après rotation, 1,04 m de profondeur vers l'intérieur du hall.
  kit.obstacleAt(x, z, 0.7, 1.85);
}

function buildHallRoom(kit: SceneKit, room: RoomDef): void {
  decorateWalls(kit, room, {});
  // Phase 32 — Hall « Palace » : tapis orné, médaillon, colonnes et lustres Blender,
  // salons de velours, palmiers, statues, cadres Art déco, tentures et comptoir d'accueil.
  dressP32Hall(kit, room);

  // Enseigne marquise au-dessus de la nef, encadrée d'or et lisible depuis l'entrée.
  roomSign(kit, room, 'ROYALE CASINO', 'MONNAIE VIRTUELLE UNIQUEMENT', 3.32, 8.0);
  addFortuneWheel(kit);
  addRoyalBank(kit);
  artLights(kit, room, 11.5);
  // Troisième lumière (budget hall = 3) : bain chaud sur l'entrée et l'accueil.
  kit.pointLight(0xffd9a6, 2.6, 17, 0, 3.8, 17.2, { decay: 1.85 });
}

// ============================================================ SALLE DES MACHINES À SOUS (Phase 23)
/** Écran mural du jackpot commun : une texture canvas mise à jour en direct. */
function addJackpotScreen(kit: SceneKit, x: number, y: number, z: number, w: number, h: number): void {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const tex = kit.track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = kit.track(
    new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: 0.95,
      roughness: 0.4,
      metalness: 0.1,
    }),
  );
  const mesh = new THREE.Mesh(kit.geo(new THREE.PlaneGeometry(w, h)), mat);
  mesh.position.set(x, y, z);
  kit.add(mesh);
  // Cadre en laiton : 4 barres fines fusionnées avec le décor.
  kit.box(w + 0.14, 0.06, 0.06, kit.mats.gold, x, y + h / 2 + 0.03, z - 0.02, { cast: false });
  kit.box(w + 0.14, 0.06, 0.06, kit.mats.gold, x, y - h / 2 - 0.03, z - 0.02, { cast: false });
  kit.box(0.06, h, 0.06, kit.mats.gold, x - w / 2 - 0.03, y, z - 0.02, { cast: false });
  kit.box(0.06, h, 0.06, kit.mats.gold, x + w / 2 + 0.03, y, z - 0.02, { cast: false });

  const draw = (pool: number) => {
    const cw = canvas.width;
    const ch = canvas.height;
    const bg = ctx.createLinearGradient(0, 0, 0, ch);
    bg.addColorStop(0, '#120c16');
    bg.addColorStop(1, '#07050a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = 'rgba(247, 220, 138, 0.65)';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, cw - 12, ch - 12);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f7dc8a';
    ctx.font = "700 34px Georgia, 'Times New Roman', serif";
    ctx.fillText('JACKPOT COMMUN', cw / 2, 62);
    const fmt = new Intl.NumberFormat('fr-FR').format(Math.max(0, Math.round(pool)));
    ctx.fillStyle = '#fff3cf';
    ctx.font = "700 74px 'Courier New', monospace";
    ctx.fillText(fmt, cw / 2, 142);
    ctx.fillStyle = 'rgba(244, 238, 226, 0.6)';
    ctx.font = "700 24px 'Courier New', monospace";
    ctx.fillText('ROYAL CHIPS · 12 MACHINES', cw / 2, 210);
    tex.needsUpdate = true;
  };
  let lastPool = -1;
  let acc = 0;
  const refresh = () => {
    const pool = useWallet.getState().jackpots[ROOM_JACKPOT_KEY] ?? sharedJackpot.jackpot.seed;
    if (pool !== lastPool) {
      lastPool = pool;
      draw(pool);
    }
  };
  refresh();
  kit.animations.push((dt: number) => {
    acc += dt;
    if (acc >= 0.5) {
      acc = 0;
      refresh();
    }
  });
}

/** Croupier-technicien minimaliste qui traverse la salle à pas lents. */
function addSlotTechnician(kit: SceneKit, b: RoomDef['bounds']): void {
  const group = new THREE.Group();
  group.name = 'SlotTechnician';
  group.userData.dynamic = true;
  kit.add(group);
  const suit = kit.mat({ color: 0x141018, roughness: 0.82, metalness: 0.08 });
  const skin = kit.mat({ color: 0xc99a76, roughness: 0.7, metalness: 0 });
  const brass = kit.mat({ color: 0xc9a13a, roughness: 0.35, metalness: 0.8 });
  const make = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): void => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  // Corps (veste), tête, casquette dorée : 3 maillages seulement.
  make(kit.geo(new THREE.CylinderGeometry(0.2, 0.26, 0.98, 10)), suit, 0, 0.98, 0);
  make(kit.geo(new THREE.SphereGeometry(0.13, 10, 8)), skin, 0, 1.62, 0);
  make(kit.geo(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 10)), brass, 0, 1.73, 0);
  const z = -21.2;
  const minX = b.minX + 2.0;
  const maxX = b.maxX - 2.0;
  kit.animations.push((_dt: number, elapsed: number) => {
    const range = maxX - minX;
    const t = (elapsed * 0.75) % (range * 2);
    const forward = t < range;
    const d = forward ? t : range * 2 - t;
    group.position.set(minX + d, 0, z);
    group.rotation.y = forward ? Math.PI / 2 : -Math.PI / 2;
    group.position.y = Math.abs(Math.sin(elapsed * 6)) * 0.025;
  });
}

function buildSlotsRoom(kit: SceneKit, room: RoomDef): void {
  const mats = kit.mats;
  decorateWalls(kit, room, {});
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;

  // Un seul tapis continu sous les 3 rangées, deux liserés en laiton.
  const carpetMat = kit.track(mats.carpet.clone());
  const carpetMap = mats.carpet.map?.clone() ?? null;
  if (carpetMap) {
    carpetMap.repeat.set(4.6, 6.2);
    carpetMap.needsUpdate = true;
    carpetMat.map = carpetMap;
    carpetMat.color.set(0x4c1724);
    kit.track(carpetMap);
  }
  kit.box(17.0, 0.018, 19.4, carpetMat, cx, 0.022, -16.5, { cast: false });
  for (const sx of [-1, 1]) {
    kit.box(0.07, 0.024, 19.4, mats.gold, cx + sx * 8.5, 0.026, -16.5, { cast: false });
  }

  // Les 12 machines (8 historiques + 4 nouvelles), 3 rangées de 4.
  for (const placement of ALL_SLOT_ROOM_PLACEMENTS) {
    const config = getSlotConfig(placement.id);
    if (!config) continue;
    const machine = new SlotMachine(
      config,
      { position: placement.position, rotationY: placement.rotationY, light: false },
      mats,
    );
    machine.group.userData.dynamic = true;
    kit.add(machine.group);
    kit.machines.push(machine);
    kit.obstacleAt(placement.position[0], placement.position[1], 0.72, 0.72);
    const anchor = new THREE.Object3D();
    anchor.position.set(0, 1.6, 0);
    machine.group.add(anchor);
    kit.interactables.push({
      id: `machine-${placement.id}`,
      label: `Jouer à « ${config.name} »`,
      machineId: placement.id,
      anchor,
      anchorOffset: new THREE.Vector3(),
    });
  }

  // 4 sièges de bar devant les 4 machines de l'îlot central.
  for (const placement of ALL_SLOT_ROOM_PLACEMENTS.filter((p) => p.row === 'island')) {
    const sx = placement.position[0];
    const sz = placement.position[1] + 1.35;
    kit.cylinder(0.23, 0.23, 0.08, mats.blackMarble, sx, 0.78, sz, { seg: 18 });
    kit.cylinder(0.035, 0.045, 0.74, mats.gold, sx, 0.4, sz, { seg: 10 });
    kit.cylinder(0.22, 0.24, 0.04, mats.gold, sx, 0.03, sz, { seg: 16 });
    kit.obstacleAt(sx, sz, 0.24, 0.24);
  }

  // Trois suspensions douces alignées au plafond (une par rangée).
  for (const z of [-24.4, -16.5, -8.6]) {
    addConePendant(kit, cx, z, 0.62, 0x2a2228);
    kit.spotLight(0xffe8cf, 34, 26, cx, H - 0.8, z, cx, z + 1.0, { angle: 0.78, penumbra: 1 });
  }

  // Deux écrans muraux affichant le jackpot commun de la salle.
  addJackpotScreen(kit, cx - 6.6, 4.25, b.minZ + 0.36, 4.0, 2.0);
  addJackpotScreen(kit, cx + 6.6, 4.25, b.minZ + 0.36, 4.0, 2.0);

  // Le croupier-technicien passe lentement entre les rangées.
  addSlotTechnician(kit, b);

  // Phase 32 : lustres cristal, appliques et tableaux dorés le long des murs.
  dressP32Lounge(kit, room, {
    chandeliers: [
      [cx, -20.6, 1.15],
      [cx, -12.4, 1.15],
    ],
    sconceZs: [-23.2, -16.5, -9.8],
    artZs: [-21.0, -12.0],
    seed: 1,
  });

  roomSign(kit, room, 'MACHINES À SOUS', '12 MACHINES · JACKPOT COMMUN', b.minZ + 0.32, 6.8);
}

// ============================================================ BLACKJACK
function buildBlackjackRoom(kit: SceneKit, room: RoomDef): void {
  decorateWalls(kit, room, {});
  dressP32TableRoom(kit, room, { tint: 0x9a8a8e, shade: 0x123826, seed: 11 });
  for (const table of tablesInRoom('blackjack')) {
    addP32TablePendant(kit, table.position[0], table.position[1] + 0.5, 0x124a30, 0.52);
  }
  roomSign(kit, room, 'BLACKJACK', '21 OU PLUS PRÈS SANS DÉPASSER', undefined, 6.2);
  artLights(kit, room, -15.5);
}

// ============================================================ POKER
function buildPokerRoom(kit: SceneKit, room: RoomDef): void {
  // Étape 8 : supprime la bande bleu-violet + marbre rouge au-dessus des tables ;
  // le mur haut descend jusqu'à la baguette dorée, sans rupture visuelle.
  decorateWalls(kit, room, { noLowAccent: true, flushUpper: true });
  dressP32TableRoom(kit, room, { tint: 0x8a8aa6, shade: 0x14223e, seed: 21 });
  for (const table of tablesInRoom('poker')) {
    addP32TablePendant(kit, table.position[0], table.position[1] + 0.4, 0x17335e, 0.5);
  }
  roomSign(kit, room, 'POKER', 'TEXAS HOLD’EM · CARTES ET JETONS', undefined, 5.8);
  // Étape 7 : lumière de salle adoucie au-dessus des tables de poker pour que
  // le croupier et les adversaires restent lisibles (visages, chemises, gilets).
  artLights(kit, room, -15.5, 0.55);
}

// ============================================================ ROULETTE
function buildRouletteRoom(kit: SceneKit, room: RoomDef): void {
  decorateWalls(kit, room, {});
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  dressP32TableRoom(kit, room, { tint: 0xb07a72, shade: 0x4a1218, seed: 31, skipPlanters: true });
  // Lustre cristal et roue lumineuse : signature de la salle.
  addP32Chandelier(kit, cx, -19.2, 1.25);
  for (const table of tablesInRoom('roulette')) {
    addP32TablePendant(kit, table.position[0], table.position[1] + 0.5, 0x5a1820, 0.46);
  }
  roomSign(kit, room, 'ROULETTE', 'ROULETTE EUROPÉENNE · 37 NUMÉROS', undefined, 6.6);
  artLights(kit, room, -16.5);
}

// ============================================================ CRAPS
function buildCrapsRoom(kit: SceneKit, room: RoomDef): void {
  decorateWalls(kit, room, {});
  dressP32TableRoom(kit, room, { tint: 0x7fa8ac, shade: 0x0e3440, seed: 41 });
  for (const table of tablesInRoom('craps')) {
    addP32TablePendant(kit, table.position[0], table.position[1] + 0.6, 0x104452, 0.56);
  }
  roomSign(kit, room, 'CRAPS', 'SALLE DES DÉS · 7 OU 11', undefined, 6.2);
  artLights(kit, room, -16.5);
}

// ============================================================ TOURNOIS
function buildTournamentsRoom(kit: SceneKit, room: RoomDef): void {
  const mats = kit.mats;
  decorateWalls(kit, room, {});
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;

  // La scène (kind 'stage') est déjà construite par placeTable ; on ajoute le
  // grand écran de classement et deux banquettes de velours à la place des rangées de chaises.
  kit.board(
    'TOURNOI ROYALE',
    ['1. L. Moreau  12 400', '2. K. Sato  9 850', '3. A. Diallo  7 200', '4. M. Rossi  5 100'],
    6.4,
    2.6,
    [cx, 4.35, b.minZ + 0.34],
    0,
    { accent: '#c08cff', background: '#090711' },
  );
  // Pupitre simple sur la scène.
  kit.box(0.9, 0.9, 0.5, mats.blackMarble, cx - 2.2, 0.95, b.maxZ - 2.5);
  kit.box(1.0, 0.06, 0.58, mats.gold, cx - 2.2, 1.43, b.maxZ - 2.5, { cast: false });
  // Deux banquettes de velours face à la scène, allée centrale libre.
  kit.obstacle(cx - 4.8, cx - 1.0, b.minZ + 13.4, b.minZ + 14.6);
  kit.obstacle(cx + 1.0, cx + 4.8, b.minZ + 13.4, b.minZ + 14.6);
  addMinimalSofa(kit, cx - 2.9, b.minZ + 14, 0, mats.velvet, 3.6);
  addMinimalSofa(kit, cx + 2.9, b.minZ + 14, 0, mats.velvet, 3.6);
  addConePendant(kit, cx, b.minZ + 6.5, 0.62, 0x201633);
  // Phase 41 — borne « Tournoi Royal en direct » près de l'entrée : inscription détaillée
  // et visuel live (écran violet, socle laiton) ; interaction E / tactile via p41Action.
  const kx = cx + 3.6;
  const kz = b.maxZ - 4.1;
  kit.cylinder(0.34, 0.42, 0.12, mats.blackMarble, kx, 0.06, kz, { seg: 18 });
  kit.box(0.62, 1.02, 0.34, mats.blackMarble, kx, 0.62, kz);
  kit.box(0.68, 0.05, 0.4, mats.gold, kx, 1.15, kz, { cast: false });
  const p41glow = kit.glow('#c08cff', 1.9);
  kit.box(0.54, 0.34, 0.04, p41glow, kx, 0.86, kz + 0.185, { cast: false });
  kit.box(0.64, 0.05, 0.4, mats.gold, kx, 1.4, kz + 0.02, { cast: false });
  kit.torus(0.22, 0.035, mats.goldBright, kx, 1.62, kz, { seg: 20, cast: false });
  kit.obstacleAt(kx, kz, 0.45, 0.45);
  kit.interactable(
    { id: 'tournoi-direct-borne', label: '🏆 Tournoi Royal en direct — s’inscrire (buy-in 300 RC)', p41Action: 'tournament' },
    kx - 0.75,
    1.45,
    kz + 0.45,
  );
  // Phase 32 : tapis d'allée, lustres et cadres dorés dans la salle de tournoi.
  dressP32Lounge(kit, room, {
    chandeliers: [
      [cx, b.minZ + 8.6, 1.2],
      [cx, b.maxZ - 5.6, 1.05],
    ],
    rug: [cx, b.minZ + 11.4, 4.2, Math.min(12, b.maxZ - b.minZ - 8)],
    sconceZs: [b.minZ + 5.2, b.maxZ - 5.2],
    artZs: [b.minZ + 5.2, b.maxZ - 5.2],
    seed: 2,
  });
  artLights(kit, room, b.minZ + 9);
}

// ============================================================ SALON VIP
function buildVipRoom(kit: SceneKit, room: RoomDef): void {
  const mats = kit.mats;
  decorateWalls(kit, room, {});
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;

  // Un tapis bordeaux sobre, un seul lustre, une sculpture dorée abstraite.
  const runnerMat = kit.track(mats.carpet.clone());
  const runnerMap = mats.carpet.map?.clone() ?? null;
  if (runnerMap) {
    runnerMap.repeat.set(1.5, 7.5);
    runnerMap.needsUpdate = true;
    runnerMat.map = runnerMap;
    runnerMat.color.set(0x6e2430);
    kit.track(runnerMap);
  }
  kit.box(3.6, 0.02, 16.4, runnerMat, cx, 0.03, -15.4, { cast: false });
  for (const sx of [-1, 1]) kit.box(0.07, 0.028, 16.4, mats.gold, cx + sx * 1.84, 0.034, -15.4, { cast: false });
  addMinimalChandelier(kit, cx, -14.5, 1.35);
  // Deux fauteuils de velours de part et d'autre de la table, visibles depuis l'entrée.
  addMinimalSofa(kit, cx - 3.1, -20.6, Math.PI / 2, mats.velvet, 2.2);
  addMinimalSofa(kit, cx + 3.1, -20.6, -Math.PI / 2, mats.velvet, 2.2);
  // Sculpture abstraite en laiton au fond : deux anneaux et une sphère.
  kit.torus(0.62, 0.055, mats.gold, cx, 1.55, b.minZ + 1.4, { seg: 32 });
  kit.torus(0.38, 0.04, mats.goldBright, cx, 1.55, b.minZ + 1.5, { seg: 28 });
  kit.sphere(0.2, mats.goldBright, cx, 1.55, b.minZ + 1.6, { seg: 18 });
  kit.cylinder(0.6, 0.66, 0.14, mats.blackMarble, cx, 0.07, b.minZ + 1.5, { seg: 24 });
  // Phase 32 : appliques et tableaux encadrés or sur les murs du salon.
  dressP32Lounge(kit, room, {
    sconceZs: [b.minZ + 6.2, b.maxZ - 6.2],
    artZs: [b.minZ + 7.4, b.maxZ - 7.4],
    seed: 0,
  });
  roomSign(kit, room, 'SALON VIP', 'BACCARAT · ACCÈS PRIVÉ', undefined, 5.8);
  artLights(kit, room, -15.5);
}

// ============================================================ BAR LE ROYALE
function buildBarRoom(kit: SceneKit, room: RoomDef): void {
  const mats = kit.mats;
  decorateWalls(kit, room, {});
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;

  // Comptoir unique, long et sculptural : marbre noir, façade ambre, laiton.
  const bx = 34.6;
  kit.box(1.5, 1.05, 10.4, mats.blackMarble, bx, 0.525, 12);
  kit.box(1.78, 0.1, 10.6, mats.whiteMarble, bx, 1.1, 12);
  kit.box(0.035, 0.68, 10.1, kit.glow('#ff9f43', 0.65), bx - 0.77, 0.56, 12, { cast: false });
  const rail = kit.cylinder(0.035, 0.035, 10.2, mats.gold, bx - 0.92, 0.22, 12, { seg: 12 });
  rail.rotation.x = Math.PI / 2;
  kit.obstacleAt(bx, 12, 0.95, 5.4);

  // Contre-bar sobre : un meuble noir, un miroir fumé et trois étagères.
  kit.box(0.7, 0.95, 10.4, mats.blackMarble, 39.5, 0.475, 12);
  kit.box(0.04, 2.2, 9.0, mats.lacquer, 39.82, 2.05, 12, { cast: false });
  for (const y of [1.45, 2.15]) {
    kit.box(0.42, 0.05, 9.2, mats.gold, 39.6, y, 12, { cast: false });
  }
  kit.obstacleAt(39.5, 12, 0.48, 5.4);

  // Trois tabourets hauts en laiton (un tous les 2,8 m), pas cinq.
  for (const z of [9.2, 12, 14.8]) {
    kit.cylinder(0.24, 0.24, 0.09, mats.velvet, bx - 1.45, 0.86, z, { seg: 20 });
    kit.cylinder(0.04, 0.045, 0.82, mats.gold, bx - 1.45, 0.43, z, { seg: 12 });
    kit.cylinder(0.26, 0.28, 0.04, mats.gold, bx - 1.45, 0.02, z, { seg: 18 });
    kit.obstacleAt(bx - 1.45, z, 0.26, 0.26);
  }
  // Trois suspensions coniques ambre alignées sur le comptoir.
  for (const z of [9.2, 12, 14.8]) {
    addConePendant(kit, bx - 0.2, z, 0.42, 0x3a2412);
  }

  // Un seul canapé et sa table basse dans le coin ouest (table rapprochée du canapé).
  addMinimalSofa(kit, bx - 10.4, 12, Math.PI / 2, mats.velvet, 3.0);
  const tableX = bx - 12.2;
  kit.cylinder(0.56, 0.58, 0.06, mats.whiteMarble, tableX, 0.46, 12, { seg: 28 });
  kit.cylinder(0.16, 0.2, 0.44, mats.darkMetal, tableX, 0.22, 12, { seg: 16 });
  kit.obstacleAt(tableX, 12, 0.65, 0.65);

  // Phase 38 — comptoir mis en valeur : pompes à bière en laiton, rangée de verres en
  // cristal et seau à champagne (matériaux partagés : aucun draw call supplémentaire).
  for (const z of [11.0, 13.2]) {
    kit.cylinder(0.05, 0.06, 0.42, mats.gold, bx + 0.1, 1.36, z, { seg: 12, cast: false });
    kit.cylinder(0.09, 0.09, 0.05, mats.goldBright, bx + 0.1, 1.59, z, { seg: 12, cast: false });
    kit.box(0.06, 0.06, 0.26, mats.gold, bx + 0.1, 1.62, z + 0.13, { cast: false });
  }
  // Phase 38 — devant le tabouret central : un cocktail et deux verres à whisky,
  // visibles depuis la caméra assise (le reste de la rangée est sur les côtés).
  kit.cylinder(0.045, 0.03, 0.012, mats.crystal, bx - 0.55, 1.166, 12.0, { seg: 12, cast: false });
  kit.cylinder(0.012, 0.012, 0.1, mats.crystal, bx - 0.55, 1.22, 12.0, { seg: 8, cast: false });
  kit.cylinder(0.1, 0.03, 0.11, mats.crystal, bx - 0.55, 1.32, 12.0, { seg: 14, cast: false });
  kit.sphere(0.02, mats.goldBright, bx - 0.55, 1.275, 12.0, { seg: 8, cast: false });
  for (const gz of [11.45, 12.55]) {
    kit.cylinder(0.045, 0.04, 0.11, mats.crystal, bx - 0.38, 1.215, gz, { seg: 12, cast: false });
    kit.cylinder(0.038, 0.038, 0.02, mats.goldBright, bx - 0.38, 1.195, gz, { seg: 10, cast: false });
  }
  for (let i = 0; i < 7; i++) {
    const gz = 8.2 + i * 0.42;
    kit.cylinder(0.045, 0.03, 0.02, mats.crystal, bx - 0.28, 1.16, gz, { seg: 10, cast: false });
    kit.cylinder(0.012, 0.012, 0.1, mats.crystal, bx - 0.28, 1.22, gz, { seg: 8, cast: false });
    kit.sphere(0.085, mats.glass, bx - 0.28, 1.33, gz, { seg: 10, cast: false });
  }
  // Seau à champagne sur le comptoir (marbre + cuve laiton + bouteille émeraude).
  kit.cylinder(0.24, 0.2, 0.34, mats.gold, bx - 0.05, 1.32, 15.7, { seg: 18, cast: false });
  kit.cylinder(0.2, 0.2, 0.2, mats.whiteMarble, bx - 0.05, 1.5, 15.7, { seg: 16, cast: false });
  kit.cylinder(0.055, 0.085, 0.34, kit.mat({ color: 0x0d4a34, roughness: 0.12, metalness: 0.15, envMapIntensity: 1.3 }), bx - 0.05, 1.66, 15.7, { seg: 12, cast: false });
  kit.cylinder(0.035, 0.045, 0.14, mats.gold, bx - 0.05, 1.9, 15.7, { seg: 10, cast: false });

  // Les trois tabourets sont libres : on peut s'y asseoir (interaction E).
  BAR_STOOL_ZS.forEach((z, i) => {
    kit.interactable({ id: `bar-seat-${i}`, label: '🍸 S’asseoir au bar', seatBar: i }, BAR_STOOL_X, 1.4, z);
  });

  // Phase 32 : deux lustres cristal aux extrémités du comptoir, appliques et cadres.
  dressP32Lounge(kit, room, {
    chandeliers: [
      [cx, 6.0, 1.15],
      [cx, b.maxZ - 5.0, 1.15],
    ],
    sconceZs: [6.2, b.maxZ - 5.2],
    artZs: [7.4, b.maxZ - 6.4],
    seed: 1,
  });
  roomSign(kit, room, 'BAR LE ROYALE', 'COCKTAILS & BOISSONS VIRTUELLES', b.maxZ - 0.34, 6.2);
  artLights(kit, room, 12);
}

// ============================================================ ESPACE SOCIAL
function buildSocialRoom(kit: SceneKit, room: RoomDef): void {
  const mats = kit.mats;
  decorateWalls(kit, room, {});
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;

  // Deux grands canapés et une table basse autour de la fontaine (pièce centrale).
  addMinimalSofa(kit, cx - 5.2, cz, Math.PI / 2, mats.velvet, 3.4);
  addMinimalSofa(kit, cx + 5.2, cz, -Math.PI / 2, mats.velvet, 3.4);
  kit.cylinder(0.72, 0.78, 0.07, mats.whiteMarble, cx, 0.46, cz + 3.6, { seg: 30 });
  kit.cylinder(0.2, 0.24, 0.44, mats.gold, cx, 0.22, cz + 3.6, { seg: 16 });
  kit.obstacleAt(cx, cz + 3.6, 0.8, 0.8);
  addConePendant(kit, cx, cz + 3.6, 0.6, 0x3a2017);
  // Phase 32 : lustre central, appliques et cadres autour du salon-fontaine.
  dressP32Lounge(kit, room, {
    chandeliers: [[cx, cz, 1.3]],
    sconceZs: [cz - 3.4, cz + 3.4],
    artZs: [cz - 3.0, cz + 3.0],
    seed: 2,
  });
  roomSign(kit, room, 'ESPACE SOCIAL', 'SALON · FONTAINE · RENCONTRES', b.maxZ - 0.34, 6.8);
  artLights(kit, room, cz);
}

// ============================================================ SALON ASTRAL (Phase 13/22)
function buildAstralRoom(kit: SceneKit, room: RoomDef): void {
  decorateWalls(kit, room, {});
  // Grande arche lumineuse au plafond : signature orbitale unique.
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  kit.torus(2.8, 0.055, kit.glow('#8f7bff', 0.85), cx, H - 0.45, (b.minZ + b.maxZ) / 2, {
    rotX: Math.PI / 2,
    seg: 48,
    cast: false,
  });
  kit.torus(1.6, 0.035, kit.glow('#5ad8ff', 0.75), cx, H - 0.45, (b.minZ + b.maxZ) / 2, {
    rotX: Math.PI / 2,
    seg: 40,
    cast: false,
  });
  buildAstralDecor(kit, room);
}

// ============================================================ TAVERNE DU PIRATE (Phase 13/22)
function buildPirateRoom(kit: SceneKit, room: RoomDef): void {
  decorateWalls(kit, room, {});
  buildPirateDecor(kit, room);
}

// ============================================================ SALLE PRESTIGE (Phase 20/22)
function buildPrestigeRoom(kit: SceneKit, room: RoomDef): void {
  decorateWalls(kit, room, {});
  buildPrestigeDecor(kit, room);
}

// ============================================================ LE BELVÉDÈRE (Phase 26)
function buildBelvedereRoom(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  decorateWalls(kit, room, {});
  buildBelvedereDecor(kit, room);
  artLights(kit, room, -15.5);
  roomSign(kit, room, 'LE BELVÉDÈRE', 'VUE SUR LA VILLE · BLACKJACK · ROULETTE · BACCARA', b.minZ + 0.34, 6.8);
}

// ============================================================ LE LAGON (Phase 29)
function buildLagoonRoom(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  decorateWalls(kit, room, {});
  buildLagoonDecor(kit, room);
  artLights(kit, room, 12.5);
  roomSign(kit, room, 'LE LAGON', 'BASSIN · TRANATS · BAR À COCKTAILS', b.maxZ - 0.34, 6.8);
}

// ============================================================ LE CABARET D'OR (Phase 25)
function buildCabaretRoom(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  const cx = (b.minX + b.maxX) / 2;
  decorateWalls(kit, room, {});
  buildCabaretDecor(kit, room);
  artLights(kit, room, 11.5);
  roomSign(kit, room, 'LE CABARET D’OR', 'SCÈNE · DANSEUSES · SPECTACLE TOUTES LES 6 MINUTES', b.minZ + 0.34, 6.8);
  void cx;
}

// ============================================================ LE STUDIO (Phase 34)
function buildStudioRoom(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  decorateWalls(kit, room, {});
  buildStudioDecor(kit, room);
  artLights(kit, room, 11.5);
  roomSign(kit, room, 'LE STUDIO', 'GRAND QUIZ DU ROYAL · PLATEAU TÉLÉVISÉ', b.minZ + 0.34, 6.8);
}

// ============================================================ LES ENCHÈRES (Phase 35)
function buildEncheresRoom(kit: SceneKit, room: RoomDef): void {
  const b = room.bounds;
  decorateWalls(kit, room, {});
  buildEncheresDecor(kit, room);
  artLights(kit, room, -14.5);
  roomSign(kit, room, 'LES ENCHÈRES', 'VENTE AUX ENCHÈRES · MARTEAU · LOTS UNIQUES', b.minZ + 0.34, 6.8);
}

/** Liste des salles dans l'ordre de construction. */
export const ROOM_BUILD_ORDER: readonly RoomDef[] = ROOM_LIST;

// Réexports pratiques pour HallScene.
export { getRoom, addBench };
