import { describe, expect, it } from 'vitest';
import {
  BOARD_CARD_POSITIONS,
  CARD_H,
  CARD_W,
  DEALER_X,
  DEALER_Z,
  FELT_RX,
  FELT_RZ,
  POKER3D_TOP,
  POT_X,
  POT_Z,
  SLOT_ORDER,
  SLOT_POSITIONS,
  betSpot,
  holeCardPositions,
  holeCardRot,
  holeCardScale,
  pileOffset,
  seatFacing,
  slotCenter,
  slotForSeat,
  stackOffset,
  stackSpot,
} from '../pokerTableLayout';

type P = { x: number; z: number };

/** Coins d'une carte posée à plat : largeur selon la tangente, hauteur selon la direction du siège. */
function cardCorners(slot: number, index: number): P[] {
  const c = holeCardPositions(slot)[index]!;
  const scale = holeCardScale(slot);
  const rot = holeCardRot(slot);
  // Axes locaux de la carte dans le plan (x, z).
  const wx = Math.cos(rot);
  const wz = -Math.sin(rot);
  const hx = -Math.sin(rot);
  const hz = -Math.cos(rot);
  const hw = (CARD_W * scale) / 2;
  const hh = (CARD_H * scale) / 2;
  const out: P[] = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      out.push({ x: c.x + wx * hw * sx + hx * hh * sy, z: c.z + wz * hw * sx + hz * hh * sy });
    }
  }
  return out;
}

function rectCorners(x: number, z: number, w: number, h: number): P[] {
  return [
    { x: x - w / 2, z: z - h / 2 },
    { x: x + w / 2, z: z - h / 2 },
    { x: x + w / 2, z: z + h / 2 },
    { x: x - w / 2, z: z + h / 2 },
  ];
}

function axes(poly: P[]): P[] {
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    return { x: -dz, z: dx };
  });
}

/** Chevauchement strict de deux polygones convexes (théorème de séparation des axes). */
function polysOverlap(a: P[], b: P[]): boolean {
  const eps = 1e-6;
  for (const ax of [...axes(a), ...axes(b)]) {
    const la = Math.hypot(ax.x, ax.z) || 1;
    const nx = ax.x / la;
    const nz = ax.z / la;
    const pa = a.map((p) => p.x * nx + p.z * nz);
    const pb = b.map((p) => p.x * nx + p.z * nz);
    if (Math.max(...pa) <= Math.min(...pb) + eps || Math.max(...pb) <= Math.min(...pa) + eps) return false;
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

function segDist(p: P, a: P, b: P): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2));
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

function polyCircleOverlap(poly: P[], c: P, radius: number): boolean {
  if (pointInPoly(c, poly)) return true;
  for (let i = 0; i < poly.length; i++) {
    if (segDist(c, poly[i]!, poly[(i + 1) % poly.length]!) < radius - 1e-6) return true;
  }
  return false;
}

const POT_HALF = { x: 0.17, z: 0.155 };
const CHIP_R = 0.055;

