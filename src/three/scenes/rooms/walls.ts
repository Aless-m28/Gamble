import * as THREE from 'three';
import { BUILDING, type RoomDef } from '../../../data/rooms';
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
}
