import { describe, expect, it, beforeEach } from 'vitest';
import { createRng } from '../../slots/rng';
import {
  RANKS, RANK_COUNT, BELVEDERE_RANK_REQUIRED, isBelvedereUnlocked,
  xpForRank, xpForWager, xpForTournament, rankFromXp, rankProgress, rankDef,
  applyRankXp, defaultRankState, sanitizeRankState, formatCountdown,
} from '../phase26/rank';
import {
  DECOR_ITEMS, DECOR_CATEGORIES, decorItem, buyDecor, applyDecor, defaultDecorState, sanitizeDecorState,
} from '../phase26/decorations';
import {
  GRAND_ROUNDS, GRAND_START_STACK, GRAND_BETS, GRAND_PRIZES, GRAND_OPPONENTS, GRAND_BOTS, BOT_PROFILE_LABELS,
  grandGameForDay, msUntilNextGrandTournoi, grandDayKey, canEnterGrandTournoi,
  makeGrandEntrants, rankGrandEntrants, prizeForGrandRank, playGrandRound, startGrandTournoi,
  sanitizeGrandPersisted, defaultGrandPersisted, clampGrandBet, defaultBetForRound,
} from '../phase26/grandTournoi';
import { useRankStore, loadRank, RANK_STORAGE_KEY } from '../phase26/rankStore';
import { useDecorStore, loadDecor, DECOR_STORAGE_KEY } from '../phase26/decorStore';
import { useGrandTournoiStore, loadGrand, GRAND_STORAGE_KEY } from '../phase26/grandTournoiStore';
import { CAREER_CHAPTERS, emptyCareerMetrics } from '../phase20/career';
import { ACHIEVEMENTS } from '../../progression/catalog';
import { CHALLENGE_POOL } from '../challenges';

const memoryStorage = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => { data.set(k, v); },
    removeItem: (k: string) => { data.delete(k); },
    data,
  };
};

