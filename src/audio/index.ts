import { useWallet } from '../economy/walletStore';
import { browserStorage } from '../economy/walletPersistence';
import { AudioEngine } from './AudioEngine';
import { useAudioStore } from './audioStore';
import { loadAudioSettings } from './settings';

/** Instance unique du moteur audio, synchronisée avec les volumes persistés et le réglage « muet ». */
export const audio = new AudioEngine({ ...loadAudioSettings(browserStorage()), muted: useWallet.getState().muted });

useWallet.subscribe((state, prev) => {
  if (state.muted !== prev.muted) audio.setVolumes({ muted: state.muted });
});

useAudioStore.subscribe((state, prev) => {
  if (state.settings !== prev.settings) {
    audio.setVolumes({ ...state.settings, muted: useWallet.getState().muted });
  }
});

export type { AudioEngine } from './AudioEngine';
export { useAudioStore } from './audioStore';
export * from './settings';
// Lot 25 — mixage global exposé aux tables entre amis (src/net/p2p/sfx.ts).
export { currentAudioMix, currentChannelGain, onAudioMixChange, type AudioMix } from './mix';
