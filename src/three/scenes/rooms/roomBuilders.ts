import * as THREE from 'three';
import { BUILDING, ROOM_LIST, getRoom, type RoomDef, type RoomId } from '../../../data/rooms';
import { getSlotConfig } from '../../../data/machines';
import { ALL_SLOT_ROOM_PLACEMENTS } from '../../../data/machines/placements';
import { tablesInRoom } from '../../../data/tables';
import { createChandelier } from '../../models/Chandelier';
import { createReceptionDesk, createSofa, createStanchionPair } from '../../models/Furniture';
import { SlotMachine } from '../../models/SlotMachine';
import { instantiateModel, instantiateVariant } from '../../assets/ModelLibrary';
import type { SceneKit } from './kit';
import {
  addBench,
  addChair,
  addPendant,
  addPlanter,
  addStage,
  addStatue,
  addStool,
  placeTable,
} from './props';
import { decorateWalls } from './walls';
import { buildAstralDecor, buildPirateDecor } from './p12Decor';
import { buildPrestigeDecor } from './prestigeDecor';

const H = BUILDING.roomHeight;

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
};

/** Construit la salle demandée (murs décorés, tables, mobilier, lumières, enseignes). */
export function buildRoom(kit: SceneKit, room: RoomDef): void {
  for (const table of tablesInRoom(room.id)) placeTable(kit, table, room);
  ROOM_BUILDERS[room.id](kit, room);
}

/** Ajoute une banquette du catalogue avec sa position, sa rotation et sa collision. */
function addSofaAt(kit: SceneKit, x: number, z: number, rotY: number): void {
  const sofa = createSofa(kit.mats);
  sofa.group.position.set(x, 0, z);
  sofa.group.rotation.y = rotY;
  kit.add(sofa.group);
  kit.extras.push(...sofa.disposables);
  const alongZ = Math.abs(Math.sin(rotY)) > 0.5;
  if (alongZ) kit.obstacleAt(x, z, 0.62, 1.42);
  else kit.obstacleAt(x, z, 1.42, 0.62);
}

function addChandelierAt(kit: SceneKit, x: number, z: number, radius: number, tiers: number): void {
  const ch = createChandelier(kit.mats, { topRadius: radius, tiers });
  ch.group.position.set(x, H - 2.2, z);
  kit.add(ch.group);
  kit.extras.push(...ch.disposables);
}

function addLowTable(kit: SceneKit, x: number, z: number, accentMat?: THREE.Material): void {
  kit.cylinder(0.5, 0.56, 0.06, kit.mats.wood, x, 0.04, z, { seg: 18 });
  kit.cylinder(0.14, 0.18, 0.38, kit.mats.darkMetal, x, 0.24, z, { seg: 14 });
  kit.cylinder(0.58, 0.58, 0.05, accentMat ?? kit.mats.whiteMarble, x, 0.44, z, { seg: 22 });
  kit.obstacleAt(x, z, 0.62, 0.62);
}

