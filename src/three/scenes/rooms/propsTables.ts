import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  createBaccaratMatTexture,
  createCrapsMatTexture,
  createDiceFaceTexture,
  createFeltTexture,
  createRouletteMatTexture,
  createRouletteWheelTexture,
} from '../../materials/roomTextures';
import { instantiateModel, instantiateVariant } from '../../assets/ModelLibrary';
import { tableFelt3D } from '../../../games/social/social';
import { shop39Dice, shop39FeltColor } from '../../../games/phase39/shop39Store';
import type { SceneKit } from './kit';
import { stripPokerCenterMedallion } from './pokerMedallion';
import {
  POKER_NPC_PALETTES,
  addCard,
  addChair,
  addChipStack,
  addSeatedNpc,
  type RouletteSpin,
} from './propsParts';

/** Table de blackjack, de poker ou de baccarat : pied, feutre, bordure, cartes, jetons et chaises. */
export function addFeltsTable(
  kit: SceneKit,
  x: number,
  z: number,
  rotY: number,
  kind: 'blackjack' | 'poker' | 'baccarat',
  tableId?: string,
): void {
  const g = kit.group(x, 0, z, rotY);
  if (tableId) g.userData.tableId = tableId;
  // Table complète fabriquée avec Blender (pied, feutre, bordure, chaises).
  const prestige = !!tableId?.startsWith('prestige-');
  const glbBase = prestige && (kind === 'blackjack' || kind === 'poker') ? `prestige_${kind}_table` : `${kind}_table`;
  // Lot 13 : seul le premier exemplaire (id '-1') garde le GLB détaillé ; les tables
  // secondaires utilisent le repli procédural allégé.
  const primaryTable = !tableId || tableId.includes('prestige') || /-1$/.test(tableId);
  const glbTable = primaryTable ? instantiateVariant(glbBase as 'blackjack_table' | 'poker_table' | 'baccarat_table', tableId ?? `${x},${z}`) : null;
  if (glbTable) g.add(glbTable);
  const isPoker = kind === 'poker';
  const isBaccarat = kind === 'baccarat';
  // Étape 10 : le médaillon central du GLB de poker passait sous/par-dessus la carte
  // centrale du tableau ; on le retire pour que le pot (jetons + étiquette) reste seul.
  if (glbTable && isPoker) stripPokerCenterMedallion(glbTable);
  const radius = isPoker ? 1.5 : isBaccarat ? 1.45 : 1.3;
  const feltColor = roomFelt(kind);
  const feltTex = kit.track(createFeltTexture(feltColor));
  feltTex.repeat.set(2, 2);
  // Phase 47 (lot 11) : feutre mat + fine couche clearcoat qui reflète l'environnement.
  const feltMat = kit.mat({ map: feltTex, roughness: 0.9, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.36, envMapIntensity: 0.55 } as THREE.MeshPhysicalMaterialParameters, true);
  feltMat.userData.p39Felt = true;
  boutiqueFelts.add({ mat: feltMat, kind, color: feltColor });

  if (!glbTable) {
    // Pied et colonne.
    kit.cylinder(0.62, 0.7, 0.1, kit.mats.wood, 0, 0.05, 0, { seg: 22, parent: g });
    kit.cylinder(0.2, 0.26, 0.66, kit.mats.darkMetal, 0, 0.42, 0, { seg: 18, parent: g });
    kit.cylinder(0.5, 0.3, 0.12, kit.mats.gold, 0, 0.78, 0, { seg: 22, parent: g });
    // Plateau de feutre + bordure rembourrée.
    kit.cylinder(radius, radius, 0.1, feltMat, 0, 0.87, 0, { seg: 36, parent: g });
    kit.torus(radius - 0.02, 0.085, kit.mats.wood, 0, 0.9, 0, { parent: g, rotX: Math.PI / 2, seg: 24 });
    kit.torus(radius + 0.035, 0.022, kit.mats.gold, 0, 0.855, 0, { parent: g, rotX: Math.PI / 2, seg: 24 });
  } else if (!prestige) {
    // Tapis de feutre texturé posé sur le modèle Blender (le modèle Prestige a déjà son feutre).
    const top = new THREE.Mesh(kit.geo(new THREE.CircleGeometry(radius - 0.1, 40)), feltMat);
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.923;
    top.receiveShadow = true;
    g.add(top);
  }

  const topY = 0.925;

  if (isBaccarat) {
    const matTex = kit.track(createBaccaratMatTexture());
    const layout = kit.mat({ map: matTex, roughness: 0.92, metalness: 0 });
    const disc = new THREE.Mesh(kit.geo(new THREE.CircleGeometry(radius - 0.16, 32)), layout);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = topY + 0.002;
    g.add(disc);
    // Sabot à cartes et jetons.
    kit.box(0.3, 0.12, 0.18, kit.mats.lacquer, 0.9, topY + 0.06, -0.55, { parent: g });
    addCard(kit, g, 0.55, topY + 0.01, 0.5, 0.3, 'ace');
    addCard(kit, g, -0.55, topY + 0.01, 0.5, -0.25, 'king');
    addChipStack(kit, g, -0.8, topY, -0.4, 4, 6);
    addChipStack(kit, g, 0.78, topY, -0.5, 0, 4);
  } else if (isPoker) {
    // Logo central, cartes communes et jetons. En Salle Prestige, on garde une
    // seule carte et aucun jeton posé (le modèle Blender fournit déjà les détails)
    // pour rester sous 70 draw calls avec les GLB réels.
    const faces: Array<'back' | 'ace' | 'king'> = prestige ? ['ace'] : ['ace', 'king', 'back', 'ace', 'king'];
    faces.forEach((face, i) => addCard(kit, g, -0.36 + i * 0.18, topY + 0.006 + i * 0.001, 0, 0, face));
    if (!prestige) {
      // Lot 11 : piles décoratives placées au bord du feutre, hors des cartes du
      // tableau, des cartes du joueur, des mises et du pot dans les deux vues.
      addChipStack(kit, g, -1.05, topY, -0.72, 2, 5);
      addChipStack(kit, g, 1.05, topY, -0.72, 1, 4);
      addChipStack(kit, g, 1.18, topY, -0.08, 0, 3);
    }
    // Quatre PNJ assis autour de la table (les adversaires du joueur).
    // En Salle Prestige, le croupier privé remplace ces adversaires statiques
    // pour rester dans le budget de 70 draw calls.
    if (!prestige) {
      // Étape 7 : dans la salle de poker uniquement, les adversaires statiques sont
      // regroupés par table (fusionnés par matériau) pour pouvoir les masquer quand
      // la table devient jouable. Ailleurs, ils restent fusionnés dans le décor de la
      // salle pour ne pas dépasser les budgets de maillages existants.
      const npcParent = tableId?.startsWith('pk-') ? new THREE.Group() : g;
      if (npcParent !== g) {
        npcParent.name = 'StaticTableNpcs';
        npcParent.userData.dynamic = true;
        g.add(npcParent);
      }
      const npcChairs = [0, 1, 2, 3];
      npcChairs.forEach((ci, k) => {
        const a = -Math.PI * 0.72 + (ci / 6) * Math.PI * 1.44;
        const cx = Math.cos(a) * (radius + 0.62);
        const cz = Math.sin(a) * (radius + 0.62) + 0.1;
        const pal = POKER_NPC_PALETTES[k % POKER_NPC_PALETTES.length]!;
        addSeatedNpc(kit, npcParent, cx, cz, Math.atan2(-cx, -cz), pal, k);
      });
    }
  } else {
    // Blackjack : arc de mise, cartes du croupier et des joueurs, sabot.
    // En Salle Prestige, deux cartes et le sabot suffisent (budget de draw calls).
    if (!prestige) {
      const arc = new THREE.Mesh(kit.geo(new THREE.RingGeometry(0.72, 0.78, 30, 1, Math.PI * 0.12, Math.PI * 0.76)), kit.glow('#f5d47a', 0.35));
      arc.rotation.x = -Math.PI / 2;
      arc.position.y = topY + 0.003;
      g.add(arc);
    }
    kit.box(0.28, 0.13, 0.2, kit.mats.lacquer, 0.72, topY + 0.065, -0.35, { parent: g });
    addCard(kit, g, 0.76, topY + 0.02, -0.3, 0.2, 'ace');
    addCard(kit, g, -0.78, topY + 0.02, -0.3, -0.2, 'king');
    if (!prestige) {
      addCard(kit, g, 0.42, topY + 0.008, 0.62, 0.35, 'king');
      addCard(kit, g, 0.54, topY + 0.012, 0.64, 0.15, 'ace');
      addCard(kit, g, -0.44, topY + 0.008, 0.62, -0.3, 'ace');
      addChipStack(kit, g, 0.06, topY, 0.5, 0, 4);
      addChipStack(kit, g, -0.18, topY, 0.4, 3, 3);
      addChipStack(kit, g, 0.9, topY, 0.25, 1, 5);
    }
  }

  // Chaises autour de la table (fournies par le modèle Blender s'il est chargé).
  const chairs = isPoker ? 7 : 5;
  if (!glbTable) {
    for (let i = 0; i < chairs; i++) {
      const a = -Math.PI * 0.72 + (i / (chairs - 1)) * Math.PI * 1.44;
      const cx = Math.cos(a) * (radius + 0.62);
      const cz = Math.sin(a) * (radius + 0.62) + 0.1;
      const chair = addChair(kit, g, cx, cz, Math.atan2(-cx, -cz), { tall: isBaccarat });
      chair.scale.setScalar(1);
    }
  }

  kit.obstacleAt(x, z, radius + 0.16, radius + 0.16);
  // Les chaises du côté sud (vers le joueur) sont incluses dans l'obstacle global de la table.
  kit.obstacleAt(x, z + radius + 0.45, radius * 0.75, 0.35);
}

