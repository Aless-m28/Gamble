import { create } from 'zustand';
import { browserStorage, type StorageLike } from '../../economy/walletPersistence';
import { bankCredit, bankStake } from '../../economy/bank';
import { createRng, randomSeed } from '../../slots/rng';
import { audio } from '../../audio';
import {
  QUIZ_ENTRY,
  QUIZ_QUESTION_COUNT,
  QUIZ_JACKPOT_CONTRIBUTION,
  QUIZ_JACKPOT_SEED,
  advanceQuizQuestion,
  answerQuiz,
  currentQuestion,
  isQuizFinished,
  newQuizRound,
  quizPayout,
  useQuizJoker,
  type QuizJoker,
  type QuizRound,
} from './quiz';
import { useCareerStore } from '../phase20/careerStore';
import { useProfile } from '../../progression/profileStore';
import { useChallengesStore } from '../challengeStore';

export const QUIZ_STORAGE_KEY = 'royale-casino:v2:studio-quiz';

export interface QuizSummary {
  correct: number;
  total: number;
  base: number;
  jackpot: number;
  totalWon: number;
  perfect: boolean;
  bestStreak: number;
}

export interface QuizPersisted {
  jackpot: number;
  plays: number;
  wins: number;
  perfects: number;
  bestCorrect: number;
  bestStreak: number;
}

export function defaultQuizPersisted(): QuizPersisted {
  return { jackpot: QUIZ_JACKPOT_SEED, plays: 0, wins: 0, perfects: 0, bestCorrect: 0, bestStreak: 0 };
}

export function sanitizeQuizPersisted(raw: unknown): QuizPersisted {
  const base = defaultQuizPersisted();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  return {
    jackpot: Math.max(QUIZ_JACKPOT_SEED, int(d.jackpot) || QUIZ_JACKPOT_SEED),
    plays: int(d.plays),
    wins: int(d.wins),
    perfects: int(d.perfects),
    bestCorrect: Math.min(10, int(d.bestCorrect)),
    bestStreak: Math.min(10, int(d.bestStreak)),
  };
}

function loadQuiz(storage: StorageLike | null): QuizPersisted {
  try {
    const raw = storage?.getItem(QUIZ_STORAGE_KEY);
    return raw ? sanitizeQuizPersisted(JSON.parse(raw)) : defaultQuizPersisted();
  } catch {
    return defaultQuizPersisted();
  }
}

