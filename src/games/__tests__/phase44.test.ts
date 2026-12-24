import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';

vi.mock('../../three/materials/roomTextures', () => ({
  createCardTexture: () => new THREE.Texture(),
  createDiceFaceTexture: () => new THREE.Texture(),
  createPlayingCardTexture: () => new THREE.Texture(),
}));

import {
  POKER_BOARD_SPACING,
  POKER_BOARD_Z,
  POKER_HOLE_SPACING,
  POKER_POT_Z,
  POKER_POT_CHIP_RADIUS,
  POKER_POT_LOW_SCALE,
  POKER_SEAT_POS,
  POKER_SELF_CARD_Z,
  POKER_BET_SPOTS,
  pokerBetSpot,
  pokerCardPositions,
  TableGames3D,
} from '../../three/models/TableGames3D';
import { pokerHudAnchors } from '../../ui/table/pokerHudLayout';
import {
  BOARD_CARD_POSITIONS as ONLINE_BOARD_POSITIONS,
  CARD_H as ONLINE_CARD_H,
  CARD_W as ONLINE_CARD_W,
  POKER3D_TOP as ONLINE_TOP,
  POT_X as ONLINE_POT_X,
  POT_Z as ONLINE_POT_Z,
  SLOT_POSITIONS as ONLINE_SLOT_POSITIONS,
  ONLINE_SELF_CARD_Z,
  betSpot as onlineBetSpot,
  bjBetSpot,
  bjDealerSpots,
  bjPlayerCardSpots,
  boardCardSpots as onlineBoardCardSpots,
  holeCardPositions as onlineHoleCardPositions,
  holeCardRot as onlineHoleCardRot,
  holeCardScale as onlineHoleCardScale,
  holeSpot as onlineHoleSpot,
  onlineCameraPose,
  onlineSeatLabelAnchors,
} from '../../three/online/pokerTableLayout';
import {
  REEL_RADIUS,
  SLOT_GLASS_FRONT_Z,
  SLOT_OPENING_HEIGHT,
  SLOT_PAYLINE_Z,
  slotBodyParts,
} from '../../three/models/SlotMachine';
import { SlotPaylineOverlay, paylinePoints, type PaylineLayout } from '../../three/models/SlotPaylines';
import { POKER_TOP_MIN_HALF_WIDTH, TableCameraRig, computeTablePose, tableScreenPoint } from '../../game/camera/tableCamera';
import { buildGrid, evaluateLines, visibleRows } from '../../slots/engine';
import { resolveSpin, winningCells, type SpinOutcome } from '../../slots/resolveSpin';
import type { SlotMachineConfig } from '../../slots/types';
import { cosmicJackpot } from '../../data/machines/cosmicJackpot';
import { royalFive } from '../../data/machines/phase23';

const src = (path: string) => readFileSync(path, 'utf8');

// ------------------------------------------------------------------ POKER 3D

const CARD_W = 0.3;
const CARD_H = 0.42;

interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

function cardRect(x: number, z: number): Rect {
  return { x0: x - CARD_W / 2, x1: x + CARD_W / 2, z0: z - CARD_H / 2, z1: z + CARD_H / 2 };
}

function overlaps(a: Rect, b: Rect): boolean {
  const eps = 1e-6;
  return a.x0 < b.x1 - eps && a.x1 > b.x0 + eps && a.z0 < b.z1 - eps && a.z1 > b.z0 + eps;
}

/** Grille de cartes du poker telle que placée par `syncPoker` (board de 5 + 2 cartes joueur + 1 carte cachée par adversaire). */
function pokerCardRects(revealed = false): { name: string; rect: Rect }[] {
  const cards: { name: string; rect: Rect }[] = [];
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * POKER_BOARD_SPACING;
    cards.push({ name: `board-${i}`, rect: cardRect(x, POKER_BOARD_Z) });
  }
  POKER_SEAT_POS.forEach((_pos, seat) => {
    const slots = pokerCardPositions(seat, seat === 0 || revealed);
    slots.forEach((slot, j) => cards.push({ name: `seat-${seat}-${j}`, rect: cardRect(slot.x, slot.z) }));
  });
  return cards;
}

function rawProject(local: { x: number; y: number; z: number }, aspect: number, view: 'top' | 'seat' = 'top'): { x: number; y: number } {
  const pose = computeTablePose({ kind: 'poker', x: 0, z: 0, rotationY: 0, view, aspect });
  const cam = new THREE.PerspectiveCamera(pose.fov, aspect, 0.1, 80);
  cam.up.copy(pose.up);
  cam.position.copy(pose.eye);
  cam.lookAt(pose.look);
  cam.updateMatrixWorld(true);
  const v = new THREE.Vector3(local.x, local.y, local.z).project(cam);
  return { x: v.x, y: v.y };
}