/**
 * Récupère les nœuds animés de la roue (Wheel > Rotor, Ball) et les marque
 * `dynamic` pour que `mergeStaticMeshes` ne les fusionne pas dans le décor :
 * sans ce marquage, le rotor et la bille sont retirés de l'arbre et
 * l'animation de la roulette devient invisible.
 */
export function rouletteWheelRefs(
  glbRoulette: THREE.Object3D,
  fallback: THREE.Group,
): { wheel: THREE.Group; rotor: THREE.Object3D; ball: THREE.Object3D } {
  const wheel = (glbRoulette.getObjectByName('Wheel') ?? fallback) as THREE.Group;
  wheel.userData.dynamic = true;
  const rotor = glbRoulette.getObjectByName('Rotor') ?? wheel;
  const ball = glbRoulette.getObjectByName('Ball') ?? wheel;
  rotor.userData.dynamic = true;
  ball.userData.dynamic = true;
  return { wheel, rotor, ball };
}

/** Table de roulette européenne avec roue et tapis 3D. */
export function addRouletteTable(kit: SceneKit, x: number, z: number, rotY: number, big = false, tableId?: string): RouletteSpin {
  const g = kit.group(x, 0, z, rotY);
  if (tableId) g.userData.tableId = tableId;
  const w = big ? 4.0 : 3.5;
  const d = big ? 2.5 : 2.2;
  // Table et roue fabriquées avec Blender : nœuds animés Wheel > Rotor, Ball.
  const glbBase = tableId?.startsWith('prestige-') ? 'prestige_roulette_table' : 'roulette_table';
  // Lot 13 : GLB réservé à la table n°1 ; les autres roues passent en version procédurale.
  const primaryRoulette = !tableId || tableId.startsWith('prestige-') || /-1$/.test(tableId);
  const glbRoulette = primaryRoulette ? instantiateVariant(glbBase as 'roulette_table', tableId ?? `${x},${z}`) : null;
  if (glbRoulette) {
    g.add(glbRoulette);
    const matTexG = kit.track(createRouletteMatTexture());
    const feltMatG = kit.mat({ map: matTexG, roughness: 0.88, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.36, envMapIntensity: 0.55 } as THREE.MeshPhysicalMaterialParameters, true);
    const feltG = new THREE.Mesh(kit.geo(new THREE.PlaneGeometry(w * 0.92, d * 0.86)), feltMatG);
    feltG.rotation.x = -Math.PI / 2;
    feltG.position.set(-0.12, 0.911, 0);
    feltG.receiveShadow = true;
    g.add(feltG);
    if (!tableId?.startsWith('prestige-')) {
      addChipStack(kit, g, -0.9, 0.912, 0.55, 0, 4);
      addChipStack(kit, g, -0.6, 0.912, -0.6, 1, 3);
      addChipStack(kit, g, -1.25, 0.912, 0.2, 4, 5);
    }
    kit.obstacleAt(x, z, w / 2 + 0.08, d / 2 + 0.08);
    kit.obstacleAt(x, z + d / 2 + 0.38, w * 0.34, 0.32);
    const { wheel, rotor, ball } = rouletteWheelRefs(glbRoulette, g);
    return { rotor, ball, speed: big ? 1.4 : 1.0, tableId, group: g, wheel, radius: 0.56 };
  }
  // Piètement et caisse.
  kit.box(w * 0.86, 0.72, d * 0.66, kit.mats.wood, 0, 0.36, 0, { parent: g });
  kit.box(w * 0.9, 0.08, d * 0.7, kit.mats.gold, 0, 0.74, 0, { parent: g });
  // Tapis incliné vers le joueur : plateau feutre + texture de mise.
  const matTex = kit.track(createRouletteMatTexture());
  const feltMat = kit.mat({ map: matTex, roughness: 0.88, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.36, envMapIntensity: 0.55 } as THREE.MeshPhysicalMaterialParameters, true);
  const top = new THREE.Mesh(kit.geo(new THREE.BoxGeometry(w, 0.1, d)), kit.mats.wood);
  top.position.set(0, 0.84, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);
  const felt = new THREE.Mesh(kit.geo(new THREE.PlaneGeometry(w * 0.92, d * 0.86)), feltMat);
  felt.rotation.x = -Math.PI / 2;
  felt.position.set(-0.12, 0.896, 0);
  felt.receiveShadow = true;
  g.add(felt);
  // Bordure rembourrée dorée.
  for (const sz of [-1, 1]) {
    kit.box(w + 0.06, 0.1, 0.12, kit.mats.leather, 0, 0.93, sz * (d / 2 - 0.02), { parent: g });
  }
  for (const sx of [-1, 1]) {
    kit.box(0.12, 0.1, d, kit.mats.leather, sx * (w / 2 - 0.02), 0.93, 0, { parent: g });
  }
  // Roue : cuvette en bois, rotor numéroté, tourelle dorée et bille.
  const wheel = new THREE.Group();
  wheel.position.set(w / 2 - 0.72, 0.92, 0);
  g.add(wheel);
  const R = big ? 0.68 : 0.56;
  kit.cylinder(R * 1.06, R * 0.9, 0.16, kit.mats.wood, 0, 0.08, 0, { seg: 32, parent: wheel });
  kit.torus(R * 1.04, 0.045, kit.mats.gold, 0, 0.17, 0, { parent: wheel, rotX: Math.PI / 2, seg: 36 });
  const rotorTex = kit.track(createRouletteWheelTexture());
  const rotorMat = kit.mat({ map: rotorTex, roughness: 0.4, metalness: 0.15 });
  const rotor = new THREE.Group();
  rotor.userData.dynamic = true;
  rotor.position.y = 0.19;
  wheel.add(rotor);
  const rotorDisc = new THREE.Mesh(kit.geo(new THREE.CircleGeometry(R * 0.94, 36)), rotorMat);
  rotorDisc.rotation.x = -Math.PI / 2;
  rotor.add(rotorDisc);
  // Tourelle fixe au centre de la roue.
  kit.cylinder(0.08, 0.12, 0.24, kit.mats.gold, 0, 0.33, 0, { seg: 18, parent: wheel });
  kit.sphere(0.09, kit.mats.goldBright, 0, 0.48, 0, { seg: 16, parent: wheel });
  // Bille en orbite.
  const ball = new THREE.Mesh(kit.geo(new THREE.SphereGeometry(0.035, 12, 10)), kit.glow('#fff8e8', 0.4));
  ball.userData.dynamic = true;
  ball.position.set(R * 0.72, 0.22, 0);
  wheel.add(ball);
  // Jetons posés sur le tapis.
  addChipStack(kit, g, -0.9, 0.896, 0.55, 0, 4);
  addChipStack(kit, g, -0.6, 0.896, -0.6, 1, 3);
  addChipStack(kit, g, -1.25, 0.896, 0.2, 4, 5);
  // Deux chaises côté joueur.
  addChair(kit, g, -0.5, d / 2 + 0.35, Math.PI);
  addChair(kit, g, 0.7, d / 2 + 0.35, Math.PI);
  kit.obstacleAt(x, z, w / 2 + 0.08, d / 2 + 0.08);
  kit.obstacleAt(x, z + (rotY === 0 ? 1 : 1) * (d / 2 + 0.38), w * 0.34, 0.32);
  return { rotor, ball, speed: big ? 1.4 : 1.0, tableId, group: g, wheel, radius: R };
}

