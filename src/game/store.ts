import { create } from 'zustand';
import { detectDefaultQuality, isTouchDevice, type QualityLevel } from '../config/settings';

export type Screen = 'menu' | 'playing';
export type PanelId = 'credits' | 'slot' | 'pause' | null;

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
  selectedMachineId: string | null;
  prompt: InteractionPrompt | null;
  quality: QualityLevel;
  isTouch: boolean;
  pointerLocked: boolean;
  error: string | null;

  // actions
  setScreen: (screen: Screen) => void;
  setLoading: (progress: number, label: string) => void;
  enterGame: () => void;
  goToMenu: () => void;
  setPaused: (paused: boolean) => void;
  openPanel: (panel: PanelId) => void;
  closePanel: () => void;
  setPrompt: (prompt: InteractionPrompt | null) => void;
  setQuality: (quality: QualityLevel) => void;
  setPointerLocked: (locked: boolean) => void;
  setError: (error: string | null) => void;
  startGameLoading: () => void;
}

export const useGameStore = create<GameUiState>((set, get) => ({
  screen: 'menu',
  loadingProgress: 0,
  loadingLabel: 'Préparation du hall…',
  paused: false,
  panel: null,
  selectedMachineId: null,
  prompt: null,
  quality: detectDefaultQuality(),
  isTouch: isTouchDevice(),
  pointerLocked: false,
  error: null,

  setScreen: (screen) => set({ screen }),
  setLoading: (loadingProgress, loadingLabel) => set({ loadingProgress, loadingLabel }),
  enterGame: () => set({ screen: 'playing', paused: false, panel: null }),
  goToMenu: () => set({ screen: 'menu', paused: false, panel: null, prompt: null }),
  setPaused: (paused) =>
    set((s) => ({
      paused,
      // La pause n'ouvre le menu que si aucun panneau n'est déjà ouvert.
      panel: paused ? (s.panel === 'slot' || s.panel === 'credits' ? s.panel : 'pause') : null,
    })),
  openPanel: (panel) => set({ panel, paused: panel !== null }),
  closePanel: () => set({ panel: null, paused: false }),
  setPrompt: (prompt) => {
    const current = get().prompt;
    if (current?.id === prompt?.id && current?.label === prompt?.label) return;
    set({ prompt });
  },
  setQuality: (quality) => set({ quality }),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  setError: (error) => set({ error }),
  startGameLoading: () => set({ loadingProgress: 0, loadingLabel: 'Préparation du hall…' }),
}));
