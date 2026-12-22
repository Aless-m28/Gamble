import { describe, expect, it, beforeEach, vi } from 'vitest';
import { createRng } from '../../../slots/rng';
import { useWallet } from '../../../economy/walletStore';
import { usePolish } from '../../../polish/polishStore';
import { ACHIEVEMENTS, normalizeGame } from '../../../progression/catalog';
import { achievementContext, defaultProfile } from '../../../progression/engine';
import {
  FORTUNE_MULTIPLIER_SUM,
  FORTUNE_RTP,
  FORTUNE_RTP_DISPLAY,
  FORTUNE_SECTORS,
  FORTUNE_SECTORS_COUNT,
  resolveFortune,
  spinFortune,
  spinFortuneIndex,
  targetWheelAngle,
  fortuneRtpLine,
} from '../fortuneWheel';
import {
  FORTUNE_DEMO_START,
  useFortuneWheelStore,
  setFortuneWheelRngForTests,
} from '../fortuneWheelStore';
import { CHALLENGE_POOL, applyChallengeEvent, dailyChallenge, defaultChallengeState, dateKey } from '../../challenges';
import {
  CAREER_CHAPTERS,
  CAREER_STAFF,
  emptyCareerMetrics,
} from '../../phase20/career';
import { defaultCareer, sanitizeCareer, useCareerStore } from '../../phase20/careerStore';
import { resetCareerSnapshot } from '../../phase20/careerSnapshot';
import { resetLeagueSnapshot } from '../../phase21/leagueSnapshot';
import { useProfile } from '../../../progression/profileStore';
import { useTableStore } from '../../tableStore';

// Heure fixe à midi pour les limites de table (événement High Roller).
const FIXED_NOON = new Date(2026, 5, 15, 12, 0, 0).getTime();
vi.spyOn(Date, 'now').mockReturnValue(FIXED_NOON);

function neutralizeRewards(): void {
  const all = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, 999]));
  const p = useProfile.getState();
  useProfile.setState({
    profile: { ...p.profile, achievements: all },
    demoProfile: { ...p.demoProfile, achievements: all },
    toasts: [],
  });
}

beforeEach(() => {
  neutralizeRewards();
  usePolish.setState({ demo: { active: false, balance: 10_000, rounds: 0 } });
  useWallet.getState().resetWallet();
  useTableStore.getState().leaveTable();
  useCareerStore.getState().resetCareer();
  useCareerStore.setState(defaultCareer());
  resetCareerSnapshot();
  resetLeagueSnapshot();
  useFortuneWheelStore.getState().resetForTests();
  setFortuneWheelRngForTests(null);
});

