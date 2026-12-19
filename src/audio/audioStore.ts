import { create } from 'zustand';
import { browserStorage, type StorageLike } from '../economy/walletPersistence';
import { DEFAULT_AUDIO_SETTINGS, clampVolume, loadAudioSettings, saveAudioSettings, type AudioSettings } from './settings';

export interface AudioStoreState {
  settings: AudioSettings;
  /** Modifie un volume (0 à 1) et persiste immédiatement. */
  setVolume: (key: keyof AudioSettings, value: number) => void;
  /** Remet les volumes par défaut. */
  resetSettings: () => void;
  /** Remplace tous les réglages (import / tests). */
  applySettings: (settings: Partial<AudioSettings>) => void;
}

export function createAudioStore(storage: StorageLike | null) {
  return create<AudioStoreState>((set, get) => ({
    settings: loadAudioSettings(storage),
    setVolume: (key, value) => {
      const next = { ...get().settings, [key]: clampVolume(value, DEFAULT_AUDIO_SETTINGS[key]) };
      set({ settings: next });
      saveAudioSettings(storage, next);
    },
    resetSettings: () => {
      const next = { ...DEFAULT_AUDIO_SETTINGS };
      set({ settings: next });
      saveAudioSettings(storage, next);
    },
    applySettings: (settings) => {
      const next = { ...get().settings, ...settings };
      set({ settings: next });
      saveAudioSettings(storage, next);
    },
  }));
}

/** Store des volumes audio (persisté sous `royale-casino:v2:audio`). */
export const useAudioStore = createAudioStore(browserStorage());
