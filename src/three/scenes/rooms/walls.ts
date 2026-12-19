import * as THREE from 'three';
import { BUILDING, type RoomDef } from '../../../data/rooms';
import { instantiateVariant, type ModelName } from '../../assets/ModelLibrary';
import type { SceneKit } from './kit';

export interface WallScheme {
  /** Lambris bas des murs. */
  wainscot: 'marble' | 'wood' | 'lacquer';
  /** Teinte appliquée au lambris (multiplication). */
  tint?: number;
  /** Couleur du haut des murs. */
  upper: number;
  /** Couleur d'accent (baguette lumineuse). */
  accent: string;
  wainscotH?: number;
  /** Intensité de la baguette lumineuse. */
  accentGlow?: number;
}

/**
 * Habille l'intérieur d'une salle : lambris, baguette dorée, liseré lumineux
 * aux couleurs de la salle et panneaux supérieurs. L'ouverture de porte vers
 * le couloir est respectée.
 */
export function decorateWalls(kit: SceneKit, room: RoomDef, scheme: WallScheme): void {
  const T = BUILDING.wallThickness;
  const H = BUILDING.roomHeight;
  const DOOR_H = BUILDING.doorHeight;
  const mats = kit.mats;
  const b = room.bounds;
  const wainH = scheme.wainscotH ?? 1.3;

  const base =
    scheme.wainscot === 'marble' ? mats.whiteMarble : scheme.wainscot === 'wood' ? mats.wood : mats.lacquer;
  const wainMat = kit.track(base.clone());
  if (scheme.tint !== undefined) wainMat.color.set(scheme.tint);
  else if (scheme.wainscot === 'marble') wainMat.color.set(0xe6e2da);

  const upperMat = kit.mat({
    color: scheme.upper,
    roughness: 0.84,
    metalness: 0.08,
    envMapIntensity: 0.45,
  });
  const accentMat = kit.glow(scheme.accent, scheme.accentGlow ?? 0.45);
  const railMat = mats.gold;
  const upperTop = H - 0.42;
  const upperBottom = wainH + 0.12;

  const xMin = b.minX + T / 2;
  const xMax = b.maxX - T / 2;
  const zMin = b.minZ + T / 2;
  const zMax = b.maxZ - T / 2;

  const gap = room.door.width / 2;

  /**
   * Ajoute les panneaux sur un mur.
   * `alongX` : mur le long de X (z fixe) ; sinon mur le long de Z (x fixe).
   * `dir` : +1 ou -1, direction vers l'intérieur de la salle.
   */
  const face = (alongX: boolean, fixed: number, a: number, c: number, dir: number, doorGap: boolean) => {
    const segments: Array<[number, number]> = doorGap
      ? [
          [a, room.door.x - gap],
          [room.door.x + gap, c],
        ]
      : [[a, c]];
    for (const [s0, s1] of segments) {
      const len = s1 - s0;
      if (len <= 0.05) continue;
      const mid = (s0 + s1) / 2;
      const place = (h: number, y: number, depth: number, mat: THREE.Material, offset: number) => {
        if (alongX) kit.box(len, h, depth, mat, mid, y, fixed + dir * offset, { cast: false });
        else kit.box(depth, h, len, mat, fixed + dir * offset, y, mid, { cast: false });
      };
      // Lambris, baguette dorée, liseré lumineux et panneau supérieur.
      place(wainH, wainH / 2, 0.07, wainMat, 0.035);
      place(0.085, wainH + 0.045, 0.11, railMat, 0.055);
      place(0.085, wainH + 0.36, 0.07, accentMat, 0.035);
      if (upperTop > upperBottom + 0.1) {
        place(upperTop - upperBottom, (upperTop + upperBottom) / 2, 0.05, upperMat, 0.025);
        place(0.1, upperTop + 0.05, 0.12, railMat, 0.06);
      }
    }
    if (doorGap) {
      // Au-dessus de la porte : panneau supérieur et baguette.
      const len = gap * 2;
      const mid = room.door.x;
      const upBottom = DOOR_H + 0.2;
      if (upperTop > upBottom + 0.1) {
        if (alongX) {
          kit.box(len, upperTop - upBottom, 0.05, upperMat, mid, (upperTop + upBottom) / 2, fixed + dir * 0.025, { cast: false });
          kit.box(len, 0.1, 0.12, railMat, mid, upperTop + 0.05, fixed + dir * 0.06, { cast: false });
        } else {
          kit.box(0.05, upperTop - upBottom, len, upperMat, fixed + dir * 0.025, (upperTop + upBottom) / 2, mid, { cast: false });
          kit.box(0.12, 0.1, len, railMat, fixed + dir * 0.06, upperTop + 0.05, mid, { cast: false });
        }
      }
    }
  };

  // Mur nord (z minimal) et mur sud (z maximal).
  face(true, zMin, xMin, xMax, 1, room.door.side === 'south');
  face(true, zMax, xMin, xMax, -1, room.door.side === 'north');
  // Mur ouest (x minimal) et mur est (x maximal).
  face(false, xMin, zMin, zMax, 1, false);
  face(false, xMax, zMin, zMax, -1, false);

  // Phase 17 : détails muraux Blender (plinthes, corniches, lambris moulurés,
  // affiches encadrées). Les pièces sont fusionnées par matériau avec la salle.
  // Salon Astral : plinthes et corniches seulement pour rester sous 70 draw calls.
  const detailed = room.id !== 'astral' && room.id !== 'prestige';
  const posterHeights = upperBottom + 0.34;
  const panelHeights = Math.max(upperBottom + 0.08, 1.55);
  const addPiece = (
    model: ModelName,
    seed: string,
    rotY: number,
    px: number,
    py: number,
    pz: number,
  ) => {
    const m = instantiateVariant(model, seed, false);
    if (!m) return;
    m.position.set(px, py, pz);
    m.rotation.y = rotY;
    kit.add(m);
  };
  const dressWall = (alongX: boolean, fixed: number, dir: number, a: number, c: number, doorGap: boolean) => {
    const rotY = alongX ? (dir > 0 ? 0 : Math.PI) : dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    const segments: Array<[number, number]> = doorGap
      ? [
          [a, room.door.x - gap],
          [room.door.x + gap, c],
        ]
      : [[a, c]];
    let wallIndex = 0;
    for (const [s0, s1] of segments) {
      const len = s1 - s0;
      if (len <= 0.6) {
        wallIndex += 1;
        continue;
      }
      // Point de départ et coordonnée du mur pour la pièce (origine à gauche).
      const startS = dir > 0 ? s0 : s1;
      const pointAt = (off: number, y: number): [number, number, number] => {
        const u = startS + (dir > 0 ? off : -off);
        return alongX ? [u, y, fixed + dir * 0.082] : [fixed + dir * 0.082, y, u];
      };
      const placeAlong = (model: ModelName, seed: string, off: number, y: number) => {
        const [px, py, pz] = pointAt(off, y);
        addPiece(model, seed, rotY, px, py, pz);
      };
      // Plinthes (2 m) et corniches (2 m) sur toute la longueur du segment.
      // Salon Astral : pas de détail mural pour rester sous 70 draw calls.
      const pieces = room.id === 'astral' ? 0 : Math.floor(len / 2.0);
      for (let k = 0; k < pieces; k++) {
        const off = k * 2.0;
        placeAlong('baseboard', `${room.id}-b-${alongX}-${fixed}-${s0}-${k}`, off, 0);
        placeAlong('molding_crown', `${room.id}-c-${alongX}-${fixed}-${s0}-${k}`, off, H - 0.3);
      }
      // Panneaux moulurés et affiches sur le haut du mur.
      if (detailed && len >= 3.2) {
        const panelW = 2.0;
        const span = len - 2.2;
        const count = Math.max(1, Math.floor(span / 2.6) + 1);
        for (let k = 0; k < count; k++) {
          const off = count === 1 ? Math.min(len - panelW - 0.2, (len - panelW) / 2) : 0.5 + (k * (len - panelW - 0.8)) / (count - 1);
          const seed = `${room.id}-${alongX}-${fixed}-${s0}-${k}`;
          const isPoster = (k + wallIndex) % 3 === 1;
          if (isPoster) {
            placeAlong('wall_poster_c', seed, off + 0.65, posterHeights);
          } else {
            const panel = (k % 3 === 0 ? 'wall_panel_a' : k % 3 === 1 ? 'wall_panel_b' : 'wall_panel_c') as ModelName;
            placeAlong(panel, seed, off, panelHeights);
          }
        }
      }
      wallIndex += 1;
    }
  };
  dressWall(true, zMin, 1, xMin, xMax, room.door.side === 'south');
  dressWall(true, zMax, -1, xMin, xMax, room.door.side === 'north');
  dressWall(false, xMin, 1, zMin, zMax, false);
  dressWall(false, xMax, -1, zMin, zMax, false);
}
