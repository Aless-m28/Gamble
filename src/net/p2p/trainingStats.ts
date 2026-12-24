/**
 * Lot 24 — statistiques d'entraînement « entre amis », mémorisées sur l'appareil.
 * Purement locales : jetons d'entraînement (JT) uniquement, aucun Royal Chip.
 */
export interface TrainingStats {
  sessions: number;
  handsPlayed: number;
  handsWon: number;
  biggestPot: number;
  bestHand: string;
  /** Jetons nets cumulés (positif = gain, négatif = perte). */
  netChips: number;
}

export const TRAINING_STATS_KEY = 'royale_p2p_training_stats_v1';

export interface TrainingStatsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): TrainingStatsStorage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function emptyTrainingStats(): TrainingStats {
  return { sessions: 0, handsPlayed: 0, handsWon: 0, biggestPot: 0, bestHand: '', netChips: 0 };
}

function safeInt(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.trunc(n));
}

export function sanitizeTrainingStats(raw: unknown): TrainingStats {
  if (!raw || typeof raw !== 'object') return emptyTrainingStats();
  const d = raw as Record<string, unknown>;
  const net = typeof d.netChips === 'number' && Number.isFinite(d.netChips) ? Math.trunc(d.netChips) : 0;
  return {
    sessions: safeInt(d.sessions),
    handsPlayed: safeInt(d.handsPlayed),
    handsWon: safeInt(d.handsWon),
    biggestPot: safeInt(d.biggestPot),
    bestHand: typeof d.bestHand === 'string' ? d.bestHand.slice(0, 80) : '',
    netChips: net,
  };
}

export function loadTrainingStats(storage: TrainingStatsStorage | null = defaultStorage()): TrainingStats {
  try {
    const raw = storage?.getItem(TRAINING_STATS_KEY);
    return raw ? sanitizeTrainingStats(JSON.parse(raw)) : emptyTrainingStats();
  } catch {
    return emptyTrainingStats();
  }
}

export function saveTrainingStats(stats: TrainingStats, storage: TrainingStatsStorage | null = defaultStorage()): void {
  try {
    storage?.setItem(TRAINING_STATS_KEY, JSON.stringify(sanitizeTrainingStats(stats)));
  } catch {
    // stockage indisponible : les stats restent en mémoire pour la session
  }
}

export function resetTrainingStats(storage: TrainingStatsStorage | null = defaultStorage()): TrainingStats {
  const empty = emptyTrainingStats();
  saveTrainingStats(empty, storage);
  return empty;
}

/** Rang approximatif d'un nom de main du moteur (0 = carte haute, 9 = quinte flush royale). */
export function bestHandRank(name: string): number {
  const n = name.trim();
  if (!n) return -1;
  if (n.startsWith('Quinte flush royale')) return 9;
  if (n.startsWith('Quinte flush')) return 8;
  if (n.startsWith('Carré')) return 7;
  if (n.startsWith('Full')) return 6;
  if (n.startsWith('Couleur')) return 5;
  if (n.startsWith('Suite')) return 4;
  if (n.startsWith('Brelan')) return 3;
  if (n.startsWith('Double paire')) return 2;
  if (n.startsWith('Paire')) return 1;
  return 0;
}

export function betterTrainingHand(candidate: string, current: string): boolean {
  if (!candidate.trim()) return false;
  if (!current.trim()) return true;
  return bestHandRank(candidate) > bestHandRank(current);
}

export interface TrainingDelta {
  handsPlayed?: number;
  handsWon?: number;
  biggestPot?: number;
  bestHand?: string;
  netChips?: number;
}

export function mergeTrainingStats(stats: TrainingStats, delta: TrainingDelta): TrainingStats {
  const handsPlayed = Math.max(0, Math.round(delta.handsPlayed ?? 0));
  const handsWon = Math.max(0, Math.min(handsPlayed, Math.round(delta.handsWon ?? 0)));
  const biggestPot = Math.max(0, Math.round(delta.biggestPot ?? 0));
  const netChips = Math.round(delta.netChips ?? 0);
  const bestHand = delta.bestHand && betterTrainingHand(delta.bestHand, stats.bestHand) ? delta.bestHand : stats.bestHand;
  return {
    sessions: stats.sessions,
    handsPlayed: stats.handsPlayed + handsPlayed,
    handsWon: stats.handsWon + handsWon,
    biggestPot: Math.max(stats.biggestPot, biggestPot),
    bestHand,
    netChips: stats.netChips + netChips,
  };
}

function jtText(value: number): string {
  const rounded = Math.round(value);
  const abs = Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${abs} JT`;
}

/** Ligne « Depuis toujours : … » affichée dans le salon et sur le podium. */
export function trainingStatsLine(stats: TrainingStats, lang: 'fr' | 'en' = 'fr'): string {
  if (stats.sessions === 0 && stats.handsPlayed === 0) {
    return lang === 'en'
      ? 'All time: no practice session yet.'
      : 'Depuis toujours : aucune session d’entraînement pour l’instant.';
  }
  const parts: string[] = [];
  if (lang === 'en') {
    parts.push(`${stats.sessions} session${stats.sessions > 1 ? 's' : ''}`);
    parts.push(`${stats.handsPlayed} hand${stats.handsPlayed > 1 ? 's' : ''} played`);
    parts.push(`${stats.handsWon} hand${stats.handsWon > 1 ? 's' : ''} won`);
    parts.push(`biggest pot ${stats.biggestPot > 0 ? jtText(stats.biggestPot).replace('+', '') : '—'}`);
    parts.push(`best hand ${stats.bestHand || '—'}`);
    parts.push(`net chips ${jtText(stats.netChips)}`);
    return `All time: ${parts.join(' · ')}`;
  }
  parts.push(`${stats.sessions} session${stats.sessions > 1 ? 's' : ''}`);
  parts.push(`${stats.handsPlayed} main${stats.handsPlayed > 1 ? 's' : ''} jouée${stats.handsPlayed > 1 ? 's' : ''}`);
  parts.push(`${stats.handsWon} main${stats.handsWon > 1 ? 's' : ''} gagnée${stats.handsWon > 1 ? 's' : ''}`);
  parts.push(`plus gros pot ${stats.biggestPot > 0 ? jtText(stats.biggestPot).replace('+', '') : '—'}`);
  parts.push(`meilleure main ${stats.bestHand || '—'}`);
  parts.push(`jetons nets ${jtText(stats.netChips)}`);
  return `Depuis toujours : ${parts.join(' · ')}`;
}