describe('Phase 44 — cartes de poker 3D lisibles et sans chevauchement', () => {
  it('aucune carte du board, des bots ou du joueur n’en recouvre une autre', () => {
    const cards = pokerCardRects();
    const collisions: string[] = [];
    for (let i = 0; i < cards.length; i++) {
      for (let j = i + 1; j < cards.length; j++) {
        if (overlaps(cards[i]!.rect, cards[j]!.rect)) collisions.push(`${cards[i]!.name} × ${cards[j]!.name}`);
      }
    }
    expect(collisions).toEqual([]);
  });

  it('un adversaire masqué n’a qu’une carte, et l’abattage ne crée aucun chevauchement', () => {
    // Une seule carte cachée par adversaire (en plus des 2 cartes du joueur et du board de 5).
    expect(pokerCardRects().filter((c) => c.name.startsWith('seat-'))).toHaveLength(2 + 4);
    for (const revealed of [false, true]) {
      const cards = pokerCardRects(revealed);
      const collisions: string[] = [];
      for (let i = 0; i < cards.length; i++) {
        for (let j = i + 1; j < cards.length; j++) {
          if (overlaps(cards[i]!.rect, cards[j]!.rect)) collisions.push(`${cards[i]!.name} × ${cards[j]!.name}`);
        }
      }
      expect(collisions, `révélé=${revealed}`).toEqual([]);
    }
  });

  it('le board, le pot et les cartes du joueur sont sur des lignes distinctes', () => {
    const board = cardRect(0, POKER_BOARD_Z);
    const self0 = cardRect(-POKER_HOLE_SPACING, POKER_SELF_CARD_Z);
    const self1 = cardRect(POKER_HOLE_SPACING, POKER_SELF_CARD_Z);
    const selfLeft = Math.min(self0.x0, self1.x0);
    const selfRight = Math.max(self0.x1, self1.x1);
    // Étape 8 : le pot (rayon d'un jeton 0,058 m) est derrière le board, lui-même devant les cartes du joueur.
    expect(POKER_POT_Z + 0.058).toBeLessThanOrEqual(board.z0 + 1e-9);
    expect(board.z1).toBeLessThanOrEqual(self0.z0 + 1e-9);
    // Le board est centré sur le tapis.
    expect(POKER_BOARD_Z).toBeGreaterThan(0);
    // Les deux cartes du joueur sont centrées et espacées.
    expect(selfLeft).toBeLessThan(-0.3);
    expect(selfRight).toBeGreaterThan(0.3);
    expect(POKER_SEAT_POS[0]!.x).toBe(0);
  });


  it('étape 10 — la boîte du pot et celle du tableau ne se coupent jamais, dans les deux vues', () => {
    const TABLE_TOP = 0.925;
    const board = {
      x0: -2 * POKER_BOARD_SPACING - CARD_W / 2,
      x1: 2 * POKER_BOARD_SPACING + CARD_W / 2,
      z0: POKER_BOARD_Z - CARD_H / 2,
      z1: POKER_BOARD_Z + CARD_H / 2,
    };
    // Le tableau de 5 cartes reste entièrement devant le pot, avec une marge franche.
    expect(POKER_POT_Z).toBeLessThan(board.z0);
    for (const low of [false, true]) {
      const r = POKER_POT_CHIP_RADIUS * (low ? POKER_POT_LOW_SCALE : 1);
      const pot = { x0: -r, x1: r, z0: POKER_POT_Z - r, z1: POKER_POT_Z + r };
      // 1) Boîtes au sol : aucune intersection, même avec le jeton agrandi en faible.
      expect(overlaps(pot, board), `boîte ${low ? 'faible' : 'élevée'}`).toBe(false);
      expect(board.z0 - pot.z1).toBeGreaterThan(0.2);
      // 2) Boîtes projetées à l'écran : vue de dessus et vue au siège, bureau et mobile.
      for (const view of ['top', 'seat'] as const) {
        for (const aspect of [16 / 9, 390 / 844]) {
          const potPts = [-1, 0, 1].flatMap((sx) =>
            [-1, 0, 1].map((sz) => rawProject({ x: sx * r, y: TABLE_TOP + 0.012, z: POKER_POT_Z + sz * r }, aspect, view)),
          );
          const boardPts = [board.x0, board.x1].flatMap((x) =>
            [board.z0, board.z1].map((z) => rawProject({ x, y: TABLE_TOP + 0.008, z }, aspect, view)),
          );
          const boxOf = (pts: { x: number; y: number }[]) => ({
            x0: Math.min(...pts.map((p) => p.x)),
            x1: Math.max(...pts.map((p) => p.x)),
            y0: Math.min(...pts.map((p) => p.y)),
            y1: Math.max(...pts.map((p) => p.y)),
          });
          const pa = boxOf(potPts);
          const ba = boxOf(boardPts);
          const screenOverlap = pa.x0 < ba.x1 && pa.x1 > ba.x0 && pa.y0 < ba.y1 && pa.y1 > ba.y0;
          expect(screenOverlap, `écran ${view} ${low ? 'faible' : 'élevée'} aspect ${aspect.toFixed(2)}`).toBe(false);
          // Le pot projeté reste entièrement d'un côté du tableau (aucune frange commune).
          expect(Math.max(ba.y0 - pa.y1, pa.y0 - ba.y1), `marge écran ${view} ${low ? 'faible' : 'élevée'}`).toBeGreaterThan(0.002);
        }
      }
    }
  });

  it('étape 10 — le médaillon central des GLB de poker est retiré (aucun anneau sous le tableau)', () => {
    const props = src('src/three/scenes/rooms/propsTables.ts');
    expect(props).toContain('stripPokerCenterMedallion(glbTable)');
    const blender = src('tools/blender/tables.py');
    expect(blender).toContain('if kind != "poker":');
  });

  it('la caméra de table se recadre quand l’écran change de ratio (rotation mobile)', () => {
    const rig = new TableCameraRig(0.01);
    rig.focus({ kind: 'poker', x: 0, z: 0, view: 'top', aspect: 500 / 659 });
    rig.update(0.05);
    const before = rig.update(0.016)!.pose;
    expect(before.eye.y).toBeCloseTo(4.45, 5);
    expect(before.fov).toBeGreaterThanOrEqual(86);
    // Passage du panneau 500×659 au mobile 390×844 : le champ s'élargit comme au premier cadrage.
    rig.setAspect(390 / 844);
    const after = rig.update(0.016)!.pose;
    const expected = computeTablePose({ kind: 'poker', x: 0, z: 0, view: 'top', aspect: 390 / 844 });
    expect(after.eye.y).toBeCloseTo(4.45, 5);
    expect(after.fov).toBeGreaterThan(before.fov + 15);
    expect(after.fov).toBeCloseTo(expected.fov, 5);
    // Un retour en paysage retrouve le cadrage de bureau.
    rig.setAspect(16 / 9);
    expect(rig.update(0.016)!.pose.fov).toBeCloseTo(86, 5);
  });

  it('en 390×844, la caméra reste sous les suspensions et toutes les cartes tiennent dans le cadre', () => {
    const mobile = 390 / 844;
    const pose = computeTablePose({ kind: 'poker', x: 0, z: 0, view: 'top', aspect: mobile });
    // La salle de poker a des suspensions à ~4,5 m : l'œil reste à 4,45 m (sinon la moitié basse
    // du tapis est masquée) et c'est le champ vertical qui s'élargit.
    expect(pose.eye.y).toBeCloseTo(4.45, 5);
    expect(pose.eye.y).toBeLessThan(4.5);
    expect(pose.fov).toBeGreaterThan(100);
    expect(pose.fov).toBeLessThan(125);
    // La demi-largeur cadrée au niveau du tapis couvre les cartes latérales.
    const halfWidth = (pose.eye.y - 0.93) * Math.tan((pose.fov * Math.PI) / 360) * mobile;
    expect(halfWidth).toBeGreaterThanOrEqual(POKER_TOP_MIN_HALF_WIDTH - 1e-6);
    // Desktop : cadrage élargi de l’étape 9 (86°, œil à 4,45 m, regard vers le joueur).
    const desktop = computeTablePose({ kind: 'poker', x: 0, z: 0, view: 'top', aspect: 16 / 9 });
    expect(desktop.eye.y).toBe(4.45);
    expect(desktop.fov).toBe(86);
    // Tous les coins des cartes (board 5 cartes, joueur, sièges latéraux et du fond) restent dans l'écran.
    const corners: Array<{ x: number; z: number }> = [];
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * POKER_BOARD_SPACING;
      corners.push({ x: x - CARD_W / 2, z: POKER_BOARD_Z - CARD_H / 2 }, { x: x + CARD_W / 2, z: POKER_BOARD_Z + CARD_H / 2 });
    }
    POKER_SEAT_POS.forEach((_pos, seat) => {
      for (const slot of pokerCardPositions(seat, false)) {
        corners.push({ x: slot.x - CARD_W / 2, z: slot.z - CARD_H / 2 }, { x: slot.x + CARD_W / 2, z: slot.z + CARD_H / 2 });
      }
    });
    for (const c of corners) {
      const ndc = rawProject({ x: c.x, y: 0.936, z: c.z }, mobile);
      expect(Math.abs(ndc.x)).toBeLessThanOrEqual(0.98);
      expect(Math.abs(ndc.y)).toBeLessThanOrEqual(0.98);
    }
    // Les cartes des sièges latéraux sont entièrement cadrées : demi-largeur nécessaire respectée.
    expect((Math.abs(pokerCardPositions(1, false)[0]!.x) + CARD_W / 2) / POKER_TOP_MIN_HALF_WIDTH).toBeLessThan(1);
    // Lot 11 : les cartes du joueur sont près du bord côté joueur et le panneau compact
    // (boîte sûre de 56 px de haut) commence sous elles, au-dessus du dock mobile.
    const cardBottom = rawProject({ x: 0, y: 0.936, z: POKER_SELF_CARD_Z + CARD_H / 2 }, mobile);
    const cardBottomPx = ((1 - cardBottom.y) / 2) * 844;
    const panelTopPx = (pokerHudAnchors('top', mobile).panel.y - 28 / 844) * 844;
    expect(cardBottomPx).toBeLessThan(panelTopPx - 2);
  });

  it('lot 11 — panneau, résultat, jetons de mise et pot ne couvrent jamais les cartes (projection écran)', () => {
    const TABLE_TOP = 0.925;
    const BASE_Y = TABLE_TOP + 0.012;
    const viewports = [
      { name: 'bureau 1280×800', w: 1280, h: 800 },
      { name: 'bureau 1280×720', w: 1280, h: 720 },
      { name: 'mobile 390×844', w: 390, h: 844 },
    ];
    type ScreenBox = { x0: number; x1: number; y0: number; y1: number };
    const boxOf = (pts: { x: number; y: number }[]): ScreenBox => ({
      x0: Math.min(...pts.map((p) => p.x)),
      x1: Math.max(...pts.map((p) => p.x)),
      y0: Math.min(...pts.map((p) => p.y)),
      y1: Math.max(...pts.map((p) => p.y)),
    });
    const screenW = (a: ScreenBox, b: ScreenBox) =>
      Math.max(0, Math.max(a.x0 - b.x1, b.x0 - a.x1));
    const screenH = (a: ScreenBox, b: ScreenBox) =>
      Math.max(0, Math.max(a.y0 - b.y1, b.y0 - a.y1));
    const hits = (a: ScreenBox, b: ScreenBox) => screenW(a, b) <= 1e-6 && screenH(a, b) <= 1e-6;
    const margin = (a: ScreenBox, b: ScreenBox) => Math.max(screenW(a, b), screenH(a, b));
    const hudRect = (point: { x: number; y: number }, wPx: number, hPx: number, w: number, h: number): ScreenBox => ({
      x0: point.x - wPx / 2 / w,
      x1: point.x + wPx / 2 / w,
      y0: point.y - hPx / 2 / h,
      y1: point.y + hPx / 2 / h,
    });
    const cardScreen = (x: number, z: number, view: 'top' | 'seat', aspect: number): ScreenBox =>
      boxOf(
        [-1, 1].flatMap((sx) =>
          [-1, 1].map((sz) => {
            const p = rawProject({ x: x + sx * CARD_W / 2, y: TABLE_TOP + 0.008, z: z + sz * CARD_H / 2 }, aspect, view);
            return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
          }),
        ),
      );
    const chipColumn = (
      cx: number,
      cz: number,
      r: number,
      topY: number,
      view: 'top' | 'seat',
      aspect: number,
    ): ScreenBox => {
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        for (const y of [BASE_Y, topY]) {
          const p = rawProject({ x: cx + Math.cos(a) * r, y, z: cz + Math.sin(a) * r }, aspect, view);
          pts.push({ x: (p.x + 1) / 2, y: (1 - p.y) / 2 });
        }
      }
      return boxOf(pts);
    };
    const boardCards = Array.from({ length: 5 }, (_, i) => ({
      name: `tableau-${i}`,
      x: (i - 2) * POKER_BOARD_SPACING,
      z: POKER_BOARD_Z,
    }));
    const selfCards = pokerCardPositions(0, true).map((slot, i) => ({
      name: `joueur-${i}`,
      x: slot.x,
      z: slot.z,
    }));
    const cards = [...boardCards, ...selfCards];

    for (const vp of viewports) {
      const aspect = vp.w / vp.h;
      for (const view of ['top', 'seat'] as const) {
        const where = `${view} ${vp.name}`;
        const hud = pokerHudAnchors(view, aspect);
        const panel = hudRect(hud.panel, hud.compact ? 220 : 360, hud.compact ? 56 : 84, vp.w, vp.h);
        const result = hudRect(hud.result, hud.compact ? 370 : 460, hud.compact ? 48 : 64, vp.w, vp.h);
        const cardBoxes = cards.map((c) => ({ name: c.name, rect: cardScreen(c.x, c.z, view, aspect) }));

        for (const c of cardBoxes) {
          expect(hits(panel, c.rect), `panneau × ${c.name} (${where})`).toBe(false);
          expect(margin(panel, c.rect), `marge panneau × ${c.name} (${where})`).toBeGreaterThan(0.001);
          expect(hits(result, c.rect), `résultat × ${c.name} (${where})`).toBe(false);
          expect(margin(result, c.rect), `marge résultat × ${c.name} (${where})`).toBeGreaterThan(0.001);
        }
        expect(hits(panel, result), `panneau × résultat (${where})`).toBe(false);
        expect(margin(panel, result), `marge panneau × résultat (${where})`).toBeGreaterThan(0.001);

        // Jetons de mise (5 sièges) et jeton du pot : élevée (pile) et faible (jeton agrandi).
        for (const low of [false, true]) {
          const quality = low ? 'faible' : 'élevée';
          const potChips = low
            ? [
                chipColumn(
                  0.05,
                  POKER_POT_Z,
                  POKER_POT_CHIP_RADIUS * POKER_POT_LOW_SCALE,
                  BASE_Y + 0.024 * POKER_POT_LOW_SCALE,
                  view,
                  aspect,
                ),
              ]
            : [0.05, 0.09].map((cx) =>
                chipColumn(cx, POKER_POT_Z, POKER_POT_CHIP_RADIUS, BASE_Y + 6 * 0.026, view, aspect),
              );
          const potBox = boxOf(
            potChips.flatMap((b) => [
              { x: b.x0, y: b.y0 },
              { x: b.x1, y: b.y1 },
            ]),
          );
          for (const c of cardBoxes) {
            expect(hits(potBox, c.rect), `pot × ${c.name} (${quality}, ${where})`).toBe(false);
            expect(margin(potBox, c.rect), `marge pot × ${c.name} (${quality}, ${where})`).toBeGreaterThan(0.0005);
          }
          POKER_BET_SPOTS.forEach((_, seat) => {
            const spot = pokerBetSpot(seat);
            const chip = chipColumn(
              spot.x,
              spot.z,
              POKER_POT_CHIP_RADIUS,
              BASE_Y + 3 * 0.026,
              view,
              aspect,
            );
            for (const c of cardBoxes) {
              expect(hits(chip, c.rect), `mise siège ${seat} × ${c.name} (${quality}, ${where})`).toBe(false);
              expect(margin(chip, c.rect), `marge mise siège ${seat} × ${c.name} (${quality}, ${where})`).toBeGreaterThan(
                0.0005,
              );
            }
            expect(hits(chip, potBox), `mise siège ${seat} × pot (${quality}, ${where})`).toBe(false);
          });
        }
      }
    }
  });

  it('lot 11 — le rendu utilise les ancres HUD et les emplacements de mise dédiés', () => {
    const view = src('src/ui/table/Table3DView.tsx');
    expect(view).toContain("import { pokerHudAnchors } from './pokerHudLayout'");
    expect(view).toContain('at={pkHud.panel}');
    expect(view).toContain('at={pkHud.result}');
    const sync = src('src/three/models/tableSync.ts');
    expect(sync).toContain('export const POKER_SELF_CARD_Z');
    expect(sync).toContain('pokerBetSpot(p.index)');
    expect(sync).toContain('POKER_BET_SPOTS');
    // Les piles de jetons décoratives de la table de poker sont aussi hors des cartes.
    const tables = src('src/three/scenes/rooms/propsTables.ts');
    expect(tables).toContain('addChipStack(kit, g, -1.05, topY, -0.72, 2, 5)');
    expect(tables).toContain('addChipStack(kit, g, 1.05, topY, -0.72, 1, 4)');
    expect(tables).toContain('addChipStack(kit, g, 1.18, topY, -0.08, 0, 3)');
  });

  it('la projection de l’interface (tableScreenPoint) suit le même recul sur mobile', () => {
    const mobile = 390 / 844;
    const edge = tableScreenPoint('poker', { x: 1.22, z: 0.36 }, mobile, 'none', 'top');
    expect(edge.x).toBeGreaterThan(0.02);
    expect(edge.x).toBeLessThan(0.98);
    const desktop = tableScreenPoint('poker', { x: 0, z: 0.56 }, 16 / 9, 'none', 'top');
    expect(desktop.x).toBeCloseTo(0.5, 5);
  });
});

