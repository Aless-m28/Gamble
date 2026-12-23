import { useProfile } from '../../progression/profileStore';
import { setCareerSnapshot } from '../phase20/careerSnapshot';
import { useCasinoEventsStore } from '../../events/casinoEventsStore';

/**
 * Étape 3 — compteurs carrière du Cercle : mains jouées, quintes flush royales
 * et mains gagnées après relance contre un croupier qualifié au Caribbean Stud,
 * meilleure série de batailles gagnées au Casino War. Stockés à part pour ne pas
 * toucher aux métriques des jeux existants ; ils alimentent l'instantané carrière
 * lu par le moteur de succès, puis refreshAchievements débloque et notifie.
 */
export interface CercleCareerCounters {
  handsPlayed: number;
  caribbeanRoyals: number;
  caribbeanQualifiedWins: number;
  warStreak: number;
  warBestStreak: number;
}

const KEY = 'royale-casino:v2:cercle';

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

const EMPTY: CercleCareerCounters = {
  handsPlayed: 0,
  caribbeanRoyals: 0,
  caribbeanQualifiedWins: 0,
  warStreak: 0,
  warBestStreak: 0,
};

function load(): CercleCareerCounters {
  try {
    const raw = storage()?.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const d = JSON.parse(raw) as Record<string, unknown>;
    return {
      handsPlayed: readInt(d.handsPlayed),
      caribbeanRoyals: readInt(d.caribbeanRoyals),
      caribbeanQualifiedWins: readInt(d.caribbeanQualifiedWins),
      warStreak: readInt(d.warStreak),
      warBestStreak: readInt(d.warBestStreak),
    };
  } catch {
    return { ...EMPTY };
  }
}

let counters: CercleCareerCounters = load();
setCareerSnapshot({
  cercleHandsPlayed: counters.handsPlayed,
  cercleCaribbeanRoyals: counters.caribbeanRoyals,
  cercleCaribbeanQualifiedWins: counters.caribbeanQualifiedWins,
  cercleWarBestStreak: counters.warBestStreak,
});

export function getCercleCounters(): CercleCareerCounters {
  return { ...counters };
}

export function resetCercleCounters(): void {
  counters = { ...EMPTY };
  try {
    storage()?.removeItem(KEY);
  } catch {
    /* stockage indisponible */
  }
  setCareerSnapshot({
    cercleHandsPlayed: 0,
    cercleCaribbeanRoyals: 0,
    cercleCaribbeanQualifiedWins: 0,
    cercleWarBestStreak: 0,
  });
}

let flashHandSeq = 0;

/** Enregistre une main terminée du Cercle (une seule fois par main). */
export function recordCercleHand(info: {
  game: 'caribbeanstud' | 'casinowar';
  royalFlush?: boolean;
  qualifiedWin?: boolean;
  warWin?: boolean;
}): void {
  counters = {
    ...counters,
    handsPlayed: counters.handsPlayed + 1,
    caribbeanRoyals: counters.caribbeanRoyals + (info.royalFlush ? 1 : 0),
    caribbeanQualifiedWins: counters.caribbeanQualifiedWins + (info.qualifiedWin ? 1 : 0),
  };
  if (info.game === 'casinowar') {
    const warStreak = info.warWin ? counters.warStreak + 1 : 0;
    counters = {
      ...counters,
      warStreak,
      warBestStreak: Math.max(counters.warBestStreak, warStreak),
    };
  }
  try {
    storage()?.setItem(KEY, JSON.stringify(counters));
  } catch {
    /* stockage indisponible */
  }
  setCareerSnapshot({
    cercleHandsPlayed: counters.handsPlayed,
    cercleCaribbeanRoyals: counters.caribbeanRoyals,
    cercleCaribbeanQualifiedWins: counters.caribbeanQualifiedWins,
    cercleWarBestStreak: counters.warBestStreak,
  });
  useProfile.getState().refreshAchievements();
  // Étape 2 — Défi éclair : la main terminée compte une seule fois (identifiant unique
  // par appel). Aucun effet sur les règles, les paiements ou le solde du Cercle.
  const tableId = info.game === 'casinowar' ? 'cercle-casinowar-1' : 'cercle-caribbeanstud-1';
  const sourceId = `cercle:${tableId}:${Date.now()}:${(flashHandSeq += 1)}`;
  if (info.game === 'casinowar') {
    useCasinoEventsStore.getState().recordAction({ metric: 'tableWinStreak', tableId, won: info.warWin === true, sourceId });
  } else {
    useCasinoEventsStore.getState().recordAction({ metric: 'tableHands', tableId, sourceId });
  }
}