function persist(storage: StorageLike | null, s: QuizPersisted): void {
  try {
    storage?.setItem(QUIZ_STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* stockage indisponible */
  }
}

interface QuizStoreState extends QuizPersisted {
  round: QuizRound | null;
  summary: QuizSummary | null;
  notice: string;
  hostLine: string;
  audienceLine: string;
  reactionToken: number;
  start: () => boolean;
  pick: (choice: number) => void;
  joker: (joker: QuizJoker) => void;
  next: () => void;
  close: () => void;
  resetForTests: () => void;
}

const storage = browserStorage();
const initial = loadQuiz(storage);

const HOST_GOOD = ['Bonne réponse ! Le public est avec vous.', 'Exact ! La cagnotte grimpe.', 'Bravo, quelle précision !'];
const HOST_BAD = ['Raté ! Le Studio retient son souffle.', 'Hélas, ce n’était pas celle-là.', 'Ooh… le public grimace.'];
const HOST_WIN = ['Sans-faute ! Vous empochez la cagnotte du Royal !', 'Dix sur dix ! Le plateau explose !'];
const HOST_LOSE = ['La manche est terminée, revenez tenter la cagnotte !'];
const AUDIENCE_GOOD = ['👏 👏 👏', '🔥 La salle applaudit !', '🎉 Énorme !'];
const AUDIENCE_BAD = ['😮 Ooh…', '😬 Silence dans les gradins', '🙈 Le public se cache les yeux'];

function pickLine(lines: readonly string[]): string {
  return lines[Math.floor(Math.random() * lines.length)]!;
}

export const useQuizStore = create<QuizStoreState>((set, get) => {
  const recordSession = (_round: QuizRound, jackpotAfter: number, summary: QuizSummary) => {
    const prev = get();
    const nextPersist: QuizPersisted = {
      jackpot: jackpotAfter,
      plays: prev.plays + 1,
      wins: prev.wins + (summary.correct >= 5 ? 1 : 0),
      perfects: prev.perfects + (summary.perfect ? 1 : 0),
      bestCorrect: Math.max(prev.bestCorrect, summary.correct),
      bestStreak: Math.max(prev.bestStreak, summary.bestStreak),
    };
    set(nextPersist);
    persist(storage, nextPersist);
    useCareerStore.getState().recordQuiz({
      correct: summary.correct,
      total: summary.total,
      perfect: summary.perfect,
      won: summary.totalWon > summary.base,
      stake: QUIZ_ENTRY,
    });
    useChallengesStore.getState().record('studio-quiz-play', 1);
  };

  const settle = (round: QuizRound) => {
    const jackpotBefore = get().jackpot;
    const payout = quizPayout(round, jackpotBefore);
    const summary: QuizSummary = {
      correct: round.correct,
      total: round.questions.length,
      base: payout.base,
      jackpot: payout.jackpot,
      totalWon: payout.total,
      perfect: payout.perfect,
      bestStreak: round.bestStreak,
    };
    if (payout.total > 0) bankCredit(payout.total, payout.perfect ? 'Grand Quiz du Royal · sans-faute' : 'Grand Quiz du Royal · gains', 'bonus');
    const jackpotAfter = payout.perfect ? QUIZ_JACKPOT_SEED : jackpotBefore;
    recordSession(round, jackpotAfter, summary);
    useProfile.getState().refreshAchievements();
    if (payout.perfect) audio.jackpot();
    else if (summary.correct > 0) audio.winSmall();
    set({
      round: null,
      summary,
      hostLine: payout.perfect ? pickLine(HOST_WIN) : pickLine(HOST_LOSE),
      audienceLine: payout.perfect ? pickLine(AUDIENCE_GOOD) : (summary.correct >= 5 ? pickLine(AUDIENCE_GOOD) : pickLine(AUDIENCE_BAD)),
      reactionToken: get().reactionToken + 1,
    });
  };

  const advance = (round: QuizRound) => {
    if (isQuizFinished(round)) {
      settle(round);
      return;
    }
    set({ round });
  };

  return {
    ...initial,
    round: null,
    summary: null,
    notice: '',
    hostLine: 'Bienvenue au Grand Quiz du Royal ! Prêt à affronter le plateau ?',
    audienceLine: '🎥 Le public prend place dans les gradins…',
    reactionToken: 0,

    start: () => {
      if (get().round) return true;
      if (!bankStake(QUIZ_ENTRY)) {
        set({ notice: 'Solde insuffisant : il faut 20 RC pour entrer sur le plateau.', summary: null });
        audio.error();
        return false;
      }
      const round = newQuizRound(createRng(randomSeed()));
      set({
        round,
        summary: null,
        notice: '',
        hostLine: 'Première question : à vous de jouer !',
        audienceLine: '🤫 Le public retient son souffle…',
        reactionToken: get().reactionToken + 1,
      });
      audio.chip();
      return true;
    },

    pick: (choice) => {
      const round = get().round;
      if (!round || round.selected !== null) return;
      const res = answerQuiz(round, choice);
      if (!res.round || res.round.selected === null) return;
      let nextRound = res.round;
      let jackpot = get().jackpot;
      if (res.correct) {
        jackpot += QUIZ_JACKPOT_CONTRIBUTION;
        const p = { jackpot, plays: get().plays, wins: get().wins, perfects: get().perfects, bestCorrect: get().bestCorrect, bestStreak: get().bestStreak };
        set({ jackpot });
        persist(storage, p);
        audio.winSmall();
      } else {
        audio.error();
      }
      const lastQuestion = nextRound.index >= nextRound.questions.length - 1;
      set({
        round: nextRound,
        hostLine: res.correct ? pickLine(HOST_GOOD) : pickLine(HOST_BAD),
        audienceLine: res.correct ? pickLine(AUDIENCE_GOOD) : pickLine(AUDIENCE_BAD),
        reactionToken: get().reactionToken + 1,
      });
      if (lastQuestion) {
        // Lot 52 — dernière question répondue : la réponse reste affichée 1,1 s puis le
        // résultat complet (cagnotte d'un sans-faute comprise) est calculé une seule fois.
        window.setTimeout(() => {
          const r = get().round;
          if (r && r.index === r.questions.length - 1 && r.selected !== null) {
            settle({ ...r, index: r.questions.length });
          }
        }, 1100);
      }
      return;
      set({
        round: nextRound,
        hostLine: res.correct ? pickLine(HOST_GOOD) : pickLine(HOST_BAD),
        audienceLine: res.correct ? pickLine(AUDIENCE_GOOD) : pickLine(AUDIENCE_BAD),
        reactionToken: get().reactionToken + 1,
      });
    },

    joker: (joker) => {
      const round = get().round;
      if (!round || round.selected !== null) return;
      if (round.jokers[joker]) return;
      const next = useQuizJoker(round, joker, createRng(randomSeed()));
      if (joker === 'skip') {
        if (isQuizFinished(next)) {
          settle(next);
          return;
        }
        set({
          round: next,
          hostLine: 'On passe ! Le public murmure…',
          audienceLine: '🤔 Question passée, pas de point.',
          reactionToken: get().reactionToken + 1,
        });
        return;
      }
      set({
        round: next,
        hostLine: joker === 'fifty' ? 'Joker 50/50 : deux mauvaises réponses éliminées !' : 'Le public vous souffle une piste !',
        audienceLine: joker === 'fifty' ? '✂️ Deux choix éliminés' : '🙋 Le public élimine une mauvaise réponse',
        reactionToken: get().reactionToken + 1,
      });
      audio.click();
    },

    next: () => {
      const round = get().round;
      if (!round) return;
      if (isQuizFinished(round)) {
        settle(round);
        return;
      }
      if (round.selected === null) return;
      advance(advanceQuizQuestion(round));
      audio.click();
      set({ hostLine: 'Question suivante !', audienceLine: '👀 Les gradins suivent…', reactionToken: get().reactionToken + 1 });
    },

    close: () => {
      const round = get().round;
      if (round && round.selected !== null && round.index >= round.questions.length - 1) {
        // Lot 52 — dernière réponse déjà donnée (pendant le délai de 1,1 s) : le résultat
        // complet est calculé une seule fois, cagnotte comprise, même si on ferme.
        // Le minuteur en attente ne fera rien : la manche est terminée (round = null).
        settle({ ...round, index: round.questions.length });
        return;
      }
      if (round && round.correct > 0 && round.index > 0) {
        // Sortie en cours de manche : les bonnes réponses déjà trouvées restent payées.
        const partial = { ...round, questions: round.questions.slice(0, round.index), index: round.index };
        const payout = quizPayout(partial, get().jackpot);
        if (payout.base > 0) bankCredit(payout.base, 'Grand Quiz du Royal · gains', 'bonus');
        const summary: QuizSummary = {
          correct: round.correct, total: QUIZ_QUESTION_COUNT, base: payout.base, jackpot: 0, totalWon: payout.base,
          perfect: false, bestStreak: round.bestStreak,
        };
        recordSession(partial, get().jackpot, summary);
        useProfile.getState().refreshAchievements();
        set({ round: null, summary, notice: '' });
        return;
      }
      set({ round: null, summary: null, notice: '' });
    },

    resetForTests: () => {
      const fresh = defaultQuizPersisted();
      persist(storage, fresh);
      set({ ...fresh, round: null, summary: null, notice: '', hostLine: 'Bienvenue au Grand Quiz du Royal !', audienceLine: '🎥 Le public prend place…', reactionToken: 0 });
    },
  };
});

export function quizProgressLabel(round: QuizRound | null): string {
  if (!round) return '';
  const q = currentQuestion(round);
  return q ? `Question ${Math.min(round.index + 1, round.questions.length)}/${round.questions.length} · ${q.category}` : '';
}
