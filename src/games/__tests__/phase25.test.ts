import { describe, expect, it, beforeEach } from 'vitest';
import { createRng } from '../../slots/rng';
import {
  KENO_NUMBERS, KENO_DRAWS, KENO_MIN_SPOTS, KENO_MAX_SPOTS,
  kenoRtp, kenoMeasuredRtp, kenoProbability, drawKeno, kenoHits, kenoReturn,
} from '../keno';
import {
  sicboRtp, sicboMeasuredRtp, SICBO_RTP_EXACT, rollSicboDice, sicboOdds, resolveSicbo,
  emptySicboBets, addSicboBet,
} from '../sicbo';
import {
  CABARET_CYCLE_MS, CABARET_SHOW_MS, CABARET_FIRST_DELAY_MS,
  cabaretShowAt, cabaretShowScene, useCabaretStore,
} from '../cabaret/cabaretShow';
import { CAREER_CHAPTERS, emptyCareerMetrics, CAREER_STAFF } from '../phase20/career';
import { ACHIEVEMENTS } from '../../progression/catalog';
import { CHALLENGE_POOL } from '../challenges';

describe('Phase 25 — Keno : 80 numéros, 1 à 10 cochés, 20 tirés, RTP exact et mesuré sur 100 000 parties', () => {
  it('grille de 80 numéros, tirage de 20 distincts et gains par correspondances', () => {
    expect(KENO_NUMBERS).toBe(80);
    expect(KENO_DRAWS).toBe(20);
    expect(KENO_MIN_SPOTS).toBe(1);
    expect(KENO_MAX_SPOTS).toBe(10);
    const rng = createRng(2501);
    const draw = drawKeno(rng);
    expect(draw).toHaveLength(20);
    expect(new Set(draw).size).toBe(20);
    expect(draw.every((n) => n >= 1 && n <= 80)).toBe(true);
    const picks = draw.slice(0, 5);
    expect(kenoHits(picks, draw)).toBe(5);
    expect(kenoReturn(picks, draw, 10)).toBe(10 * 600); // 5 numéros cochés, 5 trouvés → 600×.
    // Loi hypergéométrique normalisée pour chaque nombre de cases.
    for (let s = 1; s <= 10; s++) {
      let sum = 0;
      for (let h = 0; h <= s; h++) sum += kenoProbability(s, h);
      expect(sum).toBeCloseTo(1, 10);
    }
  });

  it('RTP exact par nombre de cases, sous 100 % et croissant avec le risque', () => {
    const rows: number[] = [];
    for (let s = 1; s <= 10; s++) {
      const rtp = kenoRtp(s);
      rows.push(rtp);
      expect(rtp).toBeGreaterThan(0.5);
      expect(rtp).toBeLessThanOrEqual(1);
    }
    // 3 cases ≈ 90 %, 10 cases ≈ 64,6 % : le RTP baisse quand le jackpot augmente.
    expect(kenoRtp(3)).toBeGreaterThan(0.85);
    expect(kenoRtp(3)).toBeLessThan(0.95);
    expect(kenoRtp(10)).toBeGreaterThan(0.6);
    expect(kenoRtp(10)).toBeLessThan(0.7);
  });

  it('RTP mesuré sur 100 000 tickets (3, 5 et 10 numéros) proche du RTP exact', () => {
    const rng = createRng(0x250001);
    for (const spots of [3, 5, 10]) {
      const exact = kenoRtp(spots);
      const measured = kenoMeasuredRtp(spots, 100_000, rng);
      // eslint-disable-next-line no-console
      console.log(`P25RTP keno spots=${spots} exact=${(exact * 100).toFixed(2)}% mesuré=${(measured * 100).toFixed(2)}%`);
      expect(Math.abs(measured - exact), `Keno ${spots} cases`).toBeLessThan(0.035);
    }
  });
});