describe('Phase 53 — table de poker 3D « entre amis » (repères)', () => {
  it('les 5 cartes du tableau sont droites, côte à côte, espacées et à leur place définitive', () => {
    expect(BOARD_CARD_POSITIONS).toHaveLength(5);
    for (let i = 0; i < BOARD_CARD_POSITIONS.length; i++) {
      const p = BOARD_CARD_POSITIONS[i]!;
      // Même ligne (z constant) : jamais empilées ni tournées à 90°.
      expect(p.z).toBeCloseTo(-0.36, 6);
      expect(p.x).toBeCloseTo((i - 2) * 0.4, 6);
      expect(p.y).toBeGreaterThan(POKER3D_TOP);
      if (i > 0) {
        const prev = BOARD_CARD_POSITIONS[i - 1]!;
        const gap = p.x - prev.x - CARD_W;
        expect(gap).toBeGreaterThan(0.03);
        expect(p.x - prev.x).toBeCloseTo(0.4, 6);
      }
    }
  });

  it('le joueur local est toujours au sud et chaque siège occupe un emplacement unique', () => {
    for (let n = 2; n <= 6; n++) {
      const slots = Array.from({ length: n }, (_, si) => slotForSeat(si, 0, n));
      expect(new Set(slots).size).toBe(n);
      expect(slots[0]).toBe(0);
      expect(slots.every((s) => SLOT_ORDER[n]!.includes(s))).toBe(true);
      // Le joueur local garde le sud quel que soit son index dans la main.
      for (let my = 0; my < n; my++) {
        expect(slotForSeat(my, my, n)).toBe(0);
      }
    }
    // Le nord (côté croupier) reste libre : aucun siège devant le croupier.
    for (const n of [2, 3, 4, 5, 6]) {
      for (const slot of SLOT_ORDER[n]!) {
        const p = slotCenter(slot);
        expect(Math.hypot(p.x - DEALER_X, p.z - DEALER_Z)).toBeGreaterThan(1.8);
      }
    }
  });

  it('les deux cartes fermées sont devant le siège, côte à côte, sans chevauchement', () => {
    for (let slot = 0; slot < SLOT_POSITIONS.length; slot++) {
      const [a, b] = holeCardPositions(slot);
      expect(a).toBeDefined();
      expect(b).toBeDefined();
      const scale = holeCardScale(slot);
      const dist = Math.hypot(a!.x - b!.x, a!.z - b!.z);
      expect(dist).toBeGreaterThan(CARD_W * scale);
      // Aucune carte ne recouvre l'autre.
      expect(polysOverlap(cardCorners(slot, 0), cardCorners(slot, 1))).toBe(false);
      // Posées devant le siège, dans le feutre.
      const p = slotCenter(slot);
      const mid = { x: (a!.x + b!.x) / 2, z: (a!.z + b!.z) / 2 };
      expect(mid.x * p.x + mid.z * p.z).toBeGreaterThan(0);
      expect(Math.abs(mid.x) / FELT_RX).toBeLessThan(1);
      expect(Math.abs(mid.z) / FELT_RZ).toBeLessThan(1);
      // Textes à l'endroit : le joueur local garde une carte non tournée.
      if (slot === 0) expect(holeCardRot(slot)).toBe(0);
    }
  });

  it('aucune carte (tableau ou mains) n’en recouvre une autre, ni le pot, ni les mises, ni les caves', () => {
    const cards: Array<{ name: string; poly: P[] }> = [];
    for (let i = 0; i < BOARD_CARD_POSITIONS.length; i++) {
      const p = BOARD_CARD_POSITIONS[i]!;
      cards.push({ name: `board-${i}`, poly: rectCorners(p.x, p.z, CARD_W, CARD_H) });
    }
    for (let slot = 0; slot < SLOT_POSITIONS.length; slot++) {
      for (let k = 0; k < 2; k++) cards.push({ name: `hole-${slot}-${k}`, poly: cardCorners(slot, k) });
    }
    // Toutes les cartes sont disjointes deux à deux (table complète à 6 joueurs).
    const collisions: string[] = [];
    for (let i = 0; i < cards.length; i++) {
      for (let j = i + 1; j < cards.length; j++) {
        if (polysOverlap(cards[i]!.poly, cards[j]!.poly)) collisions.push(`${cards[i]!.name} × ${cards[j]!.name}`);
      }
    }
    expect(collisions).toEqual([]);

    const pot = rectCorners(POT_X, POT_Z, POT_HALF.x * 2, POT_HALF.z * 2);
    for (const card of cards) {
      expect(polysOverlap(card.poly, pot), `${card.name} × pot`).toBe(false);
    }
    // Les 5 cartes du tableau tiennent entre le haut du feutre et le pot.
    const boardTop = BOARD_CARD_POSITIONS[0]!.z - CARD_H / 2;
    const boardBottom = BOARD_CARD_POSITIONS[0]!.z + CARD_H / 2;
    expect(boardTop).toBeGreaterThan(-FELT_RZ);
    expect(boardBottom).toBeLessThan(POT_Z - POT_HALF.z);

    // Mises et caves : piles compactes de jetons, jamais sur une carte ni sur le pot.
    for (let slot = 0; slot < SLOT_POSITIONS.length; slot++) {
      const bet = betSpot(slot);
      const stack = stackSpot(slot);
      for (const card of cards) {
        expect(polyCircleOverlap(card.poly, bet, CHIP_R), `mise ${slot} × ${card.name}`).toBe(false);
        expect(polyCircleOverlap(card.poly, stack, CHIP_R), `cave ${slot} × ${card.name}`).toBe(false);
      }
      // Le centre d'une mise est hors du pot ; celui d'une cave n'est pas dans le pot.
      expect(Math.abs(bet.x - POT_X) < POT_HALF.x && Math.abs(bet.z - POT_Z) < POT_HALF.z, `mise ${slot} dans le pot`).toBe(false);
      expect(Math.abs(stack.x - POT_X) < POT_HALF.x && Math.abs(stack.z - POT_Z) < POT_HALF.z, `cave ${slot} dans le pot`).toBe(false);
      // Les piles restent sur le feutre.
      expect((bet.x / FELT_RX) ** 2 + (bet.z / FELT_RZ) ** 2).toBeLessThan(1);
      expect((stack.x / FELT_RX) ** 2 + (stack.z / FELT_RZ) ** 2).toBeLessThan(1);
    }
    // Les cartes du joueur local restent en bas, derrière sa mise, sans la toucher.
    const self = [cardCorners(0, 0), cardCorners(0, 1)];
    const bet0 = betSpot(0);
    for (let k = 0; k < 2; k++) {
      expect(polyCircleOverlap(self[k]!, bet0, CHIP_R), `carte joueur × mise 0`).toBe(false);
    }
  });

  it('les spots de mise et de cave sont distincts, dans le feutre et espacés', () => {
    const betSpots = SLOT_POSITIONS.map((_, s) => betSpot(s));
    const stackSpots = SLOT_POSITIONS.map((_, s) => stackSpot(s));
    for (let i = 0; i < SLOT_POSITIONS.length; i++) {
      for (let j = i + 1; j < SLOT_POSITIONS.length; j++) {
        expect(Math.hypot(betSpots[i]!.x - betSpots[j]!.x, betSpots[i]!.z - betSpots[j]!.z)).toBeGreaterThan(0.33);
        // Une pile de cave fait un diamètre de jeton : 0,14 m suffisent entre deux sièges.
        expect(Math.hypot(stackSpots[i]!.x - stackSpots[j]!.x, stackSpots[i]!.z - stackSpots[j]!.z)).toBeGreaterThan(0.14);
        expect(Math.hypot(betSpots[i]!.x - stackSpots[j]!.x, betSpots[i]!.z - stackSpots[j]!.z)).toBeGreaterThan(0.14);
      }
      expect(Math.abs(betSpots[i]!.x) / FELT_RX).toBeLessThan(1);
      expect(Math.abs(betSpots[i]!.z) / FELT_RZ).toBeLessThan(1);
    }
    // Les colonnes de jetons du pot ne se chevauchent pas.
    const offsets = Array.from({ length: 9 }, (_, k) => stackOffset(k));
    for (let i = 0; i < offsets.length; i++) {
      for (let j = i + 1; j < offsets.length; j++) {
        const d = Math.hypot(offsets[i]!.x - offsets[j]!.x, offsets[i]!.z - offsets[j]!.z);
        expect(d).toBeGreaterThan(0.09);
      }
    }
    // Les niveaux empilent verticalement (pas de collision en X/Z).
    expect(stackOffset(9).level).toBe(1);
    expect(stackOffset(9).x).toBeCloseTo(stackOffset(0).x, 6);
    // Une mise ou une cave est une seule pile compacte : même X/Z, niveau qui monte.
    for (let k = 0; k < 6; k++) {
      const po = pileOffset(k);
      expect(po.x).toBe(0);
      expect(po.z).toBe(0);
      expect(po.level).toBe(k);
    }
  });

  it('les personnages assis regardent le centre de la table', () => {
    for (let slot = 0; slot < SLOT_POSITIONS.length; slot++) {
      const p = slotCenter(slot);
      const rot = seatFacing(slot);
      // Direction « avant » du personnage (0, 0, 1) tournée par rot : doit pointer vers le centre.
      const fx = Math.sin(rot);
      const fz = Math.cos(rot);
      const len = Math.hypot(p.x, p.z);
      expect(fx).toBeCloseTo(-p.x / len, 5);
      expect(fz).toBeCloseTo(-p.z / len, 5);
    }
  });
});
