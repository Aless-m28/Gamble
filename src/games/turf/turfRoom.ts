/**
 * Étape 2 — Le Turf dans la salle : cycle de course de la salle (pur, sans Three.js).
 *
 * Une course toutes les 60 s environ :
 *  - paris / compte à rebours : 30 s (cotes affichées, aucun pari encaissé à l'étape 2) ;
 *  - départ / course : 22 s d'affichage pour les 60 s moteur (frames 0 à 60 s) ;
 *  - arrivée / résultat : 8 s (classement et temps affichés), puis course suivante.
 * Le tour complet vaut exactement 60 s. Chaque course a sa graine déterministe
 * dérivée de la graine de base : même graine → mêmes chevaux, mêmes frames.
 * `update` n'est appelé que par l'animation de la salle (salle visible) :
 * hors de la salle, aucun calcul n'est fait et le cycle reste figé.
 */
import {
  createTurfMarket,
  createTurfRace,
  startTurfRace,
  TURF_DISTANCE_METERS,
  TURF_RACE_SECONDS,
  TURF_RUNNERS,
  type TurfFramePosition,
  type TurfMarket,
  type TurfRace,
  type TurfRaceResult,
  type TurfRunner,
} from './turf';

/** Durée du compte à rebours des paris (s). */
export const TURF_BETTING_SECONDS = 30;
/** Durée d'affichage de la course (s) : les 60 s moteur y sont jouées en accéléré. */
export const TURF_RACE_SHOW_SECONDS = 22;
/** Durée d'affichage du résultat avant la course suivante (s). */
export const TURF_RESULT_SECONDS = 8;
/** Période complète d'une course à la suivante (s). */
export const TURF_CYCLE_SECONDS = TURF_BETTING_SECONDS + TURF_RACE_SHOW_SECONDS + TURF_RESULT_SECONDS;

/** Graine de base de la salle (même graine que la mesure RTP de l'étape 1). */
export const TURF_ROOM_SEED = 4904;
const SEED_STRIDE = 7919;

export type TurfRoomPhase = 'betting' | 'racing' | 'result';

/** Graine de la course n° `index` (déterministe). */
export function turfRoomSeed(seedBase: number, index: number): number {
  return (Math.trunc(seedBase) + Math.max(0, Math.trunc(index)) * SEED_STRIDE) >>> 0;
}

/** Position en direct d'un partant (tableau des positions / 3D). */
export interface TurfStanding {
  runnerId: number;
  name: string;
  /** Couloir 0 (corde) à 7. */
  lane: number;
  /** Distance parcourue en mètres (0 à 1000). */
  distance: number;
  /** Rang à cet instant (1 = en tête). */
  rank: number;
}

/** Ligne du tableau des cotes. */
export interface TurfOddsRow {
  runnerId: number;
  name: string;
  lane: number;
  win: number;
  place: number;
}

/** Ligne du classement d'arrivée. */
export interface TurfFinishRow {
  runnerId: number;
  name: string;
  lane: number;
  rank: number;
  /** Temps d'arrivée en secondes (précision milliseconde). */
  time: number;
}

/** Couloir d'un partant : son poste de départ (draw 1 = corde), borné à 0..7. */
export function turfLaneOf(runner: Pick<TurfRunner, 'attributes'>): number {
  const draw = Math.round(runner.attributes.draw);
  return Math.min(TURF_RUNNERS - 1, Math.max(0, (Number.isFinite(draw) ? draw : 1) - 1));
}

export class TurfRoomCycle {
  readonly seedBase: number;
  /** Numéro de la course en cours (0 au premier passage). */
  raceIndex: number;
  seed: number;
  phase: TurfRoomPhase = 'betting';
  /** Temps écoulé dans la phase courante (s). */
  phaseTime = 0;
  race: TurfRace;
  market: TurfMarket;
  result: TurfRaceResult | null = null;

  constructor(seedBase = TURF_ROOM_SEED, startIndex = 0) {
    this.seedBase = Math.trunc(Number.isFinite(seedBase) ? seedBase : TURF_ROOM_SEED);
    this.raceIndex = Math.max(0, Math.trunc(startIndex));
    this.seed = turfRoomSeed(this.seedBase, this.raceIndex);
    this.race = createTurfRace(this.seed, { id: `turf-room-${this.seed}` });
    this.market = createTurfMarket(this.race, 0);
  }

  /** Durée de la phase courante (s). */
  get phaseDuration(): number {
    if (this.phase === 'betting') return TURF_BETTING_SECONDS;
    if (this.phase === 'racing') return TURF_RACE_SHOW_SECONDS;
    return TURF_RESULT_SECONDS;
  }

  /** Secondes restantes avant le départ (0 hors des paris). */
  get bettingLeft(): number {
    return this.phase === 'betting' ? Math.max(0, TURF_BETTING_SECONDS - this.phaseTime) : 0;
  }