describe('Phase 24 — Roue de la Fortune : 54 secteurs et RTP 97,22 %', () => {
  it('54 secteurs équiprobables, gains variés, somme 52,5 et RTP affiché = RTP mathématique', () => {
    expect(FORTUNE_SECTORS).toHaveLength(54);
    expect(FORTUNE_SECTORS_COUNT).toBe(54);
    expect(FORTUNE_SECTORS.map((s) => s.index)).toEqual(Array.from({ length: 54 }, (_, i) => i));
    expect(FORTUNE_MULTIPLIER_SUM).toBe(52.5);
    expect(FORTUNE_RTP).toBeCloseTo((52.5 / 54) * 100, 10);
    expect(FORTUNE_RTP_DISPLAY).toBe(97.22);
    const multipliers = new Set(FORTUNE_SECTORS.map((s) => s.multiplier));
    for (const m of [0, 0.5, 1, 1.5, 2, 3, 5, 8, 10]) expect(multipliers.has(m)).toBe(true);
    expect(fortuneRtpLine('fr')).toContain('97,22');
    expect(fortuneRtpLine('en')).toContain('97.22');
    // Le visuel et le calcul partagent la même liste : chaque secteur a son libellé et sa couleur.
    for (const s of FORTUNE_SECTORS) {
      expect(s.label.length).toBeGreaterThan(0);
      expect(s.color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('résolution honnête : le secteur tiré fixe le gain, sans pondération cachée', () => {
    for (let i = 0; i < 54; i++) {
      const o = resolveFortune(20, i);
      expect(o.index).toBe(i);
      expect(o.multiplier).toBe(FORTUNE_SECTORS[i]!.multiplier);
      expect(o.returned).toBe(Math.round(20 * o.multiplier));
      expect(o.net).toBe(o.returned - 20);
    }
    // Tirage uniforme : chaque valeur de rng couvre un secteur exact.
    expect(spinFortuneIndex(() => 0)).toBe(0);
    expect(spinFortuneIndex(() => 0.5)).toBe(27);
    expect(spinFortuneIndex(() => 0.999999)).toBe(53);
    const rng = createRng(24001);
    const counts = new Array(54).fill(0);
    for (let i = 0; i < 54_000; i++) counts[spinFortuneIndex(rng)] += 1;
    for (const c of counts) {
      expect(c).toBeGreaterThan(800);
      expect(c).toBeLessThan(1200);
    }
  });

  it('RTP mesuré sur 100 000 tours : proche de 97,22 % affiché', () => {
    const rng = createRng(24_100_000);
    const N = 100_000;
    const bet = 10;
    let staked = 0;
    let returned = 0;
    for (let i = 0; i < N; i++) {
      const o = spinFortune(rng, bet);
      staked += o.bet;
      returned += o.returned;
    }
    const measured = (returned / staked) * 100;
    expect(Math.abs(measured - FORTUNE_RTP_DISPLAY)).toBeLessThan(1.2);
  });

  it('alignement de la roue 3D : le secteur tiré finit sous le pointeur', () => {
    const step = (Math.PI * 2) / 54;
    for (const idx of [0, 1, 17, 53]) {
      const angle = targetWheelAngle(idx, 7);
      // Secteur idx centré à -PI/2 + idx*step ; rotation Z = angle.
      const finalAngle = -Math.PI / 2 + idx * step + angle;
      expect(Math.abs(Math.sin(finalAngle + Math.PI / 2))).toBeLessThan(1e-9);
      expect(Math.cos(finalAngle + Math.PI / 2)).toBeGreaterThan(0.999999);
      expect(angle).toBeGreaterThan(6 * Math.PI * 2);
    }
  });
});

describe('Phase 24 — Roue de la Fortune : mode démo, mise, historique et gains', () => {
  it('mode démo : solde fictif séparé, aucun impact sur la banque, la carrière ni les succès', () => {
    const s = useFortuneWheelStore.getState();
    s.setBet(50);
    s.toggleDemo();
    expect(useFortuneWheelStore.getState().demo).toBe(true);
    expect(useFortuneWheelStore.getState().demoBalance).toBe(FORTUNE_DEMO_START);
    const walletBefore = useWallet.getState().balance;
    const careerBefore = { ...useCareerStore.getState().metrics };
    // rng = 0.999999 → dernier secteur (53), multiplicateur connu par les données.
    setFortuneWheelRngForTests(() => 0.999999);
    expect(useFortuneWheelStore.getState().spin()).toBe(true);
    expect(useFortuneWheelStore.getState().spinning).toBe(true);
    expect(useFortuneWheelStore.getState().demoBalance).toBe(FORTUNE_DEMO_START - 50);
    useFortuneWheelStore.getState().finishSpin();
    const after = useFortuneWheelStore.getState();
    const expected = resolveFortune(50, 53);
    expect(after.spinning).toBe(false);
    expect(after.last).toMatchObject({ index: 53, bet: 50, returned: expected.returned, net: expected.net });
    expect(after.demoBalance).toBe(FORTUNE_DEMO_START - 50 + expected.returned);
    expect(after.history).toHaveLength(1);
    expect(after.history[0]).toMatchObject({ bet: 50, sector: 53, multiplier: expected.multiplier, demo: true });
    expect(useWallet.getState().balance).toBe(walletBefore);
    expect(useCareerStore.getState().metrics.wheelSpins).toBe(careerBefore.wheelSpins);
    expect(useCareerStore.getState().metrics.gamesPlayed).toBe(careerBefore.gamesPlayed);
  });

  it('mise réglable (10 à 200 RC), historique limité à 20, solde insuffisant refusé', () => {
    const store = useFortuneWheelStore.getState();
    store.stepBet(-1);
    expect(useFortuneWheelStore.getState().bet).toBe(10);
    for (let i = 0; i < 10; i++) useFortuneWheelStore.getState().stepBet(1);
    expect(useFortuneWheelStore.getState().bet).toBe(200);
    useFortuneWheelStore.getState().setBet(20);
    expect(useFortuneWheelStore.getState().bet).toBe(20);
    useFortuneWheelStore.getState().setBet(21);
    expect(useFortuneWheelStore.getState().bet).toBe(20);
    // Historique : 22 tours en démo → 20 entrées conservées, les plus récentes en tête.
    useFortuneWheelStore.getState().toggleDemo();
    setFortuneWheelRngForTests(() => 0.25);
    for (let i = 0; i < 22; i++) {
      useFortuneWheelStore.getState().spin();
      useFortuneWheelStore.getState().finishSpin();
    }
    expect(useFortuneWheelStore.getState().history).toHaveLength(20);
    // Solde insuffisant : la banque refuse la mise, aucun tour ne démarre.
    useFortuneWheelStore.getState().toggleDemo();
    useFortuneWheelStore.getState().setBet(200);
    useWallet.setState({ balance: 50 });
    expect(useFortuneWheelStore.getState().spin()).toBe(false);
    expect(useFortuneWheelStore.getState().spinning).toBe(false);
    expect(useFortuneWheelStore.getState().notice).toBe('Solde insuffisant pour cette mise.');
  });

  it('partie réelle : mise débitée, gain crédité, historique et progression mis à jour', () => {
    useFortuneWheelStore.getState().setBet(20);
    setFortuneWheelRngForTests(() => 0.5); // secteur 27
    const expected = resolveFortune(20, 27);
    const before = useWallet.getState().balance;
    expect(useFortuneWheelStore.getState().spin()).toBe(true);
    expect(useWallet.getState().balance).toBe(before - 20);
    expect(useCareerStore.getState().metrics.wheelSpins).toBe(0);
    useFortuneWheelStore.getState().finishSpin();
    expect(useWallet.getState().balance).toBe(before - 20 + expected.returned);
    const m = useCareerStore.getState().metrics;
    expect(m.wheelSpins).toBe(1);
    expect(m.wheelWins).toBe(expected.net > 0 ? 1 : 0);
    expect(m.wheelNetWon).toBe(expected.net > 0 ? expected.net : 0);
    expect(m.wheelBestMultiplier).toBe(expected.multiplier);
    expect(m.gameKeys).toContain('fortune-wheel');
    expect(useFortuneWheelStore.getState().history[0]).toMatchObject({ bet: 20, sector: 27, demo: false });
    expect(normalizeGame('fortune-wheel')).toBe('fortune-wheel');
  });
});

describe('Phase 24 — Carrière saison 3 (chapitres 21 à 30) et quête du jour', () => {
  it('40 chapitres, saison 3 = 21 à 30, nouveaux rôles, objectifs machines/jackpot/roue/fréquentation', () => {
    // Phase 25 : 40 chapitres (saisons 1 à 4) ; la saison 3 reste 21 à 30.
    expect(CAREER_CHAPTERS).toHaveLength(90);
    const season3 = CAREER_CHAPTERS.filter((c) => c.number >= 21 && c.number <= 30);
    expect(season3.map((c) => c.number)).toEqual([21, 22, 23, 24, 25, 26, 27, 28, 29, 30]);
    expect(new Set(CAREER_CHAPTERS.map((c) => c.id)).size).toBe(90);
    for (const role of ['meneur', 'hotesse'] as const) {
      expect(CAREER_STAFF[role].fr.length).toBeGreaterThan(8);
      expect(CAREER_STAFF[role].en.length).toBeGreaterThan(8);
    }
    const metricsUsed = new Set(season3.map((c) => c.objective.metric));
    for (const key of ['slotsSpins', 'slotsNetWon', 'jackpotsWon', 'wheelSpins', 'wheelNetWon', 'wheelBestMultiplier', 'casinoVisits', 'distinctRooms']) {
      expect(metricsUsed.has(key as never)).toBe(true);
    }
    for (const c of season3) {
      expect(c.titleFr.length).toBeGreaterThan(2);
      expect(c.titleEn.length).toBeGreaterThan(2);
      expect(c.sceneFr.length).toBeGreaterThan(40);
      expect(c.sceneEn.length).toBeGreaterThan(40);
      expect(c.objective.fr.length).toBeGreaterThan(5);
      expect(c.objective.en.length).toBeGreaterThan(5);
      expect(c.reward.rc).toBeGreaterThan(0);
    }
  });

  it('sauvegarde compatible : un joueur ayant fini les 20 chapitres reprend au chapitre 21', () => {
    const first20 = CAREER_CHAPTERS.slice(0, 20).map((c) => c.id);
    const oldSave = {
      completed: [...first20, 'inconnu'],
      activeIndex: -1,
      metrics: { level: 8, gamesPlayed: 120, wheelSpins: 0 },
      replays: 3,
    };
    const clean = sanitizeCareer(oldSave);
    expect(clean.completed).toEqual(first20);
    expect(clean.activeIndex).toBe(20);
    expect(clean.metrics.wheelSpins).toBe(0);
    expect(clean.metrics.visitedRooms).toEqual([]);
    expect(clean.metrics.distinctRooms).toBe(0);
    expect(clean.replays).toBe(3);
    // Les 11 champs de la saison 3 sont sanitisés sans casser une vieille sauvegarde.
    const empty = sanitizeCareer({ metrics: { level: 2 } });
    expect(empty.metrics.wheelSpins).toBe(0);
    expect(empty.metrics.casinoVisits).toBe(0);
    expect(empty.metrics.slotsSpins).toBe(0);
  });

  it('metrics de fréquentation, machines et roue alimentent la progression', () => {
    const base = { ...emptyCareerMetrics(), level: 5 };
    const first20 = CAREER_CHAPTERS.slice(0, 20).map((c) => c.id);
    useCareerStore.setState({
      metrics: base,
      completed: first20,
      activeIndex: 20,
      baseline: { ...base, gameKeys: [], visitedRooms: [] },
      replayId: null,
      replayBaseline: null,
      replayDone: false,
      replays: 0,
    });
    // Chapitre 21 : 20 tours de machine à sous.
    for (let i = 0; i < 20; i++) useCareerStore.getState().recordSlots({ win: 0, bet: 10, jackpot: false });
    expect(useCareerStore.getState().completed).toContain('ch21-meneur-hall');
    expect(useCareerStore.getState().activeIndex).toBe(21);
    // Chapitre 22 : 5 lancers de la roue.
    for (let i = 0; i < 5; i++) useCareerStore.getState().recordFortuneWheel({ bet: 10, returned: 0, multiplier: 0 });
    expect(useCareerStore.getState().completed).toContain('ch22-roue-scene');
    // Fréquentation : salles distinctes + visites cumulées.
    for (const room of ['hall', 'slots', 'blackjack', 'poker', 'roulette', 'craps', 'vip', 'bar']) {
      useCareerStore.getState().recordVisit(room);
    }
    useCareerStore.getState().recordVisit('corridor');
    const m = useCareerStore.getState().metrics;
    expect(m.visitedRooms).toHaveLength(8);
    expect(m.distinctRooms).toBe(8);
    expect(m.casinoVisits).toBe(9);
    expect(m.slotsSpins).toBe(20);
    expect(m.wheelSpins).toBe(5);
  });

  it('quête du jour dédiée à la roue : clé fortune-wheel-spin dans le pool', () => {
    const quest = CHALLENGE_POOL.find((c) => c.key === 'fortune-wheel-spin');
    expect(quest).toBeDefined();
    expect(quest!.id).toBe('fortune-wheel-5');
    expect(quest!.target).toBe(5);
    expect(quest!.reward).toBeGreaterThan(0);
    // La progression du défi accepte les événements de la roue, le jour où il est tiré au sort.
    let day = new Date(2026, 5, 15, 12, 0, 0).getTime();
    for (let i = 0; i < 40 && dailyChallenge(day).key !== 'fortune-wheel-spin'; i++) day += 86_400_000;
    expect(dailyChallenge(day).key).toBe('fortune-wheel-spin');
    let state = defaultChallengeState(day);
    for (let i = 0; i < 5; i++) state = applyChallengeEvent(state, day, 'fortune-wheel-spin', 1);
    expect(state.day).toBe(dateKey(day));
    expect(state.progress).toBe(5);
  });
});

describe('Phase 24 — 8 nouveaux succès (front + miroir serveur) et traductions', () => {
  const newIds = [
    'ach-p24-wheel-first',
    'ach-p24-wheel-10',
    'ach-p24-wheel-50',
    'ach-p24-wheel-wins-5',
    'ach-p24-wheel-x5',
    'ach-p24-wheel-net-500',
    'ach-p24-casino-100',
    'ach-p24-rooms-8',
  ] as const;

  it('les 8 succès existent côté front avec des valeurs valides et des identifiants uniques', () => {
    for (const id of newIds) {
      const a = ACHIEVEMENTS.find((x) => x.id === id);
      expect(a, id).toBeDefined();
      expect(a!.xp).toBeGreaterThan(0);
      expect(a!.reward ?? 0).toBeGreaterThan(0);
      expect(a!.description.length).toBeGreaterThan(8);
    }
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('progression des succès pilotée par l’instantané carrière (roue, salles, machines)', () => {
    const profile = defaultProfile('Test', FIXED_NOON);
    profile.stats.games['fortune-wheel'] = { played: 50, wins: 20, losses: 30, staked: 500, won: 600, bestWin: 100 };
    const ctx = {
      ...achievementContext(profile, 1000),
      wheelBestMultiplier: 5,
      wheelNetWon: 500,
      casinoVisits: 100,
      distinctRooms: 8,
    };
    for (const id of newIds) {
      const a = ACHIEVEMENTS.find((x) => x.id === id)!;
      const { value, target } = a.progress(ctx);
      expect(value, id).toBe(target);
    }
    // Sans progression, aucun succès n'est validé.
    const emptyCtx = {
      ...achievementContext(defaultProfile('Test', FIXED_NOON), 0),
      wheelBestMultiplier: 0,
      wheelNetWon: 0,
      casinoVisits: 0,
      distinctRooms: 0,
    };
    for (const id of newIds) {
      const a = ACHIEVEMENTS.find((x) => x.id === id)!;
      expect(a.progress(emptyCtx).value, id).toBe(0);
    }
  });
});
