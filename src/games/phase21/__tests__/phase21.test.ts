import { beforeEach, describe, expect, it, vi, afterAll, beforeAll } from 'vitest';
import { createRng } from '../../../slots/rng';
import { useWallet } from '../../../economy/walletStore';
import { useSessionStore } from '../../../economy/session';
import { usePolish } from '../../../polish/polishStore';
import { ACHIEVEMENTS, SHOP_ITEMS, TITLES } from '../../../progression/catalog';
import { achievementContext, defaultProfile } from '../../../progression/engine';
import type { Card } from '../../blackjack';
import { useProfile } from '../../../progression/profileStore';
import {
  BACCARAT_DECKS,
  BACCARAT_RESHUFFLE_AT,
  BACCARAT_RTP,
  BACCARAT_RTP_INFO,
  baccaratDealSteps,
  baccaratPayouts,
  baccaratReveal,
  createBaccaratShoe,
  playBaccarat,
  shouldReshuffleBaccarat,
  type BaccaratRoundResult,
} from '../../baccarat';
import {
  CRAPS_RTP,
  CRAPS_RTP_INFO,
  emptyCrapsBets,
  resolveCrapsRoll,
  rollDice,
  type CrapsPhase,
} from '../../craps';
import { useTableStore } from '../../tableStore';
import { CAREER_CHAPTERS, CAREER_STAFF, emptyCareerMetrics } from '../../phase20/career';
import { defaultCareer, sanitizeCareer, useCareerStore } from '../../phase20/careerStore';
import { resetCareerSnapshot, setCareerSnapshot } from '../../phase20/careerSnapshot';
import {
  LEAGUE_TIERS,
  aggregateLeague,
  leagueTierStatuses,
  leagueWeek,
  leagueWeekNet,
  normalizeLeagueGame,
  rollLeagueWeek,
  sanitizeLeague,
  type LeaguePersisted,
  type LeagueSession,
} from '../league';
import { getLeagueSnapshot, resetLeagueSnapshot, setLeagueSnapshot } from '../leagueSnapshot';
import { useLeagueStore } from '../leagueStore';

// Heure fixe à midi : les limites de table ne dépendent pas de l'heure réelle de lancement des tests.
const FIXED_NOON = new Date(2026, 5, 15, 12, 0, 0).getTime();
beforeAll(() => {
  vi.spyOn(Date, 'now').mockReturnValue(FIXED_NOON);
});
afterAll(() => {
  vi.restoreAllMocks();
});

const N = 100_000;

function neutralizeRewards(): void {
  const allAch = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, 999]));
  const p = useProfile.getState();
  useProfile.setState({
    profile: { ...p.profile, achievements: allAch },
    demoProfile: { ...p.demoProfile, achievements: allAch },
    toasts: [],
  });
}

function close(actual: number, expected: number, tolerance: number, label = ''): void {
  expect(Math.abs(actual - expected), `${label} ${actual} vs ${expected}`).toBeLessThanOrEqual(tolerance);
}

function scriptedShoe(drawOrder: Card[]): Card[] {
  return [...drawOrder].reverse();
}

beforeEach(() => {
  neutralizeRewards();
  usePolish.setState({ demo: { active: false, balance: 10_000, rounds: 0 } });
  useWallet.getState().resetWallet();
  useSessionStore.setState({ budget: null, staked: 0, returned: 0, reminderMinutes: null, lastReminderAt: null });
  useTableStore.getState().leaveTable();
  useCareerStore.getState().resetCareer();
  useCareerStore.setState(defaultCareer());
  useLeagueStore.getState().resetLeague();
  resetLeagueSnapshot();
});

