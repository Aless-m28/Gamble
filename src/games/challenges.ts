import type { StorageLike } from '../economy/walletPersistence';

/**
 * Défis quotidiens (Phase 4c) : un défi par jour (choisi dans une liste fixe selon la date),
 * progression sauvegardée par jour dans localStorage, renouvelé à minuit (heure locale).
 */
export const CHALLENGE_STORAGE_KEY = 'royale-casino:v2:challenges';

export type ChallengeMode = 'count' | 'sum' | 'best';

export interface ChallengeDef {
  id: string;
  title: string;
  /** Événement qui fait progresser le défi. */
  key: string;
  mode: ChallengeMode;
  target: number;
  reward: number;
}

export const CHALLENGE_POOL: readonly ChallengeDef[] = [
  { id: 'slots-win', title: 'Gagner 200 RC aux machines à sous', key: 'slots-win', mode: 'sum', target: 200, reward: 200 },
  { id: 'bj-hands', title: 'Jouer 4 mains de blackjack', key: 'bj-hand', mode: 'count', target: 4, reward: 150 },
  { id: 'roulette-rounds', title: 'Jouer 3 tours de roulette', key: 'roulette-round', mode: 'count', target: 3, reward: 150 },
  { id: 'keno-3', title: 'Trouver au moins 3 numéros sur un tirage Keno', key: 'keno-hits', mode: 'best', target: 3, reward: 200 },
  { id: 'craps-win', title: 'Gagner 2 lancers au craps', key: 'craps-win', mode: 'count', target: 2, reward: 200 },
  { id: 'wheel-spins', title: 'Jouer 2 tours de roue de la fortune', key: 'wheel-spin', mode: 'count', target: 2, reward: 150 },
  { id: 'poker-hands', title: 'Jouer 2 mains de poker', key: 'poker-hand', mode: 'count', target: 2, reward: 200 },
  { id: 'highcard-win', title: 'Gagner 2 duels de High Card', key: 'highcard-win', mode: 'count', target: 2, reward: 150 },
  { id: 'sicbo-win', title: 'Gagner 2 lancers au Sic Bo', key: 'sicbo-win', mode: 'count', target: 2, reward: 150 },
  { id: 'precision-good', title: 'Réussir 2 mini-jeux de précision', key: 'precision-win', mode: 'count', target: 2, reward: 150 },
  { id: 'lottery-ticket', title: 'Acheter un ticket de loterie virtuelle', key: 'lottery-ticket', mode: 'count', target: 1, reward: 100 },
  { id: 'baccarat-rounds', title: 'Jouer 2 tours de baccarat', key: 'baccarat-round', mode: 'count', target: 2, reward: 150 },
  // Phase 24 — quête du jour dédiée à la grande Roue de la Fortune du hall.
  { id: 'fortune-wheel-5', title: 'Lancer 5 fois la Roue de la Fortune du hall', key: 'fortune-wheel-spin', mode: 'count', target: 5, reward: 250 },
  // Phase 25 — rendez-vous du jour au Cabaret d’Or.
  { id: 'cabaret-show', title: 'Voir le spectacle du Cabaret d’Or', key: 'cabaret-show', mode: 'count', target: 1, reward: 250 },
  // Phase 26 — défis du jour liés au Grand Tournoi.
  { id: 'grand-tournoi-play', title: 'Participer au Grand Tournoi du jour', key: 'grand-tournoi-play', mode: 'count', target: 1, reward: 300 },
  { id: 'grand-tournoi-top5', title: 'Terminer dans le top 5 du Grand Tournoi du jour', key: 'grand-tournoi-top5', mode: 'count', target: 1, reward: 400 },
  // Phase 34 — quête du jour liée au Studio et au Grand Quiz du Royal.
  { id: 'studio-quiz-play', title: 'Jouer une manche du Grand Quiz du Royal au Studio', key: 'studio-quiz-play', mode: 'count', target: 1, reward: 350 },
  { id: 'studio-switch-play', title: 'Jouer une manche de Blackjack Switch', key: 'studio-switch-play', mode: 'count', target: 1, reward: 300 },
  // Phase 35 — quêtes du jour liées aux Enchères et à la machine Cascades.
  { id: 'auction-bid', title: 'Placer 3 enchères aux Enchères', key: 'auction-bid', mode: 'count', target: 3, reward: 300 },
  { id: 'auction-win', title: 'Remporter un lot aux Enchères', key: 'auction-win', mode: 'count', target: 1, reward: 400 },
  { id: 'cascade-play', title: 'Jouer 5 tours à la machine Cascades', key: 'cascade-play', mode: 'count', target: 5, reward: 300 },
];