describe('Phase 44 — les cartes 3D se mettent à jour à chaque main', () => {
  type Hand = Parameters<TableGames3D['syncPoker']>[0];
  type Slot = {
    card: { rank: string; suit: string };
    hidden: boolean;
    mesh: THREE.Mesh;
    front: THREE.Material;
    back: THREE.Material;
    phase: string;
    x: number;
    z: number;
  };
  const makeCard = (rank: string, suit: string) => ({ rank, suit }) as never;
  const makeHand = (handNumber: number, community: [string, string][], seats: [string, string][][], extra: Record<string, unknown> = {}) =>
    ({
      handNumber,
      phase: 'betting',
      community: community.map(([r, s]) => makeCard(r, s)),
      players: seats.map((cards, index) => ({
        index,
        id: `p${index}`,
        name: `J${index}`,
        style: 'tight',
        stack: 1000,
        bet: 20,
        totalBet: 20,
        folded: false,
        out: false,
        lastAction: null,
        cards: cards.map(([r, s]) => makeCard(r, s)),
      })),
      ...extra,
    }) as unknown as Hand;
  const cardMap = (games: TableGames3D) => (games as unknown as { cardByKey: Map<string, Slot> }).cardByKey;
  const settle = (games: TableGames3D) => {
    for (let i = 0; i < 90; i++) games.update(0.05);
  };
  const hiddenSeats: [string, string][][] = [
    [['A', '♠'], ['K', '♠']],
    [['Q', '♥'], ['J', '♥']],
    [['10', '♦'], ['9', '♦']],
    [['8', '♣'], ['7', '♣']],
    [['6', '♠'], ['5', '♠']],
  ];

  it('la main 2 remplace les cartes de la main 1 (clés, matériau, texture, position)', () => {
    const games = new TableGames3D([]);
    games.enter('pk-test', 'poker', 0, 0, 0);
    const hand1 = makeHand(1, [['2', '♣'], ['3', '♦']], hiddenSeats);
    games.syncPoker(hand1);
    settle(games);
    const first = cardMap(games);
    expect([...first.keys()]).toContain('c-1-0');
    expect([...first.keys()]).toContain('h-1-0-0');
    expect(first.get('h-1-0-0')?.card).toMatchObject({ rank: 'A', suit: '♠' });
    const oldBoardMat = first.get('c-1-0')!.mesh.material as THREE.Material;
    const oldBoardMap = (oldBoardMat as THREE.MeshBasicMaterial).map;
    const oldHoleMat = first.get('h-1-0-0')!.mesh.material as THREE.Material;

    const hand2 = makeHand(2, [['4', '♥'], ['5', '♥'], ['6', '♥']], [
      [['9', '♠'], ['9', '♦']],
      [['Q', '♥'], ['J', '♥']],
      ...hiddenSeats.slice(2),
    ]);
    games.syncPoker(hand2);
    settle(games);
    const second = cardMap(games);
    // Les clés de l'ancienne main ont disparu, celles de la nouvelle existent.
    expect([...second.keys()].some((k) => k.startsWith('c-1-') || k.startsWith('h-1-'))).toBe(false);
    expect([...second.keys()]).toEqual(expect.arrayContaining(['c-2-0', 'c-2-1', 'c-2-2', 'h-2-0-0', 'h-2-4-0']));
    expect([...second.keys()]).not.toContain('h-2-4-1');
    const newBoard = second.get('c-2-0')!;
    const newHole = second.get('h-2-0-0')!;
    expect(newBoard.card).toMatchObject({ rank: '4', suit: '♥' });
    expect(newHole.card).toMatchObject({ rank: '9', suit: '♠' });
    // Nouvelles cartes visibles : matériau et texture neufs, face tournée vers le haut.
    expect(newBoard.mesh.material).toBe(newBoard.front);
    expect(newBoard.mesh.material).not.toBe(oldBoardMat);
    expect((newBoard.mesh.material as THREE.MeshBasicMaterial).map).not.toBe(oldBoardMap);
    expect(newHole.mesh.material).toBe(newHole.front);
    expect(newHole.mesh.material).not.toBe(oldHoleMat);
    expect(newHole.mesh.rotation.x).toBeCloseTo(-Math.PI / 2, 5);
    // Les 5 cartes du board sont centrées sur le tapis.
    const xs = [0, 1, 2].map((i) => second.get(`c-2-${i}`)!.x);
    expect(xs[0]).toBeLessThan(0);
    expect(xs[1]).toBeCloseTo(0, 5);
    expect(xs[2]).toBeGreaterThan(0);
    // Les cartes des bots non révélées montrent toujours le dos.
    const botCard = second.get('h-2-4-0')!;
    expect(botCard.hidden).toBe(true);
    expect(botCard.mesh.material).toBe(botCard.back);
  });

  it('une clé réutilisée met à jour la carte visible, le retournement et le masquage', () => {
    const games = new TableGames3D([]);
    games.enter('pk-test', 'poker', 0, 0, 0);
    const hand = makeHand(3, [['2', '♣']], hiddenSeats);
    games.syncPoker(hand);
    settle(games);
    const map = cardMap(games);
    const before = map.get('h-3-0-0')!;
    const oldMat = before.mesh.material;
    const oldMap = (oldMat as THREE.MeshBasicMaterial).map;

    // Même main, même clé, carte différente : le matériau et la texture changent immédiatement.
    const changed = makeHand(3, [['2', '♣']], [[['K', '♦'], ['Q', '♦']], ...hiddenSeats.slice(1)]);
    games.syncPoker(changed);
    games.update(0.05);
    const afterChange = map.get('h-3-0-0')!;
    expect(afterChange.card).toMatchObject({ rank: 'K', suit: '♦' });
    expect(afterChange.mesh.material).toBe(afterChange.front);
    expect(afterChange.mesh.material).not.toBe(oldMat);
    expect((afterChange.mesh.material as THREE.MeshBasicMaterial).map).not.toBe(oldMap);
    expect(afterChange.phase).toBe('idle');
    expect(afterChange.mesh.rotation.x).toBeCloseTo(-Math.PI / 2, 5);

    // Carte de bot masquée → révélée à l'abattage (même clé).
    const botKey = 'h-3-1-0';
    expect(map.get(botKey)!.hidden).toBe(true);
    expect(map.get(botKey)!.mesh.material).toBe(map.get(botKey)!.back);
    const showdown = makeHand(3, [['2', '♣']], [[['K', '♦'], ['Q', '♦']], ...hiddenSeats.slice(1)], {
      phase: 'complete',
      outcome: { reveal: [1], winnings: { 0: 40 }, showdown: true, hands: {} },
    });
    games.syncPoker(showdown);
    expect(map.get(botKey)!.hidden).toBe(false);
    settle(games);
    const revealed = map.get(botKey)!;
    expect(revealed.mesh.material).toBe(revealed.front);
    expect(revealed.mesh.rotation.x).toBeCloseTo(-Math.PI / 2, 5);
    // À l'abattage, la seconde carte du bot révélé réapparaît, alignée sans chevauchement.
    const secondCard = map.get('h-3-1-1')!;
    expect(secondCard.hidden).toBe(false);
    expect(Math.abs(secondCard.z - revealed.z)).toBeGreaterThanOrEqual(CARD_H + 0.01);

    // Même main rejouée sans abattage : la carte redevient masquée (dos visible).
    games.syncPoker(makeHand(3, [['2', '♣']], [[['K', '♦'], ['Q', '♦']], ...hiddenSeats.slice(1)]));
    expect(map.get(botKey)!.hidden).toBe(true);
    expect(map.get(botKey)!.mesh.material).toBe(map.get(botKey)!.back);
    expect(map.get(botKey)!.mesh.rotation.x).toBeCloseTo(Math.PI / 2, 5);
  });

  it('la texture des cartes 3D est agrandie et le coin bas-droit est pivoté', () => {
    const tex = src('src/three/materials/roomTextures.ts');
    expect(tex).toContain('export const PLAYING_CARD_TEXTURE = { width: 256, height: 360');
    expect(tex).toContain('ctx.rotate(Math.PI)');
    expect(tex).toContain('return toTexture(c, false, 8)');
    expect(tex).toContain('anisotropy = 4');
  });
});

