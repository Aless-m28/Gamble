import { describe, expect, it } from 'vitest';
import { createRng } from '../../slots/rng';
import { ROOM_LIST, BUILDING, CORRIDOR, getRoom, getZoneAt } from '../../data/rooms';
import { TABLE_LIST, tablePromptLabel } from '../../data/tables';
import { CAREER_CHAPTERS, STUDIO_CHAPTERS_REQUIRED, isStudioUnlocked, emptyCareerMetrics } from '../phase20/career';
import { ACHIEVEMENTS, achievementDef } from '../../progression/catalog';
import { DECOR_ITEMS, DECOR_CATEGORIES, decorItem } from '../phase26/decorations';
import { CHALLENGE_POOL } from '../challenges';
import {
  QUIZ_BANK, QUIZ_QUESTION_COUNT, QUIZ_JOKERS, QUIZ_ENTRY, QUIZ_PAYOUT_PER_CORRECT, QUIZ_JACKPOT_CONTRIBUTION, QUIZ_JACKPOT_SEED,
  drawQuizQuestions, newQuizRound, answerQuiz, useQuizJoker, advanceQuizQuestion, isQuizFinished, quizPayout, quizOdds,
} from '../studio/quiz';
import { sanitizeQuizPersisted } from '../studio/quizStore';
import {
  SWITCH_LIMITS, startSwitchRound, swapSecondCards, switchHit, switchStand, switchDouble, switchStrategySwap, simulateSwitchRtp, settleSwitch,
} from '../blackjackSwitch';
import { handValue } from '../blackjack';
import { canSwitchDouble } from '../blackjackSwitch';
import {
  PERSONAL_JACKPOT_SEED, PERSONAL_JACKPOT_CHANCE, personalJackpotContribution, applyPersonalJackpotSpin, defaultPersonalJackpot, sanitizePersonalJackpot,
} from '../personalJackpot';

describe('Phase 34 — Le Studio (17e salle)', () => {
  it('expose la 17e salle avec bornes, porte sud, arrivée et carte 13 × 3 complète', () => {
    expect(ROOM_LIST).toHaveLength(24);
    const s = getRoom('studio');
    expect(s.name).toBe('Le Studio');
    expect(s.bounds).toEqual({ minX: 84, maxX: 96, minZ: 3, maxZ: 22 });
    expect(s.door).toEqual({ x: 90, width: 4, side: 'south' });
    expect(s.accent).toBe('#ff4d8d');
    expect(s.spawn).toMatchObject({ x: 90, z: 5.5 });
    expect(BUILDING.maxX).toBe(144);
    expect(CORRIDOR.maxX).toBe(144);
    expect(getZoneAt(-13, -17)).toBe('studio');
    expect(getZoneAt(30, -5)).toBe('corridor');
    expect(getZoneAt(-50, -5)).toBe('corridor');
    expect(getZoneAt(146, 0)).toBeNull();
    const cells = new Set<string>();
    for (const r of ROOM_LIST) for (let c = r.map.col; c < r.map.col + r.map.span; c++) {
      const key = `${c}:${r.map.row}`;
      expect(cells.has(key), key).toBe(false);
      cells.add(key);
    }
    expect(TABLE_LIST.some((t) => t.id === 'studio-quiz' && t.kind === 'quiz' && t.room === 'studio')).toBe(true);
    expect(TABLE_LIST.some((t) => t.id === 'switch-1' && t.kind === 'switch' && t.room === 'blackjack')).toBe(true);
    expect(tablePromptLabel(getRoom('studio') && TABLE_LIST.find((t) => t.id === 'studio-quiz')!)).toContain('Grand Quiz');
    expect(tablePromptLabel(TABLE_LIST.find((t) => t.id === 'switch-1')!)).toContain('Blackjack Switch');
  });

  it('Le Studio s’ouvre après les 60 chapitres des saisons 1 à 4', () => {
    expect(STUDIO_CHAPTERS_REQUIRED).toBe(60);
    expect(isStudioUnlocked(59)).toBe(false);
    expect(isStudioUnlocked(60)).toBe(true);
    expect(isStudioUnlocked(65)).toBe(true);
  });
});

