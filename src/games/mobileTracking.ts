import { hapticFeedback } from '../haptics';
import { useProfile } from '../progression/profileStore';

/** Contexte téléphone / orientation, tolérant aux environnements sans DOM (tests Node). */
export function isMobileExperience(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const narrow = window.innerWidth <= 900;
    const touch = (typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0) || 'ontouchstart' in window;
    return coarse || narrow || touch;
  } catch {
    return false;
  }
}

export function isLandscapeExperience(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    return window.innerWidth > window.innerHeight;
  } catch {
    return false;
  }
}

/** Comptabilise un plein écran réellement obtenu sur téléphone (succès « premier plein écran »). */
export function noteFullscreenUsed(): void {
  if (!isMobileExperience()) return;
  useProfile.getState().recordMobileStat('fullscreenOpens', 1);
}

/**
 * Fin de main / tour : vibration de gain (2 impulsions) ou de jackpot (motif long),
 * compteurs « mains sur mobile », « main en paysage » et « gain avec haptique active ».
 */
export function noteSettledRound(win: boolean, opts?: { jackpot?: boolean }): void {
  const profile = useProfile.getState();
  if (isMobileExperience()) {
    profile.recordMobileStat('mobileHands', 1);
    if (isLandscapeExperience()) profile.recordMobileStat('landscapeHands', 1);
  }
  if (opts?.jackpot) {
    if (hapticFeedback('jackpot')) profile.recordMobileStat('hapticWins', 1);
    return;
  }
  if (win) {
    if (hapticFeedback('win')) profile.recordMobileStat('hapticWins', 1);
  }
}
