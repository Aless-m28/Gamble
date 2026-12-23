import * as THREE from 'three';
import type { RoomDef } from '../../../data/rooms';
import { playableKind, tablePromptLabel, type TableDef } from '../../../data/tables';
import { createPlanter } from '../../models/Furniture';
import { instantiateModel, instantiateVariant } from '../../assets/ModelLibrary';
import type { SceneKit } from './kit';
import { addP12Table, type P12RoomStyle } from './p12Decor';
import { p12GameOf } from '../../../data/tables';
import { addCrapsTable, addFeltsTable, addFountain, addRouletteTable } from './propsTables';
import { addCascadeCabinet } from './p35Decor';

/** Statue dorée sur socle (décor). */
export function addStatue(kit: SceneKit, x: number, z: number, rotY = 0, accent = '#d4a53a'): void {
  const g = kit.group(x, 0, z, rotY);
  const glbStatue = instantiateVariant('statue', `${x},${z}`);
  if (glbStatue) {
    g.add(glbStatue);
    kit.obstacleAt(x, z, 0.55, 0.55);
    return;
  }
  kit.box(0.9, 0.75, 0.9, kit.mats.blackMarble, 0, 0.375, 0, { parent: g });
  kit.box(1.0, 0.07, 1.0, kit.mats.gold, 0, 0.78, 0, { parent: g });
  const statueMat = kit.mat({ color: accent, metalness: 0.95, roughness: 0.22, envMapIntensity: 1.4 });
  // Silhouette stylisée : robe, torse, tête, bras levés, couronne.
  kit.cylinder(0.16, 0.34, 0.9, statueMat, 0, 1.27, 0, { seg: 14, parent: g });
  kit.cylinder(0.2, 0.15, 0.5, statueMat, 0, 1.95, 0, { seg: 14, parent: g });
  kit.sphere(0.14, statueMat, 0, 2.32, 0, { seg: 14, parent: g });
  for (const sx of [-1, 1]) {
    const arm = kit.cylinder(0.055, 0.05, 0.62, statueMat, sx * 0.27, 2.12, 0.05, { seg: 10, parent: g });
    arm.rotation.z = sx * 0.9;
    arm.rotation.x = -0.5;
  }
  for (let i = -1; i <= 1; i++) {
    const spike = kit.cylinder(0.005, 0.04, 0.18, kit.mats.goldBright, i * 0.09, 2.5, 0, { seg: 8, parent: g });
    spike.castShadow = false;
  }
  kit.obstacleAt(x, z, 0.55, 0.55);
}

/** Jardinière (réutilise le modèle du hall) + collision. */
export function addPlanter(kit: SceneKit, x: number, z: number, seed = 1): void {
  const glbPlanter = instantiateVariant('planter', seed);
  if (glbPlanter) {
    glbPlanter.position.set(x, 0, z);
    glbPlanter.rotation.y = seed * 1.37;
    kit.add(glbPlanter);
    kit.obstacleAt(x, z, 0.55, 0.55);
    return;
  }
  const p = createPlanter(kit.mats, seed);
  p.group.position.set(x, 0, z);
  kit.add(p.group);
  kit.extras.push(...p.disposables);
  kit.obstacleAt(x, z, 0.55, 0.55);
}