describe('Phase 34 — Le Grand Quiz du Royal', () => {
  it('banque de 120 questions uniques, tirage de 10 questions à 4 choix dont une seule bonne réponse', () => {
    expect(QUIZ_BANK).toHaveLength(120);
    expect(new Set(QUIZ_BANK.map((q) => q.id)).size).toBe(120);
    expect(new Set(QUIZ_BANK.map((q) => q.question)).size).toBe(120);
    for (const q of QUIZ_BANK) {
      expect(q.correct.length).toBeGreaterThan(0);
      expect(q.wrong).toHaveLength(3);
      expect(new Set([q.correct, ...q.wrong]).size).toBe(4);
    }
    const rng = createRng(3401);
    for (let i = 0; i < 20; i++) {
      const draw = drawQuizQuestions(rng);
      expect(draw).toHaveLength(QUIZ_QUESTION_COUNT);
      expect(new Set(draw.map((q) => q.id)).size).toBe(QUIZ_QUESTION_COUNT);
      for (const q of draw) {
        expect(q.choices).toHaveLength(4);
        expect(q.choices[q.answer]).toBe(QUIZ_BANK.find((b) => b.id === q.id)!.correct);
      }
    }
  });

  it('3 jokers : 50/50 élimine 2 mauvaises réponses, Public en élimine 1, Passer avance sans point', () => {
    expect(QUIZ_JOKERS).toEqual(['fifty', 'audience', 'skip']);
    const rng = createRng(3402);
    let round = newQuizRound(rng);
    const q0 = round.questions[0]!;
    const after50 = useQuizJoker(round, 'fifty', rng);
    expect(after50.eliminated).toHaveLength(2);
    expect(after50.eliminated).not.toContain(q0.answer);
    expect(after50.jokers.fifty).toBe(true);
    const afterAudience = useQuizJoker(after50, 'audience', rng);
    expect(afterAudience.eliminated).toHaveLength(3);
    expect(afterAudience.eliminated).not.toContain(q0.answer);
    // Un joker déjà utilisé ne fait plus rien.
    expect(useQuizJoker(afterAudience, 'fifty', rng)).toBe(afterAudience);
    // Passer avance à la question suivante sans marquer de point.
    const skipped = useQuizJoker(round, 'skip', rng);
    expect(skipped.index).toBe(1);
    expect(skipped.correct).toBe(0);
    expect(skipped.jokers.skip).toBe(true);
    expect(skipped.selected).toBeNull();
    // Bonne réponse : +1 et série ; mauvaise réponse : 0.
    const good = answerQuiz(round, q0.answer);
    expect(good.correct).toBe(true);
    expect(good.round.correct).toBe(1);
    expect(good.round.streak).toBe(1);
    const wrongIndex = [0, 1, 2, 3].find((i) => i !== q0.answer)!;
    const bad = answerQuiz(round, wrongIndex);
    expect(bad.correct).toBe(false);
    expect(bad.round.correct).toBe(0);
    expect(bad.round.streak).toBe(0);
  });

  it('cagnotte : +2 RC par bonne réponse, 10/10 remporte la cagnotte, RTP et probabilités affichés', () => {
    expect(QUIZ_JACKPOT_CONTRIBUTION).toBe(2);
    expect(QUIZ_PAYOUT_PER_CORRECT).toBe(6);
    expect(QUIZ_ENTRY).toBe(20);
    expect(QUIZ_JACKPOT_SEED).toBe(5000);
    const odds = quizOdds();
    expect(odds.rtpBase).toBeCloseTo(0.75, 6);
    expect(odds.oneInPerfect).toBe(1_048_576);
    expect(odds.pPerfect).toBeCloseTo(1 / 1_048_576, 12);
    const rng = createRng(3403);
    let round = newQuizRound(rng);
    for (let i = 0; i < 10; i++) {
      const q = round.questions[round.index]!;
      const res = answerQuiz(round, q.answer);
      expect(res.correct).toBe(true);
      round = res.round;
      if (!isQuizFinished(round)) round = advanceQuizQuestion(round);
      else round = { ...round, index: round.questions.length };
    }
    expect(round.correct).toBe(10);
    expect(isQuizFinished(round)).toBe(true);
    const payout = quizPayout(round, 5240);
    expect(payout).toMatchObject({ base: 60, jackpot: 5240, total: 5300, perfect: true });
    const partial = quizPayout({ ...round, correct: 4 }, 5240);
    expect(partial).toMatchObject({ base: 24, jackpot: 0, total: 24, perfect: false });
    expect(sanitizeQuizPersisted({ jackpot: 100, plays: 3, bestCorrect: 99 }).jackpot).toBe(QUIZ_JACKPOT_SEED);
    expect(sanitizeQuizPersisted({ jackpot: 8000, plays: 3, bestCorrect: 99 }).bestCorrect).toBe(10);
  });

  it('RTP mesuré sur 100 000 manches jouées au hasard (hors cagnotte) ≈ 75 %', () => {
    const rng = createRng(3404);
    let staked = 0;
    let returned = 0;
    for (let i = 0; i < 100_000; i++) {
      let round = newQuizRound(rng);
      // Joueur « au hasard » : choisit un des 4 choix équiprobables.
      for (let j = 0; j < 10; j++) {
        const choice = Math.floor(rng() * 4);
        const res = answerQuiz(round, choice);
        round = res.round;
        if (!isQuizFinished(round)) round = advanceQuizQuestion(round);
      }
      const payout = quizPayout({ ...round, index: round.questions.length }, 0);
      staked += QUIZ_ENTRY;
      returned += payout.base;
    }
    const rtp = returned / staked;
    expect(rtp).toBeGreaterThan(0.73);
    expect(rtp).toBeLessThan(0.77);
    // eslint-disable-next-line no-console
    console.info(`[p34] RTP Grand Quiz 100k (hasard, hors cagnotte) = ${(rtp * 100).toFixed(2)} %`);
  });
});