/** Table de craps : longue table en feutre, dés géants et rail en bois. */
export function addCrapsTable(kit: SceneKit, x: number, z: number, rotY: number, tableId?: string): void {
  const g = kit.group(x, 0, z, rotY);
  if (tableId) g.userData.tableId = tableId;
  const w = 4.4;
  const d = 2.0;
  // Lot 13 : GLB réservé à la table n°1 ; la seconde table passe en version procédurale.
  const primaryCraps = !tableId || /-1$/.test(tableId);
  const glbCraps = primaryCraps ? instantiateModel('craps_table') : null;
  if (glbCraps) {
    g.add(glbCraps);
    const matTexC = kit.track(createCrapsMatTexture());
    const feltMatC = kit.mat({ map: matTexC, roughness: 0.89, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.36, envMapIntensity: 0.55 } as THREE.MeshPhysicalMaterialParameters, true);
    const feltC = new THREE.Mesh(kit.geo(new THREE.PlaneGeometry(w * 0.9, d * 0.78)), feltMatC);
    feltC.rotation.x = -Math.PI / 2;
    feltC.position.set(0, 0.917, 0);
    feltC.receiveShadow = true;
    g.add(feltC);
    // Dés à points : animés par TableGames3D (masqués quand la table est jouée).
    const diceLook = shop39Dice() ?? undefined;
    const faces = [3, 4, 1, 6, 2, 5].map((pips) => kit.mat({ map: kit.track(createDiceFaceTexture(pips, diceLook)), roughness: 0.35, metalness: 0, envMapIntensity: 0.9 }));
    const dieGeo = kit.geo(new RoundedBoxGeometry(0.3, 0.3, 0.3, 3, 0.04));
    const mkStaticDie = (px: number, py: number, pz: number, rot: [number, number, number]) => {
      const d = new THREE.Mesh(dieGeo, faces);
      d.name = 'static-die';
      d.position.set(px, py, pz);
      d.rotation.set(rot[0], rot[1], rot[2]);
      d.castShadow = true;
      g.add(d);
    };
    mkStaticDie(0.55, 1.06, 0.18, [0.3, 0.6, 0.15]);
    mkStaticDie(0.95, 1.06, -0.2, [-0.2, 1.1, 0.35]);
    addChipStack(kit, g, -1.5, 0.92, 0.45, 0, 5);
    addChipStack(kit, g, -1.15, 0.92, -0.5, 1, 3);
    addChipStack(kit, g, 1.55, 0.92, 0.4, 2, 4);
    kit.obstacleAt(x, z, w / 2 + 0.1, d / 2 + 0.1);
    kit.obstacleAt(x, z + d / 2 + 0.38, w * 0.42, 0.32);
    return;
  }
  kit.box(w * 0.82, 0.72, d * 0.6, kit.mats.wood, 0, 0.36, 0, { parent: g });
  kit.box(w * 0.9, 0.08, d * 0.72, kit.mats.gold, 0, 0.74, 0, { parent: g });
  const top = new THREE.Mesh(kit.geo(new THREE.BoxGeometry(w, 0.14, d)), kit.mats.wood);
  top.position.set(0, 0.83, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);
  const matTex = kit.track(createCrapsMatTexture());
  const feltMat = kit.mat({ map: matTex, roughness: 0.89, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.36, envMapIntensity: 0.55 } as THREE.MeshPhysicalMaterialParameters, true);
  const felt = new THREE.Mesh(kit.geo(new THREE.PlaneGeometry(w * 0.9, d * 0.78)), feltMat);
  felt.rotation.x = -Math.PI / 2;
  felt.position.set(0, 0.904, 0);
  felt.receiveShadow = true;
  g.add(felt);
  // Rail rembourré en bois.
  for (const sz of [-1, 1]) {
    kit.box(w + 0.1, 0.16, 0.18, kit.mats.wood, 0, 0.96, sz * (d / 2 - 0.02), { parent: g });
    kit.box(w + 0.1, 0.03, 0.05, kit.mats.gold, 0, 1.045, sz * (d / 2 - 0.02), { parent: g, cast: false });
  }
  for (const sx of [-1, 1]) {
    kit.box(0.18, 0.16, d, kit.mats.wood, sx * (w / 2 - 0.02), 0.96, 0, { parent: g });
    kit.box(0.05, 0.03, d, kit.mats.darkMetal, sx * (w / 2 - 0.02), 1.045, 0, { parent: g, cast: false });
  }
  // Deux gros dés ivoire à points.
  const diceLook = shop39Dice() ?? undefined;
  const diceFaces = [3, 4, 1, 6, 2, 5].map((pips) => {
    const tex = kit.track(createDiceFaceTexture(pips, diceLook));
    return kit.mat({ map: tex, roughness: 0.35, metalness: 0, envMapIntensity: 0.9 });
  });
  const dieGeo = kit.geo(new RoundedBoxGeometry(0.3, 0.3, 0.3, 3, 0.04));
  const die1 = new THREE.Mesh(dieGeo, diceFaces);
  die1.name = 'static-die';
  die1.userData.dynamic = true;
  die1.position.set(0.55, 1.06, 0.18);
  die1.rotation.set(0.3, 0.6, 0.15);
  die1.castShadow = true;
  g.add(die1);
  const die2 = new THREE.Mesh(dieGeo, diceFaces);
  die2.name = 'static-die';
  die2.userData.dynamic = true;
  die2.position.set(0.95, 1.06, -0.2);
  die2.rotation.set(-0.2, 1.1, 0.35);
  die2.castShadow = true;
  g.add(die2);
  // Bâton du croupier et jetons.
  kit.cylinder(0.025, 0.025, 0.9, kit.mats.gold, -0.7, 0.97, 0.45, { seg: 8, parent: g });
  addChipStack(kit, g, -1.5, 0.906, 0.45, 0, 5);
  addChipStack(kit, g, -1.15, 0.906, -0.5, 1, 3);
  addChipStack(kit, g, 1.55, 0.906, 0.4, 2, 4);
  // Chaises côté joueur.
  addChair(kit, g, -0.9, d / 2 + 0.35, Math.PI);
  addChair(kit, g, 0.2, d / 2 + 0.35, Math.PI);
  addChair(kit, g, 1.3, d / 2 + 0.35, Math.PI);
  kit.obstacleAt(x, z, w / 2 + 0.1, d / 2 + 0.1);
  kit.obstacleAt(x, z + d / 2 + 0.38, w * 0.42, 0.32);
}

