import { describe, expect, it } from 'vitest';
import { createNpcDefs } from '../npcDefs';
import { TABLE_LIST } from '../../../../data/tables';
import { ALL_SLOT_ROOM_PLACEMENTS } from '../../../../data/machines/placements';
import { MODEL_NAMES } from '../../../assets/ModelLibrary';
import { getRoom } from '../../../../data/rooms';
import { placementFor, transformPointAroundCenter } from '../../../../data/roomPlacement';

interface Rect {
  label: string;
  x: number;
  z: number;
  hx: number;
  hz: number;
}

const TABLE_HALF: Partial<Record<string, [number, number]>> = {
  blackjack: [1.55, 1.55],
  poker: [1.55, 1.55],
  baccarat: [1.55, 1.55],
  roulette: [1.85, 1.2],
  craps: [2.3, 1.1],
};

function obstaclesByRoom(): Map<string, Rect[]> {
  const map = new Map<string, Rect[]>();
  const push = (room: string, r: Rect) => {
    const list = map.get(room) ?? [];
    list.push(r);
    map.set(room, list);
  };
  for (const t of TABLE_LIST) {
    const half = TABLE_HALF[t.kind];
    if (!half) continue;
    push(t.room, { label: t.id, x: t.position[0], z: t.position[1], hx: half[0], hz: half[1] });
  }
  for (const p of ALL_SLOT_ROOM_PLACEMENTS) {
    push('slots', { label: `machine:${p.id}`, x: p.position[0], z: p.position[1], hx: 0.75, hz: 0.75 });
  }
  // Hall : colonnes, canapés, réception et Roue de la Fortune.
  for (const sx of [-5.6, 5.6]) {
    for (const z of [8.4, 14.2]) push('hall', { label: 'colonne', x: sx, z, hx: 0.55, hz: 0.55 });
  }
  for (const sx of [-12.6, 12.6]) push('hall', { label: 'canapé', x: sx, z: 12, hx: 1.9, hz: 0.45 });
  push('hall', { label: 'réception', x: 0, z: 20.3, hx: 1.4, hz: 1.0 });
  push('hall', { label: 'roue', x: -10.8, z: 7.2, hx: 1.55, hz: 1.25 });
  return map;
}

function pointInRect(px: number, pz: number, r: Rect, pad = 0): boolean {
  return Math.abs(px - r.x) <= r.hx + pad && Math.abs(pz - r.z) <= r.hz + pad;
}

/** Intersection segment / rectangle (algorithme de Liang–Barsky). */
function segmentHitsRect(x1: number, z1: number, x2: number, z2: number, r: Rect): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-12) return q >= 0;
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  return (
    clip(-dx, x1 - (r.x - r.hx)) &&
    clip(dx, r.x + r.hx - x1) &&
    clip(-dz, z1 - (r.z - r.hz)) &&
    clip(dz, r.z + r.hz - z1)
  );
}

const defs = createNpcDefs();