// ============================================================ HALL PRINCIPAL
function buildHallRoom(kit: SceneKit, room: RoomDef): void {
  const mats = kit.mats;
  decorateWalls(kit, room, { wainscot: 'marble', tint: 0xe9e4da, upper: 0x100e15, accent: '#d4a53a', accentGlow: 0.4 });

  // Tapis de velours central.
  const runnerMat = kit.track(mats.carpet.clone());
  const runnerMap = mats.carpet.map?.clone() ?? null;
  if (runnerMap) {
    runnerMap.repeat.set(2.0, 9.0);
    runnerMap.needsUpdate = true;
    runnerMat.map = runnerMap;
    kit.track(runnerMap);
  }
  kit.box(4.4, 0.02, 17.2, runnerMat, 0, 0.03, 12.1, { cast: false });
  for (const sx of [-1, 1]) {
    kit.box(0.11, 0.03, 17.2, mats.gold, sx * 2.2, 0.034, 12.1, { cast: false });
  }

  // Colonnes de marbre et dorées de part et d'autre du tapis (modèle Blender).
  for (const z of [8, 14]) {
    for (const sx of [-1, 1]) {
      const x = sx * 5.2;
      const colGlb = instantiateVariant('column', `${x},${z}`);
      if (colGlb) {
        colGlb.position.set(x, 0, z);
        colGlb.scale.set(0.72, (H - 0.9) / 5.0, 0.72);
        kit.add(colGlb);
        kit.obstacleAt(x, z, 0.5, 0.5);
        continue;
      }
      kit.cylinder(0.36, 0.4, H - 0.9, mats.blackMarble, x, (H - 0.9) / 2, z, { seg: 26 });
      kit.cylinder(0.52, 0.56, 0.28, mats.gold, x, 0.14, z, { seg: 26 });
      kit.cylinder(0.5, 0.44, 0.34, mats.gold, x, H - 0.75, z, { seg: 26 });
      kit.obstacleAt(x, z, 0.5, 0.5);
    }
  }

  // Arche d'entrée monumentale (modèle Blender) devant le mur du fond.
  const archGlb = instantiateModel('entrance_arch');
  if (archGlb) {
    archGlb.position.set(0, 0, 4.3);
    archGlb.scale.setScalar(0.62);
    kit.add(archGlb);
    for (const sx of [-1, 1]) kit.obstacleAt(sx * 2.4 * 0.62, 4.3, 0.24, 0.28);
  }

  // Comptoir d'accueil (au fond, derrière le point d'apparition).
  const desk = createReceptionDesk(mats);
  desk.group.position.set(0, 0, 20.3);
  desk.group.rotation.y = Math.PI;
  kit.add(desk.group);
  kit.extras.push(...desk.disposables);
  kit.obstacleAt(0, 20.3, 3.1, 0.85);

  // Banquettes et jardinières.
  addSofaAt(kit, -13.2, 9, Math.PI / 2);
  addSofaAt(kit, 13.2, 9, -Math.PI / 2);
  addPlanter(kit, -14.5, 4.7, 1);
  addPlanter(kit, 14.5, 4.7, 2);
  addPlanter(kit, -14.5, 20.3, 3);
  addPlanter(kit, 14.5, 20.3, 4);

  // Cordons de velours près de l'entrée.
  for (const sx of [-1, 1]) {
    const pair = createStanchionPair(mats, 2.0);
    pair.group.position.set(sx * 4.4, 0, 5.0);
    kit.add(pair.group);
    kit.extras.push(...pair.disposables);
    kit.obstacleAt(sx * 4.4, 5.0, 1.12, 0.22);
  }

  // Lustres monumentaux.
  addChandelierAt(kit, 0, 8, 1.3, 3);
  addChandelierAt(kit, 0, 14, 1.7, 3);
  addChandelierAt(kit, 0, 20, 1.1, 2);

  // Éclairage : le projecteur à ombres et le comptoir sont fournis par l'enveloppe
  // (un seul projecteur dans tout le casino) ; ici, deux lumières ponctuelles.
  kit.pointLight(0xfff0dc, 6.2, 22, 0, H - 2.9, 8);
  kit.pointLight(0xfff0dc, 6.6, 24, 0, H - 2.9, 14);
  kit.pointLight(0xfff0dc, 4.4, 16, 0, H - 2.9, 20, { onlyHigh: true });

  // Enseignes et écrans LED.
  kit.sign(['ROYALE CASINO'], 'HALL PRINCIPAL', 8.2, 1.95, [0, 5.2, 3.26], 0, { emissive: 0.95 });
  kit.sign(['ROYALE CASINO'], 'MONNAIE VIRTUELLE UNIQUEMENT', 9.2, 2.1, [0, 5.15, 21.74], Math.PI, { emissive: 0.9 });
  kit.board('BONNE CHANCE', ['10 000 ROYAL CHIPS OFFERTS', 'Jeu de divertissement · aucune valeur réelle'], 4.6, 1.95, [-15.74, 4.35, 12], Math.PI / 2, {
    accent: '#ffd77a',
  });
  kit.board('PLAN DU CASINO', ['13 salles à explorer', 'Échap → Plan du casino pour voyager'], 4.6, 1.95, [15.74, 4.35, 12], -Math.PI / 2, {
    accent: '#ffd77a',
  });
}

