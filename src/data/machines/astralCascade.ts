/**
 * Phase 14 — Machine à sous « Cascade Astrale 243 » (Salon Astral).
 * Configuration dédiée : grille 5 × 3 (243 façons), cascades successives avec
 * multiplicateur croissant (×1 → ×8), mise libre parmi 5 paliers.
 * Le moteur pur est dans src/games/p12/astralCascade.ts (réutilise les symboles
 * et les façons de Cascade 243). Le GLB associé est `astral_cascade_slot`.
 */
export interface AstralCascadeConfig {
  id: 'astral-cascade-slot';
  name: string;
  tagline: string;
  /** Modèle 3D placé dans le Salon Astral. */
  model: 'astral_cascade_slot';
  room: 'astral';
  grid: { cols: 5; rows: 3; ways: 243 };
  /** Nombre maximal de cascades par tour (et multiplicateur maximal). */
  maxCascades: 8;
  /** Multiplicateur appliqué à chaque cascade (croissant, plafonné à ×8). */
  multipliers: readonly number[];
  /** Nombre de cascades consécutives qui déclenche le « jackpot cosmique ». */
  jackpotCascades: 4;
  betSteps: readonly number[];
  defaultBet: number;
  theme: {
    accent: string;
    accentEmissive: string;
    body: string;
    panel: string;
    glow: string;
    headerText: string;
  };
  symbols: ReadonlyArray<{ id: string; label: string; color: string }>;
  music: { title: string; bpm: number; notes: number[]; wave: 'sine' };
}

export const ASTRAL_CASCADE_CONFIG: AstralCascadeConfig = {
  id: 'astral-cascade-slot',
  name: 'Cascade Astrale 243',
  tagline: '5 rouleaux, 243 façons, cascades cosmiques jusqu’à ×8.',
  model: 'astral_cascade_slot',
  room: 'astral',
  grid: { cols: 5, rows: 3, ways: 243 },
  maxCascades: 8,
  multipliers: [1, 2, 3, 4, 5, 6, 7, 8],
  jackpotCascades: 4,
  betSteps: [10, 25, 50, 100, 250],
  defaultBet: 25,
  theme: {
    accent: '#8f7bff',
    accentEmissive: '#b7a8ff',
    body: '#120e30',
    panel: '#1a1440',
    glow: '#5ad8ff',
    headerText: 'CASCADE ASTRALE 243',
  },
  symbols: [
    { id: 'ankh', label: 'Ankh', color: '#ffd45e' },
    { id: 'comete', label: 'Comète', color: '#5ad8ff' },
    { id: 'cristal', label: 'Cristal', color: '#b7a8ff' },
    { id: 'planete', label: 'Planète', color: '#ff8fb8' },
    { id: 'etoile', label: 'Étoile', color: '#fff2b0' },
  ],
  music: { title: 'Cascade Cosmique', bpm: 108, notes: [261.63, 329.63, 392.0, 523.25, 659.25], wave: 'sine' },
};

export const ASTRAL_CASCADE_BETS: readonly number[] = ASTRAL_CASCADE_CONFIG.betSteps;
