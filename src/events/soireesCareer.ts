import { setCareerSnapshot } from '../games/phase20/careerSnapshot';

/**
 * Étape 3 — Les Soirées du Cercle : compteurs carrière des quatre succès dédiés
 * (boisson pendant un Happy Hour, jackpot pendant une Heure du Jackpot, Défi éclair
 * réussi, partie jouée entre 2 h et 4 h du matin). Stockés à part (clé locale
 * `royale-casino:v2:soirees`) pour ne pas toucher aux métriques des jeux existants ;
 * ils alimentent l'instantané carrière lu par le moteur de succès.
 *
 * Ce module n'importe aucun store : le profil enregistre son rafraîchissement via
 * `setSoireesRefreshHandler`, ce qui évite tout import circulaire. Aucun effet sur
 * les règles, les paiements, les probabilités ou les soldes.
 */
export type SoireesMetric = 'happyDrinks' | 'jackpotHourWins' | 'flashDone' | 'nightOwlPlays';

export interface SoireesCounters {
  happyDrinks: number;
  jackpotHourWins: number;
  flashDone: number;
  nightOwlPlays: number;
}

const KEY = 'royale-casino:v2:soirees';

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function readInt(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

const EMPTY: SoireesCounters = {
  happyDrinks: 0,
  jackpotHourWins: 0,
  flashDone: 0,
  nightOwlPlays: 0,
};

function load(): SoireesCounters {
  try {
    const raw = storage()?.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const d = JSON.parse(raw) as Record<string, unknown>;
    return {
      happyDrinks: readInt(d.happyDrinks),
      jackpotHourWins: readInt(d.jackpotHourWins),
      flashDone: readInt(d.flashDone),
      nightOwlPlays: readInt(d.nightOwlPlays),
    };
  } catch {
    return { ...EMPTY };
  }
}

let counters: SoireesCounters = load();

function syncSnapshot(): void {
  setCareerSnapshot({
    soireesHappyDrinks: counters.happyDrinks,
    soireesJackpotHourWins: counters.jackpotHourWins,
    soireesFlashDone: counters.flashDone,
    soireesNightOwlPlays: counters.nightOwlPlays,
  });
}

syncSnapshot();

let refreshHandler: (() => void) | null = null;

/** Le profil enregistre ici son `refreshAchievements` (une seule fois au démarrage). */
export function setSoireesRefreshHandler(fn: (() => void) | null): void {
  refreshHandler = fn;
}

export function getSoireesCounters(): SoireesCounters {
  return { ...counters };
}

export function resetSoireesCounters(): void {
  counters = { ...EMPTY };
  try {
    storage()?.removeItem(KEY);
  } catch {
    /* stockage indisponible */
  }
  syncSnapshot();
}

/**
 * Compte une action réelle liée aux Soirées du Cercle, met à jour l'instantané
 * carrière, sauvegarde, puis redemande la vérification des succès (sauf demande
 * explicite contraire : un appelant qui vérifie déjà les succès lui-même).
 */
export function recordSoireesEvent(metric: SoireesMetric, refresh = true): void {
  counters = { ...counters, [metric]: counters[metric] + 1 };
  try {
    storage()?.setItem(KEY, JSON.stringify(counters));
  } catch {
    /* stockage indisponible */
  }
  syncSnapshot();
  if (refresh) refreshHandler?.();
}

/** Vrai entre 2 h et 4 h du matin (heure locale, 4 h exclue). */
export function isNightOwlTime(now: number): boolean {
  const hour = new Date(now).getHours();
  return hour >= 2 && hour < 4;
}
