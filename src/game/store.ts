import { create } from 'zustand';
import { detectDefaultQuality, isTouchDevice, loadQualityMode, saveQualityMode, type QualityLevel, type QualityMode } from '../config/settings';
import type { RoomZone } from '../data/rooms';
import type { TableInfo } from '../three/scenes/rooms/types';
import type { P12GameId } from '../games/p12/games';

export interface P12OpenState {
  game: P12GameId;
  tableId?: string;
}

/** Jeux du Salon Astral ouverts depuis la 3D (Phase 14). */
export type AstralGameId = 'astral-cascade' | 'astral-bonus';

export type Screen = 'menu' | 'playing';
export type PanelId =
  | 'credits' | 'pause' | 'map' | 'online'
  | 'profile' | 'wallet' | 'leaderboard' | 'missions' | 'achievements' | 'shop'
  | 'career'
  | 'league'
  | null;

export interface InteractionPrompt {
  id: string;
  label: string;
  machineId?: string;
}

export interface GameUiState {
  screen: Screen;
  loadingProgress: number;
  loadingLabel: string;
  paused: boolean;
  panel: PanelId;
  /** Phase 37 : origine de l'onglet voyage rapide (plan) — 'pause' ou 'direct' (bouton HUD / touche T). */
  mapOrigin: 'direct' | 'pause';
  prompt: InteractionPrompt | null;
  quality: QualityLevel;
  /** Mode choisi : « auto » (adaptatif) ou un palier fixe. */
  qualityMode: QualityMode;
  /** Panneau de diagnostic des performances visible (aussi via ?perf=1). */
  perfVisible: boolean;
  isTouch: boolean;
  pointerLocked: boolean;
  error: string | null;
  /** Salle (ou couloir) où se trouve le joueur. */
  room: RoomZone | null;
  /** Fiche d'une table / objet dont le jeu arrive à la Phase 4. */
  phase4: TableInfo | null;
  /** Table Phase 13 ouverte : jeu p12 affiché par-dessus la salle. */
  p12: P12OpenState | null;
  /** Jeu du Salon Astral ouvert (Phase 14) : Cascade Astrale 243 ou Tour de bonus Astral. */
  astral: AstralGameId | null;
  /** Phase 24 — Roue de la Fortune du hall ouverte. */
  fortuneWheel: boolean;
  /** Phase 30 — jeu de table ouvert depuis une table 3D (Pai Gow, Chemin de fer). */
  p29: { game: 'paigow' | 'chemin'; tableId: string } | null;
  /** Phase 31 — guichet de la Banque Royale ouvert. */
  bank: boolean;
  /** Phase 34 — Grand Quiz du Royal (Studio) et Blackjack Switch (salle des tables). */
  quiz: boolean;
  bjSwitch: boolean;
  /** Phase 35 — La Vente aux enchères, Cascades et Baccarat Royal. */
  auction: boolean;
  cascades: boolean;
  baccaratRoyal: boolean;
  /** Phase 25 — fondu de passage de salle (jeton incrémenté à chaque changement). */
  roomFadeToken: number;
  lastRoomPrepMs: number;

  // actions
  setScreen: (screen: Screen) => void;
  setLoading: (progress: number, label: string) => void;
  enterGame: () => void;
  goToMenu: () => void;
  setPaused: (paused: boolean) => void;
  openPanel: (panel: PanelId) => void;
  closePanel: () => void;
  /** Phase 37 : ouvre le voyage rapide (plan) ; le rappelle pour le refermer. */
  toggleFastTravel: () => void;
  setPrompt: (prompt: InteractionPrompt | null) => void;
  setQuality: (quality: QualityLevel) => void;
  /** Baisse/remonte automatique : change le palier sans quitter le mode Auto. */
  setAutoQuality: (quality: QualityLevel) => void;
  setQualityMode: (mode: QualityMode) => void;
  setPerfVisible: (visible: boolean) => void;
  setPointerLocked: (locked: boolean) => void;
  setError: (error: string | null) => void;
  startGameLoading: () => void;
  setRoom: (room: RoomZone | null) => void;
  openPhase4: (info: TableInfo) => void;
  closePhase4: () => void;
  openP12: (game: P12GameId, tableId?: string) => void;
  closeP12: () => void;
  openAstral: (game: AstralGameId) => void;
  closeAstral: () => void;
  openFortuneWheel: () => void;
  closeFortuneWheel: () => void;
  openP29: (game: 'paigow' | 'chemin', tableId: string) => void;
  closeP29: () => void;
  openBank: () => void;
  closeBank: () => void;
  openQuiz: () => void;
  closeQuiz: () => void;
  openSwitch: () => void;
  closeSwitch: () => void;
  openAuction: () => void;
  closeAuction: () => void;
  openCascades: () => void;
  closeCascades: () => void;
  openBaccaratRoyal: () => void;
  closeBaccaratRoyal: () => void;
  notifyRoomSwitch: (prepMs: number) => void;
}

const initialQualityMode: QualityMode = loadQualityMode('auto');
const initialPerfVisible =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('perf');

