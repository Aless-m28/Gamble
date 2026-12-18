import { useWallet } from '../economy/walletStore';
import { AudioEngine } from './AudioEngine';

/** Instance unique du moteur audio, synchronisée avec le réglage « muet » du portefeuille. */
export const audio = new AudioEngine(useWallet.getState().muted);

useWallet.subscribe((state, prev) => {
  if (state.muted !== prev.muted) audio.setMuted(state.muted);
});

export type { AudioEngine } from './AudioEngine';
