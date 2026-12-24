// @ts-expect-error — les types Node ne sont pas installés dans ce projet front.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { pokerCardPositions as soloCardPositions, POKER_SEAT_POS } from '../../three/models/tableSync';
import { onlineCameraPose } from '../../three/online/pokerTableLayout';
import {
  BOARD_CARD_POSITIONS,
  CARD_H,
  CARD_W,
  POT_X,
  POT_Z,
  SLOT_POSITIONS,
  holeCardPositions,
  holeCardRot,
  holeCardScale,
  holeSpot,
  onlineHoleCardSpots,
  slotCenter,
} from '../../three/online/pokerTableLayout';
import { packSeatLabels } from '../../ui/online/seatLabelLayout';

function src(path: string): string {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
}

type P = { x: number; z: number };

/** Coins d'une carte à plat (largeur tangente au siège, hauteur vers le centre). */
function cardCorners(slot: number, index: number): P[] {
  const c = holeCardPositions(slot)[index]!;
  const scale = holeCardScale(slot);
  const rot = holeCardRot(slot);
  const wx = Math.cos(rot);
  const wz = -Math.sin(rot);
  const hx = -Math.sin(rot);
  const hz = -Math.cos(rot);
  const hw = (CARD_W * scale) / 2;
  const hh = (CARD_H * scale) / 2;
  return [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ].map(([sx, sz]) => ({
    x: c.x + wx * hw * (sx as number) + hx * hh * (sz as number),
    z: c.z + wz * hw * (sx as number) + hz * hh * (sz as number),
  }));
}

function boardCorners(i: number): P[] {
  const p = BOARD_CARD_POSITIONS[i]!;
  return [
    { x: p.x - CARD_W / 2, z: p.z - CARD_H / 2 },
    { x: p.x + CARD_W / 2, z: p.z - CARD_H / 2 },
    { x: p.x + CARD_W / 2, z: p.z + CARD_H / 2 },
    { x: p.x - CARD_W / 2, z: p.z + CARD_H / 2 },
  ];
}

function polysOverlap(a: P[], b: P[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i]!;
      const p2 = poly[(i + 1) % poly.length]!;
      const nx = -(p2.z - p1.z);
      const nz = p2.x - p1.x;
      const proj = (pts: P[]) => pts.map((p) => p.x * nx + p.z * nz);
      const pa = proj(a);
      const pb = proj(b);
      if (Math.max(...pa) <= Math.min(...pb) + 1e-6 || Math.max(...pb) <= Math.min(...pa) + 1e-6) return false;
    }
  }
  return true;
}

