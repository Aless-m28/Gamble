/**
 * Phase 53 — construction du décor de la table de poker 3D « entre amis » :
 * salle de jeu, table en feutre, jetons (InstancedMesh), croupier et
 * adversaires assis, chaises. Chaque fonction reçoit l'hôte `StageHost`
 * (la scène `OnlinePokerScene`) et ajoute ses objets à sa scène Three.js.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildSegmentedCharacter, type SegmentedLook } from '../models/SegmentedCharacter';
import { createFeltTexture } from '../materials/roomTextures';
import {
  DEALER_X,
  DEALER_Z,
  FELT_RX,
  FELT_RZ,
  POKER3D_TOP,
  POT_X,
  POT_Z,
  RAIL_RX,
  RAIL_RZ,
  SHOE_X,
  SHOE_Z,
  chairSpot,
  seatFacing,
  slotCenter,
} from './pokerTableLayout';
import {
  MAX_CHIPS,
  canvasTexture,
  carpetTexture,
  ellipseRing,
  ellipseShape,
  type OpponentSlot,
  type StageHost,
} from './pokerSceneKit';

const OPP_LOOKS: readonly SegmentedLook[] = ['navy', 'burgundy', 'shirt', 'black', 'dress'];

export function buildRoom(h: StageHost): void {
    const scene = h.scene;

    // Lot 14 — salle de jeu plus compacte autour de la table : sol en moquette,
    // murs lambrissés, enseigne et lampes murales restent visibles dans le cadre,
    // y compris en vue de dessus (comme autour de la table solo).
    const carpet = h.track(carpetTexture());
    const floor = new THREE.Mesh(
      h.track(new THREE.PlaneGeometry(24, 24)),
      h.mat({ map: carpet, roughness: 0.96, metalness: 0 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = !h.low;
    scene.add(floor);

    const wallMat = h.mat({ color: 0x1a2c4e, roughness: 0.78, metalness: 0.04 });
    const woodMat = h.mat({ color: 0x3a1d12, roughness: 0.56, metalness: 0.05 });
    const goldMat = h.mat({ color: 0xc9a13b, roughness: 0.28, metalness: 0.88, emissive: 0x3a2a08, emissiveIntensity: 0.3 });
    h.goldMat = goldMat;

    const BACK_Z = -3.15;
    const ROOM_W = 7.6;
    const back = new THREE.Mesh(h.track(new THREE.BoxGeometry(ROOM_W, 4.4, 0.3)), wallMat);
    back.position.set(0, 2.2, BACK_Z);
    back.receiveShadow = !h.low;
    scene.add(back);
    const sideGeo = h.track(new THREE.BoxGeometry(0.3, 4.4, 8.6));
    const left = new THREE.Mesh(sideGeo, wallMat);
    left.position.set(-ROOM_W / 2, 2.2, 0.9);
    scene.add(left);
    const right = new THREE.Mesh(sideGeo, wallMat);
    right.position.set(ROOM_W / 2, 2.2, 0.9);
    scene.add(right);
    const ceiling = new THREE.Mesh(h.track(new THREE.PlaneGeometry(ROOM_W, 8.6)), h.mat({ color: 0x0b1222, roughness: 0.95 }));
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 4.4, 0.9);
    scene.add(ceiling);
    // Plafond côté sud pour fermer la salle.
    const front = new THREE.Mesh(h.track(new THREE.BoxGeometry(ROOM_W, 4.4, 0.3)), wallMat);
    front.position.set(0, 2.2, 5.2);
    scene.add(front);

    // Lambris et moulures dorées : décor Art déco.
    const wainscot = new THREE.Mesh(h.track(new THREE.BoxGeometry(ROOM_W, 1.1, 0.12)), woodMat);
    wainscot.position.set(0, 0.55, BACK_Z + 0.18);
    scene.add(wainscot);
    if (!h.low) {
      const moulding = new THREE.Mesh(h.track(new THREE.BoxGeometry(ROOM_W, 0.07, 0.1)), goldMat);
      moulding.position.set(0, 1.12, BACK_Z + 0.2);
      scene.add(moulding);
      const upperMoulding = new THREE.Mesh(h.track(new THREE.BoxGeometry(ROOM_W, 0.05, 0.08)), goldMat);
      upperMoulding.position.set(0, 3.32, BACK_Z + 0.18);
      scene.add(upperMoulding);
      const pilasterGeo = h.track(new THREE.BoxGeometry(0.3, 4.4, 0.36));
      for (const x of [-3.1, -1.7, 1.7, 3.1]) {
        const p = new THREE.Mesh(pilasterGeo, woodMat);
        p.position.set(x, 2.2, BACK_Z + 0.22);
        scene.add(p);
      }
      // Lampes murales chaudes de part et d'autre de l'enseigne.
      const sconceGeo = h.track(new THREE.SphereGeometry(0.11, 12, 10));
      const sconceMat = new THREE.MeshBasicMaterial({ color: 0xffe3a0, toneMapped: false });
      h.track(sconceMat);
      for (const x of [-2.35, 2.35]) {
        const s = new THREE.Mesh(sconceGeo, sconceMat);
        s.position.set(x, 2.35, BACK_Z + 0.28);
        scene.add(s);
        const gl = new THREE.PointLight(0xffcf8a, 7, 6, 1.8);
        gl.position.set(x, 2.35, BACK_Z + 0.55);
        scene.add(gl);
      }
      // Tableaux encadrés sur les murs latéraux, visibles dans la salle.
      const frameMat = h.mat({ color: 0x7a5a24, roughness: 0.45, metalness: 0.55 });
      const artMat = h.mat({ color: 0x173b52, roughness: 0.8, metalness: 0.05, emissive: 0x081822, emissiveIntensity: 0.5 });
      for (const sx of [-1, 1]) {
        const art = new THREE.Mesh(h.track(new THREE.BoxGeometry(0.08, 1.0, 1.6)), frameMat);
        art.position.set(sx * (ROOM_W / 2 - 0.18), 2.15, 0.6);
        scene.add(art);
        const canvas = new THREE.Mesh(h.track(new THREE.BoxGeometry(0.09, 0.82, 1.4)), artMat);
        canvas.position.set(sx * (ROOM_W / 2 - 0.2), 2.15, 0.6);
        scene.add(canvas);
      }
    }

    // Enseigne « ROYALE POKER » encadrée au fond.
    const signTex = h.track(
      canvasTexture(512, 128, (ctx) => {
        ctx.fillStyle = '#0a1122';
        ctx.fillRect(0, 0, 512, 128);
        ctx.strokeStyle = '#d4af37';
        ctx.lineWidth = 5;
        ctx.strokeRect(8, 8, 496, 112);
        ctx.fillStyle = '#f2d98a';
        ctx.font = '700 54px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(h.signText ?? 'ROYALE POKER', 256, 68);
      }),
    );
    const sign = new THREE.Mesh(
      h.track(new THREE.PlaneGeometry(2.2, 0.55)),
      h.mat({ map: signTex, roughness: 0.6, metalness: 0.1, emissive: 0x1a1405, emissiveIntensity: 0.6 }),
    );
    sign.position.set(0, 2.78, BACK_Z + 0.2);
    scene.add(sign);

    // Lumière d'ambiance + suspension au-dessus de la table (assez claire pour la vue du dessus).
    h.scene.add(new THREE.HemisphereLight(0x9aa8c8, 0x3a2630, 1.05));

    const lampX = 0;
    const lampZ = 0.05;
    // La suspension est masquée en vue du dessus pour ne jamais cacher le tapis ni les cartes.
    const lamp = new THREE.Group();
    lamp.name = 'PokerLamp';
    scene.add(lamp);
    const cord = new THREE.Mesh(h.track(new THREE.CylinderGeometry(0.014, 0.014, 2.2, 8)), h.mat({ color: 0x0e0d12, roughness: 0.7 }));
    cord.position.set(lampX, 3.7, lampZ);
    lamp.add(cord);
    const shadeMat = h.mat({ color: 0x0f4a38, roughness: 0.4, metalness: 0.25, emissive: 0x062018, emissiveIntensity: 0.4, side: THREE.DoubleSide });
    const shade = new THREE.Mesh(h.track(new THREE.CylinderGeometry(0.16, 0.66, 0.42, 28, 1, true)), shadeMat);
    shade.position.set(lampX, 2.38, lampZ);
    if (!h.low) shade.castShadow = true;
    lamp.add(shade);
    const rim = new THREE.Mesh(h.track(new THREE.TorusGeometry(0.66, 0.028, 8, 32)), goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(lampX, 2.17, lampZ);
    lamp.add(rim);
    const bulb = new THREE.Mesh(
      h.track(new THREE.SphereGeometry(0.15, 16, 12)),
      new THREE.MeshBasicMaterial({ color: 0xfff0c8, toneMapped: false }),
    );
    bulb.position.set(lampX, 2.25, lampZ);
    lamp.add(bulb);

    const spot = new THREE.SpotLight(0xffe8c4, 95, 16, 1.02, 0.75, 1.45);
    spot.position.set(lampX, 2.9, lampZ + 0.2);
    spot.target.position.set(0, POKER3D_TOP, 0.05);
    if (!h.low) {
      spot.castShadow = true;
      spot.shadow.mapSize.set(1024, 1024);
      spot.shadow.camera.near = 0.6;
      spot.shadow.camera.far = 12;
      spot.shadow.bias = -0.0008;
      spot.shadow.normalBias = 0.03;
      spot.shadow.radius = 3;
    }
    scene.add(spot);
    scene.add(spot.target);

    const fill = new THREE.PointLight(0xffc98a, 22, 14, 1.7);
    fill.position.set(0, 2.6, 0.3);
    scene.add(fill);
  }

export function buildTable(h: StageHost): void {
    const scene = h.scene;
    const wood = h.mat({ color: 0x4a2413, roughness: 0.5, metalness: 0.08 });
    const darkWood = h.mat({ color: 0x26130b, roughness: 0.62, metalness: 0.05 });
    const gold = h.goldMat ?? h.mat({ color: 0xc9a13b, roughness: 0.28, metalness: 0.88 });
    const leather = h.mat({ color: 0x3d141c, roughness: 0.52, metalness: 0.04 });
    const leatherEdge = h.mat({ color: 0x240c12, roughness: 0.6, metalness: 0.04 });

    const table = new THREE.Group();
    table.name = 'PokerTable3D';
    scene.add(table);

    // Socle et pied central : la table repose au sol (pas de table qui flotte).
    const base = new THREE.Mesh(h.track(new THREE.CylinderGeometry(1, 1, 0.12, 40)), darkWood);
    base.scale.set(1.05, 1, 0.75);
    base.position.set(0, 0.06, 0);
    table.add(base);
    if (!h.low) {
      const baseTrim = new THREE.Mesh(h.track(new THREE.TorusGeometry(1.02, 0.028, 8, 40)), gold);
      baseTrim.rotation.x = Math.PI / 2;
      baseTrim.scale.set(1.05, 0.75, 1);
      baseTrim.position.set(0, 0.125, 0);
      table.add(baseTrim);
    }
    const column = new THREE.Mesh(h.track(new THREE.CylinderGeometry(0.3, 0.42, 0.7, 28)), wood);
    column.position.set(0, 0.47, 0);
    table.add(column);
    const collar = new THREE.Mesh(h.track(new THREE.CylinderGeometry(0.52, 0.34, 0.1, 28)), gold);
    collar.position.set(0, 0.84, 0);
    table.add(collar);

    // Caisse de table (apron) ovale sous la bordure.
    const apron = new THREE.Mesh(h.track(new THREE.CylinderGeometry(1, 1, 0.24, 48)), wood);
    apron.scale.set(RAIL_RX - 0.02, 1, RAIL_RZ - 0.02);
    apron.position.set(0, 0.8, 0);
    table.add(apron);
    if (!h.low) {
      const apronTrim = new THREE.Mesh(h.track(new THREE.TorusGeometry(1, 0.022, 8, 48)), gold);
      apronTrim.rotation.x = Math.PI / 2;
      apronTrim.scale.set(RAIL_RX - 0.02, RAIL_RZ - 0.02, 1);
      apronTrim.position.set(0, 0.69, 0);
      table.add(apronTrim);
    }

    // Bordure rembourrée en cuir (extrudée en anneau ovale, chanfreinée).
    const railShape = ellipseRing(RAIL_RX, RAIL_RZ, FELT_RX + 0.015, FELT_RZ + 0.015);
    const railGeo = h.track(
      new THREE.ExtrudeGeometry(railShape, {
        depth: 0.075,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.045,
        bevelSegments: h.low ? 1 : 3,
        curveSegments: h.low ? 14 : 40,
      }),
    );
    const rail = new THREE.Mesh(railGeo, leather);
    rail.rotation.x = -Math.PI / 2;
    rail.position.y = 0.9;
    rail.castShadow = !h.low;
    rail.receiveShadow = !h.low;
    table.add(rail);
    // Liseré sombre sous le cuir.
    if (!h.low) {
      const railLip = new THREE.Mesh(h.track(new THREE.TorusGeometry(1, 0.03, 6, 48)), leatherEdge);
      railLip.rotation.x = Math.PI / 2;
      railLip.scale.set(RAIL_RX + 0.03, RAIL_RZ + 0.03, 1);
      railLip.position.set(0, 0.905, 0);
      table.add(railLip);
    }

    // Tapis de feutre : couleur choisie à la création de la salle (défaut vert).
    const feltTex = h.track(createFeltTexture(h.feltColor ?? '#0b5c3c', 'rgba(255,255,255,0.05)'));
    feltTex.repeat.set(3, 2);
    const feltMat = h.track(
      new THREE.MeshPhysicalMaterial({
        map: feltTex,
        roughness: 0.92,
        metalness: 0,
        clearcoat: 0.22,
        clearcoatRoughness: 0.42,
        envMapIntensity: 0.45,
      }),
    );
    const felt = new THREE.Mesh(h.track(new THREE.ShapeGeometry(ellipseShape(FELT_RX, FELT_RZ), h.low ? 18 : 48)), feltMat);
    felt.rotation.x = -Math.PI / 2;
    felt.position.y = POKER3D_TOP;
    felt.receiveShadow = !h.low;
    table.add(felt);

    const lineMat = h.mat({ color: 0xe3bd55, roughness: 0.42, metalness: 0.45, emissive: 0x4a3708, emissiveIntensity: 0.55 });
    // Ligne de mise (ellipse dorée sur le feutre).
    const betLine = new THREE.Mesh(
      h.track(new THREE.ShapeGeometry(ellipseRing(1.2, 0.8, 1.178, 0.782), h.low ? 18 : 40)),
      lineMat,
    );
    betLine.rotation.x = -Math.PI / 2;
    betLine.position.y = POKER3D_TOP + 0.0025;
    table.add(betLine);
    // Ligne intérieure du pot : toujours visible, y compris en qualité faible,
    // pour que le pot reste lisible même sans le détail des jetons.
    {
      const potLine = new THREE.Mesh(
        h.track(new THREE.ShapeGeometry(ellipseRing(0.24, 0.17, 0.225, 0.158), h.low ? 20 : 32)),
        lineMat,
      );
      potLine.rotation.x = -Math.PI / 2;
      potLine.position.set(POT_X, POKER3D_TOP + 0.0025, POT_Z);
      table.add(potLine);
    }
    // Liseré doré au bord intérieur du rail.
    const innerTrim = new THREE.Mesh(
      h.track(new THREE.ShapeGeometry(ellipseRing(FELT_RX + 0.02, FELT_RZ + 0.02, FELT_RX - 0.015, FELT_RZ - 0.015), h.low ? 18 : 44)),
      lineMat,
    );
    innerTrim.rotation.x = -Math.PI / 2;
    innerTrim.position.y = POKER3D_TOP + 0.003;
    table.add(innerTrim);

    // Le centre du tapis reste libre (tableau, pot, cartes et mises) : pas de logo sous les cartes.

    // Sabot à cartes devant le croupier, au centre nord, hors du tableau et des mains.
    const shoe = new THREE.Mesh(h.track(new RoundedBoxGeometry(0.34, 0.15, 0.24, 2, 0.03)), h.mat({ color: 0x1a1116, roughness: 0.4, metalness: 0.2 }));
    shoe.position.set(SHOE_X, POKER3D_TOP + 0.075, SHOE_Z);
    shoe.rotation.y = 0.35;
    if (!h.low) shoe.castShadow = true;
    table.add(shoe);
    const shoeCard = new THREE.Mesh(h.cardGeo, h.backMat);
    shoeCard.rotation.x = -Math.PI / 2;
    shoeCard.rotation.z = 0.35;
    shoeCard.position.set(SHOE_X, POKER3D_TOP + 0.154, SHOE_Z);
    table.add(shoeCard);
    if (!h.low) {
      const shoeTrim = new THREE.Mesh(h.track(new THREE.BoxGeometry(0.36, 0.02, 0.05)), gold);
      shoeTrim.position.set(SHOE_X, POKER3D_TOP + 0.1, SHOE_Z + 0.115);
      shoeTrim.rotation.y = 0.35;
      table.add(shoeTrim);
    }

    // Râtelier à jetons du croupier.
    const RACK_X = -0.3;
    const RACK_Z = -0.88;
    const rack = new THREE.Mesh(h.track(new RoundedBoxGeometry(0.56, 0.07, 0.2, 2, 0.02)), darkWood);
    rack.position.set(RACK_X, POKER3D_TOP + 0.037, RACK_Z);
    rack.rotation.y = -0.22;
    table.add(rack);
    if (!h.low) {
      const rackJeton = new THREE.CylinderGeometry(0.04, 0.04, 0.02, 12);
      const rackColors = [0x7a2d9c, 0x1c1c22, 0xd4a53a, 0x118a4a, 0x2457c5];
      rackColors.forEach((c, i) => {
        const m = new THREE.Mesh(h.track(rackJeton), h.mat({ color: c, roughness: 0.45, metalness: 0.15 }));
        m.position.set(RACK_X - 0.2 + i * 0.1, POKER3D_TOP + 0.085, RACK_Z + 0.01 + i * 0.006);
        table.add(m);
      });
    }

    // Ombre portée douce au sol (même sans ombres dynamiques).
    const shadowTex = h.track(
      canvasTexture(128, 128, (ctx) => {
        const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 64);
        g.addColorStop(0, 'rgba(0,0,0,0.55)');
        g.addColorStop(0.65, 'rgba(0,0,0,0.28)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 128, 128);
      }),
    );
    const shadowDisc = new THREE.Mesh(
      h.track(new THREE.PlaneGeometry(5.8, 4.2)),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(0, 0.012, 0.05);
    table.add(shadowDisc);
  }

export function buildChips(h: StageHost): void {
    const geo = h.track(new THREE.CylinderGeometry(0.055, 0.055, 0.024, 18));
    const mat = h.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.18 }));
    const chips = new THREE.InstancedMesh(geo, mat, MAX_CHIPS);
    chips.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    chips.count = 0;
    chips.frustumCulled = false;
    chips.name = 'PokerChips';
    chips.setColorAt(0, new THREE.Color(0xffffff));
    h.chipMesh = chips;
    h.scene.add(chips);
  }

export function buildCharacters(h: StageHost): void {
    const low = h.low;
    // Croupier derrière la table (toujours animé : il distribue depuis le sabot).
    const dealer = buildSegmentedCharacter('dealer', { palette: 3, variant: 3, low, look: 'vest' });
    dealer.group.position.set(DEALER_X, 0, DEALER_Z);
    dealer.group.rotation.y = 0;
    dealer.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        // Seuls le torse et la tête projettent une ombre : les membres coûtent
        // trop d'appels de dessin dans la passe d'ombres (budget 150 appels).
        m.castShadow = !low && (m.parent?.name === 'hips' || m.parent?.name === 'neck');
        m.receiveShadow = false;
      }
    });
    h.scene.add(dealer.group);
    h.dealerRig = dealer;

    const opponentMat = h.track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.03 }));
    for (let slot = 0; slot < 7; slot++) {
      // Lot 14 : le personnage est assis en retrait du rail (jamais dans la table).
      const p = slot === 0 ? slotCenter(0) : chairSpot(slot);
      const rot = seatFacing(slot);
      const base: OpponentSlot = {
        slot,
        rig: null,
        merged: null,
        seatIndex: -1,
        active: false,
        folded: false,
        allIn: false,
        turn: false,
        winner: false,
        gesture: 0,
      };
      if (slot !== 0) {
        const look = OPP_LOOKS[(slot - 1) % OPP_LOOKS.length]!;
        const rig = buildSegmentedCharacter('bot-sit', { palette: (slot * 2) % 8, variant: slot + 1, low, look });
        rig.group.position.set(p.x, 0.02, p.z);
        rig.group.rotation.y = rot;
        rig.group.visible = false;
        const parts = rig.parts;
        // Bras posés sur la table, buste au-dessus du tapis.
        parts.armL.rotation.set(-0.95, 0.12, -0.22);
        parts.armR.rotation.set(-0.95, -0.12, 0.22);
        if (parts.foreL) parts.foreL.rotation.x = -1.05;
        if (parts.foreR) parts.foreR.rotation.x = -1.05;
        parts.head.rotation.x = 0.12;
        if (low) {
          // Qualité faible : un seul maillage fusionné par adversaire (budget < 60 appels).
          rig.group.updateMatrixWorld(true);
          const geos: THREE.BufferGeometry[] = [];
          rig.group.traverse((o) => {
            const m = o as THREE.Mesh;
            if (!m.isMesh) return;
            const g = m.geometry.clone();
            g.applyMatrix4(m.matrixWorld);
            for (const k of Object.keys(g.attributes)) {
              if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
            }
            geos.push(g);
          });
          const merged = geos.length > 0 ? mergeGeometries(geos, false) : null;
          for (const g of geos) g.dispose();
          if (merged) {
            h.track(merged);
            const mesh = new THREE.Mesh(merged, opponentMat);
            mesh.visible = false;
            h.scene.add(mesh);
            base.merged = mesh;
          }
        } else {
          rig.group.traverse((o) => {
            const m = o as THREE.Mesh;
            if (m.isMesh) {
              m.castShadow = m.parent?.name === 'hips' || m.parent?.name === 'neck';
              m.receiveShadow = false;
            }
          });
          h.scene.add(rig.group);
          base.rig = rig;
        }
      }
      h.opponents.push(base);
    }
  }

export function buildChairs(h: StageHost): void {
    // 7 chaises identiques en InstancedMesh : 4 appels de dessin au total.
    const leather = h.mat({ color: 0x33101a, roughness: 0.55, metalness: 0.04 });
    const gold = h.goldMat ?? h.mat({ color: 0xc9a13b, roughness: 0.28, metalness: 0.88 });
    // Lot 14 : sièges plus discrets et plus bas que le rail, pour ne pas masquer les joueurs.
    const seatGeo = h.track(new RoundedBoxGeometry(0.44, 0.07, 0.42, 2, 0.025));
    const backGeo = h.track(new RoundedBoxGeometry(0.44, 0.5, 0.07, 2, 0.025));
    const postGeo = h.track(new THREE.CylinderGeometry(0.04, 0.05, 0.42, 10));
    const footGeo = h.track(new THREE.CylinderGeometry(0.2, 0.22, 0.04, 16));
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number, zOff: number, tiltX = 0): THREE.InstancedMesh => {
      const im = new THREE.InstancedMesh(geo, mat, 7);
      im.castShadow = !h.low;
      im.receiveShadow = false;
      const dummy = new THREE.Object3D();
      for (let slot = 0; slot < 7; slot++) {
        const p = slot === 0 ? slotCenter(0) : chairSpot(slot);
        dummy.position.set(p.x, y, p.z);
        dummy.rotation.set(0, seatFacing(slot), 0);
        dummy.updateMatrix();
        const local = new THREE.Matrix4().makeTranslation(0, 0, zOff);
        if (tiltX !== 0) local.multiply(new THREE.Matrix4().makeRotationX(tiltX));
        dummy.matrix.multiply(local);
        im.setMatrixAt(slot, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      h.scene.add(im);
      return im;
    };
    mk(seatGeo, leather, 0.5, 0);
    mk(backGeo, leather, 0.78, -0.24, -0.06);
    mk(postGeo, gold, 0.25, 0);
    mk(footGeo, gold, 0.02, 0);
  }