export const useGameStore = create<GameUiState>((set, get) => ({
  screen: 'menu',
  loadingProgress: 0,
  loadingLabel: 'Préparation du casino…',
  paused: false,
  panel: null,
  mapOrigin: 'direct',
  prompt: null,
  quality: initialQualityMode === 'auto' ? detectDefaultQuality() : initialQualityMode,
  qualityMode: initialQualityMode,
  perfVisible: initialPerfVisible,
  isTouch: isTouchDevice(),
  pointerLocked: false,
  error: null,
  room: null,
  phase4: null,
  p12: null,
  astral: null,
  fortuneWheel: false,
  p29: null,
  bank: false,
  quiz: false,
  bjSwitch: false,
  auction: false,
  cascades: false,
  baccaratRoyal: false,
  roomFadeToken: 0,
  lastRoomPrepMs: 0,

  setScreen: (screen) => set({ screen }),
  setLoading: (loadingProgress, loadingLabel) => set({ loadingProgress, loadingLabel }),
  enterGame: () => set({ screen: 'playing', paused: false, panel: null }),
  goToMenu: () => set({ screen: 'menu', paused: false, panel: null, prompt: null, phase4: null, p12: null, astral: null, fortuneWheel: false, p29: null, bank: false, quiz: false, bjSwitch: false, auction: false, cascades: false, baccaratRoyal: false }),
  setPaused: (paused) =>
    set((s) => ({
      paused,
      // La pause n'ouvre le menu que si aucun panneau n'est déjà ouvert.
      panel: paused ? (s.panel === 'credits' || s.panel === 'map' ? s.panel : 'pause') : null,
    })),
  openPanel: (panel) =>
    set((s) => ({
      panel,
      paused: panel !== null,
      mapOrigin: panel === 'map' && s.panel === 'pause' ? 'pause' : 'direct',
    })),
  closePanel: () => set({ panel: null, paused: false }),
  toggleFastTravel: () => {
    const s = get();
    // Un jeu ou un panneau plein écran (banque, quiz, table Phase 12, roue…) garde la priorité : T n'ouvre pas le plan par-dessus.
    if (s.bank || s.phase4 || s.p12 || s.astral || s.fortuneWheel || s.p29 || s.quiz || s.bjSwitch || s.auction || s.cascades || s.baccaratRoyal) return;
    set(s.panel === 'map' ? { panel: null, paused: false } : { panel: 'map', paused: true, mapOrigin: 'direct' });
  },
  setPrompt: (prompt) => {
    const current = get().prompt;
    if (current?.id === prompt?.id && current?.label === prompt?.label) return;
    set({ prompt });
  },
  setQuality: (quality) => {
    saveQualityMode(quality);
    set({ quality, qualityMode: quality });
  },
  setAutoQuality: (quality) => set({ quality }),
  setQualityMode: (mode) => {
    saveQualityMode(mode);
    if (mode === 'auto') set({ qualityMode: 'auto' });
    else set({ qualityMode: mode, quality: mode });
  },
  setPerfVisible: (perfVisible) => set({ perfVisible }),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  setError: (error) => set({ error }),
  startGameLoading: () => set({ loadingProgress: 0, loadingLabel: 'Préparation du casino…' }),
  setRoom: (room) => set({ room }),
  openPhase4: (phase4) => set({ phase4, paused: true }),
  openBank: () => set({ bank: true, paused: true, panel: null }),
  closeBank: () => set({ bank: false, paused: false }),
  openQuiz: () => set({ quiz: true, paused: true, panel: null }),
  closeQuiz: () => set({ quiz: false, paused: false }),
  openSwitch: () => set({ bjSwitch: true, paused: true, panel: null }),
  closeSwitch: () => set({ bjSwitch: false, paused: false }),
  openAuction: () => set({ auction: true, paused: true, panel: null }),
  closeAuction: () => set({ auction: false, paused: false }),
  openCascades: () => set({ cascades: true, paused: true, panel: null }),
  closeCascades: () => set({ cascades: false, paused: false }),
  openBaccaratRoyal: () => set({ baccaratRoyal: true, paused: true, panel: null }),
  closeBaccaratRoyal: () => set({ baccaratRoyal: false, paused: false }),
  closePhase4: () => set({ phase4: null, paused: false }),
  openP12: (game, tableId) => set({ p12: { game, tableId }, astral: null, paused: true }),
  closeP12: () => set({ p12: null, paused: false }),
  openAstral: (game) => set({ astral: game, p12: null, paused: true }),
  closeAstral: () => set({ astral: null, paused: false }),
  openFortuneWheel: () => set({ fortuneWheel: true, paused: true, panel: null }),
  closeFortuneWheel: () => set({ fortuneWheel: false, paused: false }),
  openP29: (game, tableId) => set({ p29: { game, tableId }, paused: true, panel: null }),
  closeP29: () => set({ p29: null, paused: false }),
  notifyRoomSwitch: (prepMs) => set((st) => ({ roomFadeToken: st.roomFadeToken + 1, lastRoomPrepMs: Math.max(0, prepMs) })),
}));
