/**
 * Lot 39 — horloge locale qui ne compte pas le temps passé en arrière-plan
 * (application masquée / téléphone verrouillé). Utilisée par les comptes à
 * rebours d'interface du multi (banque de temps, tours) pendant la pause auto.
 */
let hiddenAt: number | null = null;
let pausedTotal = 0;

function install(): void {
  if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  const rememberHidden = () => {
    if (hiddenAt === null) hiddenAt = Date.now();
  };
  const markVisible = () => {
    if (hiddenAt !== null) {
      pausedTotal += Math.max(0, Date.now() - hiddenAt);
      hiddenAt = null;
    }
  };
  if (document.visibilityState === 'hidden') rememberHidden();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') rememberHidden();
    else markVisible();
  });
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('pagehide', rememberHidden);
    window.addEventListener('pageshow', markVisible);
  }
}
install();

/** Heure locale sans le temps passé en arrière-plan. */
export function pausableNow(): number {
  const now = Date.now();
  if (hiddenAt !== null) return hiddenAt - pausedTotal;
  return now - pausedTotal;
}

/** Utilitaires de test : remet l'horloge à zéro. */
export function resetPausableClockForTests(): void {
  hiddenAt = null;
  pausedTotal = 0;
}
