/**
 * Lot 24 — magasin local des statistiques d'entraînement (poker entre amis).
 * Observe le résumé de session diffusé par l'hôte et cumule les deltas sur
 * l'appareil ; aucune donnée ne quitte le navigateur.
 */
import { create } from 'zustand';
import type { TableState } from './types';
import {
  emptyTrainingStats,
  loadTrainingStats,
  mergeTrainingStats,
  resetTrainingStats,
  saveTrainingStats,
  type TrainingStats,
} from './trainingStats';

interface Baseline {
  handsPlayed: number;
  handsWon: number;
  chips: number;
}

let lastKey = '';
let baseline: Baseline | null = null;

interface TrainingStatsState {
  stats: TrainingStats;
  observe: (table: TableState | null | undefined) => void;
  reset: () => void;
}

export const useTrainingStats = create<TrainingStatsState>((set, get) => ({
  stats: loadTrainingStats(),
  observe: (table) => {
    if (!table || table.game !== 'poker' || !table.code || !table.you || table.watching) return;
    if (table.phase === 'lobby') return;
    const s = table.sessionSummary;
    if (!s) return;
    const key = `${table.code}:${table.roundId}:${table.you}`;
    if (key !== lastKey) {
      lastKey = key;
      baseline = { handsPlayed: s.handsPlayed, handsWon: s.handsWon, chips: s.finalChips };
      // Une nouvelle table (ou une nouvelle manche) compte comme une session d'entraînement.
      const next: TrainingStats = { ...get().stats, sessions: get().stats.sessions + 1 };
      saveTrainingStats(next);
      set({ stats: next });
      return;
    }
    if (!baseline) return;
    const deltaHands = s.handsPlayed - baseline.handsPlayed;
    if (deltaHands <= 0) return;
    const deltaWon = Math.max(0, s.handsWon - baseline.handsWon);
    const deltaChips = s.finalChips - baseline.chips;
    const next = mergeTrainingStats(get().stats, {
      handsPlayed: deltaHands,
      handsWon: deltaWon,
      biggestPot: s.biggestPot,
      bestHand: s.bestHand,
      netChips: deltaChips,
    });
    baseline = { handsPlayed: s.handsPlayed, handsWon: s.handsWon, chips: s.finalChips };
    saveTrainingStats(next);
    set({ stats: next });
  },
  reset: () => {
    lastKey = '';
    baseline = null;
    set({ stats: resetTrainingStats() });
  },
}));

/** Pour les tests : oublie la session observée sans effacer les stats enregistrées. */
export function resetTrainingObserverForTests(): void {
  lastKey = '';
  baseline = null;
  useTrainingStats.setState({ stats: emptyTrainingStats() });
}
