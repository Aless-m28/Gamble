import { beforeEach, describe, expect, it } from 'vitest';
import { CAREER_CHAPTERS, CAREER_STAFF, emptyCareerMetrics, type CareerMetrics } from '../career';
import { defaultCareer, sanitizeCareer, useCareerStore } from '../careerStore';
import { getCareerSnapshot, resetCareerSnapshot } from '../careerSnapshot';
import { useWallet } from '../../../economy/walletStore';
import { usePolish } from '../../../polish/polishStore';
import { ACHIEVEMENTS } from '../../../progression/catalog';
import { useProfile } from '../../../progression/profileStore';

function season7() {
  return CAREER_CHAPTERS.filter((c) => c.number >= 81 && c.number <= 90);
}

function metricKeysOfSeason7() {
  return new Set(season7().map((c) => c.objective.metric));
}

describe('Phase 42 — Saison 7 de la carrière (chapitres 81 à 90)', () => {
  beforeEach(() => {
    const allAch = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, 999]));
    const p = useProfile.getState();
    useProfile.setState({ profile: { ...p.profile, achievements: allAch }, demoProfile: { ...p.demoProfile, achievements: allAch }, toasts: [] });
    usePolish.setState({ demo: { active: false, balance: 10_000, rounds: 0 } });
    useWallet.getState().resetWallet();
    resetCareerSnapshot();
    useCareerStore.setState(defaultCareer());
  });

  it('ajoute 10 chapitres numérotés 81 à 90, ordonnés, uniques et scénarisés', () => {
    const s7 = season7();
    expect(s7).toHaveLength(10);
    expect(s7.map((c) => c.number)).toEqual([81, 82, 83, 84, 85, 86, 87, 88, 89, 90]);
    expect(CAREER_CHAPTERS).toHaveLength(90);
    expect(new Set(CAREER_CHAPTERS.map((c) => c.id)).size).toBe(90);
    expect(CAREER_CHAPTERS.filter((c) => c.number <= 10)).toHaveLength(10);
    for (const c of s7) {
      expect(CAREER_STAFF[c.speaker]).toBeDefined();
      expect(c.titleFr.length).toBeGreaterThan(4);
      expect(c.titleEn.length).toBeGreaterThan(4);
      expect(c.sceneFr.length).toBeGreaterThan(40);
      expect(c.sceneEn.length).toBeGreaterThan(40);
      expect(c.objective.target).toBeGreaterThan(0);
      expect(c.objective.fr.length).toBeGreaterThan(8);
      expect(c.objective.en.length).toBeGreaterThan(8);
      expect(c.reward.rc).toBeGreaterThanOrEqual(250);
      expect(c.reward.rc).toBeLessThanOrEqual(900);
      expect(c.accent).toMatch(/^#[0-9a-f]{6}$/i);
    }
    // Les objectifs de la saison couvrent le nouveau jeu, la reprise et le contenu Phase 41.
    const keys = metricKeysOfSeason7();
    expect(keys.has('trentePlays')).toBe(true);
    expect(keys.has('trenteWins')).toBe(true);
    expect(keys.has('trenteNetWon')).toBe(true);
    expect(keys.has('resumedSessions')).toBe(true);
    expect(keys.has('liveTournamentsPlayed')).toBe(true);
    expect(keys.has('eventBonusesClaimed')).toBe(true);
    expect(keys.has('cascadeFreeSpins')).toBe(true);
    const total = s7.reduce((sum, c) => sum + c.reward.rc, 0);
    expect(total).toBeGreaterThanOrEqual(3000);
    expect(total).toBeLessThanOrEqual(8000);
  });

  it('sanitise les anciennes sauvegardes sans les nouvelles métriques et les nouvelles valeurs', () => {
    const old: CareerMetrics = emptyCareerMetrics();
    const { trentePlays: _tp, trenteWins: _tw, trenteNetWon: _tn, resumedSessions: _rs, ...legacy } = old;
    const clean = sanitizeCareer({
      metrics: { ...legacy, gamesPlayed: 12, cascadeSpins: 4 },
      completed: ['ch1-premier-pas', 'ch81-table-trente-quarante'],
      activeIndex: 0,
      baseline: legacy,
      replays: 2,
    });
    expect(clean.metrics.trentePlays).toBe(0);
    expect(clean.metrics.trenteWins).toBe(0);
    expect(clean.metrics.trenteNetWon).toBe(0);
    expect(clean.metrics.resumedSessions).toBe(0);
    expect(clean.metrics.gamesPlayed).toBe(12);
    expect(clean.metrics.cascadeSpins).toBe(4);
    expect(clean.completed).toContain('ch81-table-trente-quarante');
    expect(clean.replayBaseline).toBeNull();

    const modern = sanitizeCareer({
      metrics: { ...legacy, trentePlays: 7.9, trenteWins: 3, trenteNetWon: -50, resumedSessions: 2 },
      completed: [],
      activeIndex: 0,
      baseline: legacy,
    });
    expect(modern.metrics.trentePlays).toBe(7);
    expect(modern.metrics.trenteWins).toBe(3);
    expect(modern.metrics.trenteNetWon).toBe(0); // négatif ramené à 0
    expect(modern.metrics.resumedSessions).toBe(2);
  });

  it('recordTrenteRound et recordResumedSession alimentent les métriques et valident le chapitre 81', () => {
    const base = emptyCareerMetrics();
    const first80 = CAREER_CHAPTERS.filter((c) => c.number <= 80).map((c) => c.id);
    useCareerStore.setState({
      metrics: { ...base, level: 12 },
      completed: first80,
      activeIndex: 80,
      baseline: { ...base, level: 12 },
      replayId: null,
      replayBaseline: null,
      replayDone: false,
      replays: 0,
    });
    const before = useWallet.getState().balance;

    // Une main perdante ne valide pas le chapitre 82 mais valide le 81 (jouer 1 main).
    useCareerStore.getState().recordTrenteRound({ net: -10, staked: 20 });
    let s = useCareerStore.getState();
    expect(s.metrics.trentePlays).toBe(1);
    expect(s.metrics.trenteWins).toBe(0);
    expect(s.metrics.trenteNetWon).toBe(0);
    expect(s.completed).toContain('ch81-table-trente-quarante');
    expect(s.completed).not.toContain('ch82-premier-noir-rouge');
    expect(s.activeIndex).toBe(81);
    expect(useWallet.getState().balance).toBe(before + CAREER_CHAPTERS.find((c) => c.id === 'ch81-table-trente-quarante')!.reward.rc);
    expect(getCareerSnapshot().chapters).toBe(81);
    expect(getCareerSnapshot().trentePlays).toBe(1);

    // Main gagnante : chapitre 82 validé, gains nets cumulés.
    useCareerStore.getState().recordTrenteRound({ net: 40, staked: 20 });
    s = useCareerStore.getState();
    expect(s.metrics.trentePlays).toBe(2);
    expect(s.metrics.trenteWins).toBe(1);
    expect(s.metrics.trenteNetWon).toBe(40);
    expect(s.completed).toContain('ch82-premier-noir-rouge');
    expect(s.activeIndex).toBe(82);

    // Reprises de partie : chapitre 84 (1 reprise) après avoir neutralisé le chapitre 83.
    useCareerStore.setState({
      metrics: { ...s.metrics, trenteNetWon: 250 },
      completed: [...s.completed, 'ch83-cent-rc-trente'],
      activeIndex: 83,
      baseline: { ...s.metrics, trenteNetWon: 250 },
    });
    useCareerStore.getState().recordResumedSession();
    s = useCareerStore.getState();
    expect(s.metrics.resumedSessions).toBe(1);
    expect(s.completed).toContain('ch84-reprendre-la-main');
    expect(getCareerSnapshot().resumedSessions).toBe(1);
  });
});
