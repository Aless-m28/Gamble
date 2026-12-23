import { describe, expect, it } from 'vitest';
import {
  BOARD_CARD_POSITIONS,
  CARD_W,
  DEALER_X,
  DEALER_Z,
  FELT_RX,
  FELT_RZ,
  POKER3D_TOP,
  SLOT_ORDER,
  SLOT_POSITIONS,
  betSpot,
  holeCardPositions,
  seatFacing,
  slotCenter,
  slotForSeat,
  stackOffset,
  stackSpot,
} from '../pokerTableLayout';

describe('Phase 53 — table de poker 3D « entre amis » (repères)', () => {
  it('les 5 cartes du tableau sont droites, côte à côte et espacées', () => {
    expect(BOARD_CARD_POSITIONS).toHaveLength(5);
    for (let i = 0; i < BOARD_CARD_POSITIONS.length; i++) {
      const p = BOARD_CARD_POSITIONS[i]!;
      // Même ligne (z constant) : jamais empilées ni tournées à 90°.
      expect(p.z).toBeCloseTo(-0.28, 6);
      expect(p.x).toBeCloseTo((i - 2) * 0.3, 6);
      expect(p.y).toBeGreaterThan(POKER3D_TOP);
      if (i > 0) {
        const prev = BOARD_CARD_POSITIONS[i - 1]!;
        const gap = p.x - prev.x - CARD_W;
        expect(gap).toBeGreaterThan(0.04);
        expect(p.x - prev.x).toBeCloseTo(0.3, 6);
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
      const dist = Math.hypot(a!.x - b!.x, a!.z - b!.z);
      expect(dist).toBeGreaterThan(CARD_W);
      // Posées devant le siège, dans le feutre.
      const p = slotCenter(slot);
      const mid = { x: (a!.x + b!.x) / 2, z: (a!.z + b!.z) / 2 };
      expect(mid.x * p.x + mid.z * p.z).toBeGreaterThan(0);
      expect(mid.x / FELT_RX).toBeLessThan(1);
      expect(mid.z / FELT_RZ).toBeLessThan(1);
    }
  });

  it('les spots de mise et de tas de jetons sont distincts, dans le feutre et espacés', () => {
    const betSpots = SLOT_POSITIONS.map((_, s) => betSpot(s));
    const stackSpots = SLOT_POSITIONS.map((_, s) => stackSpot(s));
    for (let i = 0; i < SLOT_POSITIONS.length; i++) {
      for (let j = i + 1; j < SLOT_POSITIONS.length; j++) {
        expect(Math.hypot(betSpots[i]!.x - betSpots[j]!.x, betSpots[i]!.z - betSpots[j]!.z)).toBeGreaterThan(0.33);
        expect(Math.hypot(stackSpots[i]!.x - stackSpots[j]!.x, stackSpots[i]!.z - stackSpots[j]!.z)).toBeGreaterThan(0.33);
      }
      expect(Math.abs(betSpots[i]!.x) / FELT_RX).toBeLessThan(1);
      expect(Math.abs(betSpots[i]!.z) / FELT_RZ).toBeLessThan(1);
    }
    // Les colonnes de jetons ne se chevauchent pas.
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