// ============================================================ SALLE DES MACHINES À SOUS
function buildSlotsRoom(kit: SceneKit, room: RoomDef): void {
  const mats = kit.mats;
  decorateWalls(kit, room, { wainscot: 'lacquer', tint: 0x2a1c48, upper: 0x180f2c, accent: '#ff3d6e', accentGlow: 0.95 });

  // Allées en laque brillante entre les rangées de machines.
  const aisleMat = kit.track(
    new THREE.MeshPhysicalMaterial({ color: 0x2c2444, roughness: 0.16, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.2 }),
  );
  kit.box(1.4, 0.02, 14, aisleMat, -32.25, 0.026, -15.4, { cast: false });
  kit.box(1.4, 0.02, 14, aisleMat, -27.75, 0.026, -15.4, { cast: false });
  kit.box(16, 0.02, 1.5, aisleMat, -30, 0.026, -10.4, { cast: false });

  // Enseigne néon du fond et écrans muraux.
  kit.sign(['JACKPOTS PROGRESSIFS'], '3 SYMBOLES SUR LA LIGNE CENTRALE', 9.0, 2.05, [-30, 5.3, -26.74], 0, {
    color: '#ff7d9c',
    subColor: '#ffe08a',
    emissive: 1.15,
  });
  kit.board('JACKPOT DU JOUR', ['Chaque mise alimente la cagnotte', 'Classic Slots · Golden Fortune · Lucky Seven…'], 4.6, 2.0, [-39.74, 4.3, -12.5], Math.PI / 2, {
    accent: '#ffd45e',
  });
  kit.board('COMMENT JOUER', ['Choisissez votre mise et vos lignes', 'Approchez-vous et appuyez sur E'], 4.4, 1.95, [-20.26, 4.3, -9.5], -Math.PI / 2, {
    accent: '#ff7d9c',
  });

  // Mobilier d'appoint.
  addBench(kit, -35.8, -3.85, Math.PI, 2.4);
  kit.obstacleAt(-35.8, -3.85, 1.28, 0.34);
  addBench(kit, -25.2, -3.85, Math.PI, 2.4);
  kit.obstacleAt(-25.2, -3.85, 1.28, 0.34);
  addPlanter(kit, -21.2, -26.0, 5);
  addPlanter(kit, -39.0, -10.6, 6);

  // Les 10 machines de la spécification + les 3 machines exclusives du bonus 8 (Phase bonus 9).
  for (const placement of ALL_SLOT_ROOM_PLACEMENTS) {
    const config = getSlotConfig(placement.id);
    if (!config) continue;
    const machine = new SlotMachine(
      config,
      {
        position: placement.position,
        rotationY: placement.rotationY,
        light: false,
      },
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

  // Ambiance lumineuse néon.
  kit.pointLight(0xff6f9c, 7.5, 28, -30, 5.2, -13.5);
  kit.pointLight(0xffd9e6, 5, 20, -30, 5.2, -23);
  kit.pointLight(0x9fd0ff, 4.5, 18, -30, 4.6, -6.5, { onlyHigh: true });
}

// ============================================================ BLACKJACK
function buildBlackjackRoom(kit: SceneKit, room: RoomDef): void {
  decorateWalls(kit, room, { wainscot: 'wood', tint: 0x9a7550, upper: 0x0b3324, accent: '#2fbf71', accentGlow: 0.5 });
  const shade = kit.mat({ color: 0x0f5a38, roughness: 0.5, metalness: 0.2 });
  for (const table of tablesInRoom('blackjack')) {
    addPendant(kit, table.position[0], table.position[1], 4.35, shade, 0.44);
  }
  kit.sign(['BLACKJACK'], '21 OU PLUS PRÈS SANS DÉPASSER', 6.8, 1.8, [-15.5, 5.2, -26.74], 0, {
    color: '#8ef0b8',
    subColor: '#f2e2b8',
  });
  kit.board('RÈGLES DU BLACKJACK', ['Le croupier tire à 17', 'Blackjack naturel paie 3:2', 'Partie jouable à la Phase 4'], 4.2, 2.0, [-10.84, 4.3, -8.5], -Math.PI / 2, {
    accent: '#5fe39a',
  });
  addPlanter(kit, -19.2, -26.0, 7);
  addPlanter(kit, -11.8, -26.0, 8);
  addBench(kit, -19.2, -8.6, Math.PI / 2, 2.4);
  kit.obstacleAt(-19.2, -8.6, 0.36, 1.28);
  kit.pointLight(0xd8ffe8, 5.6, 20, -15.5, 5.4, -14);
  kit.pointLight(0xd8ffe8, 4.2, 16, -15.5, 5.4, -21);
}

// ============================================================ POKER
function buildPokerRoom(kit: SceneKit, room: RoomDef): void {
  decorateWalls(kit, room, { wainscot: 'wood', tint: 0x9a7550, upper: 0x0c2244, accent: '#3d8bff', accentGlow: 0.5 });
  const shade = kit.mat({ color: 0x1d4fa8, roughness: 0.5, metalness: 0.2 });
  for (const table of tablesInRoom('poker')) {
    addPendant(kit, table.position[0], table.position[1], 4.35, shade, 0.46);
  }
  kit.sign(['POKER'], 'TEXAS HOLD’EM · CARTES ET JETONS', 6.2, 1.75, [-6.5, 5.2, -26.74], 0, {
    color: '#9fc6ff',
    subColor: '#f2e2b8',
  });
  kit.board('AU POKER', ['Meilleure main de 5 cartes', 'Blindes, relances et tapis', 'Partie jouable à la Phase 4'], 4.2, 2.0, [-10.76, 4.3, -8.5], Math.PI / 2, {
    accent: '#7fb4ff',
  });
  addPlanter(kit, -10.2, -26.0, 9);
  addPlanter(kit, -2.8, -26.0, 10);
  kit.pointLight(0xcfe2ff, 5.6, 20, -6.5, 5.4, -14);
  kit.pointLight(0xcfe2ff, 4.2, 16, -6.5, 5.4, -21);
}

// ============================================================ ROULETTE
function buildRouletteRoom(kit: SceneKit, room: RoomDef): void {
  decorateWalls(kit, room, { wainscot: 'wood', tint: 0x8f5a3a, upper: 0x3d0b12, accent: '#e0362f', accentGlow: 0.55 });
  addChandelierAt(kit, 3, -21, 0.95, 2);
  kit.sign(['ROULETTE'], 'ROULETTE EUROPÉENNE · 37 NUMÉROS', 7.2, 1.8, [3, 5.2, -26.74], 0, {
    color: '#ff9a8f',
    subColor: '#f2e2b8',
  });
  kit.board('ROUGE OU NOIR ?', ['37 numéros, un seul zéro', 'Mises simples, douzaines, numéros', 'Partie jouable à la Phase 4'], 4.0, 2.0, [-1.76, 4.3, -15.5], Math.PI / 2, {
    accent: '#ff8a7a',
  });
  kit.board('LES CHANCES', ['Rouge / Noir paie 1:1', 'Numéro plein paie 35:1', 'Partie jouable à la Phase 4'], 4.0, 2.0, [7.76, 4.3, -15.5], -Math.PI / 2, {
    accent: '#ff8a7a',
  });
  addPlanter(kit, -1.2, -26.0, 11);
  addPlanter(kit, 7.2, -26.0, 12);
  kit.pointLight(0xffe0c8, 6.2, 22, 3, 5.0, -12);
  kit.pointLight(0xffd2b8, 4.6, 18, 3, 5.2, -21);
}

// ============================================================ CRAPS
function buildCrapsRoom(kit: SceneKit, room: RoomDef): void {
  decorateWalls(kit, room, { wainscot: 'wood', tint: 0x7a5a3a, upper: 0x083540, accent: '#19b8c9', accentGlow: 0.55 });
  // Sculpture de dés géants sur socle.
  const ivory = kit.mat({ color: 0xf2ead6, roughness: 0.28, metalness: 0.05, envMapIntensity: 0.9 });
  kit.box(1.5, 0.8, 0.9, kit.mats.blackMarble, 15.9, 0.4, -25.9);
  kit.box(1.6, 0.06, 1.0, kit.mats.gold, 15.9, 0.83, -25.9);
  const d1 = kit.box(0.46, 0.46, 0.46, ivory, 15.65, 1.12, -25.9);
  d1.rotation.set(0.3, 0.6, 0.12);
  const d2 = kit.box(0.46, 0.46, 0.46, ivory, 16.2, 1.12, -25.85);
  d2.rotation.set(-0.2, 1.0, 0.3);
  kit.obstacleAt(15.9, -25.9, 0.85, 0.52);
  kit.sign(['CRAPS'], 'SALLE DES DÉS · 7 OU 11', 6.6, 1.8, [12.5, 5.2, -26.74], 0, {
    color: '#8ceaf3',
    subColor: '#f2e2b8',
  });
  kit.board('RÈGLES DU CRAPS', ['7 ou 11 au premier jet : gagné', '2, 3 ou 12 : perdu', 'Partie jouable à la Phase 4'], 4.2, 2.0, [8.24, 4.3, -9.5], Math.PI / 2, {
    accent: '#7fe3ef',
  });
  addPlanter(kit, 8.95, -26.0, 13);
  addPlanter(kit, 16.1, -5.2, 14);
  kit.pointLight(0xd8fbff, 5.6, 20, 12.5, 5.4, -14);
  kit.pointLight(0xd8fbff, 4.2, 16, 12.5, 5.4, -22);
}

// ============================================================ TOURNOIS
function buildTournamentsRoom(kit: SceneKit, room: RoomDef): void {
  decorateWalls(kit, room, { wainscot: 'lacquer', tint: 0x2a2238, upper: 0x1c1430, accent: '#a45cff', accentGlow: 0.75 });

  // Scène surélevée et marches.
  addStage(kit, 18.6, 28.4, -26.6, -21.8, 0.5, '#a45cff');

  // Grand écran de classement derrière la scène.
  kit.board(
    'TOURNOI ROYALE',
    ['1. L. Moreau  12 400', '2. K. Sato  9 850', '3. A. Diallo  7 200', '4. M. Rossi  5 100'],
    6.6,
    2.7,
    [23.5, 4.4, -26.73],
    0,
    { accent: '#c08cff' },
  );
  // Pupitre sur la scène.
  kit.box(0.85, 0.95, 0.5, kit.mats.wood, 21.2, 0.98, -24.2);
  const lecternTop = kit.box(0.95, 0.06, 0.58, kit.mats.gold, 21.2, 1.48, -24.2);
  lecternTop.rotation.x = 0.2;
  // Rangées de sièges face à la scène, avec allée centrale.
  const seatMat = kit.mat({ color: 0x3a1f5c, roughness: 0.62, metalness: 0.06 });
  for (const z of [-18, -15, -12]) {
    for (const x of [19.9, 21.1, 22.3, 24.7, 25.9, 27.1]) {
      addChair(kit, kit.root, x, z, Math.PI, { seat: seatMat });
    }
    kit.obstacle(19.4, 22.8, z - 0.34, z + 0.34);
    kit.obstacle(24.2, 27.6, z - 0.34, z + 0.34);
  }
  // Rangée de spots lumineux au bord de la scène.
  const spotGlow = kit.glow('#d6b3ff', 1.8);
  for (let i = 0; i < 9; i++) {
    kit.sphere(0.055, spotGlow, 19.3 + i * 1.05, 0.58, -21.76, { seg: 8, cast: false });
  }
  // Deux faisceaux lumineux décoratifs au-dessus de la scène.
  for (const sx of [-1, 1]) {
    const beam = kit.mat({ color: 0xc9a6ff, emissive: 0x9a5cff, emissiveIntensity: 0.55, transparent: true, opacity: 0.16, roughness: 0.6 });
    const cone = new THREE.Mesh(kit.geo(new THREE.ConeGeometry(1.4, 4.2, 16, 1, true)), beam);
    cone.position.set(23.5 + sx * 2.6, 3.4, -24.0);
    cone.rotation.z = sx * 0.22;
    kit.add(cone);
  }
  kit.sign(['TOURNOIS'], 'INSCRIPTIONS · PHASE 4', 4.2, 1.55, [17.24, 4.7, -9.5], Math.PI / 2, {
    color: '#cfa9ff',
    subColor: '#f2e2b8',
  });
  kit.board('PROCHAINS TOURNOIS', ['Vendredi 20h · No Limit', 'Samedi 21h · Turbo', 'Inscriptions à la Phase 4'], 4.2, 2.0, [29.76, 4.4, -9], -Math.PI / 2, {
    accent: '#c08cff',
  });
  addPlanter(kit, 17.9, -25.8, 15);
  addPlanter(kit, 29.1, -25.8, 16);
  kit.pointLight(0xe4d4ff, 6.2, 26, 23.5, 5.4, -14.5);
  kit.pointLight(0xd9b8ff, 5, 18, 23.5, 5.3, -22);
}

// ============================================================ SALON VIP
function buildVipRoom(kit: SceneKit, room: RoomDef): void {
  const mats = kit.mats;
  decorateWalls(kit, room, { wainscot: 'marble', tint: 0xf1e8dc, upper: 0x3a0c18, accent: '#ffcc4d', accentGlow: 0.6 });

  // Tapis rouge de velours.
  const runnerMat = kit.track(mats.carpet.clone());
  const runnerMap = mats.carpet.map?.clone() ?? null;
  if (runnerMap) {
    runnerMap.repeat.set(1.5, 8);
    runnerMap.needsUpdate = true;
    runnerMat.map = runnerMap;
    kit.track(runnerMap);
  }
  kit.box(3.2, 0.02, 17.4, runnerMat, 35, 0.03, -15.2, { cast: false });
  for (const sx of [-1, 1]) {
    kit.box(0.1, 0.03, 17.4, mats.gold, 35 + sx * 1.6, 0.034, -15.2, { cast: false });
  }

  // Lustres du salon.
  addChandelierAt(kit, 35, -13, 1.25, 3);
  addChandelierAt(kit, 35, -21, 0.85, 2);

  // Coin salon : deux banquettes de velours, table basse et champagne.
  addSofaAt(kit, 38.7, -20, -Math.PI / 2);
  addSofaAt(kit, 31.3, -20, Math.PI / 2);
  addLowTable(kit, 35, -20.2, mats.gold);
  kit.cylinder(0.17, 0.14, 0.3, mats.gold, 35.75, 0.62, -19.9, { seg: 16 });
  const bottleMat = kit.mat({ color: 0x0d3a1c, roughness: 0.15, metalness: 0.2, envMapIntensity: 1.3 });
  kit.cylinder(0.05, 0.065, 0.26, bottleMat, 35.75, 0.92, -19.9, { seg: 12 });
  kit.cylinder(0.018, 0.028, 0.12, bottleMat, 35.75, 1.1, -19.9, { seg: 8 });
  for (const sx of [-0.3, 0.28]) {
    kit.cylinder(0.04, 0.028, 0.14, mats.crystal, 35.75 + sx, 0.56, -20.35, { seg: 10, cast: false });
  }

  // Statue dorée au fond et cordons de velours à l'entrée.
  addStatue(kit, 35, -25.4, 0, '#ffcc4d');
  for (const sx of [-1, 1]) {
    const pair = createStanchionPair(mats, 1.6);
    pair.group.position.set(35 + sx * 2.5, 0, -6.3);
    pair.group.rotation.y = Math.PI / 2;
    kit.add(pair.group);
    kit.extras.push(...pair.disposables);
    kit.obstacleAt(35 + sx * 2.5, -6.3, 0.22, 0.95);
  }

  kit.sign(['SALON VIP'], 'BACCARAT · ACCÈS PRIVÉ', 6.2, 1.8, [35, 5.2, -26.74], 0, {
    color: '#ffe08a',
    subColor: '#f2e2b8',
  });
  kit.board('BACCARAT', ['Le plus proche de 9 gagne', '9 naturel bat toute main', 'Partie jouable à la Phase 4'], 4.2, 2.0, [39.76, 4.2, -10], -Math.PI / 2, {
    accent: '#ffd77a',
  });
  addPlanter(kit, 30.8, -8.6, 17);
  addPlanter(kit, 39.2, -8.6, 18);
  kit.pointLight(0xffe6c8, 6.6, 22, 35, 4.9, -13);
  kit.pointLight(0xffd9b0, 4.8, 16, 35, 5.2, -21);
}

// ============================================================ BAR LE ROYALE
function buildBarRoom(kit: SceneKit, room: RoomDef): void {
  const mats = kit.mats;
  decorateWalls(kit, room, { wainscot: 'wood', tint: 0xa87a52, upper: 0x3a1e16, accent: '#ff9f43', accentGlow: 0.6 });

  // Comptoir et contre-bar fabriqués avec Blender (bar_counter.glb) : façade
  // lumineuse, marbre, repose-pieds, miroir, étagères, bouteilles et tireuses.
  const barGlb = instantiateModel('bar_counter');
  if (barGlb) {
    barGlb.position.set(34.6, 0, 12);
    kit.add(barGlb);
    kit.obstacleAt(34.6, 12, 0.96, 5.35);
    kit.obstacleAt(39.5, 12, 0.5, 5.35);
    // Verres à cocktail posés sur le comptoir.
    for (const [gx, gz] of [[34.35, 9.1], [34.3, 10.9], [34.4, 12.6], [34.3, 14.2], [34.4, 15.6]] as const) {
      const glass = instantiateVariant('glass', gz, false);
      if (glass) {
        glass.position.set(gx, 1.18, gz);
        glass.rotation.y = gx * 2.1 + gz;
        kit.add(glass);
      }
    }
  } else {
    // Comptoir le long du mur est (x ≈ 34.6, z de 7 à 17).
    kit.box(1.4, 1.08, 10, mats.wood, 34.6, 0.54, 12);
    kit.box(0.05, 0.82, 9.5, kit.glow('#ff9f43', 0.75), 33.88, 0.58, 12, { cast: false });
    kit.box(1.72, 0.1, 10.4, mats.whiteMarble, 34.6, 1.13, 12);
    const rail = kit.cylinder(0.035, 0.035, 10, mats.gold, 33.7, 0.24, 12, { seg: 12 });
    rail.rotation.x = Math.PI / 2;
    kit.obstacleAt(34.6, 12, 0.96, 5.35);

    // Contre-bar : meuble, miroir, étagères.
    kit.box(0.8, 0.95, 10, mats.wood, 39.5, 0.475, 12);
    kit.box(0.04, 1.8, 9.6, kit.mat({ color: 0x9fb6c9, metalness: 1, roughness: 0.07, envMapIntensity: 1.7 }), 39.77, 2.15, 12, { cast: false });
    for (const y of [1.35, 1.95, 2.55]) {
      kit.box(0.5, 0.06, 10, mats.darkMetal, 39.6, y, 12);
      kit.box(0.5, 0.025, 10, mats.gold, 39.6, y - 0.045, 12, { cast: false });
    }
    kit.obstacleAt(39.5, 12, 0.5, 5.35);

    // Bouteilles instanciées sur les étagères (optimisation mobile).
    const bottleGeo = kit.geo(new THREE.CylinderGeometry(0.042, 0.055, 0.32, 8));
    const bottleMat = kit.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.1, envMapIntensity: 1.2 }));
    const bottleColors = [0x1f7a3a, 0xc9821a, 0x2f6fb0, 0xb01f2c, 0xd9c27a, 0x6a2f8a];
    const bottles = new THREE.InstancedMesh(bottleGeo, bottleMat, 66);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let bi = 0;
    for (let shelf = 0; shelf < 3; shelf++) {
      const shelfY = [1.35, 1.95, 2.55] as const;
      const y = (shelfY[shelf] ?? 1.95) + 0.2;
      for (let i = 0; i < 22; i++) {
        dummy.position.set(39.52, y, 7.25 + i * 0.45);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.scale.setScalar(1 + ((i * 7 + shelf) % 3) * 0.07);
        dummy.updateMatrix();
        bottles.setMatrixAt(bi, dummy.matrix);
        bottles.setColorAt(bi, color.setHex(bottleColors[(i + shelf * 2) % bottleColors.length] ?? 0x1f7a3a));
        bi++;
      }
    }
    bottles.instanceMatrix.needsUpdate = true;
    if (bottles.instanceColor) bottles.instanceColor.needsUpdate = true;
    bottles.castShadow = false;
    kit.add(bottles);

  }

  // Tireuses à bière sur le comptoir.
  for (const z of [8.8, 9.3, 9.8]) {
    kit.cylinder(0.05, 0.065, 0.26, mats.gold, 34.6, 1.32, z, { seg: 12 });
    kit.box(0.06, 0.07, 0.22, mats.wood, 34.6, 1.5, z, { cast: false });
  }

  // Cinq tabourets et suspensions au-dessus du comptoir.
  const seatMat = kit.mat({ color: 0x8a1220, roughness: 0.55, metalness: 0.05 });
  for (const z of [8.5, 10.5, 12.5, 14.5, 16.5]) {
    addStool(kit, kit.root, 33.15, z, seatMat);
    kit.obstacleAt(33.15, z, 0.25, 0.25);
  }
  const shade = kit.mat({ color: 0xb5651d, roughness: 0.5, metalness: 0.25 });
  for (const z of [8.5, 10.5, 12.5, 14.5, 16.5]) {
    addPendant(kit, 34.5, z, 3.25, shade, 0.34);
  }

  // Coin salon à l'ouest (banquettes et tables basses).
  addSofaAt(kit, 18.2, 9.0, Math.PI / 2);
  addSofaAt(kit, 18.2, 16.0, Math.PI / 2);
  addLowTable(kit, 20.7, 9.0, mats.whiteMarble);
  addLowTable(kit, 20.7, 16.0, mats.whiteMarble);

  // Tables hautes et tabourets au centre de la salle.
  for (const [tx, tz] of [
    [24.6, 9.2],
    [24.6, 14.6],
    [29.4, 18.4],
  ] as const) {
    kit.cylinder(0.55, 0.55, 0.06, mats.wood, tx, 1.04, tz, { seg: 20 });
    kit.cylinder(0.08, 0.11, 1.0, mats.darkMetal, tx, 0.52, tz, { seg: 12 });
    kit.cylinder(0.34, 0.38, 0.05, mats.gold, tx, 0.03, tz, { seg: 16 });
    kit.cylinder(0.04, 0.03, 0.12, mats.crystal, tx, 1.13, tz, { seg: 8, cast: false });
    addStool(kit, kit.root, tx - 0.9, tz, seatMat);
    addStool(kit, kit.root, tx + 0.9, tz, seatMat);
    kit.obstacleAt(tx, tz, 0.6, 0.6);
    kit.obstacleAt(tx - 0.9, tz, 0.25, 0.25);
    kit.obstacleAt(tx + 0.9, tz, 0.25, 0.25);
  }

  // Juke-box lumineux près du mur du fond.
  kit.box(1.3, 1.55, 0.55, mats.wood, 31.2, 0.78, 21.2);
  kit.box(1.1, 0.7, 0.05, kit.glow('#ffb066', 0.95), 31.2, 1.05, 20.9, { cast: false });
  const jukeTop = new THREE.Mesh(kit.geo(new THREE.CylinderGeometry(0.55, 0.55, 0.56, 20, 1, false, 0, Math.PI)), mats.gold);
  jukeTop.rotation.x = Math.PI / 2;
  jukeTop.position.set(31.2, 1.56, 21.2);
  kit.add(jukeTop);
  kit.obstacleAt(31.2, 21.2, 0.72, 0.4);

  // Grande enseigne du fond (mur sud).
  kit.sign(['BAR LE ROYALE'], 'COCKTAILS & BOISSONS VIRTUELLES', 6.6, 1.7, [28, 4.75, 21.74], Math.PI, {
    color: '#ffb066',
    subColor: '#f2e2b8',
    emissive: 1.05,
  });

  // Enseigne néon du bar et écrans.
  kit.sign(['BAR LE ROYALE'], 'COCKTAILS VIRTUELS', 5.6, 1.6, [39.74, 3.9, 12], -Math.PI / 2, {
    color: '#ffb066',
    emissive: 1.25,
  });
  kit.board('ROYALE TV', ['Match en direct au Bar Le Royale', 'Boissons virtuelles, zéro alcool réel'], 4.2, 2.0, [22.0, 4.1, 3.26], 0, {
    accent: '#ffb066',
  });
  kit.board('CARTE DES BOISSONS', ['Royale Spritz · Sunset Chip', 'Zero Proof · Café Royal', 'Service à la Phase 4'], 4.2, 2.0, [16.26, 4.2, 12], Math.PI / 2, {
    accent: '#ffc78a',
  });
  addPlanter(kit, 16.9, 4.2, 19);
  addPlanter(kit, 39.1, 20.8, 20);
  kit.pointLight(0xffc98a, 6.4, 24, 32.5, 4.4, 12);
  kit.pointLight(0xffd4a8, 4.2, 18, 21, 4.4, 12);
}

