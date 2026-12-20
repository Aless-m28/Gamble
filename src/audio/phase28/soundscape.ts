/**
 * Phase 28 — Ambiance sonore par salle (données pures).
 * Lits : nappe de la salle, brouhaha des visiteurs (selon l'affluence),
 * machines à sous proches, gains et gros lots. Aucun son ne démarre avant
 * `audio.unlock()` (geste utilisateur) : ces fonctions ne calculent que des gains.
 */

export interface SoundscapeMix {
  room: string;
  /** Gain du lit de la salle (0..1). */
  bed: number;
  /** Gain du brouhaha (0..1), proportionnel à la foule. */
  crowd: number;
  /** Gain des machines proches (0..1). */
  slots: number;
  /** Gain des cloches de gains lointaines (0..1). */
  wins: number;
}

export interface SoundscapeInput {
  room: string;
  /** Affluence 0..1 (cycle jour/nuit). */
  crowd?: number;
  /** Nombre de machines à sous à portée (0..12). */
  nearSlots?: number;
}

/** Salles avec un lit de machines à sous audible. */
const SLOT_ROOMS: Record<string, number> = {
  slots: 12,
  hall: 4,
  corridor: 2,
  social: 2,
  astral: 0,
};

/** Nombre de machines à sous proches d'une salle. */
export function nearSlotsFor(room: string, override?: number): number {
  const n = override ?? SLOT_ROOMS[room] ?? 0;
  return Math.max(0, Math.min(12, Math.round(Number.isFinite(n) ? n : 0)));
}

/** Mixage du lit sonore pour une salle et une affluence données. */
export function soundscapeFor(input: SoundscapeInput): SoundscapeMix {
  const room = input.room || 'hall';
  const crowd = Math.max(0, Math.min(1, Number.isFinite(input.crowd) ? (input.crowd as number) : 0.6));
  const slots = nearSlotsFor(room, input.nearSlots);
  const hallLike = room === 'hall' || room === 'corridor';
  return {
    room,
    bed: hallLike ? 0.55 : 0.45,
    crowd: Math.round((0.15 + crowd * 0.55) * (hallLike ? 1 : 0.75) * 100) / 100,
    slots: Math.round(Math.min(1, slots / 12) * 0.8 * 100) / 100,
    wins: Math.round((0.12 + slots * 0.035) * 100) / 100,
  };
}

export type WinTier = 'small' | 'big' | 'jackpot';

/** Classe un gain en petit gain, gros gain ou jackpot. */
export function winTierFor(amount: number): WinTier | null {
  const a = Number.isFinite(amount) ? amount : 0;
  if (a <= 0) return null;
  if (a >= 5000) return 'jackpot';
  if (a >= 250) return 'big';
  return 'small';
}

/** Fréquence des événements de brouhaha / machines (secondes). */
export function soundscapePeriod(mix: SoundscapeMix): { crowdEvery: number; slotsEvery: number } {
  return {
    crowdEvery: Math.max(0.5, 2.6 - mix.crowd * 1.8),
    slotsEvery: mix.slots > 0 ? Math.max(0.55, 3.2 - mix.slots * 2.4) : 99,
  };
}