// ------------------------------------------------------------------ MACHINES À SOUS

function layoutFor(config: SlotMachineConfig, rowCount = 12): PaylineLayout {
  const reels = config.reels;
  const spacing = 0.25;
  const seg = (Math.PI * 2) / rowCount;
  return {
    reelCenters: Array.from({ length: reels }, (_, r) => (r - (reels - 1) / 2) * spacing),
    rowPitch: REEL_RADIUS * seg,
    z: SLOT_PAYLINE_Z,
    halfWidth: (reels === 5 ? 1.24 : 0.76) / 2 - 0.02,
  };
}

describe('Phase 44 — machine à sous : les 3 rangées restent visibles', () => {
  it('le corps de la machine est évidé autour des rouleaux (aucun panneau devant)', () => {
    for (const reels of [3, 5]) {
      const { width, openingW, spacing, boxes } = slotBodyParts(reels);
      expect(width).toBe(reels === 5 ? 1.5 : 1.02);
      expect(openingW).toBeCloseTo(width - 0.26, 5);
      const back = boxes.find((b) => b.name === 'back')!;
      const backFront = back.z + back.d / 2;
      const reelBack = 0.08 - REEL_RADIUS;
      // Le fond est derrière les rouleaux ; le verre et les lignes sont devant.
      expect(backFront).toBeLessThan(reelBack);
      expect(backFront).toBeCloseTo(-0.24, 5);
      expect(SLOT_GLASS_FRONT_Z).toBeGreaterThan(0.08 + REEL_RADIUS);
      expect(SLOT_PAYLINE_Z).toBeGreaterThan(SLOT_GLASS_FRONT_Z);
      const openBottom = 1.42 - SLOT_OPENING_HEIGHT / 2;
      const openTop = 1.42 + SLOT_OPENING_HEIGHT / 2;
      const lintel = boxes.find((b) => b.name === 'lintel')!;
      const base = boxes.find((b) => b.name === 'base')!;
      expect(base.y + base.h / 2).toBeCloseTo(openBottom, 5);
      expect(lintel.y - lintel.h / 2).toBeCloseTo(openTop, 5);
      const left = boxes.find((b) => b.name === 'left')!;
      const right = boxes.find((b) => b.name === 'right')!;
      expect(left.x + left.w / 2).toBeCloseTo(-openingW / 2, 5);
      expect(right.x - right.w / 2).toBeCloseTo(openingW / 2, 5);
      // Aucun bloc de marbre n'occupe l'ouverture devant le fond.
      for (const b of boxes) {
        const coversX = b.x - b.w / 2 < openingW / 2 - 1e-6 && b.x + b.w / 2 > -openingW / 2 + 1e-6;
        const overlapsY = b.y + b.h / 2 > openBottom + 1e-6 && b.y - b.h / 2 < openTop - 1e-6;
        const inFront = b.z + b.d / 2 > backFront + 1e-6;
        if (b.name !== 'back') expect(coversX && overlapsY && inFront, `${reels} rouleaux : ${b.name} obstrue l'ouverture`).toBe(false);
      }
      // Les 3 rangées (pas angulaire du rouleau) tiennent dans l'ouverture.
      const pitch = REEL_RADIUS * ((Math.PI * 2) / 12);
      expect(pitch * 2).toBeLessThan(SLOT_OPENING_HEIGHT - 0.2);
      // Les N rouleaux tiennent dans la largeur d'ouverture.
      for (let r = 0; r < reels; r++) {
        const x = (r - (reels - 1) / 2) * spacing;
        expect(Math.abs(x) + spacing * 0.47).toBeLessThan(openingW / 2);
      }
    }
  });

  it('SlotMachine ne pose plus de barres 3D sur le meuble et garde le panneau pour la mise', () => {
    const machine = src('src/three/models/SlotMachine.ts');
    // Étape 4 : aucune barre lumineuse 3D devant les rouleaux ; la mise et les lignes
    // restent réglées par le pupitre 2D (boutons / schéma de lignes).
    expect(machine).not.toContain('new SlotPaylineOverlay');
    expect(machine).not.toContain('this.paylines');
    expect(machine).toContain('releasePaylines(): void');
    expect(machine).toContain('setPaylines(activeCount: number): void');
    expect(machine).toContain('getPaylineLayout(): PaylineLayout');
    expect(machine).toContain('this.releasePaylines();');
    const game = src('src/game/Game.ts') + src('src/game/GameBase.ts');
    expect(game).toContain('previous?.releasePaylines();');
    expect(machine).toMatch(/constructor\(config: SlotMachineConfig[\s\S]*this\.paylineLayout = /);
    // Le rouleau s'arrête sur `stop` : la tuile du centre est bien celle du résultat.
    expect(machine).toContain('const targetBase = -stop * this.segAngle');
  });

  it('SlotPaylineOverlay place une barre par rouleau (3 et 5) et restaure les lignes actives après le gain', () => {
    for (const config of [cosmicJackpot, royalFive]) {
      const reels = config.reels;
      const layout = layoutFor(config);
      const overlay = new SlotPaylineOverlay(config, layout);
      const perLine = (reels - 1) + reels; // segments + joints
      expect(overlay.group.children.length).toBe(config.paylines.length * perLine);
      const meshesOf = (index: number) => overlay.group.children.slice(index * perLine, (index + 1) * perLine) as THREE.Mesh[];

      // Toutes les lignes sont masquées au départ, puis seules les N premières sont actives.
      for (const m of overlay.group.children as THREE.Mesh[]) expect(m.visible).toBe(false);
      overlay.setActive(3);
      expect(meshesOf(0).every((m) => m.visible)).toBe(true);
      expect(meshesOf(1).every((m) => m.visible)).toBe(true);
      expect(meshesOf(2).every((m) => m.visible)).toBe(true);
      expect(meshesOf(3).some((m) => m.visible)).toBe(false);
      expect((meshesOf(0)[0]!.material as THREE.MeshStandardMaterial).color.getHex()).toBe(0xffe08a);

      // Positions : chaque joint est à x = centre du rouleau (extrémités débordantes) et y = (1 - rangée) × pas.
      const line = config.paylines[1]!; // ligne « Haut » : rangée 0 partout
      const points = paylinePoints(line, layout);
      const expectedY = (1 - line.rows[0]!) * layout.rowPitch;
      const joints = meshesOf(1).slice(reels - 1);
      expect(joints.length).toBe(reels);
      for (let r = 0; r < reels; r++) {
        expect(joints[r]!.position.y).toBeCloseTo(expectedY, 5);
        const expectedX = r === 0 ? -layout.halfWidth : r === reels - 1 ? layout.halfWidth : layout.reelCenters[r]!;
        expect(joints[r]!.position.x).toBeCloseTo(expectedX, 5);
        expect(joints[r]!.position.z).toBeCloseTo(SLOT_PAYLINE_Z, 5);
      }
      expect(points.map((p) => p.x)).toEqual([...layout.reelCenters]);
      // Une ligne en V passe du haut au milieu puis au bas.
      const vLine = config.paylines[3]!;
      const vPts = paylinePoints(vLine, layout);
      vPts.forEach((p, reel) => expect(p.y).toBeCloseTo((1 - vLine.rows[reel]!) * layout.rowPitch, 5));

      // Flash du gain : seule la ligne gagnante brille, puis les lignes actives reviennent.
      overlay.flash([2], false, 1);
      expect(overlay.isFlashing).toBe(true);
      expect(meshesOf(1).every((m) => m.visible)).toBe(true);
      expect(meshesOf(0).some((m) => m.visible)).toBe(false);
      // Un changement de lignes actives pendant le flash est mémorisé sans couper le flash.
      overlay.setActive(5);
      expect(meshesOf(0).some((m) => m.visible)).toBe(false);
      overlay.update(0.5);
      expect(overlay.isFlashing).toBe(true);
      overlay.update(0.6);
      expect(overlay.isFlashing).toBe(false);
      for (let l = 0; l < Math.min(5, config.paylines.length); l++) {
        expect(meshesOf(l).every((m) => m.visible)).toBe(true);
      }
      if (config.paylines.length > 5) expect(meshesOf(5).some((m) => m.visible)).toBe(false);

      // Flash sans ligne gagnante : aucun clignotement, les lignes actives restent affichées.
      overlay.flash([], false, 1);
      expect(overlay.isFlashing).toBe(false);
      expect(meshesOf(0).every((m) => m.visible)).toBe(true);
      overlay.dispose();
    }
  });

  it('le résultat affiché (stops, grille 3 rangées, lignes gagnantes) est cohérent avec le tirage', () => {
    const config = cosmicJackpot;
    const mulberry = (seed: number) => {
      let a = seed >>> 0;
      return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    };
    let outcome: SpinOutcome | null = null;
    for (let seed = 1; seed < 300 && (!outcome || outcome.totalWin === 0); seed++) {
      const res = resolveSpin({
        config,
        balance: 10000,
        jackpotPool: config.jackpot.seed,
        betPerLine: 10,
        activeLines: 3,
        rng: mulberry(seed),
      });
      if (res.ok) outcome = res.outcome;
    }
    expect(outcome).not.toBeNull();
    const o = outcome!;
    expect(o.totalWin).toBeGreaterThan(0);
    expect(o.grid).toEqual(buildGrid(config, o.stops));
    o.grid.forEach((column, reel) => {
      expect(column).toEqual(visibleRows(config.strips[reel]!, o.stops[reel]!));
      expect(column.length).toBe(3);
    });
    const reevaluated = evaluateLines(config, o.grid, o.betPerLine, o.activeLines);
    expect(reevaluated.lineWins).toEqual(o.lineWins);
    expect(reevaluated.total).toBe(o.lineWinTotal);
    const cells = winningCells(o);
    const expectedCells = new Set<string>();
    for (const win of o.lineWins) {
      const line = config.paylines.find((p) => p.id === win.lineId)!;
      expect(line.id).toBeLessThanOrEqual(o.activeLines);
      expect(win.lineName).toBe(line.name);
      win.cells.forEach((cell, i) => {
        expectedCells.add(`${cell.reel}-${cell.row}`);
        expect(cell.row).toBe(line.rows[cell.reel]);
        expect(i).toBe(cell.reel);
        expect(o.grid[cell.reel]![cell.row]).toBe(win.symbol);
      });
      expect(win.amount).toBe(win.multiplier * o.betPerLine);
    }
    expect(new Set(cells.keys())).toEqual(expectedCells);
    // La ligne gagnante est bien dessinée sur la grille de paiement 3D.
    const layout = layoutFor(config);
    const overlay = new SlotPaylineOverlay(config, layout);
    overlay.setActive(o.activeLines);
    overlay.flash(o.lineWins.map((w) => w.lineId), o.jackpotHit);
    const perLine = 5;
    if (o.lineWins.length > 0) {
      const winIndex = config.paylines.findIndex((p) => p.id === o.lineWins[0]!.lineId);
      const meshes = overlay.group.children.slice(winIndex * perLine, (winIndex + 1) * perLine) as THREE.Mesh[];
      expect(meshes.every((m) => m.visible)).toBe(true);
      const win = o.lineWins[0]!;
      const joints = meshes.slice(2);
      win.cells.forEach((cell, reel) => {
        const joint = reel === 0 ? joints[0]! : reel === config.reels - 1 ? joints[config.reels - 1]! : joints[reel]!;
        expect(joint.position.y).toBeCloseTo((1 - cell.row) * layout.rowPitch, 5);
      });
    }
    overlay.dispose();
  });
});

// ------------------------------------------------------------------ UI / CSS / CLÉS REACT

describe('Phase 44 — interface : grille lisible, clés de main et CSS des cartes', () => {
  it('SlotGame affiche la grille des 3 rangées et la ligne gagnante en 3D comme en 2D', () => {
    const game = src('src/ui/slot/SlotGame.tsx');
    expect(game).toContain("import ResultGrid from '../widgets/ResultGrid'");
    expect(game).toContain('data-testid="slot-result-grid"');
    expect(game).toContain('slot__grid-win');
    expect(game).toContain('Aucune ligne gagnante');
    expect(game).toContain('const shownLines = settledOutcome?.activeLines ?? activeLines;');
    expect(game).toContain('${shownLines} ligne');
    const mainGame = src('src/game/Game.ts') + src('src/game/GameBase.ts');
    expect(mainGame).toContain('state.outcome.activeLines');
    expect(mainGame).toContain('slot.outcome.activeLines');
    expect(game).toContain('showGrid');
    expect(game).toContain('buildGrid(config, config.strips.map(() => 0))');
    expect(game).toContain('key={`${spinToken}-${config.id}`}');
    const grid = src('src/ui/widgets/ResultGrid.tsx');
    expect(grid).toContain('outcome?: SpinOutcome | null');
    expect(grid).toContain('grid?: SlotGrid');
    expect(grid).toContain('showWins?: boolean');
  });

  it('les styles gardent la grille de résultat visible sur mobile et lisent les 3 rangées', () => {
    const slot = src('src/styles/slot.css');
    const media = slot.slice(slot.indexOf('@media (max-width: 860px)'));
    expect(media).toContain('.slot__grid-wrap');
    expect(media).toContain('position: static');
    expect(media).toContain('order: 2');
    expect(media).not.toMatch(/\.slot__grid-wrap\s*\{\s*display:\s*none/);
    expect(slot).toContain('.slot__grid-win');
    expect(slot).toContain('.slot--2d .slot__grid-wrap');
    const p40 = src('src/styles/phase40.css');
    expect(p40).toMatch(/\.slot--2d \.slot__last\s*\{[^}]*left:\s*50%/);
  });

  it('les cartes 2D utilisent des variables de coin et d’enseigne cohérentes', () => {
    const p18 = src('src/styles/phase18.css');
    for (const v of ['--pcard-corner-font', '--pcard-corner-inset-y', '--pcard-corner-inset-x', '--pcard-center-suit']) {
      expect(p18).toContain(v);
    }
    expect(p18).toMatch(/\.pcard__corner--tl\s*\{[^}]*top:\s*var\(--pcard-corner-inset-y/);
    expect(p18).toMatch(/\.pcard__corner--br\s*\{[^}]*bottom:\s*var\(--pcard-corner-inset-y/);
    expect(p18).toMatch(/\.pcard__suit--center\s*\{[^}]*font-size:\s*var\(--pcard-center-suit/);
    const t4b = src('src/styles/tables-4b.css');
    expect(t4b).toMatch(/\.pk-seat__cards \.pcard\s*\{[^}]*--pcard-corner-font/);
    expect(t4b).toMatch(/\.pk__community \.pcard\s*\{[^}]*width:\s*2\.2rem;[^}]*height:\s*3\.15rem/);
    expect(t4b).toMatch(/\.pk__self-cards \.pcard\s*\{[^}]*--pcard-corner-font/);
    expect(t4b).toContain('flex-wrap: wrap;');
    const p19 = src('src/styles/phase19.css');
    expect(p19).toContain('.p19-holdem__cards');
    expect(p19).toContain('.p19-seat__cards .pcard');
    expect(p19).toContain('.p19-holdem__board .pcard');
  });

  it('la vue 2D du poker est opaque, sans panneaux qui recouvrent le tapis', () => {
    const p40 = src('src/styles/phase40.css');
    expect(p40).toContain('.table--poker:not(.table--3d)');
    expect(p40).toMatch(/\.table--poker:not\(\.table--3d\) > \.companions/);
    expect(p40).toMatch(/\.table--poker \.table-dock\.pk__dock\s*\{[^}]*position:\s*static/);
    const p41 = src('src/styles/phase41.css');
    expect(p41).toMatch(/body:has\(\.table\) \.p41-ticker/);
    expect(p41).toMatch(/\.table \.table__top\s*\{[^}]*grid-template-areas:\s*'title' 'actions'/);
    expect(p41).toContain('display: none;');
    // Mobile : le voyage rapide ne recouvre plus les actions de l'en-tête de machine.
    expect(p41).toMatch(/body:has\(\.slot\)[^{]*\.hud__fast-travel\s*\{[^}]*display:\s*none/);
  });

  it('toutes les variantes de hold’em re-montent les cartes à chaque main (clés handNumber)', () => {
    for (const file of ['src/ui/table/PokerGame.tsx', 'src/ui/phase28/Holdem4Game.tsx']) {
      const code = src(file);
      const count = code.match(/key=\{`\$\{hand\.handNumber\}-[^`]+`\}/g)?.length ?? 0;
      expect(count, file).toBeGreaterThanOrEqual(2);
    }
    expect(src('src/ui/phase19/HoldemTable.tsx')).toContain('key={`${handNumber}-board-${i}`}');
    const live = src('src/ui/phase41/LiveTournamentView.tsx');
    expect(live).toContain('key={`${hand.handNumber}-h-${i}`}');
    expect(live).toContain('key={`${hand.handNumber}-c-${i}`}');
    expect(live).toContain('key={`${hand.handNumber}-sm-${k}`}');
    const online = src('src/ui/online/OnlineTable.tsx');
    expect(online).toContain('<Poker3DTable');
    // Phase 53 : les cartes du poker multi sont rendues en 3D ; leurs clés
    // portent le numéro de main et les cartes sont purgées à chaque nouvelle main.
    const online3d = src('src/three/online/OnlinePokerScene.ts');
    expect(online3d).toContain('`h-${holeHandNo}-${seat.id}-${j}`');
    expect(online3d).toContain('`b-${poker.handNo}-${i}`');
    expect(online3d).toContain('this.clearCards();');
    const t3d = src('src/ui/table/Table3DView.tsx');
    expect(t3d).toContain('key={`${pokerHand.handNumber}-${i}`}');
    expect(t3d).toContain('is-compact');
    expect(t3d).toContain('POKER_SEAT');
  });

  it('le cadrage 3D du poker transmet le ratio de l’écran à la caméra', () => {
    const game = src('src/game/Game.ts') + src('src/game/GameBase.ts');
    const matches = game.match(/aspect: this\.camera\.aspect/g)?.length ?? 0;
    expect(matches).toBeGreaterThanOrEqual(3);
    expect(game).toContain('this.tableCamera.setAspect(this.camera.aspect)');
    expect(src('src/game/camera/tableCamera.ts')).toContain('setAspect(aspect: number): void');
    const t3d = src('src/ui/table/Table3DView.tsx');
    expect(t3d).toContain("cameraView === 'top' && aspect < 0.68");
    expect(t3d).toContain('is-${cameraView}');
  });
});


// ------------------------------------------------------------------ LOT 12 — MULTI ENTRE AMIS (POKER + BLACKJACK 3D)

type OnlineView = 'top' | 'seat';
interface ScreenBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** Même caméra que OnlinePokerScene / OnlineBlackjackScene (coordonnées écran normalisées 0..1). */
function onlineCamera(view: OnlineView, aspect: number): THREE.PerspectiveCamera {
  const pose = onlineCameraPose(view, aspect);
  const cam = new THREE.PerspectiveCamera(pose.fov, aspect, 0.1, 80);
  cam.up.set(pose.up.x, pose.up.y, pose.up.z);
  cam.position.set(pose.position.x, pose.position.y, pose.position.z);
  cam.lookAt(pose.look.x, pose.look.y, pose.look.z);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  return cam;
}

function onlineProject(cam: THREE.PerspectiveCamera, x: number, y: number, z: number): { x: number; y: number } {
  const v = new THREE.Vector3(x, y, z).project(cam);
  return { x: (v.x + 1) / 2, y: (1 - (v.y + 1) / 2) };
}

function onlineBox(cam: THREE.PerspectiveCamera, pts: Array<[number, number, number]>): ScreenBox {
  const q = pts.map(([x, y, z]) => onlineProject(cam, x, y, z));
  return {
    x0: Math.min(...q.map((p) => p.x)),
    x1: Math.max(...q.map((p) => p.x)),
    y0: Math.min(...q.map((p) => p.y)),
    y1: Math.max(...q.map((p) => p.y)),
  };
}

function screenOverlap(a: ScreenBox, b: ScreenBox): boolean {
  const eps = 1e-6;
  return a.x0 < b.x1 - eps && a.x1 > b.x0 + eps && a.y0 < b.y1 - eps && a.y1 > b.y0 + eps;
}

/** Coins d'une carte à plat, selon la même rotation Y que les cartes 3D. */
function onlineCardPts(cx: number, cz: number, w: number, h: number, rot: number, y = ONLINE_TOP + 0.01): Array<[number, number, number]> {
  const wx = Math.cos(rot);
  const wz = -Math.sin(rot);
  const hx = -Math.sin(rot);
  const hz = -Math.cos(rot);
  const hw = w / 2;
  const hh = h / 2;
  const out: Array<[number, number, number]> = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) out.push([cx + wx * hw * sx + hx * hh * sy, y, cz + wz * hw * sx + hz * hh * sy]);
  }
  return out;
}

function onlineChipColumnBox(cam: THREE.PerspectiveCamera, x: number, z: number, radius: number, topY: number): ScreenBox {
  const pts: Array<[number, number, number]> = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (const y of [ONLINE_TOP + 0.002, topY]) pts.push([x + sx * radius, y, z + sz * radius]);
    }
  }
  return onlineBox(cam, pts);
}

/** Boîtes écran des ancres du HUD en ligne (tailles prudentes, mesurées sur la feuille de style). */
function onlineHudBoxes(view: OnlineView, stage: { w: number; h: number }): { panel: ScreenBox; result: ScreenBox } {
  const aspect = stage.w / stage.h;
  const hud = pokerHudAnchors(view, aspect, 'online');
  const compact = hud.compact;
  const panelSize = compact ? { w: 180, h: 42 } : { w: 230, h: 60 };
  const resultSize = compact ? { w: 285, h: 73 } : { w: 350, h: 107 };
  const compactPanel: ScreenBox = {
    x0: (0.98 * stage.w - panelSize.w) / stage.w,
    x1: 0.98,
    y0: (hud.panel.y * stage.h - panelSize.h / 2) / stage.h,
    y1: (hud.panel.y * stage.h + panelSize.h / 2) / stage.h,
  };
  const at = (pt: { x: number; y: number }, size: { w: number; h: number }): ScreenBox => {
    const cx = pt.x * stage.w;
    const cy = pt.y * stage.h;
    return {
      x0: (cx - size.w / 2) / stage.w,
      x1: (cx + size.w / 2) / stage.w,
      y0: (cy - size.h / 2) / stage.h,
      y1: (cy + size.h / 2) / stage.h,
    };
  };
  return { panel: compact ? compactPanel : at(hud.panel, panelSize), result: at(hud.result, resultSize) };
}

const ONLINE_STAGES: Record<'desktop' | 'mobile', { w: number; h: number }> = {
  // Dimensions réelles relevées sur le site : bureau 1280×800, mobile 390×844.
  desktop: { w: 905, h: 510 },
  mobile: { w: 301, h: 320 },
};

describe('Lot 12 — poker 3D entre amis : projection écran sans recouvrement', () => {
  it('cartes du joueur, tableau, mains adverses, mises, pot et HUD sont disjoints (deux vues, deux qualités, bureau/mobile)', () => {
    const cardW = ONLINE_CARD_W;
    const cardH = ONLINE_CARD_H;
    for (const quality of ['high', 'low'] as const) {
      for (const [sizeName, stage] of Object.entries(ONLINE_STAGES)) {
        for (const view of ['top', 'seat'] as OnlineView[]) {
          const cam = onlineCamera(view, stage.w / stage.h);
          const where = `${sizeName} ${view} ${quality}`;
          // 2 cartes du joueur local + les 5 cartes du tableau + une carte cachée par adversaire.
          const selfPts = onlineHoleCardPositions(0).flatMap((sp) => onlineCardPts(sp.x, sp.z, cardW, cardH, 0));
          const self = onlineBox(cam, selfPts);
          const board = onlineBox(
            cam,
            ONLINE_BOARD_POSITIONS.flatMap((p) => onlineCardPts(p.x, p.z, cardW, cardH, 0, p.y)),
          );
          const opponents = ONLINE_SLOT_POSITIONS.slice(1).map((_, k) => {
            const slot = k + 1;
            const c = onlineHoleSpot(slot);
            const sc = onlineHoleCardScale(slot);
            return onlineBox(cam, onlineCardPts(c.x, c.z, cardW * sc, cardH * sc, onlineHoleCardRot(slot)));
          });
          const potR = 0.055;
          // Grille 3 × 3 du pot, 7 niveaux de jetons au maximum.
          const potPts: Array<[number, number, number]> = [];
          for (const dx of [-0.115, 0, 0.115]) {
            for (const dz of [-0.1, 0, 0.1]) {
              for (const sx of [-1, 1]) {
                for (const sz of [-1, 1]) {
                  for (const y of [ONLINE_TOP + 0.014, ONLINE_TOP + 0.014 + 6 * 0.025 + 0.012]) {
                    potPts.push([ONLINE_POT_X + dx + sx * potR, y, ONLINE_POT_Z + dz + sz * potR]);
                  }
                }
              }
            }
          }
          const pot = onlineBox(cam, potPts);
          const bets = ONLINE_SLOT_POSITIONS.map((_, slot) => {
            const b = onlineBetSpot(slot);
            return onlineChipColumnBox(cam, b.x, b.z, potR, ONLINE_TOP + 0.014 + 6 * 0.025 + 0.012);
          });
          const cards = [
            { name: 'joueur', box: self },
            { name: 'tableau', box: board },
            ...opponents.map((box, i) => ({ name: `adversaire-${i + 1}`, box })),
          ];

          // Le pot (chips) est derrière le tableau, le tableau devant les cartes du joueur.
          expect(screenOverlap(pot, board), `pot × tableau ${where}`).toBe(false);
          expect(screenOverlap(board, self), `tableau × joueur ${where}`).toBe(false);
          // Aucun jeton de mise ne coupe une carte, le tableau, le pot ou le joueur.
          bets.forEach((bet, slot) => {
            for (const c of cards) expect(screenOverlap(bet, c.box), `mise ${slot} × ${c.name} ${where}`).toBe(false);
            expect(screenOverlap(bet, pot), `mise ${slot} × pot ${where}`).toBe(false);
          });
          // Les 5 cartes du tableau restent disjointes au sol : voir pokerTableLayout.test.ts.

          // Panneau de main et bandeau de résultat : hors des cartes, des mises et du pot.
          const hud = onlineHudBoxes(view, stage);
          for (const [name, box] of Object.entries(hud)) {
            for (const c of cards) expect(screenOverlap(box, c.box), `${name} × ${c.name} ${where}`).toBe(false);
            expect(screenOverlap(box, pot), `${name} × pot ${where}`).toBe(false);
            bets.forEach((bet, slot) => expect(screenOverlap(box, bet), `${name} × mise ${slot} ${where}`).toBe(false));
            expect(box.x0 >= -1e-6 && box.x1 <= 1 + 1e-6 && box.y0 >= -1e-6 && box.y1 <= 1 + 1e-6, `${name} hors écran ${where} ${JSON.stringify(box)}`).toBe(true);
          }
          expect(screenOverlap(hud.panel, hud.result), `panneau × résultat ${where}`).toBe(false);
        }
      }
    }
  });

  it('lot 13 — les étiquettes tiennent dans le cadre, sans recouvrir les cartes, à 1024 et 390 px', () => {
    const stages = [
      { name: '1024', w: 661, h: 413 },
      { name: '1024 réel', w: 628, h: 393 },
      { name: '390', w: 334, h: 320 },
      { name: '390 réel', w: 301, h: 320 },
    ];
    for (const stage of stages) {
      const compact = stage.w < 520 || stage.h < 380;
      const labelW = Math.min(190, stage.w * 0.31);
      const labelH = compact ? 34 : 36;
      for (const view of ['top', 'seat'] as OnlineView[]) {
        const cam = onlineCamera(view, stage.w / stage.h);
        const anchors = onlineSeatLabelAnchors(stage.w, stage.h, [1, 2, 3, 4, 5]);
        expect(anchors.map((a) => a.slot).sort()).toEqual([0, 1, 2, 3, 4, 5]);
        const labelBoxes = anchors.map((a) => ({
          slot: a.slot,
          box: {
            x0: (a.x - labelW / 2) / stage.w,
            x1: (a.x + labelW / 2) / stage.w,
            y0: (a.y - labelH / 2) / stage.h,
            y1: (a.y + labelH / 2) / stage.h,
          },
        }));
        for (const l of labelBoxes) {
          expect(l.box.x0 >= -1e-6 && l.box.x1 <= 1 + 1e-6, `étiquette ${l.slot} hors largeur ${view} ${stage.name}`).toBe(true);
          expect(l.box.y0 >= -1e-6 && l.box.y1 <= 1 + 1e-6, `étiquette ${l.slot} hors hauteur ${view} ${stage.name}`).toBe(true);
        }
        for (let i = 0; i < labelBoxes.length; i++) {
          for (let j = i + 1; j < labelBoxes.length; j++) {
            expect(screenOverlap(labelBoxes[i]!.box, labelBoxes[j]!.box), `étiquettes ${i} × ${j} ${view} ${stage.name}`).toBe(false);
          }
        }
        const cardW = ONLINE_CARD_W;
        const cardH = ONLINE_CARD_H;
        const cards = [
          ...onlineHoleCardPositions(0).map((c, i) => ({
            name: `joueur-${i}`,
            box: onlineBox(cam, onlineCardPts(c.x, c.z, cardW, cardH, 0)),
          })),
          ...ONLINE_BOARD_POSITIONS.map((p, i) => ({
            name: `tableau-${i}`,
            box: onlineBox(cam, onlineCardPts(p.x, p.z, cardW, cardH, 0, p.y)),
          })),
          ...[1, 2, 3, 4, 5].flatMap((slot) => {
            const sc = onlineHoleCardScale(slot);
            return onlineHoleCardPositions(slot).map((c, i) => ({
              name: `adversaire-${slot}-${i}`,
              box: onlineBox(cam, onlineCardPts(c.x, c.z, cardW * sc, cardH * sc, onlineHoleCardRot(slot))),
            }));
          }),
        ];
        for (const l of labelBoxes) {
          for (const c of cards) {
            expect(screenOverlap(l.box, c.box), `étiquette ${l.slot} × ${c.name} ${view} ${stage.name} ${JSON.stringify({ l: l.box, c: c.box })}`).toBe(false);
          }
          // La bande du HUD en haut ne recouvre pas les étiquettes.
          const hudTop = compact ? 36 / stage.h : 44 / stage.h;
          expect(screenOverlap(l.box, { x0: 0, x1: 1, y0: 0, y1: hudTop }), `étiquette ${l.slot} × HUD ${view} ${stage.name}`).toBe(false);
        }
      }
    }
  });

  it('le tableau de 3, 4 ou 5 cartes reste centré et au-dessus du pot, derrière les cartes du joueur', () => {
    for (const count of [3, 4, 5]) {
      const spots = onlineBoardCardSpots(count);
      expect(spots).toHaveLength(count);
      expect(Math.abs(spots.reduce((sum, p) => sum + p.x, 0))).toBeLessThan(1e-6);
      for (const p of spots) {
        expect(p.z).toBeCloseTo(ONLINE_POT_Z + 0.56, 6); // 0.14 = -0.42 + 0.56 (mêmes lignes que le solo)
        expect(p.z).toBeGreaterThan(ONLINE_POT_Z + 0.155);
        expect(p.z).toBeLessThan(ONLINE_SELF_CARD_Z - ONLINE_CARD_H / 2);
      }
    }
    // Lot 13 : cartes du joueur local devant son siège, hors de l'anneau de mise.
    expect(onlineHoleCardPositions(0)[0]!.z).toBeCloseTo(ONLINE_SELF_CARD_Z, 6);
    expect(ONLINE_SELF_CARD_Z).toBeGreaterThan(0.8 + ONLINE_CARD_H / 2);
    expect(onlineBetSpot(0)).toEqual({ x: 0.62, z: 0.92 });
  });

  it('les sources en ligne utilisent les repères partagés et les ancres HUD', () => {
    const pokerUi = src('src/ui/online/Poker3DTable.tsx');
    const bjUi = src('src/ui/online/Blackjack3DTable.tsx');
    expect(pokerUi).toContain("pokerHudAnchors(cameraView, aspect, 'online')");
    // Lot 13 : une seule représentation des cartes locales (sur le tapis), pas de boîte HUD en doublon.
    expect(pokerUi).not.toContain('data-testid="p2p-poker-hand"');
    expect(bjUi).not.toContain('data-testid="p2p-bj-hand"');
    expect(pokerUi).toContain('p2p-poker-result');
    expect(pokerUi).toContain('data-testid="p2p-poker-replay"');
    expect(pokerUi).toContain('table:replay');
    expect(bjUi).toContain("pokerHudAnchors(cameraView, aspect, 'online')");
    expect(bjUi).toContain('p2p-bj-result');
    expect(bjUi).toContain('data-testid="p2p-bj-dealer-total"');
    expect(bjUi).toContain('data-testid="p2p-bj-replay"');
    expect(bjUi).toContain('table:replay');
    const layout = src('src/three/online/pokerTableLayout.ts');
    expect(layout).toContain('POKER_BET_SPOTS');
    expect(layout).toContain('POKER_BOARD_Z');
    expect(layout).toContain('POKER_POT_Z');
    expect(layout).toContain('POKER_SELF_CARD_Z');
    expect(layout).toContain('bjDealerSpots');
    expect(layout).toContain('bjPlayerCardSpots');
    const bj = src('src/three/online/OnlineBlackjackScene.ts');
    expect(bj).toContain('bjDealerSpots');
    expect(bj).toContain('bjPlayerCardSpots');
    // Lot 12, point 4 : le pupitre et le sabot du croupier reculent de 6 cm.
    const tables = src('tools/blender/tables.py');
    expect(tables).toContain('Lot 12 : pupitre et sabot reculés de 6 cm');
    expect(tables).toContain('loc=(0, -radius + 0.06, 0.96)');
    expect(tables).toContain('loc=(0.0, -radius + 0.09, 1.058)');
  });
});

describe('Lot 12 — blackjack 3D entre amis : cartes, croupier, panneau et jetons sans recouvrement', () => {
  it('lot 13 — les étiquettes ne recouvrent ni les cartes des joueurs ni celles du croupier à 1024 et 390 px', () => {
    const stages = [
      { name: '1024', w: 661, h: 413 },
      { name: '1024 réel', w: 628, h: 393 },
      { name: '390', w: 334, h: 320 },
      { name: '390 réel', w: 301, h: 320 },
    ];
    for (const stage of stages) {
      const compact = stage.w < 520 || stage.h < 380;
      const labelW = Math.min(190, stage.w * 0.31);
      const labelH = compact ? 34 : 36;
      for (const view of ['top', 'seat'] as OnlineView[]) {
        const cam = onlineCamera(view, stage.w / stage.h);
        const labelBoxes = onlineSeatLabelAnchors(stage.w, stage.h, [1, 2, 3, 4, 5]).map((a) => ({
          slot: a.slot,
          box: {
            x0: (a.x - labelW / 2) / stage.w,
            x1: (a.x + labelW / 2) / stage.w,
            y0: (a.y - labelH / 2) / stage.h,
            y1: (a.y + labelH / 2) / stage.h,
          },
        }));
        const cardW = ONLINE_CARD_W;
        const cardH = ONLINE_CARD_H;
        const dealer = onlineBox(
          cam,
          bjDealerSpots(5).flatMap((sp, i) =>
            onlineCardPts(sp.x, sp.z, cardW * sp.scale, cardH * sp.scale, sp.rot, sp.y + i * 0.001),
          ),
        );
        const playerCards = [0, 1, 2, 3, 4, 5].flatMap((slot) => {
          const spots = bjPlayerCardSpots(slot, 2);
          return spots.map((sp, i) => ({
            name: `joueur-${slot}-${i}`,
            box: onlineBox(cam, onlineCardPts(sp.x, sp.z, cardW * sp.scale, cardH * sp.scale, sp.rot)),
          }));
        });
        for (const l of labelBoxes) {
          expect(l.box.x0 >= -1e-6 && l.box.x1 <= 1 + 1e-6, `étiquette ${l.slot} hors largeur ${view} ${stage.name}`).toBe(true);
          expect(screenOverlap(l.box, dealer), `étiquette ${l.slot} × croupier ${view} ${stage.name}`).toBe(false);
          for (const c of playerCards) {
            expect(screenOverlap(l.box, c.box), `étiquette ${l.slot} × ${c.name} ${view} ${stage.name}`).toBe(false);
          }
        }
      }
    }
  });

  it('les cartes du joueur (2 à 4) et du croupier (5) sont espacées au sol', () => {
    for (const count of [2, 3, 4]) {
      const spots = bjPlayerCardSpots(0, count);
      expect(spots).toHaveLength(count);
      const w = ONLINE_CARD_W * spots[0]!.scale;
      for (let i = 0; i < count; i++) {
        for (let j = i + 1; j < count; j++) {
          const a = spots[i]!;
          const b = spots[j]!;
          // Cartes du joueur local alignées sur X, jamais empilées.
          expect(a.z).toBeCloseTo(ONLINE_SELF_CARD_Z, 6);
          expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(w + 0.019);
        }
      }
    }
    const dealer = bjDealerSpots(5);
    expect(dealer).toHaveLength(5);
    for (const d of dealer) expect(d.z).toBeCloseTo(dealer[0]!.z, 6);
    for (let i = 1; i < dealer.length; i++) {
      expect(dealer[i]!.x - dealer[i - 1]!.x).toBeGreaterThan(ONLINE_CARD_W * dealer[0]!.scale + 0.02);
    }
    // L'adversaire dévoilé garde aussi 2 cartes séparées, même avec 4 cartes.
    for (let slot = 1; slot < ONLINE_SLOT_POSITIONS.length; slot++) {
      const spots = bjPlayerCardSpots(slot, 4);
      const w = ONLINE_CARD_W * spots[0]!.scale;
      for (let i = 1; i < spots.length; i++) {
        expect(Math.hypot(spots[i]!.x - spots[i - 1]!.x, spots[i]!.z - spots[i - 1]!.z)).toBeGreaterThan(w + 0.019);
      }
    }
  });

  it('cartes du joueur, cartes du croupier, mises, panneau de main et résultat sont disjoints (deux vues, deux qualités, bureau/mobile)', () => {
    const cardW = ONLINE_CARD_W;
    const cardH = ONLINE_CARD_H;
    for (const quality of ['high', 'low'] as const) {
      for (const [sizeName, stage] of Object.entries(ONLINE_STAGES)) {
        for (const view of ['top', 'seat'] as OnlineView[]) {
          const cam = onlineCamera(view, stage.w / stage.h);
          const where = `${sizeName} ${view} ${quality}`;
          // Main locale à 4 cartes et croupier à 5 cartes : cas large.
          const playerSpots = bjPlayerCardSpots(0, 4);
          const self = onlineBox(
            cam,
            playerSpots.flatMap((sp, i) =>
              onlineCardPts(sp.x, sp.z, cardW * sp.scale, cardH * sp.scale, sp.rot, ONLINE_TOP + 0.009 + i * 0.0014),
            ),
          );
          const dealerSpots = bjDealerSpots(5);
          const dealer = onlineBox(
            cam,
            dealerSpots.flatMap((sp, i) =>
              onlineCardPts(sp.x, sp.z, cardW * sp.scale, cardH * sp.scale, sp.rot, sp.y + i * 0.001),
            ),
          );
          expect(screenOverlap(self, dealer), `joueur × croupier ${where}`).toBe(false);
          const bets = ONLINE_SLOT_POSITIONS.map((_, slot) => {
            const b = bjBetSpot(slot);
            return onlineChipColumnBox(cam, b.x, b.z, 0.055, ONLINE_TOP + 0.016 + 6 * 0.025 + 0.012);
          });
          bets.forEach((bet, slot) => {
            expect(screenOverlap(bet, self), `mise ${slot} × joueur ${where}`).toBe(false);
            expect(screenOverlap(bet, dealer), `mise ${slot} × croupier ${where}`).toBe(false);
          });
          const hud = onlineHudBoxes(view, stage);
          const elements = [
            { name: 'joueur', box: self },
            { name: 'croupier', box: dealer },
            ...bets.map((box, slot) => ({ name: `mise-${slot}`, box })),
          ];
          for (const [name, box] of Object.entries(hud)) {
            // Au résultat, les jetons de mise sont déjà ramassés ou payés : le bandeau ne croise
            // que les cartes du joueur et du croupier ; le panneau de main, toujours affiché,
            // ne croise ni les cartes ni les jetons.
            const targets = name === 'result' ? elements.filter((el) => !el.name.startsWith('mise-')) : elements;
            for (const el of targets) expect(screenOverlap(box, el.box), `${name} × ${el.name} ${where}`).toBe(false);
            expect(box.x0 >= -1e-6 && box.x1 <= 1 + 1e-6 && box.y0 >= -1e-6 && box.y1 <= 1 + 1e-6, `${name} hors écran ${where} ${JSON.stringify(box)}`).toBe(true);
          }
          expect(screenOverlap(hud.panel, hud.result), `panneau × résultat ${where}`).toBe(false);
        }
      }
    }
  });
});