/** Clé locale du jour : AAAA-MM-JJ (heure locale du joueur). */
export function dateKey(at: number): string {
  const d = new Date(at);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Numéro de jour calendaire local (pour choisir le défi). */
export function dayNumber(at: number): number {
  const d = new Date(at);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/** Défi du jour (déterministe pour une date donnée) ; `variant` = relance de défi (boutique). */
export function dailyChallenge(at: number, variant = 0): ChallengeDef {
  const v = Number.isFinite(variant) ? Math.trunc(variant) : 0;
  const idx = (((dayNumber(at) + v) % CHALLENGE_POOL.length) + CHALLENGE_POOL.length) % CHALLENGE_POOL.length;
  return CHALLENGE_POOL[idx]!;
}

export interface ChallengeState {
  day: string;
  progress: number;
  claimed: boolean;
}

export function defaultChallengeState(at: number): ChallengeState {
  return { day: dateKey(at), progress: 0, claimed: false };
}

export function sanitizeChallengeState(raw: unknown, at: number, variant = 0): ChallengeState {
  const base = defaultChallengeState(at);
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  if (d.day !== base.day) return base;
  const def = dailyChallenge(at, variant);
  const progress = typeof d.progress === 'number' && Number.isFinite(d.progress) ? Math.max(0, Math.min(def.target, d.progress)) : 0;
  return { day: base.day, progress, claimed: d.claimed === true && progress >= def.target };
}

/** Ajoute de la progression pour l'événement `key` (ignore les autres jours et les défis terminés). */
export function applyChallengeEvent(state: ChallengeState, at: number, key: string, value: number, variant = 0): ChallengeState {
  const fresh = state.day === dateKey(at) ? state : defaultChallengeState(at);
  const def = dailyChallenge(at, variant);
  if (def.key !== key) return fresh;
  const amount = Math.max(0, Number.isFinite(value) ? value : 0);
  if (amount <= 0) return fresh;
  let progress: number;
  if (def.mode === 'count') progress = fresh.progress + 1;
  else if (def.mode === 'sum') progress = fresh.progress + amount;
  else progress = Math.max(fresh.progress, amount);
  return { day: fresh.day, progress: Math.min(def.target, progress), claimed: fresh.claimed };
}

export function isChallengeComplete(state: ChallengeState, at: number, variant = 0): boolean {
  if (state.day !== dateKey(at)) return false;
  return state.progress >= dailyChallenge(at, variant).target;
}

export function msUntilMidnight(at: number): number {
  const d = new Date(at);
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0).getTime();
  return Math.max(0, next - at);
}

export function loadChallengeState(storage: StorageLike | null, at: number, variant = 0): ChallengeState {
  if (!storage) return defaultChallengeState(at);
  try {
    const raw = storage.getItem(CHALLENGE_STORAGE_KEY);
    if (!raw) return defaultChallengeState(at);
    return sanitizeChallengeState(JSON.parse(raw) as unknown, at, variant);
  } catch {
    return defaultChallengeState(at);
  }
}

export function saveChallengeState(storage: StorageLike | null, state: ChallengeState): void {
  if (!storage) return;
  try {
    storage.setItem(CHALLENGE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Stockage indisponible : l'état reste en mémoire.
  }
}

export const CHALLENGES_RULES =
  'Un nouveau défi chaque jour (renouvelé à minuit, heure locale). Sa progression se remplit automatiquement en jouant aux jeux concernés. ' +
  'Une fois l’objectif atteint, réclamez la récompense en Royal Chips : elle est créditée une seule fois par défi. ' +
  'La progression et la réclamation sont sauvegardées dans ce navigateur.';
