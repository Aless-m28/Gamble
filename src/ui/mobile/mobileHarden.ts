/**
 * Lot 32 — durcissement téléphone.
 * Retour haptique court sur les actions de jeu, blocage du zoom par double tap
 * et des gestes de zoom iOS. Toutes les API sont optionnelles : aucune erreur
 * si le téléphone ou le navigateur ne les autorise pas.
 */
import { isHapticsEnabled } from '../../haptics';

/** Sélecteurs des actions de jeu qui déclenchent une vibration courte. */
export const HAPTIC_ACTION_SELECTOR = [
  '[data-testid^="cercle2-"]',
  '[data-testid^="cercle-chip-"]',
  '[data-testid^="p2p-poker-"]',
  '[data-testid^="p2p-bj-"]',
  '[data-testid$="-spin"]',
  '.t3d__hot',
  '.chip-btn',
  '.p3d__dock .btn',
].join(', ');

/** Vibration courte (10 ms par défaut) si l'appareil le permet ; jamais d'exception. */
export function haptic(durationMs = 10): boolean {
  try {
    // Lot 38 — l'interrupteur « Retour haptique » des réglages coupe aussi ces vibrations.
    if (!isHapticsEnabled()) return false;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    return navigator.vibrate(durationMs);
  } catch {
    return false;
  }
}

type HardenTarget = Pick<Document, 'addEventListener' | 'removeEventListener'>;

/**
 * Installe les protections globales :
 * - `gesturestart` et `dblclick` annulés (pas de zoom double tap / pincement) ;
 * - vibration courte au `pointerdown` tactile sur une action de jeu.
 * Retourne la fonction de nettoyage.
 */
export function installMobileHarden(doc: HardenTarget | undefined = typeof document === 'undefined' ? undefined : document): () => void {
  if (!doc) return () => {};
  const onGesture = (event: Event) => {
    event.preventDefault();
  };
  const onDoubleClick = (event: Event) => {
    const target = event.target as Element | null;
    if (target && typeof target.closest === 'function' && target.closest('button, a, [role="button"], .p34-btn')) {
      event.preventDefault();
    }
  };
  const onPointerDown = (event: Event) => {
    const pointer = event as PointerEvent;
    if (pointer.isPrimary === false) return;
    // Souris desktop : pas de vibration inutile. Doigt / stylet uniquement.
    if (pointer.pointerType && pointer.pointerType !== 'touch' && pointer.pointerType !== 'pen') return;
    const target = event.target as Element | null;
    if (!target || typeof target.closest !== 'function') return;
    const action = target.closest(HAPTIC_ACTION_SELECTOR) as HTMLButtonElement | null;
    if (!action || action.disabled) return;
    haptic(10);
  };
  doc.addEventListener('gesturestart', onGesture, { passive: false } as AddEventListenerOptions);
  doc.addEventListener('dblclick', onDoubleClick, { passive: false } as AddEventListenerOptions);
  doc.addEventListener('pointerdown', onPointerDown, { passive: true } as AddEventListenerOptions);
  return () => {
    doc.removeEventListener('gesturestart', onGesture);
    doc.removeEventListener('dblclick', onDoubleClick);
    doc.removeEventListener('pointerdown', onPointerDown);
  };
}
