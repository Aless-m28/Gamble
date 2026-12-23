import * as THREE from 'three';
import { BUILDING, HUB, PARVIS, ROOM_LIST, type RoomDef } from '../../../data/rooms';
import { doorOutwardNormal, placedBounds, placementFor, transformDoor } from '../../../data/roomPlacement';
import { ENTRANCE, ROOM_NUMBER, wingOfRoom } from '../../../data/casinoPlan';
import type { SceneKit } from './kit';

/**
 * Habillage « vrai bâtiment » du Royale Casino : façade extérieure et parvis,
 * rotonde d'accueil, portails d'ailes, portes numérotées avec imposte lumineuse
 * et battants ouverts, flèches au sol, panneaux directionnels, ascenseurs et
 * escalier de mezzanine dans le hall.
 * Tout est fusionné par matériau par `mergeStaticMeshes` (coque) : quelques
 * draw calls seulement, aucune lumière supplémentaire.
 */

const T = BUILDING.wallThickness;
const H = BUILDING.roomHeight;
const CH = BUILDING.corridorHeight;
const DOOR_H = BUILDING.doorHeight;

function makeAtlas(
  kit: SceneKit,
  cols: number,
  rows: number,
  tileW: number,
  tileH: number,
  draw: (ctx: CanvasRenderingContext2D, col: number, row: number, w: number, h: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = cols * tileW;
  canvas.height = rows * tileH;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        ctx.save();
        ctx.translate(col * tileW, row * tileH);
        draw(ctx, col, row, tileW, tileH);
        ctx.restore();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return kit.track(tex);
}

function tilePlane(
  kit: SceneKit,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
  col: number,
  row: number,
  cols: number,
  rows: number,
  mat: THREE.Material,
  parent?: THREE.Object3D,
): THREE.Mesh {
  const geo = kit.geo(new THREE.PlaneGeometry(w, h));
  const uv = geo.getAttribute('uv');
  const inset = 0.006;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(
      i,
      (col + inset + u * (1 - inset * 2)) / cols,
      (row + inset + v * (1 - inset * 2)) / rows,
    );
  }
  uv.needsUpdate = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.receiveShadow = true;
  (parent ?? kit.root).add(mesh);
  return mesh;
}