describe('Phase 34 — Blackjack Switch', () => {
  it('deux mains, échange de la seconde carte unique, règle du 22 et blackjack 1:1', () => {
    expect(SWITCH_LIMITS).toEqual({ min: 10, max: 500 });
    const rng = createRng(3410);
    const round = startSwitchRound(rng, 25);
    expect(round.hands).toHaveLength(2);
    expect(round.hands[0].cards).toHaveLength(2);
    expect(round.hands[1].cards).toHaveLength(2);
    expect(round.dealer).toHaveLength(2);
    expect(round.totalStaked).toBe(50);
    expect(round.holeHidden).toBe(true);
    const second0 = round.hands[0].cards[1];
    const second1 = round.hands[1].cards[1];
    const swapped = swapSecondCards(round);
    expect(swapped.swapped).toBe(true);
    expect(swapped.hands[0].cards[1]).toEqual(second1);
    expect(swapped.hands[1].cards[1]).toEqual(second0);
    // Un seul échange possible.
    expect(swapSecondCards(swapped).hands[0].cards[1]).toEqual(second1);
    // Règle du 22 : le croupier pousse les mains non sautées et non blackjack.
    const base = startSwitchRound(rng, 10);
    const rule22 = {
      ...base,
      dealer: [{ rank: '10' as const, suit: '♠' as const }, { rank: 'Q' as const, suit: '♥' as const }, { rank: '2' as const, suit: '♣' as const }],
      hands: [
        { ...base.hands[0], cards: [{ rank: '10' as const, suit: '♦' as const }, { rank: '8' as const, suit: '♣' as const }], done: true },
        { ...base.hands[1], cards: [{ rank: '5' as const, suit: '♦' as const }, { rank: '6' as const, suit: '♣' as const }], done: true },
      ] as typeof base.hands,
      holeHidden: false,
    };
    settleSwitch(rule22);
    expect(rule22.hands[0].result).toBe('push22');
    expect(rule22.hands[0].returned).toBe(10);
    expect(rule22.hands[1].result).toBe('push22');
    expect(rule22.totalReturned).toBe(20);
    // Blackjack naturel payé 1:1 (et non 3:2).
    const bj = startSwitchRound(rng, 10);
    const natural = {
      ...bj,
      dealer: [{ rank: '10' as const, suit: '♠' as const }, { rank: '7' as const, suit: '♥' as const }],
      hands: [
        { ...bj.hands[0], cards: [{ rank: 'A' as const, suit: '♦' as const }, { rank: 'K' as const, suit: '♣' as const }], done: true },
        { ...bj.hands[1], cards: [{ rank: '10' as const, suit: '♦' as const }, { rank: '8' as const, suit: '♣' as const }], done: true },
      ] as typeof bj.hands,
      holeHidden: false,
    };
    settleSwitch(natural);
    expect(natural.hands[0].result).toBe('blackjack');
    expect(natural.hands[0].returned).toBe(20);
    expect(natural.hands[1].result).toBe('win');
    expect(natural.hands[1].returned).toBe(20);
  });

  it('actions : tirer, rester, doubler, conseil d’échange et règlement', () => {
    const rng = createRng(3411);
    let round = startSwitchRound(rng, 20);
    if (switchStrategySwap(round)) round = swapSecondCards(round);
    let guard = 0;
    while (round.phase === 'player' && guard++ < 30) {
      const idx = round.active;
      const v = handValue(round.hands[idx].cards);
      if (canSwitchDouble(round, idx) && v.total === 11) round = switchDouble(round, rng);
      else if (v.total < 17) round = switchHit(round, rng);
      else round = switchStand(round, rng);
    }
    expect(round.phase).toBe('settled');
    expect(round.holeHidden).toBe(false);
    expect(round.hands[0].result).toBeDefined();
    expect(round.hands[1].result).toBeDefined();
    expect(round.totalReturned).toBeGreaterThanOrEqual(0);
  });

  it('RTP mesuré sur 100 000 mains (stratégie de base simplifiée)', () => {
    const m = simulateSwitchRtp(100_000, createRng(3412));
    expect(m.hands).toBe(100_000);
    expect(m.staked).toBeGreaterThanOrEqual(2_000_000);
    expect(m.rtp).toBeGreaterThan(0.96);
    expect(m.rtp).toBeLessThan(1.01);
    // eslint-disable-next-line no-console
    console.info(`[p34] RTP Blackjack Switch 100k = ${(m.rtp * 100).toFixed(2)} % (${m.returned} / ${m.staked})`);
  }, 30_000);
});

