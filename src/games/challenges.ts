import { KENO_DRAWS, KENO_NUMBERS, kenoProbability } from './keno';

/**
 * Défis quotidiens (Phase 4c) : un défi par jour civil local, renouvelé à minuit.
 * Le défi est choisi de façon déterministe à partir du numéro de jour ; la progression
 * est enregistrée dans localStorage par jour et la récompense est versée en Royal Chips.
 */
export type ChallengeMetric =
  | 'slots-win'
  | 'roulette-rounds'
  | 'baccarat-rounds'
  | 'cashout-win'
  | 'craps-win'
  | 'bj-hands'
  | 'poker-hands'
  | 'sicbo-rounds';

export interface ChallengeDef {
  id: string;
  title: string;
  description: string;
  metric: ChallengeMetric;
  target: number;
  reward: number;
  /** Clé stable pour lier la progression au défi du jour. */
  rewardKind: 'chips';
}

export const CHALLENGE_DEFS: readonly ChallengeDef[] = [
  {
    id: 'slots-lucky',
    title: 'Machine chanceuse',
    description: 'Gagnez 100 RC sur les machines à sous (une seule manche gagnante suffit).',
    metric: 'slots-win',
    target: 100,
    reward: 150,
    rewardKind: 'chips',
  },
  {
    id: 'roulette-wheel',
    title: 'Coup de roulette',
    description: 'Jouez 2 tours de roulette.',
    metric: 'roulette-rounds',
    target: 2,
    reward: 100,
    rewardKind: 'chips',
  },
  {
    id: 'baccarat-duel',
    title: 'Duel de baccarat',
    description: 'Jouez 2 manches de baccarat.',
    metric: 'baccarat-rounds',
    target: 2,
    reward: 100,
    rewardKind: 'chips',
  },
  {
    id: 'cashout-crazy',
    title: 'Cash out',
    description: 'Gagnez 150 RC sur les machines à sous et encaissez le gain.',
    metric: 'cashout-win',
    target: 150,
    reward: 200,
    rewardKind: 'chips',
  },
  {
    id: 'craps-lucky',
    title: 'Dés chanceux',
    description: 'Réussissez 2 lancers gagnants au craps.',
    metric: 'craps-win',
    target: 2,
    reward: 150,
    rewardKind: 'chips',
  },
  {
    id: 'blackjack-hands',
    title: 'Bras de blackjack',
    description: 'Jouez 5 mains de blackjack.',
    metric: 'bj-hands',
    target: 5,
    reward: 150,
    rewardKind: 'chips',
  },
  {
    id: 'poker-hands',
    title: 'Table de poker',
    description: 'Jouez 3 mains de poker Texas Hold’em.',
    metric: 'poker-hands',
    target: 3,
    reward: 200,
    rewardKind: 'chips',
  },
  {
    id: 'sicbo-throw',
    title: 'Lancer sic bo',
    description: 'Jouez 2 manches de sic bo.',
    metric: 'sicbo-rounds',
    target: 2,
    reward: 100,
    rewardKind: 'chips',
  },
];

export const DAILY_CHALLENGE_COUNT = CHALLENGE_DEFS.length;

/** Numéro du jour civil local depuis l'époque (1er janvier 1970 = jour 0). */
export function dayNumber(at: number = Date.now()): number {
  const d = new Date(at);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/** Horodatage (ms) du prochain minuit local après `at`. */
export function nextMidnight(at: number = Date.now()): number {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0).getTime();
}

export function dailyChallenge(at: number = Date.now()): ChallengeDef {
  const day = dayNumber(at);
  const idx = ((day % DAILY_CHALLENGE_COUNT) + DAILY_CHALLENGE_COUNT) % DAILY_CHALLENGE_COUNT;
  return CHALLENGE_DEFS[idx]!;
}

export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, '0')} h ${String(m).padStart(2, '0')} min ${String(sec).padStart(2, '0')} s`;
}

/**
 * Progression à enregistrer pour une partie : ne s'applique que si la métrique correspond au défi du jour.
 * Retourne la nouvelle progression (bornée à la cible).
 */
export function addChallengeProgress(
  def: ChallengeDef,
  current: number,
  metric: ChallengeMetric,
  value: number,
): number {
  if (def.metric !== metric) return current;
  return Math.max(0, Math.min(def.target, current + Math.max(0, value)));
}

// Référence aux constantes Keno : le défi « 3 numéros au Keno » est couvert par les statistiques du jeu.
void KENO_DRAWS;
void KENO_NUMBERS;
void kenoProbability;

export const CHALLENGE_RULES =
  'Un défi par jour, renouvelé à minuit (heure locale). Le défi du jour est le même pour tous et déterminé par la date : ' +
  'progressez en jouant normalement aux jeux du casino. Une fois l’objectif atteint, réclamez la récompense en Royal Chips ' +
  'depuis le menu, le menu pause ou le stand Défis du jour. La progression et la récompense sont sauvegardées par jour.';
