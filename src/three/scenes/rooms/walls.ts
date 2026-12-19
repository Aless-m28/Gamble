import * as THREE from 'three';
import { BUILDING, type RoomDef } from '../../../data/rooms';
import type { SceneKit } from './kit';
import { roomArt } from './artDirection';

export interface WallScheme {
  /** Lambris bas des murs. */
  wainscot?: 'marble' | 'wood' | 'lacquer';
  /** Teinte appliquée au lambris (multiplication). */
  tint?: number;
  /** Couleur du haut des murs. */
  upper?: number;
  /** Couleur d'accent (baguette lumineuse). */
  accent?: string;
  wainscotH?: number;
  /** Intensité de la baguette lumineuse. */
  accentGlow?: number;
}

/**
 * Phase 22 — Habillage mural minimaliste unifié.
 * Un seul lambris mat, une baguette en laiton, un liseré d'accent discret et
 * un mur haut sombre. Tous les petits ornements répétés (plinthes, corniches,
 * panneaux moulurés, affiches) sont retirés : moins de triangles, moins de
 * draw calls et une lecture immédiate de la salle.
 * Les couleurs viennent de `ROOM_ART` pour garantir une palette unique par salle.
 */
export function decorateWalls(kit: SceneKit, room: RoomDef, _scheme: WallScheme = {}): void {
  void _scheme;
  const T = BUILDING.wallThickness;
  const H = BUILDING.roomHeight;
  const DOOR_H = BUILDING.doorHeight;
  const mats = kit.mats;
  const art = roomArt(room.id);
  const b = room.bounds;
  const wainH = 1.15;

  const base =
    art.wainscot === 'marble' ? mats.whiteMarble : art.wainscot === 'wood' ? mats.wood : mats.lacquer;
  const wainMat = kit.track(base.clone());
  wainMat.color.set(art.wainscotTint);
  wainMat.roughness = Math.min(1, (wainMat.roughness ?? 0.6) + 0.12);
  wainMat.envMapIntensity = 0.35;

  const upperMat = kit.mat({
    color: art.upper,
    roughness: 0.94,
    metalness: 0.02,
    envMapIntensity: 0.18,
  });
  const accentMat = kit.glow(art.accent, Math.min(0.55, art.accentGlow));
  const railMat = mats.gold;
  const upperTop = H - 0.55;
  const upperBottom = wainH + 0.22;

  const xMin = b.minX + T / 2;
  const xMax = b.maxX - T / 2;
  const zMin = b.minZ + T / 2;
  const zMax = b.maxZ - T / 2;
  const gap = room.door.width / 2;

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
      place(wainH, wainH / 2, 0.06, wainMat, 0.03);
      place(0.07, wainH + 0.035, 0.1, railMat, 0.05);
      place(0.05, wainH + 0.5, 0.05, accentMat, 0.025);
      if (upperTop > upperBottom + 0.05) {
        place(upperTop - upperBottom, (upperTop + upperBottom) / 2, 0.04, upperMat, 0.02);
      }
    }
    if (doorGap) {
      const len = gap * 2;
      const mid = room.door.x;
      const upBottom = DOOR_H + 0.24;
      if (upperTop > upBottom + 0.05) {
        if (alongX) {
          kit.box(len, upperTop - upBottom, 0.04, upperMat, mid, (upperTop + upBottom) / 2, fixed + dir * 0.02, {
            cast: false,
          });
        } else {
          kit.box(0.04, upperTop - upBottom, len, upperMat, fixed + dir * 0.02, (upperTop + upBottom) / 2, mid, {
            cast: false,
          });
        }
      }
    }
  };

  face(true, zMin, xMin, xMax, 1, room.door.side === 'south');
  face(true, zMax, xMin, xMax, -1, room.door.side === 'north');
  face(false, xMin, zMin, zMax, 1, false);
  face(false, xMax, zMin, zMax, -1, false);
}