describe('Phase 34 — Jackpot personnel', () => {
  it('monte à chaque mise (5 %, min 1 RC), tombe au hasard (1/300), repart de la mise de départ', () => {
    expect(PERSONAL_JACKPOT_SEED).toBe(500);
    expect(PERSONAL_JACKPOT_CHANCE).toBeCloseTo(1 / 300, 10);
    expect(personalJackpotContribution(20)).toBe(1);
    expect(personalJackpotContribution(100)).toBe(5);
    expect(personalJackpotContribution(1000)).toBe(50);
    const start = defaultPersonalJackpot();
    const noHit = applyPersonalJackpotSpin(start, 100, () => 0.9);
    expect(noHit.hit).toBe(false);
    expect(noHit.amount).toBe(0);
    expect(noHit.state.pool).toBe(505);
    expect(noHit.state.contributions).toBe(5);
    expect(noHit.state.spins).toBe(1);
    const hitRng = () => 0.0001;
    const hit = applyPersonalJackpotSpin(noHit.state, 100, hitRng);
    expect(hit.hit).toBe(true);
    expect(hit.amount).toBe(510);
    expect(hit.state.pool).toBe(PERSONAL_JACKPOT_SEED);
    expect(hit.state.wins).toBe(1);
    expect(hit.state.wonTotal).toBe(510);
    expect(hit.state.bestWin).toBe(510);
    // Simulation 100 000 tours : fréquence de chute proche de 1/300 et cagnotte toujours positive.
    let state = defaultPersonalJackpot();
    let hits = 0;
    const rng = createRng(3420);
    for (let i = 0; i < 100_000; i++) {
      const r = applyPersonalJackpotSpin(state, 50, rng);
      state = r.state;
      if (r.hit) hits += 1;
    }
    expect(hits).toBeGreaterThan(250);
    expect(hits).toBeLessThan(420);
    expect(state.pool).toBeGreaterThanOrEqual(PERSONAL_JACKPOT_SEED);
    expect(sanitizePersonalJackpot({ pool: 10 }).pool).toBe(PERSONAL_JACKPOT_SEED);
    expect(sanitizePersonalJackpot({ pool: 900, wins: 2 }).pool).toBe(900);
    // eslint-disable-next-line no-console
    console.info(`[p34] Jackpot personnel 100k tours : ${hits} chutes (1 sur ${(100_000 / hits).toFixed(0)}), cagnotte finale ${state.pool} RC, versé ${state.wonTotal} RC`);
  });
});