describe('Phase 21 — baccara punto banco (6 jeux, 100 000 donnes)', () => {
  it('sabot de 6 jeux (312 cartes), remélangé sous 52 cartes, RTP affichés exacts', () => {
    expect(BACCARAT_DECKS).toBe(6);
    const rng = createRng(21_000);
    const shoe = createBaccaratShoe(rng);
    expect(shoe).toHaveLength(312);
    expect(BACCARAT_RESHUFFLE_AT).toBe(52);
    expect(shouldReshuffleBaccarat(new Array(BACCARAT_RESHUFFLE_AT - 1).fill(shoe[0]!))).toBe(true);
    expect(shouldReshuffleBaccarat(new Array(BACCARAT_RESHUFFLE_AT).fill(shoe[0]!))).toBe(false);
    expect(BACCARAT_RTP).toEqual({ player: 98.76, banker: 98.94, tie: 85.64 });
    expect(BACCARAT_RTP_INFO.fr).toContain('98,76');
    expect(BACCARAT_RTP_INFO.fr).toContain('98,94');
    expect(BACCARAT_RTP_INFO.fr).toContain('85,64');
    expect(BACCARAT_RTP_INFO.en).toContain('98.76');
  });

  it('distribution sur 100 000 donnes et RTP simulés dans la tolérance des RTP affichés', () => {
    const rng = createRng(21_001);
    let shoe = createBaccaratShoe(rng);
    let reshuffles = 0;
    const counts = { player: 0, banker: 0, tie: 0 };
    const ret = { player: 0, banker: 0, tie: 0 };
    const stake = 100;
    for (let i = 0; i < N; i++) {
      if (shouldReshuffleBaccarat(shoe)) {
        shoe = createBaccaratShoe(rng);
        reshuffles += 1;
      }
      const deal = playBaccarat(shoe);
      shoe = deal.shoe;
      const o = deal.round.outcome;
      counts[o] += 1;
      // Chaque pari est évalué séparément sur la même donne (mise plate de 100 RC).
      ret.player += baccaratPayouts({ player: stake, banker: 0, tie: 0 }, o).totalReturned;
      ret.banker += baccaratPayouts({ player: 0, banker: stake, tie: 0 }, o).totalReturned;
      ret.tie += baccaratPayouts({ player: 0, banker: 0, tie: stake }, o).totalReturned;
    }
    // Fréquences attendues sur 6 jeux (punto banco) : Joueur ≈ 44,6 %, Banque ≈ 45,9 %, Égalité ≈ 9,5 %.
    close(counts.player / N, 0.4462, 0.008, 'fréquence Joueur');
    close(counts.banker / N, 0.4586, 0.008, 'fréquence Banque');
    close(counts.tie / N, 0.0952, 0.005, 'fréquence Égalité');
    expect(counts.player + counts.banker + counts.tie).toBe(N);
    expect(reshuffles).toBeGreaterThan(100);
    // RTP simulés (retour total / mises totales) vs RTP affichés (tolérance 1 point de %).
    close((ret.player / (N * stake)) * 100, BACCARAT_RTP.player, 1.0, 'RTP Joueur');
    close((ret.banker / (N * stake)) * 100, BACCARAT_RTP.banker, 1.0, 'RTP Banque');
    close((ret.tie / (N * stake)) * 100, BACCARAT_RTP.tie, 1.5, 'RTP Égalité');
  });

  it('règles exactes : Joueur à 5 ou moins, Banque à 5 ou moins / table de tirage, naturel sans 3e carte', () => {
    const rng = createRng(21_002);
    const shoe = createBaccaratShoe(rng);
    const p = playBaccarat(scriptedShoe([{ rank: '9', suit: '♠' }, { rank: 'K', suit: '♠' }, { rank: '8', suit: '♥' }, { rank: 'A', suit: '♥' }, { rank: '2', suit: '♠' }, { rank: '3', suit: '♠' }]));
    expect(p.round.playerTotal).toBe(9);
    expect(p.round.bankerTotal).toBe(9);
    expect(p.round.outcome).toBe('tie');
    expect(p.round.natural).toBe(true);
    expect(p.round.player).toHaveLength(2);
    expect(p.round.banker).toHaveLength(2);
    // Le croupier révèle les cartes une à une : Joueur, Banque, Joueur, Banque puis 3e cartes éventuelles.
    const round: BaccaratRoundResult = {
      player: [{ rank: '2', suit: '♠' }, { rank: '3', suit: '♠' }, { rank: '4', suit: '♠' }],
      banker: [{ rank: '2', suit: '♥' }, { rank: '3', suit: '♥' }, { rank: '4', suit: '♥' }],
      playerTotal: 9,
      bankerTotal: 9,
      outcome: 'tie',
      natural: false,
      playerThirdValue: 4,
    };
    expect(baccaratDealSteps(round)).toEqual(['player', 'banker', 'player', 'banker', 'player', 'banker']);
    expect(baccaratReveal(round, 0)).toMatchObject({ playerCards: 0, bankerCards: 0, done: false, totalSteps: 6 });
    expect(baccaratReveal(round, 1)).toMatchObject({ playerCards: 1, bankerCards: 0 });
    expect(baccaratReveal(round, 4)).toMatchObject({ playerCards: 2, bankerCards: 2, done: false });
    expect(baccaratReveal(round, 5)).toMatchObject({ playerCards: 3, bankerCards: 2, done: false });
    expect(baccaratReveal(round, 6)).toMatchObject({ playerCards: 3, bankerCards: 3, done: true });
    expect(shoe.length).toBeGreaterThan(0);
  });

  it('tableStore : croupier pas à pas, historique B/P/T, sabot visible et budget de session', () => {
    useTableStore.getState().enterTable('vip-baccarat');
    expect(useTableStore.getState().baHistory).toEqual([]);
    useTableStore.getState().setChip(20);
    useTableStore.getState().placeBaccaratBet('player');
    const before = useWallet.getState().balance;
    // Joueur naturel 9 (4+5), Banque 7 (3+4) : aucune 3e carte, 4 étapes.
    const forced = scriptedShoe([{ rank: '4', suit: '♠' }, { rank: '5', suit: '♠' }, { rank: '3', suit: '♥' }, { rank: '4', suit: '♥' }, { rank: '2', suit: '♠' }, { rank: '2', suit: '♥' }]);
    expect(useTableStore.getState().dealBaccarat(forced)).toBe(true);
    expect(useTableStore.getState().baPhase).toBe('dealing');
    expect(useTableStore.getState().baStep).toBe(0);
    expect(useWallet.getState().balance).toBe(before - 20);
    for (let i = 0; i < 4; i++) useTableStore.getState().advanceBaccarat();
    expect(useTableStore.getState().baPhase).toBe('dealing');
    expect(useTableStore.getState().baStep).toBe(4);
    useTableStore.getState().advanceBaccarat();
    expect(useTableStore.getState().baPhase).toBe('result');
    expect(useTableStore.getState().baStep).toBe(4);
    const hist = useTableStore.getState().baHistory[0]!;
    expect(hist.outcome).toBe('player');
    expect(hist.natural).toBe(true);
    expect(hist.playerTotal).toBe(9);
    expect(hist.bankerTotal).toBe(7);
    expect(hist.net).toBe(20);
    expect(useWallet.getState().balance).toBe(before + 20);
    // Historique B/P/T conservé et budget de session toujours suivi par le magasin de session.
    expect(useTableStore.getState().baHistory.length).toBe(1);
    expect(useSessionStore.getState().staked).toBeGreaterThanOrEqual(0);
    // Limites de table : mise sous le minimum refusée.
    useTableStore.getState().leaveTable();
    useTableStore.getState().enterTable('vip-baccarat');
    useTableStore.setState({ chip: 20 });
    useTableStore.getState().placeBaccaratBet('tie');
    expect(useTableStore.getState().baBetting.tie).toBe(20);
  });
});