export function buildBuildingUpgrades(kit: SceneKit): void {
  const mats = kit.mats;
  const gold = mats.gold;
  const glow = kit.mat(
    { color: 0xfff0c8, emissive: 0xffe3a0, emissiveIntensity: 0.78, roughness: 0.4, metalness: 0 },
    false,
  );
  const facadeMat = kit.mat({ color: 0x1b1a24, roughness: 0.78, metalness: 0.08 });
  const stoneMat = kit.mat({ color: 0x4b4652, roughness: 0.88, metalness: 0.02 });
  const carpetMat = kit.mat({ color: 0x6e1526, roughness: 0.94, metalness: 0 });
  const woodMat = kit.mat({ color: 0x3a1d12, roughness: 0.56, metalness: 0.05 });
  const leafGlassMat = kit.mat({ color: 0x3a2418, emissive: 0xffb45a, emissiveIntensity: 0.34, roughness: 0.3, metalness: 0.15 });

  // ================================================================ FAÇADE & PARVIS
  const exteriorBefore = new Set(kit.root.children);
  const ex = ENTRANCE.x;
  const halfDoor = ENTRANCE.width / 2;
  const faceZ = BUILDING.maxZ;

  // Parvis : dallage clair, tapis rouge, bordures dorées.
  const parvisW = PARVIS.maxX - PARVIS.minX;
  const parvisCx = (PARVIS.minX + PARVIS.maxX) / 2;
  kit.box(parvisW + 4, 0.06, 14.4, stoneMat, parvisCx, 0.015, 29.0, { cast: false });
  for (let z = 23.2; z < 35.8; z += 1.25) {
    kit.box(parvisW + 4, 0.012, 0.05, facadeMat, parvisCx, 0.05, z, { cast: false });
  }
  kit.box(2.7, 0.022, 11.6, carpetMat, ex, 0.062, 28.3, { cast: false });
  for (const sx of [-1, 1]) {
    kit.box(0.06, 0.026, 11.6, gold, ex + sx * 1.38, 0.066, 28.3, { cast: false });
  }

  // Marches et balustrade au bout du parvis (côté ville).
  for (let s = 0; s < 3; s++) {
    kit.box(parvisW + 4 - s * 0.8, 0.1, 0.42, stoneMat, parvisCx, 0.045 - s * 0.032, 36.0 + s * 0.4, { cast: false });
  }
  for (const sx of [-1, 1]) {
    kit.box(0.28, 0.78, 0.28, facadeMat, parvisCx + sx * (parvisW / 2 + 1.3), 0.4, 35.6);
    kit.sphere(0.2, mats.warmGlow, parvisCx + sx * (parvisW / 2 + 1.3), 0.96, 35.6, { seg: 12, cast: false });
  }
  // Balustrades latérales du parvis (décor + collisions).
  for (const sx of [PARVIS.minX - 1.0, PARVIS.maxX + 1.0]) {
    for (let z = 22.6; z <= 35.2; z += 2.1) {
      kit.box(0.24, 1.0, 0.24, facadeMat, sx, 0.5, z);
      kit.sphere(0.15, mats.warmGlow, sx, 1.14, z, { seg: 10, cast: false });
    }
    kit.box(0.16, 0.1, 12.8, gold, sx, 1.02, 28.9, { cast: false });
    kit.obstacle(sx - 0.32, sx + 0.32, 22, 36.4);
  }

  // Façade au sud du hall : pilastres, grands vitrages chauds et enseigne « ROYAL CASINO ».
  for (const px of [ex - 10.4, ex - 6.4, ex + 6.4, ex + 10.4]) {
    kit.box(0.62, H, 0.55, facadeMat, px, H / 2, faceZ + 0.34);
    kit.box(0.74, 0.2, 0.66, gold, px, 0.12, faceZ + 0.34, { cast: false });
    kit.box(0.74, 0.14, 0.66, gold, px, 4.3, faceZ + 0.34, { cast: false });
  }
  // Grandes baies vitrées éclairées de la façade (halo chaud depuis l'extérieur).
  for (const sx of [-8.4, 8.4]) {
    for (const wy of [2.0, 3.4]) {
      kit.box(3.0, 1.1, 0.08, kit.mat({ color: 0xffe0a8, emissive: 0xffcf7a, emissiveIntensity: 0.55, roughness: 0.35 }), ex + sx, wy, faceZ + 0.22, { cast: false });
      kit.box(3.2, 0.09, 0.12, gold, ex + sx, wy + 0.62, faceZ + 0.24, { cast: false });
      kit.box(3.2, 0.09, 0.12, gold, ex + sx, wy - 0.62, faceZ + 0.24, { cast: false });
      kit.box(0.07, 1.24, 0.12, gold, ex + sx, wy, faceZ + 0.24, { cast: false });
    }
  }
  // Enseigne principale au-dessus du portail, lisible depuis le parvis.
  const signTex = makeAtlas(kit, 1, 1, 1024, 256, (ctx) => {
    ctx.fillStyle = '#0a0810';
    ctx.fillRect(0, 0, 1024, 256);
    ctx.strokeStyle = '#d4a53a';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, 1000, 232);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe9a8';
    ctx.font = "700 118px Georgia, 'Times New Roman', serif";
    ctx.fillText('ROYAL CASINO', 512, 104);
    ctx.fillStyle = '#f2d98a';
    ctx.font = "700 36px Georgia, 'Times New Roman', serif";
    ctx.fillText('ACCUEIL · TABLES · MACHINES · SPECTACLES', 512, 196);
  });
  const signMat = kit.track(
    new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.9,
      roughness: 0.4,
      metalness: 0.15,
    }),
  );
  const signGeo = kit.geo(new THREE.PlaneGeometry(11.4, 2.85));
  const signMesh = new THREE.Mesh(signGeo, signMat);
  signMesh.position.set(ex, 6.15, faceZ + 0.5);
  kit.add(signMesh);
  // Cadre doré de l'enseigne.
  kit.box(11.8, 0.12, 0.16, gold, ex, 7.58, faceZ + 0.5, { cast: false });
  kit.box(11.8, 0.12, 0.16, gold, ex, 4.72, faceZ + 0.5, { cast: false });
  kit.box(0.12, 2.98, 0.16, gold, ex - 5.9, 6.15, faceZ + 0.5, { cast: false });
  kit.box(0.12, 2.98, 0.16, gold, ex + 5.9, 6.15, faceZ + 0.5, { cast: false });

  // Auvent (marquise) au-dessus du portail + poteaux dorés.
  kit.box(8.6, 0.24, 3.4, facadeMat, ex, 4.35, faceZ + 1.7);
  kit.box(8.8, 0.1, 3.55, gold, ex, 4.5, faceZ + 1.7, { cast: false });
  kit.box(8.4, 0.06, 3.2, glow, ex, 4.2, faceZ + 1.7, { cast: false });
  for (const sx of [-1, 1]) {
    kit.cylinder(0.16, 0.2, 4.3, gold, ex + sx * 3.7, 2.15, faceZ + 3.15, { seg: 12 });
    kit.cylinder(0.28, 0.32, 0.16, facadeMat, ex + sx * 3.7, 0.08, faceZ + 3.15, { seg: 14 });
    kit.obstacle(ex + sx * 3.7 - 0.3, ex + sx * 3.7 + 0.3, faceZ + 2.85, faceZ + 3.45);
  }

  // Portail : montants dorés, imposte lumineuse, battants de verre ouverts vers le hall.
  for (const sx of [-1, 1]) {
    const jambX = ex + sx * (halfDoor + 0.16);
    kit.box(0.34, DOOR_H + 0.25, 0.62, gold, jambX, (DOOR_H + 0.25) / 2, faceZ);
    kit.obstacle(jambX - 0.22, jambX + 0.22, faceZ - 0.35, faceZ + 0.35);
    // Battant ouvert (vitrine dorée) côté hall.
    const hinge = new THREE.Group();
    hinge.position.set(ex + sx * (halfDoor - 0.06), 0, faceZ - 0.34);
    hinge.rotation.y = sx * 1.12;
    kit.add(hinge);
    const leaf = kit.box(0.1, DOOR_H - 0.3, halfDoor - 0.18, woodMat, 0, 0, sx * (halfDoor - 0.18) / 2, { parent: hinge });
    leaf.castShadow = false;
    const glassLeaf = kit.box(0.12, DOOR_H - 0.9, halfDoor - 0.5, leafGlassMat, 0, 0, sx * (halfDoor - 0.18) / 2, { parent: hinge, cast: false });
    glassLeaf.castShadow = false;
  }
  kit.box(ENTRANCE.width + 0.7, 0.2, 0.66, gold, ex, DOOR_H + 0.16, faceZ, { cast: false });
  tilePlane(kit, ENTRANCE.width - 0.5, 0.36, ex, DOOR_H - 0.2, faceZ + 0.04, 0, 0, 0, 2, 1, glow);

  // Motifs de bienvenue au sol du hall devant le portail.
  kit.box(3.4, 0.024, 2.2, carpetMat, ex, 0.04, faceZ - 1.8, { cast: false });
  for (const sx of [-1, 1]) kit.box(0.07, 0.03, 2.2, gold, ex + sx * 1.74, 0.045, faceZ - 1.8, { cast: false });

  // Regroupe toute la façade et le parvis dans un groupe dédié : HallScene ne
  // l'affiche que dehors (budget de rendu du couloir et des salles préservé).
  const exteriorGroup = new THREE.Group();
  exteriorGroup.name = 'CasinoExterior';
  exteriorGroup.userData.dynamic = true;
  kit.root.add(exteriorGroup);
  for (const child of [...kit.root.children]) {
    if (!exteriorBefore.has(child) && child !== exteriorGroup) exteriorGroup.add(child);
  }

  // ================================================================ ATLAS DES PLAQUES DE PORTES
  const plaqueCols = 6;
  const plaqueRows = 5;
  const plaqueOrder = ROOM_LIST;
  const plaqueTex = makeAtlas(kit, plaqueCols, plaqueRows, 256, 256, (ctx, col, row) => {
    const idx = row * plaqueCols + col;
    const room = plaqueOrder[idx];
    ctx.fillStyle = '#0b0710';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#d4a53a';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 240, 240);
    ctx.strokeStyle = 'rgba(212,165,58,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, 216, 216);
    if (!room) {
      ctx.fillStyle = '#e6c15c';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 46px Georgia, serif';
      ctx.fillText('ROYAL', 128, 118);
      ctx.font = '700 34px Georgia, serif';
      ctx.fillText('CASINO', 128, 166);
      return;
    }
    const wing = wingOfRoom(room.id);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = wing.accent;
    ctx.font = '700 54px Georgia, serif';
    ctx.fillText(ROOM_NUMBER[room.id] === 'HALL' ? 'HALL' : `N° ${ROOM_NUMBER[room.id]}`, 128, 62);
    ctx.fillStyle = '#ffe9b0';
    ctx.font = '700 34px Georgia, serif';
    const words = room.shortName.toUpperCase().split(' ');
    if (words.length > 2) {
      ctx.fillText(words.slice(0, 2).join(' '), 128, 120);
      ctx.fillText(words.slice(2).join(' '), 128, 158);
    } else {
      ctx.fillText(words.join(' '), 128, 132);
      ctx.font = '700 24px Georgia, serif';
      ctx.fillStyle = 'rgba(244,238,226,0.75)';
      ctx.fillText(wing.shortName.toUpperCase(), 128, 172);
    }
    ctx.fillStyle = wing.accent;
    ctx.font = '700 44px Georgia, serif';
    ctx.fillText(`${wing.arrow} ${wing.shortName.toUpperCase()}`, 128, 214);
  });
  const plaqueMat = kit.track(
    new THREE.MeshStandardMaterial({
      map: plaqueTex,
      emissiveMap: plaqueTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.8,
      roughness: 0.45,
      metalness: 0.1,
    }),
  );

  // ================================================================ PORTES : BATTANTS, IMPOSTES, HALOS, PLAQUES
  const haloMat = kit.track(
    new THREE.MeshBasicMaterial({ color: 0xffdf9e, transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  ROOM_LIST.forEach((room: RoomDef, idx) => {
    if (room.id === 'hall') return;
    const placement = placementFor(room.id);
    const door = transformDoor(room, placement);
    const n = doorOutwardNormal(room.door.side, placement.rotation);
    const half = door.width / 2;
    const yaw = Math.atan2(n[0], n[1]);
    const b = placedBounds(room);
    const horizontalWall = Math.abs(n[1]) >= Math.abs(n[0]);
    const span = horizontalWall ? b.maxX - b.minX : b.maxZ - b.minZ;
    const g = new THREE.Group();
    g.name = `Door_${room.id}`;
    g.position.set(door.x, 0, door.z);
    g.rotation.y = yaw;
    kit.add(g);

    // Battants de bois entrouverts vers l'intérieur de la salle (côté -Z local).
    for (const s of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(s * (half - 0.07), 0, -0.28);
      hinge.rotation.y = s * 1.2;
      g.add(hinge);
      const leafLen = half - 0.14;
      const leaf = kit.box(leafLen, DOOR_H - 0.22, 0.09, woodMat, -s * leafLen / 2, (DOOR_H - 0.22) / 2, 0, { parent: hinge });
      leaf.castShadow = false;
      const pane = kit.box(leafLen - 0.46, DOOR_H - 1.9, 0.11, leafGlassMat, -s * leafLen / 2, 1.92, 0, { parent: hinge, cast: false });
      pane.castShadow = false;
      kit.sphere(0.055, gold, -s * (leafLen - 0.16), 1.2, -0.08, { parent: hinge, seg: 8, cast: false });
      kit.box(0.04, DOOR_H - 0.3, 0.12, gold, -s * (leafLen - 0.02), (DOOR_H - 0.3) / 2, 0, { parent: hinge, cast: false });
    }

    // Imposte lumineuse + traverse dorée, côté couloir (+Z local).
    const transomW = door.width - 0.62;
    const transom = tilePlane(kit, transomW, 0.36, 0, DOOR_H - 0.28, T / 2 + 0.05, 0, 0, 0, 2, 1, glow, g);
    transom.renderOrder = 1;
    kit.box(door.width + 0.1, 0.07, 0.2, gold, 0, DOOR_H - 0.52, T / 2, { cast: false, parent: g });
    kit.box(0.06, 0.42, 0.14, gold, -transomW / 2 - 0.02, DOOR_H - 0.28, T / 2, { cast: false, parent: g });
    kit.box(0.06, 0.42, 0.14, gold, transomW / 2 + 0.02, DOOR_H - 0.28, T / 2, { cast: false, parent: g });

    // Halo de lumière tombant sur le sol du couloir devant la porte.
    const halo = tilePlane(kit, door.width - 0.4, 0.85, 0, 0.034, T / 2 + 0.62, 0, 0, 0, 1, 1, haloMat, g);
    halo.rotation.set(-Math.PI / 2, 0, 0);
    halo.renderOrder = 2;

    // Plaque numérotée lisible : numéro, nom de la salle, flèche de l'aile.
    const roomExtent = horizontalWall ? b.maxX - b.minX : b.maxZ - b.minZ;
    const plaqueSide = span / 2 > half + 1.7 ? 1 : -1;
    const plaqueX = plaqueSide * (half + 0.95);
    tilePlane(kit, 1.08, 1.08, plaqueX, 2.15, T / 2 + 0.045, 0, idx % plaqueCols, Math.floor(idx / plaqueCols), plaqueCols, plaqueRows, plaqueMat, g);
    kit.box(0.9, 0.05, 0.05, gold, plaqueX, 1.53, T / 2 + 0.07, { cast: false, parent: g });
    void roomExtent;
  });

  // ================================================================ ROTONDE D'ACCUEIL & PORTAILS D'AILES
  {
    const hubX = (HUB.minX + HUB.maxX) / 2;
    const hubZ = (HUB.minZ + HUB.maxZ) / 2;
    // Boussole dorée au centre de la rotonde d'accueil.
    const inner = new THREE.Mesh(kit.geo(new THREE.RingGeometry(1.15, 1.24, 40)), gold);
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(hubX, 0.046, hubZ);
    kit.add(inner);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const long = i % 2 === 0 ? 1.85 : 1.2;
      const star = kit.box(0.11, 0.02, long, gold, hubX + Math.sin(a) * long * 0.42, 0.046, hubZ + Math.cos(a) * long * 0.42, { cast: false });
      star.rotation.y = a;
    }
    // Colonnes de la rotonde (aux quatre angles, hors des passages).
    for (const [cx, cz] of [[HUB.minX + 1.5, HUB.minZ + 2.0], [HUB.maxX - 1.5, HUB.minZ + 2.0], [HUB.minX + 1.5, HUB.maxZ - 1.2], [HUB.maxX - 1.5, HUB.maxZ - 1.2]] as const) {
      kit.box(0.56, 0.34, 0.56, mats.blackMarble, cx, 0.17, cz);
      kit.cylinder(0.25, 0.29, CH - 0.6, mats.blackMarble, cx, 0.34 + (CH - 0.6) / 2, cz, { seg: 14 });
      kit.box(0.62, 0.16, 0.62, gold, cx, 0.42, cz, { cast: false });
      kit.box(0.66, 0.2, 0.66, gold, cx, CH - 0.34, cz, { cast: false });
      kit.obstacle(cx - 0.34, cx + 0.34, cz - 0.34, cz + 0.34);
    }
    // Portails d'ailes : montants et linteau à chaque entrée de couloir.
    const portals: Array<{ x: number; z: number; horizontal: boolean }> = [
      { x: HUB.minX, z: hubZ, horizontal: false },
      { x: HUB.maxX, z: hubZ, horizontal: false },
      { x: 0, z: HUB.minZ, horizontal: true },
      { x: 0, z: -88, horizontal: true },
    ];
    for (const p of portals) {
      for (const s of [-1, 1]) {
        const px = p.horizontal ? p.x + s * 3.12 : p.x;
        const pz = p.horizontal ? p.z : p.z + s * 3.12;
        kit.box(0.42, CH - 0.9, 0.42, mats.blackMarble, px, (CH - 0.9) / 2, pz);
        kit.box(0.54, 0.2, 0.54, gold, px, 0.1, pz, { cast: false });
        kit.box(0.56, 0.18, 0.54, gold, px, 3.2, pz, { cast: false });
        kit.box(0.36, 0.24, 0.36, mats.warmGlow, px, 3.44, pz, { cast: false });
        kit.obstacle(px - 0.26, px + 0.26, pz - 0.26, pz + 0.26);
      }
      if (p.horizontal) {
        kit.box(6.8, 0.46, 0.5, facadeMat, p.x, CH - 0.52, p.z, { cast: false });
        kit.box(7.0, 0.12, 0.6, gold, p.x, CH - 0.8, p.z, { cast: false });
      } else {
        kit.box(0.5, 0.46, 6.8, facadeMat, p.x, CH - 0.52, p.z, { cast: false });
        kit.box(0.6, 0.12, 7.0, gold, p.x, CH - 0.8, p.z, { cast: false });
      }
    }
  }

  // ================================================================ HALL : ASCENSEURS & ESCALIER DE MEZZANINE
  const hall = ROOM_LIST.find((r) => r.id === 'hall')!;
  const hallMinX = hall.bounds.minX;
  // Deux cabines d'ascenseur sur le mur ouest du hall.
  for (const ez of [8.0, 10.2]) {
    kit.box(0.14, 2.45, 1.65, facadeMat, hallMinX + 0.32, 1.225, ez);
    for (const sz of [-1, 1]) {
      kit.box(0.22, 2.55, 0.16, gold, hallMinX + 0.4, 1.275, ez + sz * 0.86, { cast: false });
      kit.box(0.1, 2.2, 0.62, mats.blackMarble, hallMinX + 0.42, 1.1, ez + sz * 0.35, { cast: false });
    }
    kit.box(0.22, 0.16, 1.88, gold, hallMinX + 0.4, 2.63, ez, { cast: false });
    // Portes dorées coulissantes (fente centrale) et indicateur lumineux.
    kit.box(0.08, 2.16, 0.07, gold, hallMinX + 0.4, 1.12, ez, { cast: false });
    kit.box(0.2, 0.24, 0.5, glow, hallMinX + 0.4, 2.92, ez, { cast: false });
    kit.box(0.24, 0.06, 0.34, gold, hallMinX + 0.42, 2.05, ez + 1.1, { cast: false });
  }
  // Enseigne ASCENSEURS au-dessus des cabines.
  {
    const liftTex = makeAtlas(kit, 1, 1, 512, 128, (ctx) => {
      ctx.fillStyle = '#0b0710';
      ctx.fillRect(0, 0, 512, 128);
      ctx.strokeStyle = '#d4a53a';
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, 500, 116);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffe9b0';
      ctx.font = '700 44px Georgia, serif';
      ctx.fillText('ASCENSEURS · NIVEAUX 1-2', 256, 64);
    });
    const liftMat = kit.track(new THREE.MeshStandardMaterial({ map: liftTex, emissiveMap: liftTex, emissive: 0xffffff, emissiveIntensity: 0.8, roughness: 0.45 }));
    tilePlane(kit, 3.2, 0.55, hallMinX + 0.42, 3.35, 9.1, Math.PI / 2, 0, 0, 1, 1, liftMat);
  }

  // Escalier praticable en apparence vers une mezzanine (côté est du hall, près du mur nord).
  const stairX0 = 10.6;
  const stairZ = 5.5;
  const steps = 11;
  for (let i = 0; i < steps; i++) {
    kit.box(0.24, 0.18 + i * 0.16, 2.16, stoneMat, stairX0 + i * 0.24, (0.18 + i * 0.16) / 2, stairZ);
    kit.box(0.26, 0.03, 2.2, gold, stairX0 + i * 0.24, 0.18 + i * 0.16, stairZ, { cast: false });
  }
  const landingX = stairX0 + steps * 0.24 + 0.75;
  kit.box(1.6, 0.16, 2.16, mats.blackMarble, landingX, 1.9, stairZ);
  kit.box(1.6, 0.04, 2.2, gold, landingX, 1.985, stairZ, { cast: false });
  // Garde-corps dorés.
  for (let i = 0; i < steps; i += 2) {
    const hx = stairX0 + i * 0.24;
    const hy = 0.18 + i * 0.16;
    kit.cylinder(0.025, 0.025, 0.95, gold, hx, hy + 0.47, stairZ + 1.04, { seg: 8, cast: false });
    kit.cylinder(0.025, 0.025, 0.95, gold, hx, hy + 0.47, stairZ - 1.04, { seg: 8, cast: false });
  }
  for (const sz of [-1, 1]) {
    const rail = kit.box(0.07, 0.07, steps * 0.24 + 1.5, gold, stairX0 + (steps * 0.24 + 1.5) / 2, 1.45, stairZ + sz * 1.04, { cast: false });
    rail.rotation.z = Math.atan2(1.6, steps * 0.24);
  }
  kit.box(1.5, 0.72, 0.09, gold, landingX, 2.4, stairZ + 1.04, { cast: false });
  kit.box(0.12, 0.9, 0.12, mats.blackMarble, landingX + 0.8, 2.4, stairZ + 1.04);
  kit.obstacle(stairX0 - 0.3, landingX + 0.9, stairZ - 1.2, stairZ + 1.2);
  {
    const stTex = makeAtlas(kit, 1, 1, 512, 128, (ctx) => {
      ctx.fillStyle = '#0b0710';
      ctx.fillRect(0, 0, 512, 128);
      ctx.strokeStyle = '#d4a53a';
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, 500, 116);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffe9b0';
      ctx.font = '700 44px Georgia, serif';
      ctx.fillText('ESCALIER · MEZZANINE', 256, 64);
    });
    const stMat = kit.track(new THREE.MeshStandardMaterial({ map: stTex, emissiveMap: stTex, emissive: 0xffffff, emissiveIntensity: 0.8, roughness: 0.45 }));
    tilePlane(kit, 3.0, 0.55, 13.4, 3.35, 4.22, Math.PI, 0, 0, 1, 1, stMat);
  }
}