describe('Phase 24 — les gens du casino : placement, rôles et collisions', () => {
  it('6 variantes de visiteur Blender déclarées dans la bibliothèque de modèles', () => {
    for (let i = 1; i <= 6; i++) {
      const name = `visiteur_${i}`;
      expect(MODEL_NAMES).toContain(name);
    }
  });

  it('les 6 variantes de tenue sont utilisées par les visiteurs du casino', () => {
    const variants = new Set(defs.filter((d) => !d.role && d.variant).map((d) => d.variant));
    for (let i = 1; i <= 6; i++) expect(variants.has(i)).toBe(true);
    const poses = new Set(defs.map((d) => d.pose));
    expect(poses.has('walk')).toBe(true);
    expect(poses.has('stand')).toBe(true);
    expect(poses.has('sit')).toBe(true);
    expect(poses.has('drink')).toBe(true);
  });

  it('visiteurs qui circulent dans le hall et la salle des machines, meneur et barman présents', () => {
    const walkersHall = defs.filter((d) => d.room === 'hall' && d.pose === 'walk');
    const walkersSlots = defs.filter((d) => d.room === 'slots' && d.pose === 'walk');
    expect(walkersHall.length).toBeGreaterThanOrEqual(2);
    expect(walkersSlots.length).toBeGreaterThanOrEqual(1);
    expect(defs.find((d) => d.id === 'hall-host')).toBeDefined();
    const bartender = defs.find((d) => d.id === 'bar-bartender');
    expect(bartender).toBeDefined();
    expect(bartender!.role).toBe('dealer');
    const drinkers = defs.filter((d) => d.pose === 'drink');
    expect(drinkers.length).toBeGreaterThanOrEqual(1);
    // Léo le meneur est placé près de la roue, pas dessus.
    const host = defs.find((d) => d.id === 'hall-host')!;
    const [hx, hz] = host.position!;
    expect(pointInRect(hx, hz, { label: 'roue', x: -10.8, z: 7.2, hx: 1.55, hz: 1.25 })).toBe(false);
    expect(Math.hypot(hx - -10.8, hz - 7.2)).toBeLessThan(4.5);
  });

  it('un croupier derrière chaque table de blackjack, roulette, baccarat et craps', () => {
    const dealers = defs.filter((d) => d.role === 'dealer');
    const required = TABLE_LIST.filter((t) =>
      ['blackjack', 'roulette', 'baccarat', 'craps'].includes(t.kind) && !t.id.startsWith('prestige-'),
    );
    expect(required.length).toBeGreaterThanOrEqual(9);
    for (const table of required) {
      const room = getRoom(table.room);
      const tw = transformPointAroundCenter(room.bounds, table.position[0], table.position[1], placementFor(table.room));
      const near = dealers.filter(
        (d) => d.room === table.room && d.position && Math.hypot(d.position[0] - tw.x, d.position[1] - tw.z) < 2.6,
      );
      expect(near.length, `croupier pour ${table.id}`).toBeGreaterThanOrEqual(1);
    }
  });

  it('aucun visiteur qui marche ne traverse une table, une machine, une colonne, un canapé ou la roue', () => {
    const rects = obstaclesByRoom();
    const walkers = defs.filter((d) => d.pose === 'walk' && d.path && d.path.length >= 2);
    expect(walkers.length).toBeGreaterThan(0);
    for (const w of walkers) {
      const roomRects = rects.get(w.room) ?? [];
      const pts = w.path!;
      // Les marcheurs font l'aller-retour : chaque tronçon est parcouru dans les deux sens.
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i]!;
        const b = pts[i + 1]!;
        for (const r of roomRects) {
          expect(
            segmentHitsRect(a[0], a[1], b[0], b[1], r),
            `${w.id} traverse ${r.label} dans ${w.room}`,
          ).toBe(false);
        }
      }
    }
  });

  it('aucun PNJ fixe (assis, debout, croupier) nest dans une table, une machine ou la roue', () => {
    const rects = obstaclesByRoom();
    const fixed = defs.filter((d) => d.pose !== 'walk' && d.position);
    for (const d of fixed) {
      const [x, z] = d.position!;
      for (const r of rects.get(d.room) ?? []) {
        expect(pointInRect(x, z, r), `${d.id} dans ${r.label}`).toBe(false);
      }
    }
  });

  it('tous les PNJ sont rattachés à une salle existante et les salles de jeu sont peuplées', () => {
    const rooms = new Set(defs.map((d) => d.room));
    for (const r of ['hall', 'slots', 'blackjack', 'poker', 'roulette', 'craps', 'vip', 'bar', 'social', 'prestige', 'corridor']) {
      expect(rooms.has(r as never), r).toBe(true);
    }
    for (const d of defs) {
      expect(d.id.length).toBeGreaterThan(0);
      expect(new Set(defs.map((x) => x.id)).size).toBe(defs.length);
    }
  });
});