/** Vitrine en verre avec trophée doré. */
export function addVitrine(kit: SceneKit, x: number, z: number, rotY = 0): void {
  const g = kit.group(x, 0, z, rotY);
  const glbVitrine = instantiateModel('vitrine');
  if (glbVitrine) {
    g.add(glbVitrine);
    kit.obstacleAt(x, z, 0.85, 0.46);
    return;
  }
  kit.box(1.6, 0.9, 0.8, kit.mats.blackMarble, 0, 0.45, 0, { parent: g });
  kit.box(1.66, 0.06, 0.86, kit.mats.gold, 0, 0.93, 0, { parent: g });
  const glassMat = kit.track(kit.mats.glass.clone());
  // Vitrine : transparence simple (la transmission déclencherait un second rendu complet de la scène).
  glassMat.transmission = 0;
  kit.box(1.46, 1.15, 0.64, glassMat, 0, 1.55, 0, { parent: g, cast: false });
  kit.box(1.6, 0.08, 0.78, kit.mats.gold, 0, 2.16, 0, { parent: g });
  kit.box(1.4, 0.04, 0.6, kit.glow('#ffe9b0', 1.1), 0, 2.105, 0, { parent: g, cast: false });
  // Trophée : coupe, tige, socle et anses.
  kit.cylinder(0.09, 0.26, 0.4, kit.mats.goldBright, 0, 1.6, 0, { seg: 18, parent: g });
  kit.cylinder(0.035, 0.05, 0.22, kit.mats.gold, 0, 1.32, 0, { seg: 10, parent: g });
  kit.box(0.34, 0.08, 0.34, kit.mats.blackMarble, 0, 1.17, 0, { parent: g });
  for (const sx of [-1, 1]) {
    kit.torus(0.1, 0.022, kit.mats.gold, sx * 0.27, 1.64, 0, { parent: g, seg: 16 });
  }
  kit.obstacleAt(x, z, 0.85, 0.46);
}

/** Banc de velours avec dossier et pieds dorés. */
export function addBench(kit: SceneKit, x: number, z: number, rotY: number, length = 2.6, seatMat?: THREE.Material): void {
  const g = kit.group(x, 0, z, rotY);
  const mat = seatMat ?? kit.mats.velvet;
  kit.box(length, 0.16, 0.6, mat, 0, 0.48, 0, { parent: g });
  kit.box(length, 0.62, 0.14, mat, 0, 0.86, -0.26, { parent: g });
  for (const sx of [-1, 1]) {
    kit.box(0.1, 0.44, 0.54, kit.mats.gold, sx * (length / 2 - 0.2), 0.22, 0, { parent: g });
  }
}

/** Suspension conique au-dessus d'une table (abat-jour + ampoule). */
export function addPendant(kit: SceneKit, x: number, z: number, y: number, accentMat: THREE.Material, radius = 0.42): void {
  const glbLamp = instantiateVariant('pendant_lamp', `${x},${z}`);
  if (glbLamp) {
    glbLamp.scale.setScalar(radius / 0.42);
    glbLamp.position.set(x, y, z);
    const tint = (accentMat as THREE.MeshStandardMaterial).color;
    const cloned = new Map<THREE.Material, THREE.Material>();
    glbLamp.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (!mat?.name?.startsWith('shade_lamp')) return;
      let c = cloned.get(mat);
      if (!c) {
        const cl = mat.clone();
        (cl as THREE.MeshStandardMaterial).color.copy(tint ?? new THREE.Color(0xb5651d));
        kit.track(cl);
        cloned.set(mat, cl);
        c = cl;
      }
      m.material = c;
    });
    kit.add(glbLamp);
    return;
  }
  kit.cylinder(0.012, 0.012, 6.5 - y, kit.mats.darkMetal, x, (6.5 - y) / 2 + y, z, { seg: 6, cast: false });
  kit.cylinder(0.12, radius, 0.34, accentMat, x, y, z, { seg: 20, cast: false });
  kit.sphere(0.1, kit.mats.warmGlow, x, y - 0.14, z, { seg: 12, cast: false });
}

/** Grande horloge / panneau lumineux mural décoratif (écran d'info). */
export function addInfoScreen(
  kit: SceneKit,
  title: string,
  lines: string[],
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
  accent: string,
): THREE.MeshStandardMaterial {
  return kit.board(title, lines, w, h, [x, y, z], rotY, { accent });
}

