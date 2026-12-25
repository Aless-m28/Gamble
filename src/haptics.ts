import { create } from 'zustand';

/**
 * Lot 38 — retour haptique réglable.
 * Interrupteur persisté (`royale-casino:v2:haptics`), actif par défaut.
 * Si l'appareil n'expose pas `navigator.vibrate`, aucune vibration n'est émise.
 */
export const HAPTICS_STORAGE_KEY = 'royale-casino:v2:haptics';

export type HapticKind = 'bet' | 'deal' | 'win' | 'jackpot';

export const HAPTIC_PATTERNS: Readonly<Record<HapticKind, number | number[]>> = {
  bet: 20,
  deal: 30,
  win: [18, 40, 18],
  jackpot: [40, 50, 40, 50, 90],
};

function loadHapticsEnabled(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    const raw = localStorage.getItem(HAPTICS_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== '0' && raw !== 'false';
  } catch {
    return true;
  }
}

interface HapticsState {
  enabled: boolean;
  setEnabled: (value: boolean) => void;
  toggle: () => void;
}

export const useHapticsStore = create<HapticsState>((set, get) => ({
  enabled: loadHapticsEnabled(),
  setEnabled: (value) => {
    const next = !!value;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(HAPTICS_STORAGE_KEY, next ? '1' : '0');
    } catch {
      /* stockage indisponible : le réglage reste en mémoire */
    }
    set({ enabled: next });
  },
  toggle: () => get().setEnabled(!get().enabled),
}));

export function isHapticsEnabled(): boolean {
  return useHapticsStore.getState().enabled;
}

export function hapticsSupported(): boolean {
  try {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  } catch {
    return false;
  }
}

/** Envoie un motif court si l'interrupteur est actif et l'appareil compatible. */
export function vibratePattern(pattern: number | number[]): boolean {
  if (!isHapticsEnabled()) return false;
  try {
    if (!hapticsSupported()) return false;
    return navigator.vibrate(pattern);
  } catch {
    return false;
  }
}

/** Retour haptique nominatif : mise (20 ms), cartes (30 ms), gain (2 impulsions), jackpot (motif long). */
export function hapticFeedback(kind: HapticKind): boolean {
  return vibratePattern(HAPTIC_PATTERNS[kind]);
}