/** Fontaine octogonale avec jet d'eau animé. */
export function addFountain(kit: SceneKit, x: number, z: number): { water: THREE.Object3D; jet: THREE.Object3D } {
  const g = kit.group(x, 0, z);
  const glbFountain = instantiateModel('fountain');
  if (glbFountain) {
    g.add(glbFountain);
    const water = glbFountain.getObjectByName('Water') ?? g;
    const jet = glbFountain.getObjectByName('Jet') ?? g;
    kit.obstacleAt(x, z, 2.45, 2.45);
    return { water, jet };
  }
  kit.cylinder(2.25, 2.4, 0.62, kit.mats.whiteMarble, 0, 0.31, 0, { seg: 8, parent: g });
  kit.torus(2.3, 0.09, kit.mats.gold, 0, 0.62, 0, { parent: g, rotX: Math.PI / 2, seg: 8 });
  const waterMat = kit.track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1d6fa8,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.78,
      emissive: 0x1b4f7a,
      emissiveIntensity: 0.35,
      clearcoat: 1,
    }),
  );
  const water = kit.cylinder(2.05, 2.05, 0.04, waterMat, 0, 0.58, 0, { seg: 8, parent: g, cast: false });
  // Vasque centrale à deux étages.
  kit.cylinder(0.28, 0.42, 0.9, kit.mats.whiteMarble, 0, 1.05, 0, { seg: 16, parent: g });
  kit.cylinder(0.95, 0.5, 0.22, kit.mats.whiteMarble, 0, 1.55, 0, { seg: 20, parent: g });
  kit.cylinder(0.85, 0.85, 0.03, waterMat, 0, 1.67, 0, { seg: 20, parent: g, cast: false });
  kit.cylinder(0.16, 0.22, 0.5, kit.mats.gold, 0, 1.95, 0, { seg: 14, parent: g });
  kit.cylinder(0.5, 0.28, 0.14, kit.mats.whiteMarble, 0, 2.26, 0, { seg: 18, parent: g });
  kit.sphere(0.16, kit.mats.goldBright, 0, 2.46, 0, { seg: 16, parent: g });
  // Jet d'eau émissif.
  const jetMat = kit.track(
    new THREE.MeshStandardMaterial({
      color: 0xcdeeff,
      emissive: 0x7fd0ff,
      emissiveIntensity: 1.1,
      transparent: true,
      opacity: 0.55,
      roughness: 0.2,
    }),
  );
  const jet = kit.cylinder(0.02, 0.16, 1.15, jetMat, 0, 3.0, 0, { seg: 12, parent: g, cast: false });
  water.userData.dynamic = true;
  jet.userData.dynamic = true;
  kit.obstacleAt(x, z, 2.45, 2.45);
  return { water, jet };
}