/** Palier et marches d'une petite scène. */
export function addStage(
  kit: SceneKit,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  height = 0.5,
  accent = '#a45cff',
): void {
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const w = maxX - minX;
  const d = maxZ - minZ;
  kit.box(w, height, d, kit.mats.blackMarble, cx, height / 2, cz);
  kit.box(w + 0.1, 0.06, d + 0.1, kit.mat({ color: accent, metalness: 0.5, roughness: 0.3, emissive: new THREE.Color(accent), emissiveIntensity: 0.35 }), cx, height + 0.03, cz, { cast: false });
  // Marches centrales.
  for (let i = 0; i < 3; i++) {
    const sh = height - (i + 1) * (height / 3.4);
    kit.box(3.0, sh <= 0 ? 0.06 : sh, 0.34, kit.mats.blackMarble, cx, sh / 2, maxZ + 0.17 + i * 0.32);
    kit.box(3.0, 0.04, 0.04, kit.mats.gold, cx, sh + 0.02, maxZ + i * 0.32, { cast: false });
  }
  kit.obstacle(minX, maxX, minZ, maxZ + 0.95);
}

/** Stands et bornes des jeux Phase 4c (primitives légères, matériaux existants). */
function addArcadeKiosk(kit: SceneKit, x: number, z: number, rotY: number, kind: string): void {
  if (kind === 'wheel') {
    const glbWheel = instantiateVariant('prize_wheel', `${x},${z}`);
    if (glbWheel) {
      const g = kit.group(x, 0, z, rotY);
      g.add(glbWheel);
      kit.obstacleAt(x, z, 1.0, 0.45);
      return;
    }
  }
  const g = kit.group(x, 0, z, rotY);
  const gold = kit.mats.gold;
  const dark = kit.mats.darkMetal;
  const wood = kit.mats.wood;
  const screen = (color: string, w: number, h: number, y: number, zz = -0.22) => {
    kit.box(w + 0.12, h + 0.12, 0.1, gold, 0, y, zz, { parent: g, cast: false });
    kit.box(w, h, 0.12, kit.glow(color, 0.85), 0, y, zz + 0.02, { parent: g, cast: false });
  };
  switch (kind) {
    case 'wheel': {
      kit.box(2.0, 0.24, 0.8, wood, 0, 0.12, 0, { parent: g });
      kit.box(0.3, 1.0, 0.3, dark, 0, 0.72, 0, { parent: g });
      const rim = new THREE.Mesh(kit.geo(new THREE.TorusGeometry(0.92, 0.1, 10, 32)), gold);
      rim.position.set(0, 2.0, 0);
      g.add(rim);
      const col = ['#d42a2a', '#1c1c22', '#e0b23a', '#2f7fe0'];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const wedge = kit.box(0.3, 0.72, 0.06, kit.mat({ color: col[i % 4] }), Math.sin(a) * 0.44, 2.0 + Math.cos(a) * 0.44, 0.02, { parent: g, cast: false });
        wedge.rotation.z = -a;
      }
      kit.sphere(0.16, gold, 0, 2.0, 0.12, { parent: g, seg: 12 });
      const needle = kit.box(0.08, 0.3, 0.08, gold, 0, 3.02, 0.1, { parent: g, cast: false });
      needle.rotation.z = Math.PI;
      kit.obstacleAt(x, z, 1.0, 0.45);
      break;
    }
    case 'highcard': {
      kit.cylinder(0.95, 0.95, 0.1, kit.mat({ color: 0x123f7a, roughness: 0.9 }), 0, 0.86, 0, { parent: g, seg: 28 });
      kit.cylinder(0.3, 0.36, 0.82, wood, 0, 0.41, 0, { parent: g, seg: 14 });
      kit.torus(0.97, 0.06, gold, 0, 0.9, 0, { parent: g, rotX: Math.PI / 2, seg: 28 });
      for (const sx of [-0.34, 0.34]) {
        const c = kit.box(0.52, 0.03, 0.74, kit.mat({ color: 0xf4f1e8, roughness: 0.5 }), sx, 0.93, 0.12, { parent: g, cast: false });
        c.rotation.y = sx * 0.5;
      }
      kit.box(0.2, 1.65, 0.14, dark, 0, 0.82, -0.92, { parent: g });
      kit.box(0.9, 0.5, 0.1, kit.glow('#3d8bff', 0.7), 0, 1.9, -0.88, { parent: g, cast: false });
      kit.obstacleAt(x, z, 1.15, 1.0);
      break;
    }
    case 'sicbo': {
      kit.box(2.4, 0.72, 1.2, wood, 0, 0.36, 0, { parent: g });
      kit.box(2.5, 0.1, 1.3, gold, 0, 0.76, 0, { parent: g, cast: false });
      kit.box(2.2, 0.06, 1.05, kit.mat({ color: 0x0e4d3a, roughness: 0.95 }), 0, 0.82, 0, { parent: g, cast: false });
      for (let i = 0; i < 3; i++) {
        const d = kit.box(0.34, 0.34, 0.34, kit.mat({ color: 0xf2ead6, roughness: 0.3 }), -0.42 + i * 0.42, 0.99, 0.12, { parent: g });
        d.rotation.set(0.3 * i, 0.5 + i, 0.2);
      }
      kit.obstacleAt(x, z, 1.3, 0.7);
      break;
    }
    case 'keno': {
      kit.box(1.3, 1.0, 0.5, wood, 0, 0.5, 0, { parent: g });
      kit.box(1.5, 1.7, 0.16, dark, 0, 1.75, -0.05, { parent: g });
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 5; c++) {
          kit.box(0.2, 0.2, 0.05, kit.glow((r * 5 + c) % 3 === 0 ? '#ffd166' : '#3ddc97', 0.85), -0.48 + c * 0.24, 1.25 + r * 0.32, 0.05, { parent: g, cast: false });
        }
      }
      kit.box(1.7, 0.2, 0.3, gold, 0, 2.7, -0.05, { parent: g, cast: false });
      kit.obstacleAt(x, z, 0.85, 0.42);
      break;
    }
    case 'lottery': {
      kit.box(1.5, 1.3, 0.6, wood, 0, 0.65, 0, { parent: g });
      kit.box(1.7, 2.2, 0.18, dark, 0, 2.1, -0.1, { parent: g });
      screen('#ffb703', 1.1, 0.5, 2.65, -0.02);
      for (let i = 0; i < 5; i++) {
        const b = kit.sphere(0.17, kit.glow(i % 2 ? '#ff6b6b' : '#ffd166', 0.6), -0.48 + i * 0.24, 1.75 + (i % 2 ? 0.1 : -0.05), 0.12, { parent: g, seg: 10 });
        b.castShadow = false;
      }
      kit.obstacleAt(x, z, 1.0, 0.5);
      break;
    }
    case 'challenge': {
      kit.box(1.1, 0.3, 0.7, wood, 0, 0.15, 0, { parent: g });
      kit.box(0.22, 2.0, 0.22, dark, 0, 1.2, 0, { parent: g });
      kit.box(1.5, 0.95, 0.14, dark, 0, 2.25, 0, { parent: g });
      screen('#ffd166', 1.3, 0.75, 2.25, 0.08);
      kit.box(1.7, 0.14, 0.25, gold, 0, 2.84, 0.02, { parent: g, cast: false });
      kit.obstacleAt(x, z, 0.7, 0.5);
      break;
    }
    case 'barstop': {
      kit.box(1.15, 1.9, 0.65, dark, 0, 0.95, 0, { parent: g });
      kit.box(1.25, 0.22, 0.7, kit.glow('#ff6b9d', 0.8), 0, 1.98, 0, { parent: g, cast: false });
      screen('#ff3d6e', 1.0, 0.55, 1.45, -0.36);
      kit.box(0.8, 0.1, 0.1, kit.glow('#ffd166', 1.1), 0, 1.62, 0.32, { parent: g, cast: false });
      const marker = kit.sphere(0.1, kit.glow('#ffffff', 1.4), 0, 1.72, 0.34, { parent: g, seg: 8 });
      marker.castShadow = false;
      kit.obstacleAt(x, z, 0.72, 0.5);
      break;
    }
    case 'target': {
      kit.box(1.4, 0.35, 0.8, wood, 0, 0.18, 0, { parent: g });
      kit.box(0.2, 1.6, 0.2, dark, 0, 1.15, 0, { parent: g });
      const t1 = new THREE.Mesh(kit.geo(new THREE.CylinderGeometry(0.66, 0.66, 0.08, 28)), kit.mat({ color: 0xf4f1e8, roughness: 0.6 }));
      t1.rotation.x = Math.PI / 2;
      t1.position.set(0, 2.0, -0.1);
      g.add(t1);
      const t2 = new THREE.Mesh(kit.geo(new THREE.CylinderGeometry(0.44, 0.44, 0.1, 28)), kit.glow('#ff3d6e', 0.5));
      t2.rotation.x = Math.PI / 2;
      t2.position.set(0, 2.0, -0.06);
      t2.castShadow = false;
      g.add(t2);
      const t3 = new THREE.Mesh(kit.geo(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 24)), kit.glow('#ffd166', 0.9));
      t3.rotation.x = Math.PI / 2;
      t3.position.set(0, 2.0, -0.02);
      t3.castShadow = false;
      g.add(t3);
      const dart = kit.cylinder(0.025, 0.025, 0.5, gold, 0.2, 2.0, 0.28, { parent: g, seg: 8 });
      dart.rotation.x = Math.PI / 2;
      dart.rotation.z = 0.2;
      kit.obstacleAt(x, z, 0.85, 0.5);
      break;
    }
  }
}