describe('Phase 25 — Sic Bo : 3 dés, total, simple, double, triple, gros et petit, RTP mesuré sur 100 000 lancers', () => {
  it('RTP exacts par énumération des 216 lancers conformes aux règles affichées', () => {
    const pct = (x: number) => x * 100;
    expect(pct(SICBO_RTP_EXACT.smallBig)).toBeCloseTo(97.22, 1);
    expect(pct(SICBO_RTP_EXACT.anyTriple)).toBeCloseTo(86.11, 1);
    expect(pct(SICBO_RTP_EXACT.specificTriple)).toBeCloseTo(83.80, 1);
    expect(pct(SICBO_RTP_EXACT.pair)).toBeCloseTo(81.48, 1);
    expect(pct(SICBO_RTP_EXACT.single)).toBeCloseTo(92.13, 1);
    expect(pct(SICBO_RTP_EXACT.sum4)).toBeCloseTo(84.72, 1);
    expect(pct(SICBO_RTP_EXACT.sum7)).toBeCloseTo(90.28, 1);
    expect(pct(SICBO_RTP_EXACT.sum9)).toBeCloseTo(81.02, 1); // 25 combinaisons × 7 / 216.
    // Petit/Grand perdent sur brelan ; un brelan précis paie 180:1.
    expect(sicboOdds({ type: 'small' }, [3, 3, 3])).toBe(0);
    expect(sicboOdds({ type: 'big' }, [6, 6, 6])).toBe(0);
    expect(sicboOdds({ type: 'triple', value: 4 }, [4, 4, 4])).toBe(180);
    expect(sicboOdds({ type: 'anyTriple' }, [2, 2, 2])).toBe(30);
    // Résolution multi-paris : mise déduite, gains rendus mise comprise.
    let bets = emptySicboBets();
    bets = addSicboBet(bets, { type: 'small' }, 10);
    const out = resolveSicbo(bets, [1, 2, 3]);
    expect(out.staked).toBe(10);
    expect(out.returned).toBe(20);
    expect(out.net).toBe(10);
  });

  it('RTP mesuré sur 100 000 lancers (mise fixe) proche du RTP exact pour chaque famille', () => {
    const rng = createRng(0x250002);
    const spots = [
      { label: 'Petit/Grand', spot: { type: 'small' as const }, exact: SICBO_RTP_EXACT.smallBig },
      { label: 'Brelan tous', spot: { type: 'anyTriple' as const }, exact: SICBO_RTP_EXACT.anyTriple },
      { label: 'Brelan précis', spot: { type: 'triple' as const, value: 1 }, exact: SICBO_RTP_EXACT.specificTriple },
      { label: 'Paire précise', spot: { type: 'pair' as const, value: 1 }, exact: SICBO_RTP_EXACT.pair },
      { label: 'Simple', spot: { type: 'single' as const, value: 1 }, exact: SICBO_RTP_EXACT.single },
      { label: 'Somme 4', spot: { type: 'sum' as const, value: 4 }, exact: SICBO_RTP_EXACT.sum4 },
      { label: 'Somme 7', spot: { type: 'sum' as const, value: 7 }, exact: SICBO_RTP_EXACT.sum7 },
      { label: 'Somme 9', spot: { type: 'sum' as const, value: 9 }, exact: SICBO_RTP_EXACT.sum9 },
    ];
    for (const { label, spot, exact } of spots) {
      const measured = sicboMeasuredRtp(spot, 100_000, rng);
      // eslint-disable-next-line no-console
      console.log(`P25RTP sicbo ${label} exact=${(exact * 100).toFixed(2)}% mesuré=${(measured * 100).toFixed(2)}%`);
      // Tolérance statistique adaptée aux gros multiplicateurs (brelan précis).
      expect(Math.abs(measured - exact), label).toBeLessThan(0.06);
    }
  });

  it('les trois dés sont équiprobables et le total couvre 3 à 18', () => {
    const rng = createRng(99);
    const counts = new Array<number>(7).fill(0);
    for (let i = 0; i < 6000; i++) for (const d of rollSicboDice(rng)) counts[d]! += 1;
    for (let f = 1; f <= 6; f++) expect(counts[f]!).toBeGreaterThan(800);
    // Seules les sommes 4 à 17 sont proposées à la table.
    expect(sicboRtp({ type: 'sum', value: 4 })).toBeGreaterThan(0);
    expect(sicboRtp({ type: 'sum', value: 17 })).toBeCloseTo(sicboRtp({ type: 'sum', value: 4 }), 10);
    expect(sicboRtp({ type: 'sum', value: 3 })).toBe(0);
  });
});