describe('Phase 34 — Carrière saison 5, succès, quête et décorations', () => {
  it('carrière : 70 chapitres dont la saison 5 (61 à 70) mène au Studio', () => {
    expect(CAREER_CHAPTERS).toHaveLength(80);
    expect(new Set(CAREER_CHAPTERS.map((c) => c.id)).size).toBe(80);
    const s5 = CAREER_CHAPTERS.filter((c) => c.number >= 61 && c.number <= 70);
    expect(s5.map((c) => c.number)).toEqual([61, 62, 63, 64, 65, 66, 67, 68, 69, 70]);
    const metrics = new Set(s5.map((c) => c.objective.metric));
    for (const k of ['studioVisits', 'quizPlays', 'quizWins', 'quizBestCorrect', 'switchPlays', 'switchWins', 'personalJackpotWins', 'decorationsApplied', 'quizCorrectTotal']) {
      expect(metrics.has(k as never)).toBe(true);
    }
    for (const c of s5) expect(c.reward.rc).toBeGreaterThan(0);
    const m = emptyCareerMetrics();
    expect(m.studioVisits).toBe(0);
    expect(m.quizPlays).toBe(0);
    expect(m.switchPlays).toBe(0);
    expect(m.personalJackpotWins).toBe(0);
  });

  it('10 nouveaux succès Phase 34 (dont Studio, Quiz, Switch, jackpot personnel, décorations)', () => {
    const ids = ACHIEVEMENTS.filter((a) => a.id.startsWith('ach-p34-')).map((a) => a.id);
    expect(ids).toHaveLength(10);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const id of ids) expect(achievementDef(id)).toBeDefined();
    const ctx = {
      played: 0, wins: 0, losses: 0, staked: 0, won: 0, bestWin: 0, jackpots: 0, streak: 0, bestStreak: 0, onlineWins: 0, sngWins: 0,
      missionsClaimed: 0, purchases: 0, games: {}, gamesSeen: [], xp: 0, balance: 0, dailyStreak: 0, owned: 0,
      careerChapters: 0, careerReplays: 0, prestigeVisits: 0, prestigeRounds: 0, prestigeWagered: 0, baccaratWins: 0, baccaratBankerWins: 0,
      baccaratNaturals: 0, crapsWins: 0, crapsNetWon: 0, leagueSessions: 0, leagueNet: 0, leagueBestNet: 0, leagueTiers: 0,
      slotsSpins: 0, slotsNetWon: 0, wheelSpins: 0, wheelWins: 0, wheelNetWon: 0, wheelBestMultiplier: 0, casinoVisits: 0, distinctRooms: 0,
      cabaretShows: 0, kenoPlays: 0, kenoWins: 0, kenoBestHits: 0, sicboRolls: 0, sicboWins: 0, grandTournoisPlayed: 0, grandTournoiTop5: 0,
      grandTournoiWins: 0, rankUps: 0, playerRank: 1, belvedereVisits: 0, belvedereRounds: 0, decorationsOwned: 30, decorationsApplied: 0,
      paiGowPlays: 0, paiGowWins: 0, cheminPlays: 0, cheminWins: 0, grandSoirNights: 0, exhibitionPlays: 0, lagoonVisits: 0, roueSpins: 0,
      roueWins: 0, table3dPlays: 0, soirWins: 0, studioVisits: 3, quizPlays: 10, quizWins: 1, quizPerfects: 1, quizBestCorrect: 10,
      quizCorrectTotal: 20, switchPlays: 3, switchWins: 1, switchHandsWon: 2, personalJackpotWins: 1, personalJackpotWon: 800,
    };
    for (const id of ids) {
      const a = achievementDef(id)!;
      const res = a.progress(ctx);
      expect(res.value).toBe(res.target);
    }
  });

  it('quête du jour liée au Studio et 20 nouvelles décorations (40 au total, 10 par catégorie)', () => {
    expect(CHALLENGE_POOL.some((c) => c.id === 'studio-quiz-play' && c.key === 'studio-quiz-play' && c.target === 1)).toBe(true);
    expect(DECOR_ITEMS).toHaveLength(60);
    expect(new Set(DECOR_ITEMS.map((d) => d.id)).size).toBe(60);
    for (const cat of DECOR_CATEGORIES) expect(DECOR_ITEMS.filter((d) => d.category === cat.id)).toHaveLength(15);
    const studio = DECOR_ITEMS.filter((d) => ['decor-tapis-studio', 'decor-luminaire-projecteur', 'decor-tableau-grand-ecran', 'decor-plante-ficus-studio', 'decor-tableau-jackpot-hall', 'decor-luminaire-enseigne-direct'].includes(d.id));
    expect(studio.length).toBeGreaterThanOrEqual(6);
    for (const id of ['decor-tapis-camera', 'decor-luminaire-poursuite', 'decor-tableau-coulisses', 'decor-plante-palmier-neon']) {
      expect(decorItem(id)?.price).toBeGreaterThan(0);
    }
    expect(DECOR_ITEMS.some((d) => d.currency === 'keys')).toBe(true);
  });
});