/** Ajoute une table/objet défini dans les données (`src/data/tables.ts`), avec son invite. */
export function placeTable(kit: SceneKit, table: TableDef, room: RoomDef): void {
  const [x, z] = table.position;
  let anchorY = 1.1;
  const anchorX = x;
  let anchorZ = z;
  switch (table.kind) {
    case 'blackjack':
      addFeltsTable(kit, x, z, table.rotationY, 'blackjack', table.id);
      anchorY = 1.0;
      break;
    case 'poker':
      addFeltsTable(kit, x, z, table.rotationY, 'poker', table.id);
      anchorY = 1.0;
      break;
    case 'baccarat':
      addFeltsTable(kit, x, z, table.rotationY, 'baccarat', table.id);
      anchorY = 1.0;
      break;
    case 'paigow':
      addFeltsTable(kit, x, z, table.rotationY, 'poker', table.id);
      anchorY = 1.0;
      break;
    case 'cheminfer':
      addFeltsTable(kit, x, z, table.rotationY, 'baccarat', table.id);
      anchorY = 1.0;
      break;
    case 'switch':
      // Phase 34 — Blackjack Switch : table à deux mains en feutre vert.
      addFeltsTable(kit, x, z, table.rotationY, 'blackjack', table.id);
      anchorY = 1.0;
      break;
    case 'quiz':
      // Phase 34 — pupitre du Grand Quiz (construit par studioDecor).
      anchorY = 1.15;
      break;
    case 'auction':
      // Phase 35 — estrade des Enchères (construite par p35Decor).
      anchorY = 1.3;
      anchorZ = z - 0.6;
      break;
    case 'cascades':
      // Phase 35 — machine à sous Cascades (salle des machines).
      addCascadeCabinet(kit, x, z, table.rotationY);
      anchorY = 1.4;
      break;
    case 'baccarat-royal':
      // Phase 35 — table de Baccarat Royal en feutre vert (salle des tables).
      addFeltsTable(kit, x, z, table.rotationY, 'baccarat', table.id);
      anchorY = 1.0;
      break;
    case 'threecard':
      // Phase 48 — table ronde de Three Card Poker au Stud (feutre bleu nuit).
      addFeltsTable(kit, x, z, table.rotationY, 'blackjack', table.id);
      anchorY = 1.0;
      break;
    case 'letitride':
      // Phase 48 — table ovale de Let It Ride au Stud.
      addFeltsTable(kit, x, z, table.rotationY, 'poker', table.id);
      anchorY = 1.0;
      break;
    case 'caribbeanstud':
      // Étape 2 — table ronde de Caribbean Stud au Cercle (feutre vert).
      addFeltsTable(kit, x, z, table.rotationY, 'blackjack', table.id);
      anchorY = 1.0;
      break;
    case 'casinowar':
      // Étape 2 — table de Casino War au Cercle.
      addFeltsTable(kit, x, z, table.rotationY, 'poker', table.id);
      anchorY = 1.0;
      break;
    case 'roulette':
      kit.roulettes.push(addRouletteTable(kit, x, z, table.rotationY, table.id === 'rl-3' || table.room === 'prestige', table.id));
      anchorY = 1.05;
      break;
    case 'craps':
      addCrapsTable(kit, x, z, table.rotationY, table.id);
      anchorY = 1.05;
      break;
    case 'bar':
      // Le comptoir est construit par la salle du bar ; l'ancre pointe le comptoir.
      anchorY = 1.25;
      break;
    case 'fountain':
      kit.fountains.push(addFountain(kit, x, z));
      anchorY = 1.7;
      break;
    case 'vitrine':
      addVitrine(kit, x, z, table.rotationY);
      anchorY = 1.4;
      break;
    case 'wheel':
    case 'highcard':
    case 'sicbo':
    case 'keno':
    case 'lottery':
    case 'challenge':
    case 'barstop':
    case 'target':
      addArcadeKiosk(kit, x, z, table.rotationY, table.kind);
      anchorY = 1.25;
      break;
    case 'lounge':
      // Le coin salon est construit par la salle sociale.
      anchorY = 0.9;
      break;
    case 'stage':
      anchorY = 1.9;
      anchorZ = z + 2.1;
      break;
    case 'p12': {
      const style: P12RoomStyle = room.id === 'taverne' ? 'taverne' : 'astral';
      if (table.p12Game) addP12Table(kit, x, z, table.rotationY, table.p12Game, style);
      anchorY = 1.15;
      break;
    }
    case 'reception':
      anchorY = 1.2;
      anchorZ = z - 0.55;
      break;
  }
  const p12 = p12GameOf(table);
  if (p12) {
    kit.interactable(
      {
        id: `table-${table.id}`,
        label: tablePromptLabel(table),
        p12Game: p12,
      },
      anchorX,
      anchorY,
      anchorZ,
    );
    return;
  }
  if (table.p29Game) {
    kit.interactable(
      {
        id: `table-${table.id}`,
        label: tablePromptLabel(table),
        p29Game: table.p29Game,
        p29TableId: table.id,
      },
      anchorX,
      anchorY,
      anchorZ,
    );
    return;
  }
  if (table.kind === 'threecard' || table.kind === 'letitride') {
    kit.interactable(
      {
        id: `table-${table.id}`,
        label: tablePromptLabel(table),
        studGame: table.kind,
        studTableId: table.id,
      },
      anchorX,
      anchorY,
      anchorZ,
    );
    return;
  }
  if (table.kind === 'caribbeanstud' || table.kind === 'casinowar') {
    kit.interactable(
      {
        id: `table-${table.id}`,
        label: tablePromptLabel(table),
        cercleGame: table.kind,
        cercleTableId: table.id,
      },
      anchorX,
      anchorY,
      anchorZ,
    );
    return;
  }
  const game = playableKind(table);
  if (game) {
    kit.interactable(
      {
        id: `table-${table.id}`,
        label: tablePromptLabel(table),
        game,
        gameId: table.id,
      },
      anchorX,
      anchorY,
      anchorZ,
    );
  } else {
    kit.interactable(
      {
        id: `table-${table.id}`,
        label: tablePromptLabel(table),
        table: { title: table.name, rules: table.rules, roomName: room.name, kind: table.kind },
      },
      anchorX,
      anchorY,
      anchorZ,
    );
  }
}