describe('Phase 26 — Grand Tournoi quotidien gratuit', () => {
  beforeEach(() => useGrandTournoiStore.getState().resetForTests());

  it('rotation quotidienne entre blackjack, roulette et sic bo, prochain tournoi à minuit', () => {
    const base = new Date(2026, 11, 19, 15, 0, 0).getTime();
    const seen = new Set<string>();
    for (let d = 0; d < 3; d++) seen.add(grandGameForDay(base + d * 86_400_000));
    expect(seen).toEqual(new Set(['blackjack', 'roulette', 'sicbo']));
    expect(msUntilNextGrandTournoi(base)).toBe(9 * 3600 * 1000);
    expect(formatCountdown(msUntilNextGrandTournoi(base))).toBe('09:00:00');
    expect(formatCountdown(0)).toBe('00:00:00');
    const nextDay = new Date(2026, 11, 20, 15, 0, 0).getTime();
    expect(grandGameForDay(nextDay)).not.toBe(grandGameForDay(base));
    expect(grandGameForDay(new Date(2026, 11, 21, 15, 0, 0).getTime())).not.toBe(grandGameForDay(nextDay));
  });

  it('16 participants (joueur + 15 IA), 4 profils, 3 manches, mises montantes et tapis égal', () => {
    expect(GRAND_OPPONENTS).toBe(15);
    expect(GRAND_ROUNDS).toBe(3);
    expect(GRAND_START_STACK).toBe(1000);
    expect(GRAND_BETS).toEqual([50, 100, 200]);
    expect(GRAND_BOTS).toHaveLength(15);
    const profiles = new Set(GRAND_BOTS.map((b) => b.profile));
    expect(profiles).toEqual(new Set(['prudent', 'agressif', 'mathematique', 'bluffeur']));
    for (const p of profiles) expect(BOT_PROFILE_LABELS[p]).toBeDefined();
    const entrants = makeGrandEntrants();
    expect(entrants).toHaveLength(16);
    expect(entrants.filter((e) => e.isPlayer)).toHaveLength(1);
    expect(new Set(entrants.map((e) => e.stack))).toEqual(new Set([GRAND_START_STACK]));
    expect(defaultBetForRound(1, 1000)).toBe(50);
    expect(defaultBetForRound(2, 1000)).toBe(100);
    expect(defaultBetForRound(3, 1000)).toBe(200);
    expect(clampGrandBet({ minBet: 200 }, 80, 200)).toBe(80);
  });

  it('déroulement complet : 3 manches, classement en direct, élimination à 0 et gains top 5', () => {
    const now = new Date(2026, 11, 19, 12, 0, 0).getTime();
    const rng = createRng(0x260001);
    let active = startGrandTournoi(now, rng);
    expect(active.round).toBe(1);
    expect(active.phase).toBe('bet');
    let result = null as ReturnType<typeof playGrandRound>['result'];
    let rounds = 0;
    while (active.phase === 'bet' && rounds < 5) {
      const out = playGrandRound(active, now, rng);
      active = out.active;
      result = out.result;
      rounds += 1;
      // Classement en direct : 16 participants classés, le joueur est quelque part.
      const live = rankGrandEntrants(active.entrants);
      expect(live).toHaveLength(16);
      expect(live.map((s) => s.rank)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
      expect(live.some((s) => s.isPlayer)).toBe(true);
      // Tout participant à 0 jeton est marqué éliminé.
      for (const e of active.entrants) if (e.stack <= 0) expect(e.eliminated).toBe(true);
    }
    expect(result).not.toBeNull();
    expect(active.phase).toBe('finished');
    expect(active.result!.standings).toHaveLength(16);
    expect(rounds).toBeLessThanOrEqual(3);
    // Les 5 premiers touchent des RC décroissants, les suivants rien.
    expect(GRAND_PRIZES).toEqual([1200, 700, 450, 300, 200]);
    const standings = active.result!.standings;
    for (let i = 0; i < standings.length; i++) {
      expect(standings[i]!.rank).toBe(i + 1);
      expect(standings[i]!.prize).toBe(i < 5 ? GRAND_PRIZES[i] : 0);
    }
    expect(prizeForGrandRank(0)).toBe(0);
    expect(prizeForGrandRank(6)).toBe(0);
    // Les survivants classés avant les éliminés, par tapis décroissant.
    const survivors = standings.filter((s) => !s.eliminated);
    const out = standings.filter((s) => s.eliminated);
    expect(standings.slice(0, survivors.length).every((s) => !s.eliminated)).toBe(true);
    for (let i = 1; i < survivors.length; i++) expect(survivors[i - 1]!.stack).toBeGreaterThanOrEqual(survivors[i]!.stack);
    expect(out.every((s) => s.stack === 0)).toBe(true);
  });

  it('le joueur éliminé termine avec un classement final (les IA finissent seules)', () => {
    const now = new Date(2026, 11, 19, 12, 0, 0).getTime();
    const rng = createRng(0x260002);
    let active = startGrandTournoi(now, rng);
    active = {
      ...active,
      entrants: active.entrants.map((e) => (e.isPlayer ? { ...e, stack: 0, eliminated: true } : e)),
      bet: 0,
    };
    const out = playGrandRound(active, now, rng);
    expect(out.result).not.toBeNull();
    expect(out.active.phase).toBe('finished');
    expect(out.result!.standings).toHaveLength(16);
    expect(out.result!.rank).toBeGreaterThanOrEqual(1);
    expect(out.result!.rank).toBeLessThanOrEqual(16);
  });

  it('une seule inscription par jour calendaire, rejouable le lendemain sans figer', () => {
    const day1 = new Date(2026, 11, 19, 10, 0, 0).getTime();
    const laterSameDay = new Date(2026, 11, 19, 22, 30, 0).getTime();
    const day2 = new Date(2026, 11, 20, 0, 5, 0).getTime();
    const store = useGrandTournoiStore.getState();
    expect(canEnterGrandTournoi(defaultGrandPersisted(), day1)).toBe(true);
    expect(store.enter(day1).ok).toBe(true);
    expect(store.enter(day1).ok).toBe(false);
    expect(useGrandTournoiStore.getState().notice).toContain('déjà en cours');
    // On joue jusqu'au classement final.
    for (let i = 0; i < 4; i++) {
      if (useGrandTournoiStore.getState().active?.phase === 'bet') useGrandTournoiStore.getState().playRound(day1);
    }
    const after = useGrandTournoiStore.getState();
    expect(after.lastResult).not.toBeNull();
    expect(after.lastDay).toBe(grandDayKey(day1));
    expect(after.played).toBe(1);
    expect(after.lastResult!.standings).toHaveLength(16);
    // Même jour : refusé, même après avoir fermé le résultat.
    after.clearResult();
    expect(useGrandTournoiStore.getState().enter(laterSameDay).ok).toBe(false);
    expect(useGrandTournoiStore.getState().notice).toContain('déjà joué');
    expect(canEnterGrandTournoi(useGrandTournoiStore.getState(), laterSameDay)).toBe(false);
    // Lendemain : nouvelle inscription gratuite et tournoi rejouable.
    expect(useGrandTournoiStore.getState().enter(day2).ok).toBe(true);
    const second = useGrandTournoiStore.getState().active!;
    expect(second.phase).toBe('bet');
    expect(second.round).toBe(1);
    expect(second.entrants).toHaveLength(16);
    expect(second.day).toBe(grandDayKey(day2));
    for (let i = 0; i < 4; i++) {
      if (useGrandTournoiStore.getState().active?.phase === 'bet') useGrandTournoiStore.getState().playRound(day2);
    }
    expect(useGrandTournoiStore.getState().played).toBe(2);
    expect(useGrandTournoiStore.getState().history).toHaveLength(2);
  });

  it('migration des sauvegardes du tournoi sans perte et sanitation', () => {
    const legacy = {
      lastDay: '2026-12-18', bestRank: 3, played: 4,
      history: [{ game: 'sicbo', day: '2026-12-18', rank: 3, prize: 450, stack: 1400, at: 123, standings: [{ id: 'player', name: 'Vous', isPlayer: true, stack: 1400 }] }],
      unknown: 'x',
    };
    const clean = sanitizeGrandPersisted(legacy);
    expect(clean.lastDay).toBe('2026-12-18');
    expect(clean.bestRank).toBe(3);
    expect(clean.played).toBe(4);
    expect(clean.history).toHaveLength(1);
    expect(clean.history[0]!.prize).toBe(450);
    expect(clean.history[0]!.standings[0]!.name).toBe('Vous');
    expect(sanitizeGrandPersisted('bad')).toEqual(defaultGrandPersisted());
    expect(sanitizeGrandPersisted(null).played).toBe(0);
    const storage = memoryStorage();
    storage.setItem(GRAND_STORAGE_KEY, JSON.stringify(legacy));
    expect(loadGrand(storage).played).toBe(4);
    expect(loadGrand(null)).toEqual(defaultGrandPersisted());
  });
});

describe('Phase 26 — Rang du joueur : 33 rangs, XP de mise, paliers et migration', () => {
  beforeEach(() => useRankStore.getState().resetForTests());

  it('33 rangs nommés avec emblème, seuils strictement croissants et récompense à chaque palier', () => {
    expect(RANKS).toHaveLength(RANK_COUNT);
    expect(RANK_COUNT).toBe(33);
    expect(new Set(RANKS.map((r) => r.nameFr)).size).toBe(33);
    expect(new Set(RANKS.map((r) => r.nameEn)).size).toBe(33);
    for (const r of RANKS) {
      expect(r.nameFr.length).toBeGreaterThan(2);
      expect(r.emblem.length).toBeGreaterThan(0);
      expect(r.reward.rc).toBeGreaterThan(0);
      if (r.rank > 1) expect(r.xp).toBeGreaterThan(xpForRank(r.rank - 1));
    }
    expect(xpForRank(1)).toBe(0);
    expect(xpForRank(2)).toBe(100);
    expect(xpForRank(3)).toBe(360);
    expect(xpForRank(30)).toBe(67_860);
    expect(xpForRank(33)).toBe(82_560);
    expect(BELVEDERE_RANK_REQUIRED).toBe(3);
    expect(isBelvedereUnlocked(1)).toBe(false);
    expect(isBelvedereUnlocked(2)).toBe(false);
    expect(isBelvedereUnlocked(3)).toBe(true);
    // Clés tous les 5 rangs, décorations aux rangs 6/12/18/24/30.
    expect(rankDef(5).reward.keys).toBe(1);
    expect(rankDef(10).reward.keys).toBe(1);
    expect(rankDef(6).reward.decoration).toBe('decor-plante-palmier');
    expect(rankDef(12).reward.decoration).toBe('decor-tableau-nuit');
    expect(rankDef(18).reward.decoration).toBe('decor-tapis-rubis');
    expect(rankDef(24).reward.decoration).toBe('decor-lustre-cristal');
    expect(rankDef(30).reward.decoration).toBe('decor-tapis-etoile');
    expect(rankDef(33).reward.decoration).toBe('decor-plante-belvedere');
    for (const id of [6, 12, 18, 24, 30, 33]) expect(decorItem(rankDef(id).reward.decoration!)).toBeDefined();
  });

  it('courbe d’XP de mise équilibrée : plafonnée et impossible à finir en une soirée', () => {
    expect(xpForWager(0)).toBe(0);
    expect(xpForWager(1)).toBe(1);
    expect(xpForWager(100)).toBe(9);
    expect(xpForWager(10_000)).toBe(30);
    // 2 000 grosses mises de 50 000 RC (100 M de RC misés) : 60 000 XP < rang 30.
    expect(2000 * xpForWager(50_000)).toBe(60_000);
    expect(rankFromXp(60_000)).toBeLessThan(RANK_COUNT);
    // Une soirée de 200 mises à 100 RC : ~1 800 XP, soit rang 5 au mieux.
    const eveningXp = 200 * xpForWager(100);
    expect(rankFromXp(eveningXp)).toBeLessThanOrEqual(5);
    expect(xpForTournament(1)).toBe(80);
    expect(xpForTournament(16)).toBe(20);
    // Progression cohérente autour des seuils.
    expect(rankProgress(0)).toMatchObject({ rank: 1, into: 0, need: 100, next: 2 });
    expect(rankProgress(359).rank).toBe(2);
    expect(rankProgress(360).rank).toBe(3);
    expect(rankProgress(67_860)).toMatchObject({ rank: 30, next: 31 });
    expect(rankProgress(82_560)).toMatchObject({ rank: 33, next: null, ratio: 1 });
    // Multi-paliers en un seul gain.
    const jump = applyRankXp(defaultRankState(), 500);
    expect(jump.state.rank).toBe(3);
    expect(jump.leveled.map((l) => l.rank)).toEqual([2, 3]);
    expect(jump.state.promotions).toBe(2);
    expect(applyRankXp(defaultRankState(), 0).state).toEqual(defaultRankState());
  });

  it('migration des sauvegardes de rang sans perte et sanitation', () => {
    const legacy = { xp: 420, rank: 2, promotions: 2, extra: true };
    const clean = sanitizeRankState(legacy);
    expect(clean.xp).toBe(420);
    expect(clean.rank).toBe(3); // rang recalculé depuis l'XP, l'ancien champ incohérent est ignoré
    expect(clean.promotions).toBe(2);
    const old = sanitizeRankState({ xp: 120 });
    expect(old).toEqual({ xp: 120, rank: 2, promotions: 1 });
    expect(sanitizeRankState({ xp: -5, rank: 7 })).toEqual(defaultRankState());
    expect(sanitizeRankState('broken')).toEqual(defaultRankState());
    expect(sanitizeRankState(null)).toEqual(defaultRankState());
    const storage = memoryStorage();
    storage.setItem(RANK_STORAGE_KEY, JSON.stringify(legacy));
    expect(loadRank(storage)).toEqual(clean);
    expect(loadRank(null)).toEqual(defaultRankState());
  });

  it('le store crédite l’XP à chaque mise et déclenche les paliers (sans perdre l’XP)', () => {
    const store = useRankStore.getState();
    const before = store.xp;
    const res = store.recordWager(100);
    expect(res.gained).toBe(xpForWager(100));
    expect(useRankStore.getState().xp).toBe(before + res.gained);
    store.recordWager(0);
    expect(useRankStore.getState().xp).toBe(before + res.gained);
    // Un gros ajout franchit plusieurs paliers et verse les récompenses.
    const jump = useRankStore.getState().addXp(400);
    expect(jump.leveled.length).toBeGreaterThanOrEqual(2);
    expect(useRankStore.getState().rank).toBeGreaterThanOrEqual(3);
    expect(isBelvedereUnlocked(useRankStore.getState().rank)).toBe(true);
  });
});

describe('Phase 26 — Boutique de décorations : achat, application, aperçu et sauvegarde', () => {
  beforeEach(() => {
    useDecorStore.getState().resetForTests();
    useDecorStore.getState().setPreview(null, null);
  });

  it('20 décorations réparties en 4 catégories, achetables en RC ou en clés de coffre', () => {
    expect(DECOR_ITEMS).toHaveLength(60);
    expect(DECOR_CATEGORIES.map((c) => c.id)).toEqual(['tapis', 'luminaire', 'tableau', 'plante']);
    for (const cat of DECOR_CATEGORIES) expect(DECOR_ITEMS.filter((d) => d.category === cat.id)).toHaveLength(15);
    expect(new Set(DECOR_ITEMS.map((d) => d.id)).size).toBe(60);
    expect(DECOR_ITEMS.some((d) => d.currency === 'rc')).toBe(true);
    expect(DECOR_ITEMS.some((d) => d.currency === 'keys')).toBe(true);
    for (const item of DECOR_ITEMS) {
      if (item.auctionOnly) expect(item.price).toBe(0);
      else expect(item.price).toBeGreaterThan(0);
      expect(item.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(item.accent).toMatch(/^#[0-9a-f]{6}$/i);
      expect(item.nameFr.length).toBeGreaterThan(2);
      expect(item.descFr.length).toBeGreaterThan(10);
    }
  });

  it('achat RC ou clé : solde vérifié, doublon refusé, état mis à jour', () => {
    const rcItem = DECOR_ITEMS.find((d) => d.currency === 'rc')!;
    const keyItem = DECOR_ITEMS.find((d) => d.currency === 'keys')!;
    const base = defaultDecorState();
    const poor = buyDecor(base, rcItem.id, { rc: rcItem.price - 1, keys: 0 });
    expect(poor.ok).toBe(false);
    expect(poor.state.owned).toHaveLength(0);
    const noKey = buyDecor(base, keyItem.id, { rc: 99_999, keys: 0 });
    expect(noKey.ok).toBe(false);
    const boughtRc = buyDecor(base, rcItem.id, { rc: rcItem.price, keys: 0 });
    expect(boughtRc.ok).toBe(true);
    expect(boughtRc.state.owned).toEqual([rcItem.id]);
    expect(boughtRc.price).toBe(rcItem.price);
    const dup = buyDecor(boughtRc.state, rcItem.id, { rc: 99_999, keys: 5 });
    expect(dup.ok).toBe(false);
    const boughtKey = buyDecor(boughtRc.state, keyItem.id, { rc: 0, keys: 1 });
    expect(boughtKey.ok).toBe(true);
    expect(boughtKey.state.owned).toEqual([rcItem.id, keyItem.id]);
    expect(buyDecor(base, 'decor-inconnu', { rc: 9999, keys: 9 }).ok).toBe(false);
  });

  it('application salle par salle : décoration possédée requise, retrait possible, sauvegarde conservée', () => {
    const [a, b] = DECOR_ITEMS;
    let state = defaultDecorState();
    expect(applyDecor(state, 'hall', a!.id).ok).toBe(false);
    state = buyDecor(state, a!.id, { rc: 99_999, keys: 9 }).state;
    state = buyDecor(state, b!.id, { rc: 99_999, keys: 9 }).state;
    const appliedHall = applyDecor(state, 'hall', a!.id);
    expect(appliedHall.ok).toBe(true);
    const appliedPrestige = applyDecor(appliedHall.state, 'prestige', b!.id);
    expect(appliedPrestige.ok).toBe(true);
    expect(appliedPrestige.state.applied).toEqual({ hall: a!.id, prestige: b!.id });
    // Remplacer la décoration d'une salle conserve l'autre salle.
    const replaced = applyDecor(appliedPrestige.state, 'hall', b!.id);
    expect(replaced.state.applied).toEqual({ hall: b!.id, prestige: b!.id });
    const removed = applyDecor(replaced.state, 'prestige', null);
    expect(removed.state.applied).toEqual({ hall: b!.id });
    expect(removed.state.owned).toHaveLength(2);
  });

  it('migration de sauvegarde : objets inconnus retirés, applications orphelines nettoyées, aperçu non conservé', () => {
    const item = decorItem('decor-tableau-royal')!;
    const raw = {
      owned: [item.id, 'decor-fantome', item.id, 42],
      applied: { hall: item.id, prestige: 'decor-fantome', tavern: 'decor-tapis-rubis' },
      preview: { roomId: 'hall', itemId: item.id },
    };
    const clean = sanitizeDecorState(raw);
    expect(clean.owned).toEqual([item.id]);
    expect(clean.applied).toEqual({ hall: item.id });
    expect(clean.preview).toBeNull();
    expect(sanitizeDecorState(null)).toEqual(defaultDecorState());
    expect(sanitizeDecorState('oops')).toEqual(defaultDecorState());
    const storage = memoryStorage();
    storage.setItem(DECOR_STORAGE_KEY, JSON.stringify(raw));
    expect(loadDecor(storage)).toEqual(clean);
    expect(loadDecor(null)).toEqual(defaultDecorState());
  });

  it('le store : aperçu temporaire non sauvegardé, don de rang et application persistée', () => {
    const item = decorItem('decor-plante-monstera')!;
    const store = useDecorStore.getState();
    store.grant(item.id);
    expect(useDecorStore.getState().owned).toContain(item.id);
    store.setPreview('hall', item.id);
    expect(useDecorStore.getState().preview).toEqual({ roomId: 'hall', itemId: item.id });
    // L'aperçu est temporaire : l'appliquer le consomme et il ne va jamais dans la sauvegarde.
    const storage = memoryStorage();
    storage.setItem(DECOR_STORAGE_KEY, JSON.stringify({ owned: [item.id], applied: {}, preview: { roomId: 'hall', itemId: item.id } }));
    expect(loadDecor(storage).preview).toBeNull();
    expect(useDecorStore.getState().apply('hall', item.id).ok).toBe(true);
    expect(useDecorStore.getState().applied.hall).toBe(item.id);
    expect(useDecorStore.getState().preview).toBeNull();
    expect(useDecorStore.getState().apply('hall', 'decor-tapis-ocean').ok).toBe(false);
    useDecorStore.getState().setPreview(null, null);
    expect(useDecorStore.getState().preview).toBeNull();
  });
});

describe('Phase 26 — Carrière saison 4 (41 à 50), succès et défis du tournoi', () => {
  it('50 chapitres, chapitres 41 à 50 liés au tournoi, au rang et au Belvédère', () => {
    expect(CAREER_CHAPTERS).toHaveLength(90);
    const season = CAREER_CHAPTERS.filter((c) => c.number >= 41 && c.number <= 50);
    expect(season.map((c) => c.number)).toEqual([41, 42, 43, 44, 45, 46, 47, 48, 49, 50]);
    expect(new Set(CAREER_CHAPTERS.map((c) => c.id)).size).toBe(90);
    const metrics = new Set(season.map((c) => c.objective.metric));
    for (const key of ['grandTournoisPlayed', 'grandTournoiTop5', 'grandTournoiWins', 'rankUps', 'belvedereVisits', 'belvedereRounds', 'decorationsOwned', 'decorationsApplied']) {
      expect(metrics.has(key as never), key).toBe(true);
    }
    for (const c of season) {
      expect(c.titleFr.length).toBeGreaterThan(2);
      expect(c.titleEn.length).toBeGreaterThan(2);
      expect(c.sceneFr.length).toBeGreaterThan(40);
      expect(c.sceneEn.length).toBeGreaterThan(40);
      expect(c.reward.rc).toBeGreaterThanOrEqual(800);
    }
    const m = emptyCareerMetrics();
    expect(m.playerRank).toBe(1);
    for (const key of ['grandTournoisPlayed', 'grandTournoiTop5', 'grandTournoiWins', 'rankUps', 'belvedereVisits', 'belvedereRounds', 'decorationsOwned', 'decorationsApplied'] as const) {
      expect(m[key]).toBe(0);
    }
  });

  it('8 nouveaux succès Phase 26 uniques, avec nom et description', () => {
    const ids = [
      'ach-p26-tournoi-first', 'ach-p26-tournoi-podium', 'ach-p26-tournoi-win',
      'ach-p26-rank-5', 'ach-p26-rank-10', 'ach-p26-belvedere-first',
      'ach-p26-decor-buy', 'ach-p26-decor-apply',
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

  it('défis du jour liés au Grand Tournoi présents dans la liste', () => {
    for (const [id, key, target] of [['grand-tournoi-play', 'grand-tournoi-play', 1], ['grand-tournoi-top5', 'grand-tournoi-top5', 1]] as const) {
      const def = CHALLENGE_POOL.find((c) => c.id === id);
      expect(def, id).toBeDefined();
      expect(def!.key).toBe(key);
      expect(def!.target).toBe(target);
      expect(def!.reward).toBeGreaterThan(0);
    }
  });
});