function pointInPoly(p: P, poly: P[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

function project(pose: ReturnType<typeof onlineCameraPose>, aspect: number, p: P): P {
  const cam = new THREE.PerspectiveCamera(pose.fov, aspect, 0.1, 120);
  cam.up.set(pose.up.x, pose.up.y, pose.up.z);
  cam.position.set(pose.position.x, pose.position.y, pose.position.z);
  cam.lookAt(pose.look.x, pose.look.y, pose.look.z);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  const v = new THREE.Vector3(p.x, 0.94, p.z).project(cam);
  return { x: (v.x + 1) * 0.5, z: (v.y + 1) * 0.5 };
}

function crownQuad(slot: number): P[] {
  const p = slotCenter(slot);
  const len = Math.hypot(p.x, p.z) || 1;
  const u = { x: -p.x / len, z: -p.z / len }; // vers le centre de la table
  const t = { x: -u.z, z: u.x }; // tangente au siège
  const at = (depth: number, lat: number): P => ({
    x: p.x + u.x * depth + t.x * lat,
    z: p.z + u.z * depth + t.z * lat,
  });
  return [at(0.14, -0.4), at(0.62, -0.4), at(0.62, 0.4), at(0.14, 0.4)];
}

describe('Lot 16 — cartes des adversaires et étiquettes sur petits écrans', () => {
  it('chaque joueur (solo et en ligne) a deux cartes devant son siège, masquées ou dévoilées', () => {
    for (let seat = 0; seat < POKER_SEAT_POS.length; seat++) {
      expect(soloCardPositions(seat, false)).toHaveLength(2);
      expect(soloCardPositions(seat, true)).toHaveLength(2);
      const [a, b] = soloCardPositions(seat, false);
      expect(Math.hypot(a!.x - b!.x, a!.z - b!.z)).toBeGreaterThan(0.2);
    }
    for (let slot = 0; slot < SLOT_POSITIONS.length; slot++) {
      const hidden = onlineHoleCardSpots(slot, false);
      const revealed = onlineHoleCardSpots(slot, true);
      expect(hidden).toHaveLength(2);
      expect(revealed).toHaveLength(2);
      const scale = holeCardScale(slot);
      const dist = Math.hypot(hidden[0]!.x - hidden[1]!.x, hidden[0]!.z - hidden[1]!.z);
      expect(dist).toBeGreaterThan(CARD_W * scale);
      const mid = { x: (hidden[0]!.x + hidden[1]!.x) / 2, z: (hidden[0]!.z + hidden[1]!.z) / 2 };
      expect(mid.x).toBeCloseTo(holeSpot(slot).x, 6);
      expect(mid.z).toBeCloseTo(holeSpot(slot).z, 6);
      expect(polysOverlap(cardCorners(slot, 0), cardCorners(slot, 1))).toBe(false);
    }
  });

  it('la position projetee de chaque paire de cartes tombe dans la couronne devant son siege', () => {
    const views: Array<{ aspect: number; label: string }> = [
      { aspect: 667 / 368, label: 'bureau 1024' },
      { aspect: 378 / 596, label: 'portrait 390' },
      { aspect: 832 / 250, label: 'paysage 844x390' },
    ];
    for (const view of ['top', 'seat'] as const) {
      for (const { aspect, label } of views) {
        const pose = onlineCameraPose(view, aspect, 'poker');
        for (let slot = 0; slot < SLOT_POSITIONS.length; slot++) {
          const crown = crownQuad(slot).map((p) => project(pose, aspect, p));
          const spots = onlineHoleCardSpots(slot, false);
          const projected = spots.map((p) => project(pose, aspect, p));
          for (const p of projected) {
            expect(pointInPoly(p, crown), `slot ${slot} ${view} ${label}`).toBe(true);
          }
          const pairMid = {
            x: (projected[0]!.x + projected[1]!.x) / 2,
            z: (projected[0]!.z + projected[1]!.z) / 2,
          };
          expect(pointInPoly(pairMid, crown), `paire slot ${slot} ${view} ${label}`).toBe(true);
        }
      }
    }
  });

  it('aucune carte ne chevauche le pot, le tableau ou une autre paire, et aucune ne sort du tapis', () => {
    const board = BOARD_CARD_POSITIONS.map((_, i) => boardCorners(i));
    const pot = { x: POT_X, z: POT_Z };
    const potRadius = 0.2;
    const all: P[][] = [];
    for (let slot = 0; slot < SLOT_POSITIONS.length; slot++) {
      const pair = [cardCorners(slot, 0), cardCorners(slot, 1)];
      for (const poly of pair) {
        for (const p of poly) {
          expect((p.x / 2.0) ** 2 + (p.z / 1.38) ** 2, `carte hors feutre slot ${slot}`).toBeLessThan(0.99);
        }
        expect(pointInPoly(pot, poly) || poly.some((p) => Math.hypot(p.x - pot.x, p.z - pot.z) < potRadius), `pot chevauche slot ${slot}`).toBe(false);
        for (let i = 0; i < board.length; i++) {
          expect(polysOverlap(poly, board[i]!), `tableau ${i} chevauche slot ${slot}`).toBe(false);
        }
        for (const other of all) {
          expect(polysOverlap(poly, other), `paires qui se chevauchent au slot ${slot}`).toBe(false);
        }
      }
      all.push(...pair);
    }
  });

  it('a 390x844 les 5 etiquettes sont dans une seule rangee compacte, sans chevauchement ni sortie de cadre', () => {
    // 5 sièges = 4 adversaires + l'étiquette locale ; largeur mesurée compacte 68 px.
    const inputs = [
      { slot: 0, x: 60, y: 560, w: 68, h: 27 },
      { slot: 4, x: 100, y: 100, w: 68, h: 27 },
      { slot: 3, x: 200, y: 100, w: 68, h: 27 },
      { slot: 5, x: 300, y: 100, w: 68, h: 27 },
      { slot: 1, x: 150, y: 100, w: 68, h: 27 },
    ];
    const placed = packSeatLabels(inputs, { width: 378, height: 596, top: 40 });
    const opp = placed.filter((p) => p.slot !== 0);
    expect(opp).toHaveLength(4);
    expect(new Set(opp.map((p) => p.y)).size).toBe(1);
    for (const p of placed) {
      const input = inputs.find((x) => x.slot === p.slot)!;
      expect(p.x - input.w / 2).toBeGreaterThanOrEqual(0);
      expect(p.x + input.w / 2).toBeLessThanOrEqual(378.01);
      expect(p.y - input.h / 2).toBeGreaterThanOrEqual(40);
    }
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i]!;
        const b = placed[j]!;
        const ai = inputs.find((x) => x.slot === a.slot)!;
        const bi = inputs.find((x) => x.slot === b.slot)!;
        expect(
          Math.abs(a.x - b.x) < (ai.w + bi.w) / 2 && Math.abs(a.y - b.y) < (ai.h + bi.h) / 2,
          `slots ${a.slot}/${b.slot}`,
        ).toBe(false);
      }
    }
  });

  it('les styles empilent les etiquettes au-dessus de la scene et compactent le paysage', () => {
    const css = src('src/styles/poker3d.css');
    // Calque des étiquettes au-dessus du canvas 3D (bug 390 : étiquettes derrière la scène).
    expect(css).toMatch(/\.p3d__canvas\s*\{[^}]*z-index:\s*0/);
    expect(css).toMatch(/\.p3d__seat\s*\{[^}]*z-index:\s*7/);
    expect(css).toMatch(/\.p3d__hud\s*\{[^}]*z-index:\s*8/);
    // Étiquettes compactes (nom tronqué + pile) et paysage sur toute la hauteur.
    expect(css).toContain('max-width: 68px');
    expect(css).toContain('flex-direction: row');
    expect(css).toContain('min-height: 130px !important');
    // Copie : retour visuel et champ de repli sélectionnable.
    const parts = src('src/ui/online/parts.tsx');
    expect(parts).toContain('useCopyFeedback');
    expect(parts).toContain('Lien copié ✓');
    expect(parts).toContain('Code copié ✓');
    expect(parts).toContain('online-copy-feedback');
    expect(parts).toContain('online-copy-feedback--manual');
    for (const file of ['src/ui/online/OnlineTable.tsx', 'src/ui/online/Poker3DTable.tsx', 'src/ui/online/Blackjack3DTable.tsx']) {
      const ui = src(file);
      expect(ui).toContain('useCopyFeedback');
      expect(ui).toContain('CopyFeedback');
    }
  });
});