// ============================================================ ESPACE SOCIAL
function buildSocialRoom(kit: SceneKit, room: RoomDef): void {
  const mats = kit.mats;
  decorateWalls(kit, room, { wainscot: 'marble', tint: 0xf3e3cc, upper: 0x5a2f24, accent: '#ff8a5c', accentGlow: 0.55 });

  const rugMat = kit.mat({ color: 0x8a4030, roughness: 0.95, metalness: 0 });
  const creamMat = kit.mat({ color: 0xf0dcc0, roughness: 0.9, metalness: 0 });
  const warmShade = kit.mat({ color: 0xc96a3a, roughness: 0.55, metalness: 0.2 });
  const lounges: Array<[number, number, 'west' | 'east']> = [
    [-36.5, 9.0, 'west'],
    [-19.5, 9.0, 'east'],
    [-36.5, 17.5, 'west'],
    [-19.5, 17.5, 'east'],
  ];
  for (const [cx, cz, side] of lounges) {
    addSofaAt(kit, cx, cz, side === 'west' ? Math.PI / 2 : -Math.PI / 2);
    const tx = side === 'west' ? cx + 2.2 : cx - 2.2;
    kit.box(6.4, 0.016, 4.8, (cz === 9.0) === (side === 'west') ? rugMat : creamMat, (cx + tx) / 2, 0.024, cz, { cast: false });
    addLowTable(kit, tx, cz, mats.whiteMarble);
    // Deux fauteuils de part et d'autre de la table basse.
    addChair(kit, kit.root, tx, cz - 1.55, 0, { tall: true });
    addChair(kit, kit.root, tx, cz + 1.55, Math.PI, { tall: true });
    kit.obstacleAt(tx, cz - 1.55, 0.3, 0.3);
    kit.obstacleAt(tx, cz + 1.55, 0.3, 0.3);
    addPendant(kit, tx, cz, 3.5, warmShade, 0.36);
  }

  // Écrans muraux et grande enseigne du fond.
  kit.board('ROYALE TV', ['Soirée live : tournois de poker', 'Espace social · Rencontres entre joueurs'], 4.4, 2.1, [-35.5, 4.2, 21.74], Math.PI, {
    accent: '#ff9f6e',
  });
  kit.board('AGENDA DU CASINO', ['Tournois : Phase 4', 'Bar Le Royale · Machines à sous'], 4.4, 2.1, [-20.5, 4.2, 21.74], Math.PI, {
    accent: '#ffd08a',
  });
  kit.sign(['ESPACE SOCIAL'], 'SALON · FONTAINE · RENCONTRES', 7.4, 1.85, [-28, 5.35, 21.73], Math.PI, {
    color: '#ffb38f',
    subColor: '#f2e2b8',
  });

  addPlanter(kit, -16.9, 4.2, 21);
  addPlanter(kit, -39.1, 4.2, 22);
  addPlanter(kit, -16.9, 20.7, 23);
  addPlanter(kit, -39.1, 20.7, 24);

  kit.pointLight(0xffd9b0, 6.4, 28, -28, 5.0, 12);
  kit.pointLight(0xffd9b0, 3.8, 16, -34.3, 4.4, 9.0);
  kit.pointLight(0xffd9b0, 3.8, 16, -21.7, 4.4, 17.5, { onlyHigh: true });
}

