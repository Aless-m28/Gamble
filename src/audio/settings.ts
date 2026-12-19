/**
 * Réglages audio (Phase 7) : volumes séparés et persistés.
 * Le mode « muet » reste porté par le portefeuille (`wallet.muted`) pour être
 * partagé avec tous les écrans existants.
 */
import type { StorageLike } from '../economy/walletPersistence';

export interface AudioSettings {
  /** Volume général (0 à 1). */
  master: number;
  /** Musique d'ambiance des machines à sous. */
  music: number;
  /** Effets sonores (clics, rouleaux, cartes, dés, gains…). */
  effects: number;
  /** Ambiance sonore par salle (hall, tables, bar, VIP…). */
  ambience: number;
}

export interface AudioVolumes extends AudioSettings {
  muted: boolean;
}

export const AUDIO_STORAGE_KEY = 'royale-casino:v2:audio';

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = { master: 0.7, music: 0.55, effects: 0.8, ambience: 0.5 };

/** Borne une valeur dans [0, 1] avec deux décimales ; toute valeur invalide retombe sur le défaut. */
export function clampVolume(value: unknown, fallback: number): number {
  const n = typeof value === 'string' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.round(Math.min(1, Math.max(0, n)) * 100) / 100;
}

/** Nettoie des réglages lus du stockage (valeurs absentes, texte, hors bornes…). */
export function sanitizeAudioSettings(raw: unknown): AudioSettings {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    master: clampVolume(src.master, DEFAULT_AUDIO_SETTINGS.master),
    music: clampVolume(src.music, DEFAULT_AUDIO_SETTINGS.music),
    effects: clampVolume(src.effects, DEFAULT_AUDIO_SETTINGS.effects),
    ambience: clampVolume(src.ambience, DEFAULT_AUDIO_SETTINGS.ambience),
  };
}

export function loadAudioSettings(storage: StorageLike | null): AudioSettings {
  if (!storage) return { ...DEFAULT_AUDIO_SETTINGS };
  try {
    const raw = storage.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
    return sanitizeAudioSettings(JSON.parse(raw) as unknown);
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

export function saveAudioSettings(storage: StorageLike | null, settings: AudioSettings): void {
  if (!storage) return;
  try {
    const clean = sanitizeAudioSettings(settings);
    storage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // stockage indisponible ou plein : les réglages restent en mémoire
  }
}

/** Gain effectif d'une sortie : muet → 0, sinon volume général × volume du canal. */
export function channelGain(volumes: AudioVolumes, channel: 'master' | 'music' | 'effects' | 'ambience'): number {
  if (volumes.muted) return 0;
  if (channel === 'master') return clampVolume(volumes.master, DEFAULT_AUDIO_SETTINGS.master);
  return clampVolume(volumes.master, DEFAULT_AUDIO_SETTINGS.master) * clampVolume(volumes[channel], DEFAULT_AUDIO_SETTINGS[channel]);
}

/** Thème d'ambiance par salle (fréquences du pad, couleur du bruit, événements lointains). */
export interface AmbienceTheme {
  /** Notes du pad (Hz), jouées doucement en boucle. */
  pad: number[];
  wave: OscillatorType;
  /** Fréquence du souffle filtré (bruit rose de la salle). */
  airHz: number;
  gain: number;
  /** Palette d'événements lointains : type et fréquences. */
  events: Array<{ type: 'chip' | 'bell' | 'glass' | 'hum' | 'tone'; freq: number }>;
}

const AMBIENCE_THEMES: Record<string, AmbienceTheme> = {
  hall: { pad: [130.81, 196.0, 261.63], wave: 'sine', airHz: 420, gain: 0.5, events: [{ type: 'chip', freq: 2600 }, { type: 'tone', freq: 523.25 }, { type: 'glass', freq: 1900 }] },
  corridor: { pad: [110.0, 164.81, 220.0], wave: 'sine', airHz: 360, gain: 0.42, events: [{ type: 'chip', freq: 2200 }, { type: 'hum', freq: 98 }] },
  slots: { pad: [146.83, 220.0, 293.66], wave: 'triangle', airHz: 700, gain: 0.45, events: [{ type: 'bell', freq: 880 }, { type: 'bell', freq: 1174.66 }, { type: 'chip', freq: 3000 }, { type: 'tone', freq: 659.25 }] },
  blackjack: { pad: [123.47, 185.0, 246.94], wave: 'sine', airHz: 460, gain: 0.4, events: [{ type: 'tone', freq: 392 }, { type: 'tone', freq: 329.63 }, { type: 'chip', freq: 2400 }] },
  poker: { pad: [98.0, 146.83, 196.0], wave: 'triangle', airHz: 380, gain: 0.38, events: [{ type: 'chip', freq: 2100 }, { type: 'chip', freq: 1800 }, { type: 'tone', freq: 293.66 }] },
  roulette: { pad: [130.81, 196.0, 246.94], wave: 'sine', airHz: 520, gain: 0.42, events: [{ type: 'bell', freq: 783.99 }, { type: 'chip', freq: 2800 }, { type: 'tone', freq: 440 }] },
  craps: { pad: [110.0, 164.81, 246.94], wave: 'triangle', airHz: 580, gain: 0.42, events: [{ type: 'chip', freq: 2300 }, { type: 'tone', freq: 369.99 }, { type: 'glass', freq: 1700 }] },
  tournaments: { pad: [123.47, 185.0, 246.94, 311.13], wave: 'triangle', airHz: 560, gain: 0.45, events: [{ type: 'bell', freq: 987.77 }, { type: 'chip', freq: 2500 }, { type: 'tone', freq: 493.88 }] },
  vip: { pad: [103.83, 155.56, 207.65, 311.13], wave: 'sine', airHz: 320, gain: 0.36, events: [{ type: 'bell', freq: 1318.51 }, { type: 'glass', freq: 2200 }, { type: 'tone', freq: 415.3 }] },
  social: { pad: [130.81, 164.81, 196.0, 261.63], wave: 'sine', airHz: 440, gain: 0.4, events: [{ type: 'glass', freq: 1760 }, { type: 'tone', freq: 523.25 }, { type: 'glass', freq: 2093 }] },
  bar: { pad: [98.0, 146.83, 174.61, 233.08], wave: 'triangle', airHz: 500, gain: 0.44, events: [{ type: 'glass', freq: 1568 }, { type: 'glass', freq: 1864.66 }, { type: 'chip', freq: 2000 }, { type: 'tone', freq: 349.23 }] },
  astral: { pad: [220, 330, 440, 660], wave: 'sine', airHz: 300, gain: 0.38, events: [{ type: 'bell', freq: 880 }, { type: 'tone', freq: 523.25 }, { type: 'hum', freq: 110 }] },
  taverne: { pad: [146.8, 174.6, 220, 261.6], wave: 'triangle', airHz: 540, gain: 0.46, events: [{ type: 'glass', freq: 1480 }, { type: 'chip', freq: 2100 }, { type: 'tone', freq: 293.66 }, { type: 'hum', freq: 98 }] },
};

/** Thème d'ambiance d'une salle (repli : hall). */
export function ambienceTheme(room: string): AmbienceTheme {
  return AMBIENCE_THEMES[room] ?? AMBIENCE_THEMES.hall!;
}

export const AMBIENCE_ROOMS = Object.keys(AMBIENCE_THEMES);
