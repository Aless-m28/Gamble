import { useProfile } from '../../progression/profileStore';
import { setCareerSnapshot } from '../phase20/careerSnapshot';
import type { TurfTicketSettlement } from './turf';

/**
 * Étape 3 — compteurs carrière du Turf : paris gagnants (gagnant, placé ou
 * couplé) et couplés gagnants (désordre). Stockés à part pour ne pas toucher aux
 * métriques des jeux existants ; ils alimentent l'instantané carrière lu par le
 * moteur de succès, puis refreshAchievements débloque et notifie.
 */
export interface TurfCareerCounters {
  wins: number;
  forecastWins: number;
}

const KEY = 'royale-casino:v2:turf';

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

function load(): TurfCareerCounters {
  try {
    const raw = storage()?.getItem(KEY);
    if (!raw) return { wins: 0, forecastWins: 0 };
    const d = JSON.parse(raw) as Record<string, unknown>;
    return { wins: readInt(d.wins), forecastWins: readInt(d.forecastWins) };
  } catch {
    return { wins: 0, forecastWins: 0 };
  }
}

let counters: TurfCareerCounters = load();
setCareerSnapshot({ turfWins: counters.wins, turfForecastWins: counters.forecastWins });

export function getTurfCounters(): TurfCareerCounters {
  return { ...counters };
}

export function resetTurfCounters(): void {
  counters = { wins: 0, forecastWins: 0 };
  try {
    storage()?.removeItem(KEY);
  } catch {
    /* stockage indisponible */
  }
  setCareerSnapshot({ turfWins: 0, turfForecastWins: 0 });
}

/** Enregistre les tickets réglés à l'arrivée : un succès par pari gagnant / couplé gagnant. */
export function recordTurfSettlement(settlements: readonly TurfTicketSettlement[]): void {
  let wins = 0;
  let forecastWins = 0;
  for (const s of settlements) {
    if (!s.won) continue;
    wins += 1;
    if (s.ticket.type === 'forecast') forecastWins += 1;
  }
  if (wins === 0) return;
  counters = { wins: counters.wins + wins, forecastWins: counters.forecastWins + forecastWins };
  try {
    storage()?.setItem(KEY, JSON.stringify(counters));
  } catch {
    /* stockage indisponible */
  }
  setCareerSnapshot({ turfWins: counters.wins, turfForecastWins: counters.forecastWins });
  useProfile.getState().refreshAchievements();
}