  /** Temps moteur courant (s, 0 à 60) : 0 avant le départ, 60 à l'arrivée. */
  get raceTime(): number {
    if (this.phase === 'betting') return 0;
    if (this.phase === 'racing') {
      return Math.min(TURF_RACE_SECONDS, (this.phaseTime / TURF_RACE_SHOW_SECONDS) * TURF_RACE_SECONDS);
    }
    return TURF_RACE_SECONDS;
  }

  /** Progression de la course (0 avant le départ, 1 à l'arrivée). */
  get progress(): number {
    return this.raceTime / TURF_RACE_SECONDS;
  }

  /**
   * Avance le cycle de `dt` secondes. Renvoie true si une phase a changé
   * (départ, arrivée, course suivante). Le résultat est simulé au départ,
   * avec la graine de la course (mêmes frames que le moteur).
   */
  update(dt: number): boolean {
    if (!(dt > 0) || !Number.isFinite(dt)) return false;
    let remaining = Math.min(dt, 2);
    let changed = false;
    while (remaining > 1e-9) {
      const left = this.phaseDuration - this.phaseTime;
      const step = Math.min(remaining, left);
      this.phaseTime += step;
      remaining -= step;
      if (this.phaseTime >= this.phaseDuration - 1e-9) {
        this.phaseTime = 0;
        this.advance();
        changed = true;
      }
    }
    return changed;
  }

  private advance(): void {
    if (this.phase === 'betting') {
      this.ensureResult();
      this.phase = 'racing';
    } else if (this.phase === 'racing') {
      this.phase = 'result';
    } else {
      this.raceIndex += 1;
      this.seed = turfRoomSeed(this.seedBase, this.raceIndex);
      this.race = createTurfRace(this.seed, { id: `turf-room-${this.seed}` });
      this.market = createTurfMarket(this.race, 0);
      this.result = null;
      this.phase = 'betting';
    }
  }

  /** Simule la course une seule fois (au départ) ; idempotent. */
  private ensureResult(): void {
    if (this.result) return;
    const started = startTurfRace(this.market, this.seed);
    if (started.ok) {
      this.market = started.market;
      this.result = started.result;
    }
  }

  private runnerMap(): Map<number, TurfRunner> {
    return new Map(this.race.runners.map((r) => [r.id, r]));
  }

  /** Positions des partants à un instant moteur (0..60 s), interpolées entre les frames. */
  framePositions(raceTime = this.raceTime): TurfFramePosition[] {
    const result = this.result;
    const partants = this.race.runners.filter((r) => r.partant);
    if (!result) {
      return partants.map((r, i) => ({ runnerId: r.id, distance: 0, rank: i + 1 }));
    }
    const frames = result.frames;
    const t = Math.max(0, Math.min(TURF_RACE_SECONDS, raceTime));
    const i0 = Math.min(frames.length - 1, Math.floor(t));
    const i1 = Math.min(frames.length - 1, i0 + 1);
    const f = t - i0;
    const a = frames[i0]!;
    const b = frames[i1]!;
    const next = new Map(b.positions.map((p) => [p.runnerId, p.distance]));
    const out = a.positions.map((p) => {
      const d1 = next.get(p.runnerId) ?? p.distance;
      return { runnerId: p.runnerId, distance: p.distance + (d1 - p.distance) * f, rank: 0 };
    });
    out.sort((x, y) => y.distance - x.distance || x.runnerId - y.runnerId);
    out.forEach((p, idx) => {
      p.rank = idx + 1;
    });
    return out;
  }

  /** Tableau des positions en direct, trié du 1er au dernier. */
  standings(raceTime = this.raceTime): TurfStanding[] {
    const byId = this.runnerMap();
    return this.framePositions(raceTime).map((p) => {
      const runner = byId.get(p.runnerId);
      return {
        runnerId: p.runnerId,
        name: runner?.name ?? `Cheval ${p.runnerId}`,
        lane: runner ? turfLaneOf(runner) : 0,
        distance: Math.round(p.distance * 100) / 100,
        rank: p.rank,
      };
    });
  }

  /** Cotes fixes de la course en cours (gagnant / placé), triées par couloir. */
  oddsRows(): TurfOddsRow[] {
    const rows = this.race.runners
      .filter((r) => r.partant)
      .map((r) => ({
        runnerId: r.id,
        name: r.name,
        lane: turfLaneOf(r),
        win: this.market.odds.win[r.id] ?? 0,
        place: this.market.odds.place[r.id] ?? 0,
      }));
    rows.sort((a, b) => a.lane - b.lane || a.runnerId - b.runnerId);
    return rows;
  }

  /** Classement d'arrivée (vide avant l'arrivée). */
  finishRows(): TurfFinishRow[] {
    const result = this.result;
    if (!result) return [];
    const byId = this.runnerMap();
    return result.times.map((t, idx) => {
      const runner = byId.get(t.runnerId);
      return {
        runnerId: t.runnerId,
        name: runner?.name ?? `Cheval ${t.runnerId}`,
        lane: runner ? turfLaneOf(runner) : 0,
        rank: idx + 1,
        time: t.time,
      };
    });
  }

  /** Distance maximale atteignable par un partant (mètres). */
  static get maxDistance(): number {
    return TURF_DISTANCE_METERS;
  }
}