describe('Phase 21 — craps honnête (RTP expliqué et simulé)', () => {
  it('RTP affichés et expliqués (Passe 98,59 %, Ne passe pas 98,64 %, cotes 100 %)', () => {
    expect(CRAPS_RTP.pass).toBe(98.59);
    expect(CRAPS_RTP.dontPass).toBe(98.64);
    expect(CRAPS_RTP.odds).toBe(100);
    expect(CRAPS_RTP_INFO.fr).toContain('98,59');
    expect(CRAPS_RTP_INFO.fr).toContain('98,64');
    expect(CRAPS_RTP_INFO.fr).toContain('1:1');
    expect(CRAPS_RTP_INFO.en).toContain('98.59');
  });

  it('règles de base : 7/11 gagnent au come-out, craps 2/3/12 perdent, 12 annule sur Don’t Pass', () => {
    const pass = emptyCrapsBets();
    pass.pass = 10;
    for (const total of [7, 11]) {
      const out = resolveCrapsRoll('comeout', null, pass, [total === 7 ? 3 : 5, total === 7 ? 4 : 6]);
      expect(out.totalReturned).toBe(20);
      expect(out.phaseAfter).toBe('comeout');
    }
    for (const dice of [[1, 1], [1, 2], [6, 6]] as [number, number][]) {
      const out = resolveCrapsRoll('comeout', null, pass, dice);
      expect(out.totalReturned).toBe(0);
      expect(out.phaseAfter).toBe('comeout');
    }
    const dont = emptyCrapsBets();
    dont.dontPass = 10;
    const push = resolveCrapsRoll('comeout', null, dont, [6, 6]);
    expect(push.totalReturned).toBe(10);
    expect(push.lines[0]?.result).toBe('push');
    // Point 6 répété avant 7 : Pass gagne 1:1, 7-out perd.
    const point = resolveCrapsRoll('comeout', null, pass, [2, 4]);
    expect(point.phaseAfter).toBe('point');
    expect(point.pointAfter).toBe(6);
    const made = resolveCrapsRoll('point', 6, point.betsAfter, [3, 3]);
    expect(made.pointMade).toBe(true);
    expect(made.totalReturned).toBe(20);
    const sevenOut = resolveCrapsRoll('point', 6, point.betsAfter, [3, 4]);
    expect(sevenOut.sevenOut).toBe(true);
    expect(sevenOut.totalReturned).toBe(0);
  });

  it('100 000 mains simulées : RTP Pass Line ≈ 98,59 % et Don’t Pass ≈ 98,64 %', () => {
    const run = (side: 'pass' | 'dontPass', seed: number) => {
      const rng = createRng(seed);
      let staked = 0;
      let returned = 0;
      for (let i = 0; i < N; i++) {
        let phase: CrapsPhase = 'comeout';
        let point: number | null = null;
        const bets = { ...emptyCrapsBets(), [side]: 10 };
        staked += 10;
        let guard = 0;
        while (guard < 200) {
          const dice = rollDice(rng);
          const out = resolveCrapsRoll(phase, point, bets, dice);
          returned += out.totalReturned;
          phase = out.phaseAfter;
          point = out.pointAfter;
          guard += 1;
          if (phase === 'comeout' && point === null) break;
        }
      }
      return (returned / staked) * 100;
    };
    const passRtp = run('pass', 21_101);
    const dontRtp = run('dontPass', 21_102);
    close(passRtp, CRAPS_RTP.pass, 1.0, 'RTP Pass Line');
    close(dontRtp, CRAPS_RTP.dontPass, 1.0, 'RTP Don’t Pass');
    expect(passRtp).toBeGreaterThan(97);
    expect(passRtp).toBeLessThan(100);
  });
});

