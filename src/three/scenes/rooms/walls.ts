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
  /** Étape 8 — masque la baguette lumineuse basse (au-dessus des tables). */
  noLowAccent?: boolean;
  /** Étape 8 — prolonge le mur haut jusqu'à la baguette dorée (supprime la bande de marbre exposée). */
  flushUpper?: boolean;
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
  // Phase 47 (lot 11) : lambris plus affirmé (marbre/bois verni ou laque), reflet d'environnement visible.
  wainMat.roughness = Math.min(0.92, (wainMat.roughness ?? 0.6) + 0.08);
  wainMat.envMapIntensity = 0.55;

  const upperMat = kit.mat({
    color: art.upper,
    roughness: 0.94,
    metalness: 0.02,
    envMapIntensity: 0.18,
  });
  const accentMat = kit.glow(art.accent, Math.min(0.55, art.accentGlow));
  const railMat = mats.gold;
  const upperTop = H - 0.55;
  const upperBottom = _scheme.flushUpper ? wainH + 0.04 : wainH + 0.22;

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
      if (!_scheme.noLowAccent) place(0.05, wainH + 0.5, 0.05, accentMat, 0.025);
      // Phase 32 : plinthe dorée et corniche lumineuse de plafond sur chaque mur.
      place(0.18, 0.09, 0.1, railMat, 0.06);
      place(0.045, H - 0.56, 0.05, accentMat, 0.03);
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

  // ---------------------------------------------------------------- CORNICHE, PILASTRES ET APPLIQUES
  // Corniche continue (marbre noir + filet d'or) en haut des quatre murs.
  const corniceH = 0.24;
  const corniceY = H - 0.24;
  const addCornice = (alongX: boolean, fixed: number, a: number, c: number, dir: number) => {
    const len = c - a;
    const mid = (a + c) / 2;
    const put = (h: number, y: number, depth: number, mat: THREE.Material, off: number) => {
      if (alongX) kit.box(len, h, depth, mat, mid, y, fixed + dir * off, { cast: false });
      else kit.box(depth, h, len, mat, fixed + dir * off, y, mid, { cast: false });
    };
    put(corniceH, corniceY, 0.24, mats.blackMarble, 0.1);
    put(0.05, corniceY - 0.15, 0.3, mats.gold, 0.12);
    put(0.035, corniceY + 0.14, 0.3, mats.goldBright, 0.12);
  };
  addCornice(true, zMin, xMin, xMax, 1);
  addCornice(true, zMax, xMin, xMax, -1);
  addCornice(false, xMin, zMin, zMax, 1);
  addCornice(false, xMax, zMin, zMax, -1);

  // Pilastres de marbre noir à chapiteau et base dorés sur les murs latéraux.
  const pilZ = [zMin + (zMax - zMin) * 0.16, zMin + (zMax - zMin) * 0.5, zMin + (zMax - zMin) * 0.84];
  for (const z of pilZ) {
    for (const [wx, dir] of [
      [xMin, 1],
      [xMax, -1],
    ] as const) {
      const px = wx + dir * 0.075;
      kit.box(0.14, H - 0.95, 0.36, mats.blackMarble, px, 0.18 + (H - 0.95) / 2, z, { cast: false });
      kit.box(0.2, 0.16, 0.5, mats.gold, wx + dir * 0.09, 0.19, z, { cast: false });
      kit.box(0.22, 0.12, 0.54, mats.gold, wx + dir * 0.1, H - 0.86, z, { cast: false });
      kit.box(0.055, 0.5, 0.05, accentMat, wx + dir * 0.15, H - 1.35, z, { cast: false });
    }
  }

  // Deux pilastres encadrent la porte du couloir.
  const doorWallZ = room.door.side === 'north' ? zMax : zMin;
  const doorDir = room.door.side === 'north' ? -1 : 1;
  for (const sx of [-1, 1]) {
    const px = room.door.x + sx * (gap + 0.42);
    if (px < xMin + 0.25 || px > xMax - 0.25) continue;
    kit.box(0.36, H - 0.95, 0.14, mats.blackMarble, px, 0.18 + (H - 0.95) / 2, doorWallZ + doorDir * 0.075, { cast: false });
    kit.box(0.5, 0.16, 0.2, mats.gold, px, 0.19, doorWallZ + doorDir * 0.09, { cast: false });
    kit.box(0.54, 0.12, 0.22, mats.gold, px, H - 0.86, doorWallZ + doorDir * 0.1, { cast: false });
    kit.box(0.05, 0.5, 0.055, accentMat, px, H - 1.35, doorWallZ + doorDir * 0.15, { cast: false });
  }
}