describe('Phase 25 — Cabaret d’Or : spectacle automatique de 40 s toutes les 6 min', () => {
  beforeEach(() => useCabaretStore.getState().reset());

  it('cycle de 360 s, spectacle de 40 s, premier spectacle 4 s après l’entrée', () => {
    expect(CABARET_CYCLE_MS).toBe(360_000);
    expect(CABARET_SHOW_MS).toBe(40_000);
    expect(CABARET_FIRST_DELAY_MS).toBe(4_000);
    const anchor = 1_000_000;
    expect(cabaretShowAt(anchor + 1000, anchor).active).toBe(false);
    expect(cabaretShowAt(anchor + 1000, anchor).untilNext).toBe(3000);
    const start = cabaretShowAt(anchor + 4000, anchor);
    expect(start.active).toBe(true);
    expect(start.index).toBe(1);
    expect(start.elapsed).toBe(0);
    const mid = cabaretShowAt(anchor + 4000 + 20_000, anchor);
    expect(mid.active).toBe(true);
    expect(mid.progress).toBeCloseTo(0.5, 5);
    const end = cabaretShowAt(anchor + 4000 + 40_000, anchor);
    expect(end.active).toBe(false);
    expect(end.untilNext).toBe(CABARET_CYCLE_MS - CABARET_SHOW_MS);
    // Deuxième spectacle 6 minutes après le début du premier.
    const second = cabaretShowAt(anchor + 4000 + CABARET_CYCLE_MS + 1000, anchor);
    expect(second.active).toBe(true);
    expect(second.index).toBe(2);
    // Paliers : éveil, danse, apothéose, salut.
    expect(cabaretShowScene(0.05)).toBe(0);
    expect(cabaretShowScene(0.4)).toBe(1);
    expect(cabaretShowScene(0.8)).toBe(2);
    expect(cabaretShowScene(0.95)).toBe(3);
  });

  it('le store fixe l’ancre à l’entrée et force un spectacle immédiat', () => {
    useCabaretStore.getState().enter(5000);
    expect(useCabaretStore.getState().anchor).toBe(5000);
    expect(cabaretShowAt(9000, useCabaretStore.getState().anchor!).active).toBe(true);
    useCabaretStore.getState().startNow(9000);
    expect(cabaretShowAt(9001, useCabaretStore.getState().anchor!).active).toBe(true);
    useCabaretStore.getState().reset();
    expect(useCabaretStore.getState().anchor).toBeNull();
  });
});

describe('Phase 25 — Carrière saison 4 (chapitres 31 à 40), 8 succès et rendez-vous du jour', () => {
  it('saison 4 (chapitres 31 à 40) : nouveaux objectifs cabaret/Keno/Sic Bo (50 chapitres depuis la Phase 26)', () => {
    expect(CAREER_CHAPTERS).toHaveLength(90);
    const season4 = CAREER_CHAPTERS.filter((c) => c.number >= 31 && c.number <= 40);
    expect(season4.map((c) => c.number)).toEqual([31, 32, 33, 34, 35, 36, 37, 38, 39, 40]);
    expect(new Set(CAREER_CHAPTERS.map((c) => c.id)).size).toBe(90);
    const metrics = new Set(season4.map((c) => c.objective.metric));
    for (const key of ['cabaretVisits', 'cabaretShows', 'kenoPlays', 'kenoBestHits', 'kenoWins', 'sicboRolls', 'sicboWins']) {
      expect(metrics.has(key as never), key).toBe(true);
    }
    for (const c of season4) {
      expect(c.titleFr.length).toBeGreaterThan(2);
      expect(c.titleEn.length).toBeGreaterThan(2);
      expect(c.sceneFr.length).toBeGreaterThan(40);
      expect(c.sceneEn.length).toBeGreaterThan(40);
      expect(c.objective.fr.length).toBeGreaterThan(5);
      expect(c.objective.en.length).toBeGreaterThan(5);
      expect(c.reward.rc).toBeGreaterThanOrEqual(600);
      expect(CAREER_STAFF[c.speaker]).toBeDefined();
    }
    const m = emptyCareerMetrics();
    for (const key of ['cabaretVisits', 'cabaretShows', 'kenoPlays', 'kenoWins', 'kenoBestHits', 'sicboRolls', 'sicboWins'] as const) {
      expect(m[key]).toBe(0);
    }
  });

  it('8 nouveaux succès Phase 25 uniques, avec nom et description', () => {
    const ids = [
      'ach-p25-cabaret-first', 'ach-p25-cabaret-5',
      'ach-p25-keno-first', 'ach-p25-keno-10', 'ach-p25-keno-hits-5',
      'ach-p25-sicbo-first', 'ach-p25-sicbo-10', 'ach-p25-sicbo-wins-5',
    ];
    const all = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(all).size).toBe(all.length);
    for (const id of ids) {
      const a = ACHIEVEMENTS.find((x) => x.id === id);
      expect(a, id).toBeDefined();
      expect(a!.name.length).toBeGreaterThan(3);
      expect(a!.description.length).toBeGreaterThan(8);
      expect(a!.xp).toBeGreaterThan(0);
      expect(a!.reward).toBeGreaterThan(0);
    }
  });

  it('rendez-vous du jour au cabaret présent dans la liste des défis', () => {
    const def = CHALLENGE_POOL.find((c) => c.id === 'cabaret-show');
    expect(def).toBeDefined();
    expect(def!.key).toBe('cabaret-show');
    expect(def!.target).toBe(1);
    expect(def!.reward).toBe(250);
  });
});