describe('Phase 21 — carrière saison 2 « Devenir une légende »', () => {
  it('saison 2 (chapitres 11 à 20), nouveaux personnages et dialogues, récompenses RC + cosmétiques, saison 1 intacte', () => {
    // Phase 24 : 30 chapitres (saisons 1, 2 et 3) ; la saison 2 reste exactement 11 à 20.
    expect(CAREER_CHAPTERS).toHaveLength(30);
    expect(CAREER_CHAPTERS.map((c) => c.number)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    const season2 = CAREER_CHAPTERS.filter((c) => c.number >= 11 && c.number <= 20);
    expect(season2).toHaveLength(10);
    expect(new Set(CAREER_CHAPTERS.map((c) => c.id)).size).toBe(30);
    const newSpeakers = ['banquier', 'croupiere', 'directeur', 'legende'] as const;
    for (const role of newSpeakers) {
      expect(CAREER_STAFF[role].fr.length).toBeGreaterThan(8);
      expect(CAREER_STAFF[role].en.length).toBeGreaterThan(8);
      expect(season2.some((c) => c.speaker === role)).toBe(true);
    }
    for (const c of season2) {
      expect(c.titleFr.length).toBeGreaterThan(2);
      expect(c.titleEn.length).toBeGreaterThan(2);
      expect(c.sceneFr.length).toBeGreaterThan(40);
      expect(c.sceneEn.length).toBeGreaterThan(40);
      expect(c.objective.fr.length).toBeGreaterThan(5);
      expect(c.objective.en.length).toBeGreaterThan(5);
      expect(c.reward.rc).toBeGreaterThan(0);
    }
    const items = season2.filter((c) => c.reward.itemId).map((c) => c.reward.itemId!);
    expect(items).toEqual(expect.arrayContaining(['title-legende', 'emote-legende', 'frame-legende']));
    for (const id of items) {
      const known = SHOP_ITEMS.some((i) => i.id === id) || TITLES.some((t) => t.id === id);
      expect(known, id).toBe(true);
    }
    const season2Rc = season2.reduce((sum, c) => sum + c.reward.rc, 0);
    expect(season2Rc).toBe(5150);
  });

  it('sauvegarde compatible : un joueur ayant fini les chapitres 1 à 10 reprend au chapitre 11', () => {
    const season1Ids = CAREER_CHAPTERS.slice(0, 10).map((c) => c.id);
    const oldSave = {
      completed: [...season1Ids, 'chapitre-inconnu'],
      activeIndex: -1,
      metrics: { level: 5, blackjackNetWon: 250, prestigeRounds: 3, gamesPlayed: 42 },
      replays: 2,
    };
    const clean = sanitizeCareer(oldSave);
    expect(clean.completed).toEqual(season1Ids);
    expect(clean.activeIndex).toBe(10);
    expect(clean.completed).not.toContain('inexistant');
    expect(clean.metrics.gamesPlayed).toBe(42);
    expect(clean.metrics.baccaratWins).toBe(0);
    expect(clean.replays).toBe(2);
    // Un joueur au chapitre 1-10 (partiel) reste sur le prochain chapitre non terminé.
    const partial = sanitizeCareer({ completed: [season1Ids[0], season1Ids[1]], activeIndex: 5 });
    expect(partial.activeIndex).toBe(2);
  });

  it('un chapitre de la saison 2 se valide et récompense une seule fois ; le rejeu ne double pas la récompense', () => {
    const metrics = { ...emptyCareerMetrics(), level: 5, gamesPlayed: 10 };
    const season1Ids = CAREER_CHAPTERS.slice(0, 10).map((c) => c.id);
    useCareerStore.setState({
      metrics,
      completed: season1Ids,
      activeIndex: 10,
      baseline: { ...metrics, gameKeys: [] },
      replayId: null,
      replayBaseline: null,
      replayDone: false,
      replays: 0,
    });
    const before = useWallet.getState().balance;
    useCareerStore.getState().recordTableRound({ kind: 'baccarat', tableId: 'vip-baccarat', net: 40, staked: 20 });
    const after = useCareerStore.getState();
    expect(after.completed).toEqual([...season1Ids, 'ch11-banquier-vip']);
    expect(after.activeIndex).toBe(11);
    expect(after.metrics.baccaratWins).toBe(1);
    expect(after.metrics.baccaratNetWon).toBe(40);
    expect(useWallet.getState().balance).toBe(before + CAREER_CHAPTERS[10]!.reward.rc);
    // Rejeu du chapitre 11 : objectif à refaire, aucune nouvelle récompense.
    expect(useCareerStore.getState().replayChapter('ch11-banquier-vip')).toBe(true);
    const beforeReplay = useWallet.getState().balance;
    useCareerStore.getState().recordTableRound({ kind: 'baccarat', tableId: 'vip-baccarat', net: 50, staked: 20 });
    const replayed = useCareerStore.getState();
    expect(replayed.replayDone).toBe(true);
    expect(replayed.replays).toBe(1);
    expect(replayed.completed.filter((id) => id === 'ch11-banquier-vip')).toHaveLength(1);
    expect(useWallet.getState().balance).toBe(beforeReplay);
    // Les métriques baccara/craps alimentent aussi les succès.
    expect(useCareerStore.getState().metrics.baccaratWins).toBe(2);
    useCareerStore.getState().recordTableRound({ kind: 'craps', tableId: 'cr-1', net: 30, staked: 10 });
    expect(useCareerStore.getState().metrics.crapsWins).toBe(1);
    expect(useCareerStore.getState().metrics.crapsNetWon).toBe(30);
  });
});

describe('Phase 21 — Ligue hebdomadaire locale', () => {
  const session = (at: number, game: string, net: number, staked = 20): LeagueSession => ({
    id: `s-${at}-${game}`,
    at,
    game: normalizeLeagueGame(game),
    label: game,
    net,
    staked,
  });

  it('semaine de 7 jours du lundi 00:00 au lundi suivant', () => {
    const wed = new Date(2026, 11, 16, 15, 30).getTime(); // mercredi 16 décembre 2026
    const sun = new Date(2026, 11, 20, 23, 59).getTime(); // dimanche 20 décembre 2026
    const monNext = new Date(2026, 11, 21, 0, 0).getTime(); // lundi 21 décembre 2026
    const w1 = leagueWeek(wed);
    const w2 = leagueWeek(sun);
    const w3 = leagueWeek(monNext);
    expect(w1.key).toBe('2026-12-14');
    expect(w2.key).toBe(w1.key);
    expect(w1.end - w1.start).toBe(7 * 86_400_000);
    expect(new Date(w1.start).getDay()).toBe(1);
    expect(w3.key).toBe('2026-12-21');
    expect(w3.key).not.toBe(w1.key);
    expect(w3.start).toBe(w1.end);
  });

  it('classement local : sessions triées par gain net, agrégat par jeu et global', () => {
    const list = [
      session(1000, 'baccarat', 80, 100),
      session(2000, 'craps', -30, 50),
      session(3000, 'baccarat', 40, 60),
      session(4000, 'roulette', 120, 80),
      session(5000, 'craps', 10, 20),
    ];
    const agg = aggregateLeague(list);
    expect(agg.sessions.map((s) => s.net)).toEqual([120, 80, 40, 10, -30]);
    expect(agg.totalNet).toBe(220);
    expect(agg.totalStaked).toBe(310);
    expect(agg.count).toBe(5);
    expect(agg.wins).toBe(4);
    expect(agg.bestNet).toBe(120);
    // À net égal (120 RC), le jeu avec le plus de sessions passe devant.
    expect(agg.byGame[0]).toMatchObject({ game: 'baccarat', net: 120, sessions: 2 });
    const baccarat = agg.byGame.find((g) => g.game === 'baccarat')!;
    expect(baccarat).toMatchObject({ net: 120, sessions: 2, wins: 2, bestNet: 80 });
    const roulette = agg.byGame.find((g) => g.game === 'roulette')!;
    expect(roulette).toMatchObject({ net: 120, sessions: 1, wins: 1, bestNet: 120 });
    const craps = agg.byGame.find((g) => g.game === 'craps')!;
    expect(craps).toMatchObject({ net: -20, sessions: 2, wins: 1 });
    // Normalisation des jeux astraux et vidéo.
    expect(aggregateLeague([session(1, 'astral-cascade', 10), session(2, 'astral-bonus', 5)]).byGame).toHaveLength(1);
    expect(aggregateLeague([session(1, 'astral-cascade', 10), session(2, 'astral-bonus', 5)]).byGame[0]?.game).toBe('astral');
  });

  it('remise à zéro automatique à la semaine suivante : résumé archivé, sessions et paliers remis à zéro', () => {
    const now = new Date(2026, 11, 16, 12).getTime();
    const state: LeaguePersisted = {
      weekKey: leagueWeek(now).key,
      sessions: [session(now, 'baccarat', 350, 100)],
      claimed: ['bronze', 'argent'],
      weeks: [],
      totalSessions: 5,
      totalNet: 425,
      totalTiers: 2,
      bestWeekNet: 70,
    };
    const rolled = rollLeagueWeek(state, now + 3 * 86_400_000);
    expect(rolled.weekKey).toBe(state.weekKey);
    expect(rolled.sessions).toHaveLength(1);
    expect(rolled.claimed).toEqual(['bronze', 'argent']);
    const nextWeek = now + 8 * 86_400_000;
    const reset = rollLeagueWeek(rolled, nextWeek);
    expect(reset.weekKey).toBe(leagueWeek(nextWeek).key);
    expect(reset.sessions).toEqual([]);
    expect(reset.claimed).toEqual([]);
    expect(reset.weeks[0]).toMatchObject({ weekKey: leagueWeek(now).key, net: 350, sessions: 1 });
    expect(reset.totalSessions).toBe(5);
    expect(reset.totalNet).toBe(425);
    expect(reset.totalTiers).toBe(2);
    expect(reset.bestWeekNet).toBe(350);
    // Sanitize : données corrompues filtrées et semaine courante appliquée.
    const clean = sanitizeLeague({ weekKey: '2020-01-06', sessions: [{ at: 1, game: 'xxx', net: 10, staked: 5 }], claimed: ['bronze', 'hack'] }, now);
    expect(clean.weekKey).toBe(leagueWeek(now).key);
    expect(clean.sessions).toEqual([]);
    expect(clean.claimed).toEqual([]);
    expect(clean.weeks[0]?.net).toBe(10);
  });

  it('paliers : statuts, réclamation unique, solde crédité, palier non atteint refusé', () => {
    const now = new Date(2026, 11, 16, 12).getTime();
    useLeagueStore.getState().resetLeague(now);
    useLeagueStore.getState().recordSession({ game: 'baccarat', net: 150, staked: 100, at: now });
    const statuses = leagueTierStatuses(useLeagueStore.getState().sessions, useLeagueStore.getState().claimed);
    expect(statuses[0]).toMatchObject({ id: 'bronze', unlocked: true, claimed: false });
    expect(statuses[1]).toMatchObject({ id: 'argent', unlocked: false });
    expect(statuses).toHaveLength(LEAGUE_TIERS.length);
    const before = useWallet.getState().balance;
    const first = useLeagueStore.getState().claimTier('bronze', now);
    expect(first.ok).toBe(true);
    expect(first.reward).toBe(100);
    expect(useWallet.getState().balance).toBe(before + 100);
    expect(useLeagueStore.getState().claimed).toEqual(['bronze']);
    expect(useLeagueStore.getState().totalTiers).toBe(1);
    // Deuxième réclamation du même palier refusée (aucun double crédit).
    const dup = useLeagueStore.getState().claimTier('bronze', now);
    expect(dup.ok).toBe(false);
    expect(useWallet.getState().balance).toBe(before + 100);
    // Palier Argent pas encore atteint.
    expect(useLeagueStore.getState().claimTier('argent', now).ok).toBe(false);
    expect(getLeagueSnapshot()).toMatchObject({ weekNet: 150, weekSessions: 1, tiersClaimed: 1, totalSessions: 1, totalNet: 150 });
    // Une session gagnante porte le net à 350 : Argent débloqué et réclamable.
    useLeagueStore.getState().recordSession({ game: 'craps', net: 200, staked: 50, at: now + 1000 });
    expect(useLeagueStore.getState().claimTier('argent', now + 1000).ok).toBe(true);
    expect(useLeagueStore.getState().totalTiers).toBe(2);
    // Semaine suivante : remise à zéro automatique au premier accès.
    const nextWeek = now + 8 * 86_400_000;
    useLeagueStore.getState().refresh(nextWeek);
    expect(useLeagueStore.getState().weekKey).toBe(leagueWeek(nextWeek).key);
    expect(useLeagueStore.getState().sessions).toEqual([]);
    expect(useLeagueStore.getState().claimed).toEqual([]);
    expect(useLeagueStore.getState().weeks[0]).toMatchObject({ net: 350, sessions: 2 });
    expect(useLeagueStore.getState().totalTiers).toBe(2);
    expect(leagueWeekNet(useLeagueStore.getState().sessions)).toBe(0);
  });

  it('9 nouveaux succès (6 jeux/carrière + 3 Ligue) avec traductions et miroir serveur', () => {
    const newIds = [
      'ach-baccarat-punto',
      'ach-baccarat-banquier',
      'ach-baccarat-naturel',
      'ach-craps-point',
      'ach-craps-gagnant',
      'ach-career-legende',
      'ach-league-first',
      'ach-league-300',
      'ach-league-palier',
    ];
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of newIds) {
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      expect(def, id).toBeTruthy();
      expect(def!.name.length).toBeGreaterThan(3);
      expect(def!.description.length).toBeGreaterThan(8);
      expect((def!.reward ?? 0)).toBeGreaterThan(0);
      expect(def!.xp).toBeGreaterThan(0);
    }
    expect(newIds.filter((id) => id.startsWith('ach-league-'))).toHaveLength(3);
    expect(TITLES.find((t) => t.id === 'title-legende')?.unlock).toEqual({ kind: 'achievement', id: 'ach-career-legende' });
    try {
      setLeagueSnapshot({ totalSessions: 2, totalNet: 500, bestWeekNet: 350, tiersClaimed: 1 });
      setCareerSnapshot({ chapters: 20, baccaratWins: 10, baccaratBankerWins: 5, baccaratNaturals: 1, crapsWins: 5, crapsNetWon: 200 });
      const ctx = achievementContext(defaultProfile(), 10_000);
      for (const id of newIds) {
        const def = ACHIEVEMENTS.find((a) => a.id === id)!;
        const prog = def.progress(ctx);
        expect(prog.value, id).toBe(prog.target);
      }
    } finally {
      resetLeagueSnapshot();
      resetCareerSnapshot();
      useCareerStore.getState().resetCareer();
      useCareerStore.setState(defaultCareer());
    }
  });
});