/** Phase 39 — feutres de table déjà construits : re-texturés à chaud quand le tapis équipé change. */
const boutiqueFelts = new Set<{ mat: THREE.MeshStandardMaterial; kind: string; color: string }>();

export function refreshBoutiqueFelt(): void {
  for (const entry of boutiqueFelts) {
    const color = roomFelt(entry.kind);
    if (color === entry.color) continue;
    const tex = createFeltTexture(color);
    tex.repeat.set(2, 2);
    const old = entry.mat.map;
    entry.mat.map = tex;
    entry.mat.needsUpdate = true;
    if (old) old.dispose();
    entry.color = color;
  }
}

/** Phase bonus 10 : la feutrine 3D des tables lit le tapis cosmétique équipé (profil local). */
function roomFelt(kind: string): string {
  // Phase 39 — tapis de table acheté à la boutique (prioritaire sur le tapis de profil).
  const boutiqueFelt = shop39FeltColor();
  if (boutiqueFelt) return boutiqueFelt;
  try {
    const raw = (globalThis as { localStorage?: { getItem(k: string): string | null } }).localStorage?.getItem('royale-casino:v2:profile');
    const parsed = raw ? (JSON.parse(raw) as { equipped?: { table?: string } }) : null;
    const equipped = parsed?.equipped?.table;
    const id = equipped === 'classic' ? 'table-classic' : equipped ? `table-${equipped}` : '';
    if (id) {
      const base = kind === 'blackjack' ? '#0b5c38' : kind === 'poker' ? '#123f7a' : '#6d1020';
      const mod = tableFelt3D(id);
      return mod === '#0f5a38' ? base : mod;
    }
  } catch { /* profil illisible : feutrine par défaut */ }
  return kind === 'blackjack' ? '#0b5c38' : kind === 'poker' ? '#123f7a' : '#6d1020';
}
