/**
 * Lot 25 — mixage audio global (réglages solo + muet) exposé aux tables entre amis.
 * `src/net/p2p/sfx.ts` consomme `onAudioMixChange` et applique `master × tables`
 * (ou 0 si muet) à ses propres sons Web Audio : un seul endroit décide des volumes.
 */
import { useWallet } from '../economy/walletStore';
import { useAudioStore } from './audioStore';
import { DEFAULT_AUDIO_SETTINGS, clampVolume, channelGain, type AudioChannel, type AudioSettings, type AudioVolumes } from './settings';

export interface AudioMix extends AudioSettings {
  muted: boolean;
}

/** Mixage courant : volumes persistés + muet global (portefeuille). */
export function currentAudioMix(): AudioMix {
  const settings = useAudioStore.getState().settings;
  return {
    muted: useWallet.getState().muted,
    master: clampVolume(settings.master, DEFAULT_AUDIO_SETTINGS.master),
    music: clampVolume(settings.music, DEFAULT_AUDIO_SETTINGS.music),
    effects: clampVolume(settings.effects, DEFAULT_AUDIO_SETTINGS.effects),
    ambience: clampVolume(settings.ambience, DEFAULT_AUDIO_SETTINGS.ambience),
    tables: clampVolume(settings.tables, DEFAULT_AUDIO_SETTINGS.tables),
    voice: clampVolume(settings.voice, DEFAULT_AUDIO_SETTINGS.voice),
  };
}

/** Gain effectif (0 à 1) d'un canal dans le mixage courant, muet compris. */
export function currentChannelGain(channel: AudioChannel): number {
  return channelGain(currentAudioMix() as AudioVolumes, channel);
}

const listeners = new Set<(mix: AudioMix) => void>();

function notify(): void {
  const mix = currentAudioMix();
  for (const cb of listeners) {
    try {
      cb(mix);
    } catch {
      // un abonné défaillant ne coupe pas les autres
    }
  }
}

useWallet.subscribe((state, prev) => {
  if (state.muted !== prev.muted) notify();
});

useAudioStore.subscribe((state, prev) => {
  if (state.settings !== prev.settings) notify();
});

/**
 * S'abonne aux changements de volume / muet. Le rappel est appelé tout de suite
 * avec le mixage courant, puis à chaque changement. Renvoie la fonction de désabonnement.
 */
export function onAudioMixChange(cb: (mix: AudioMix) => void): () => void {
  listeners.add(cb);
  try {
    cb(currentAudioMix());
  } catch {
    // rappel défaillant ignoré
  }
  return () => {
    listeners.delete(cb);
  };
}
