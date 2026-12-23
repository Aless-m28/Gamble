import { describe, expect, it } from 'vitest';
import {
  TURF_BETTING_SECONDS,
  TURF_CYCLE_SECONDS,
  TURF_RACE_SHOW_SECONDS,
  TURF_RESULT_SECONDS,
  TURF_ROOM_SEED,
  TurfRoomCycle,
  turfLaneOf,
  turfRoomSeed,
} from '../turf/turfRoom';
import { simulateTurfRace, TURF_RACE_SECONDS, TURF_RUNNERS } from '../turf/turf';

/** Avance un cycle par petits pas de `dt` seconde. */
function advance(cycle: TurfRoomCycle, seconds: number, dt = 0.05): void {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) cycle.update(dt);
}

describe('Le Turf — cycle de la salle (étape 2)', () => {
  it('un tour complet dure 60 s : 30 s de paris, 22 s de course, 8 s de résultat', () => {
    expect(TURF_CYCLE_SECONDS).toBe(60);
    expect(TURF_BETTING_SECONDS + TURF_RACE_SHOW_SECONDS + TURF_RESULT_SECONDS).toBe(60);
  });

  it('enchaîne les phases : paris → départ → arrivée → course suivante', () => {
    const cycle = new TurfRoomCycle(TURF_ROOM_SEED);
    expect(cycle.raceIndex).toBe(0);
    expect(cycle.phase).toBe('betting');
    expect(cycle.result).toBeNull();
    expect(cycle.bettingLeft).toBe(30);
    expect(cycle.raceTime).toBe(0);

    // Compte à rebours : 29 s plus tard, il reste 1 s.
    advance(cycle, 29);
    expect(cycle.phase).toBe('betting');
    expect(Math.ceil(cycle.bettingLeft)).toBe(1);

    // Départ à 30 s : la course est simulée (une seule fois) avec la graine de la course.
    advance(cycle, 1.1);
    expect(cycle.phase).toBe('racing');
    expect(cycle.result).not.toBeNull();
    expect(cycle.raceTime).toBeGreaterThan(0);
    expect(cycle.raceTime).toBeLessThanOrEqual(TURF_RACE_SECONDS);
    const firstResult = cycle.result;

    // Fin de la course à 52 s : résultat affiché, troupes figées à l'arrivée.
    advance(cycle, 22);
    expect(cycle.phase).toBe('result');
    expect(cycle.raceTime).toBe(TURF_RACE_SECONDS);
    expect(cycle.result).toBe(firstResult);
    expect(cycle.finishRows()).toHaveLength(TURF_RUNNERS);

    // 60 s : course suivante, nouvelle graine, nouveaux chevaux, paris rouverts.
    advance(cycle, 8.1);
    expect(cycle.raceIndex).toBe(1);
    expect(cycle.phase).toBe('betting');
    expect(cycle.seed).toBe(turfRoomSeed(TURF_ROOM_SEED, 1));
    expect(cycle.seed).not.toBe(turfRoomSeed(TURF_ROOM_SEED, 0));
    expect(cycle.result).toBeNull();
    expect(cycle.finishRows()).toHaveLength(0);
  });

  it('suit exactement les frames du moteur (même graine, mêmes positions)', () => {
    const cycle = new TurfRoomCycle(TURF_ROOM_SEED);
    advance(cycle, 30.05);
    expect(cycle.phase).toBe('racing');
    const expected = simulateTurfRace(cycle.race.runners, cycle.seed);
    expect(cycle.result).toEqual(expected);
    expect(cycle.result!.frames).toHaveLength(TURF_RACE_SECONDS + 1);

    // À chaque seconde moteur, les positions sont celles de la frame correspondante.
    for (const frame of [0, 1, 12, 30, 55, 60]) {
      const positions = cycle.framePositions(frame);
      const distances = new Map(positions.map((p) => [p.runnerId, p.distance]));
      for (const p of expected.frames[frame]!.positions) {
        expect(distances.get(p.runnerId)).toBeCloseTo(p.distance, 5);
      }
      // 1er = distance maximale.
      const max = Math.max(...expected.frames[frame]!.positions.map((p) => p.distance));
      expect(positions[0]!.distance).toBeCloseTo(max, 5);
      expect(positions[0]!.rank).toBe(1);
    }
  });

  it('interpole les positions entre deux frames pendant la course', () => {
    const cycle = new TurfRoomCycle(TURF_ROOM_SEED);
    advance(cycle, 30.05);
    const frames = cycle.result!.frames;
    const half = cycle.framePositions(2.5);
    const byId = new Map(half.map((p) => [p.runnerId, p.distance]));
    for (const p0 of frames[2]!.positions) {
      const p1 = frames[3]!.positions.find((p) => p.runnerId === p0.runnerId)!;
      expect(byId.get(p0.runnerId)).toBeCloseTo((p0.distance + p1.distance) / 2, 5);
    }
  });

  it('même graine de base → même course ; la course 2 diffère de la course 1', () => {
    const a = new TurfRoomCycle(TURF_ROOM_SEED);
    const b = new TurfRoomCycle(TURF_ROOM_SEED);
    advance(a, 30.05);
    advance(b, 30.05);
    expect(a.seed).toBe(b.seed);
    expect(a.result!.order).toEqual(b.result!.order);
    expect(a.standings().map((s) => s.runnerId)).toEqual(b.standings().map((s) => s.runnerId));

    const c = new TurfRoomCycle(TURF_ROOM_SEED, 1);
    advance(c, 30.05);
    expect(c.seed).not.toBe(a.seed);
    expect(c.result!.frames).not.toEqual(a.result!.frames);
  });

  it('chaque partant a son couloir (0..7) et le tableau des cotes couvre les 8 partants', () => {
    const cycle = new TurfRoomCycle(TURF_ROOM_SEED);
    const odds = cycle.oddsRows();
    expect(odds).toHaveLength(TURF_RUNNERS);
    expect(new Set(odds.map((o) => o.lane))).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7]));
    for (const row of odds) {
      expect(row.win).toBeGreaterThanOrEqual(1.05);
      expect(row.place).toBeGreaterThanOrEqual(1.01);
      expect(row.name.length).toBeGreaterThan(2);
    }
    for (const runner of cycle.race.runners) {
      const lane = turfLaneOf(runner);
      expect(lane).toBeGreaterThanOrEqual(0);
      expect(lane).toBeLessThanOrEqual(TURF_RUNNERS - 1);
    }
  });

  it('avant le départ : chevaux sur la ligne, aucun résultat ; hors salle, le cycle ne bouge pas', () => {
    const cycle = new TurfRoomCycle(TURF_ROOM_SEED);
    const before = cycle.raceTime;
    expect(cycle.update(0)).toBe(false);
    expect(cycle.raceTime).toBe(before);
    expect(cycle.standings().every((s) => s.distance === 0)).toBe(true);
    expect(cycle.finishRows()).toHaveLength(0);
    // Sans appel à update (salle invisible), l'état reste figé.
    expect(cycle.raceIndex).toBe(0);
    expect(cycle.phase).toBe('betting');
    expect(cycle.result).toBeNull();
  });

  it('un grand pas de temps ne saute aucune phase', () => {
    const cycle = new TurfRoomCycle(TURF_ROOM_SEED, 4);
    const seen: string[] = [cycle.phase];
    for (let i = 0; i < 70; i++) {
      cycle.update(1);
      if (seen[seen.length - 1] !== cycle.phase || cycle.phase === 'betting') seen.push(`${cycle.phase}:${cycle.raceIndex}`);
    }
    expect(seen).toContain('racing:4');
    expect(seen).toContain('result:4');
    expect(seen).toContain('betting:5');
    expect(cycle.phase).toBe('betting');
    expect(cycle.raceIndex).toBeGreaterThanOrEqual(5);
  });
});
