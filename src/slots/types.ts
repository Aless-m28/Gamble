/**
 * Types partagés de la logique des machines à sous.
 * Aucun import d'affichage (Three.js, React) ici : ces modules sont purs et
 * peuvent être exécutés tels quels côté serveur autoritaire.
 */

export const SLOT_REELS = 3;
export const SLOT_ROWS = 3;

/** Dessin vectoriel disponible pour une icône de symbole (canvas 3D et SVG UI). */
export type SymbolArt =
  | 'seven'
  | 'star'
  | 'diamond'
  | 'club'
  | 'spade'
  | 'heart'
  | 'crown'
  | 'coin'
  | 'moon'
  | 'bell'
  | 'scarab'
  | 'skull'
  | 'bolt'
  | 'eye'
  | 'leaf'
  | 'ankh'
  | 'key'
  | 'sun'
  | 'anchor';

export type SlotSymbolId = string;

export interface SlotSymbolDef {
  id: SlotSymbolId;
  label: string;
  art: SymbolArt;
  /** Couleur principale du symbole (hex). */
  color: string;
  /** Couleur de lueur / halo (hex). */
  glow: string;
}

/** Une ligne de paiement : une rangée (0 = haut, 1 = milieu, 2 = bas) par rouleau. */
export interface PaylineDef {
  id: number;
  name: string;
  rows: readonly number[];
}

/** Gain pour `count` symboles identiques alignés depuis le rouleau de gauche, en multiples de la mise par ligne. */
export interface PaytableEntry {
  symbol: SlotSymbolId;
  count: 2 | 3 | 4 | 5;
  multiplier: number;
}

/** Règle spéciale d'une machine Phase 23. */
export type SlotFeature =
  | { kind: 'double-bonus'; symbol: SlotSymbolId; bonusMultiplier: number; tripleMultiplier: number }
  | { kind: 'expanding'; symbol: SlotSymbolId }
  | { kind: 'shared-jackpot'; chance: number };


export interface JackpotRule {
  /** Symbole requis sur la ligne centrale. */
  symbol: SlotSymbolId;
  /** Rangée du jackpot (1 = ligne centrale). */
  row: number;
  /** Part de chaque mise totale versée dans la cagnotte (0 à 1). */
  contributionRate: number;
  /** Montant auquel la cagnotte revient après un jackpot. */
  seed: number;
}

export interface SlotThemeDef {
  /** Couleur d'accent (boutons, néons de la machine). */
  accent: string;
  /** Couleur lumineuse des néons. */
  accentEmissive: string;
  /** Couleur du corps de la machine. */
  body: string;
  /** Texte du bandeau supérieur. */
  headerText: string;
  /** Fond du panneau de jeu (UI). */
  panel: string;
  /** Halo lumineux (UI). */
  glow: string;
}

export interface SlotMusicDef {
  title: string;
  bpm: number;
  /** Notes (Hz) de la gamme utilisée pour le thème musical. */
  notes: readonly number[];
  wave: 'sine' | 'triangle' | 'square' | 'sawtooth';
}

export interface SlotMachineConfig {
  id: string;
  name: string;
  tagline: string;
  reels: number;
  rows: number;
  symbols: readonly SlotSymbolDef[];
  /** 3 bandes de rouleaux (même longueur, une suite d'identifiants de symboles). */
  strips: readonly (readonly SlotSymbolId[])[];
  /** Lignes ; les N premières sont actives quand le joueur choisit N lignes. */
  paylines: readonly PaylineDef[];
  /** Règle bonus optionnelle (Phase 23). */
  feature?: SlotFeature;
  /** RTP affiché (fraction 0–1) pour les machines Phase 23. */
  rtp?: number;
  paytable: readonly PaytableEntry[];
  /** Mises par ligne proposées, en Royal Chips. */
  betSteps: readonly number[];
  defaultBetPerLine: number;
  jackpot: JackpotRule;
  theme: SlotThemeDef;
  music: SlotMusicDef;
}

export interface LineWinCell {
  reel: number;
  row: number;
}

/** Gain d'une ligne de paiement sur un tour. */
export interface LineWin {
  lineId: number;
  lineName: string;
  symbol: SlotSymbolId;
  count: 2 | 3 | 4 | 5;
  multiplier: number;
  /** Gain en Royal Chips (multiplicateur × mise par ligne). */
  amount: number;
  cells: LineWinCell[];
}

export interface GridCell {
  symbol: SlotSymbolId;
  winning: boolean;
  lineIds: number[];
}

/** Grille du résultat : `grid[reel][row]`, row 0 = haut, 1 = milieu, 2 = bas. */
export type SlotGrid = SlotSymbolId[][];