// ============================================================ SALON ASTRAL (Phase 13)
function buildAstralRoom(kit: SceneKit, room: RoomDef): void {
  // Coque : lambris laqué violet nuit, panneaux sombres, liseré #8f7bff.
  decorateWalls(kit, room, { wainscot: 'lacquer', tint: 0x1a1440, upper: 0x0a0c26, accent: '#8f7bff', accentGlow: 0.95 });
  // Sol : bandes de laque spatiale entre les tables.
  const deckMat = kit.mat({ color: 0x12143a, roughness: 0.22, metalness: 0.5, envMapIntensity: 1.1 });
  for (const x of [room.bounds.minX + 5, room.bounds.maxX - 5]) {
    kit.box(0.9, 0.02, 17.5, deckMat, x, 0.028, -15.5, { cast: false });
  }
  buildAstralDecor(kit, room);
}

// ============================================================ TAVERNE DU PIRATE (Phase 13)
function buildPirateRoom(kit: SceneKit, room: RoomDef): void {
  // Coque : lambris de bois sombre, murs brun-rouge, liseré #ffb25e.
  decorateWalls(kit, room, { wainscot: 'wood', tint: 0x6a3e1e, upper: 0x1a0f08, accent: '#ffb25e', accentGlow: 0.72 });
  buildPirateDecor(kit, room);
}

// ============================================================ SALLE PRESTIGE (Phase 20)
function buildPrestigeRoom(kit: SceneKit, room: RoomDef): void {
  // Coque : lambris de marbre noir, murs ébène profond, liseré or #e6c15c.
  decorateWalls(kit, room, { wainscot: 'marble', tint: 0x1a141f, upper: 0x0b0912, accent: '#e6c15c', accentGlow: 0.7 });
  buildPrestigeDecor(kit, room);
}

/** Liste des salles dans l'ordre de construction. */
export const ROOM_BUILD_ORDER: readonly RoomDef[] = ROOM_LIST;

// Réexports pratiques pour HallScene.
export { getRoom, addBench };
