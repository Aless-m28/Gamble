/**
 * Lot 32 — Screen Wake Lock pendant une main.
 * Le contrôleur demande `screen` quand la partie est active, ré-essaie au retour
 * de visibilité et relâche le verrou à la sortie. Si l'API manque ou est refusée
 * (permission, onglet caché, batterie faible), aucune erreur n'est levée.
 */

export interface WakeLockSentinelLike {
  released?: boolean;
  release?: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

export interface WakeLockLike {
  request?: (type: 'screen') => Promise<WakeLockSentinelLike>;
}

export interface WakeLockNavigatorLike {
  wakeLock?: WakeLockLike;
}

export interface VisibilityDocumentLike {
  visibilityState?: DocumentVisibilityState | string;
  addEventListener: (type: 'visibilitychange', listener: () => void) => void;
  removeEventListener: (type: 'visibilitychange', listener: () => void) => void;
}

export interface WakeLockController {
  setActive: (active: boolean) => void;
  dispose: () => void;
  isHeld: () => boolean;
}

export function createWakeLockController(
  nav: WakeLockNavigatorLike | undefined = typeof navigator === 'undefined' ? undefined : (navigator as unknown as WakeLockNavigatorLike),
  doc: VisibilityDocumentLike | undefined = typeof document === 'undefined' ? undefined : (document as unknown as VisibilityDocumentLike),
): WakeLockController {
  let wanted = false;
  let disposed = false;
  let sentinel: WakeLockSentinelLike | null = null;
  let pending = false;

  const release = () => {
    const current = sentinel;
    sentinel = null;
    try {
      if (current && !current.released) void current.release?.()?.catch?.(() => {});
    } catch {
      /* verrou déjà libéré */
    }
  };

  const acquire = async () => {
    if (!wanted || disposed || pending || sentinel) return;
    const api = nav?.wakeLock;
    if (!api || typeof api.request !== 'function') return;
    pending = true;
    try {
      const next = await api.request('screen');
      if (!wanted || disposed) {
        try {
          await next?.release?.();
        } catch {
          /* ignoré */
        }
        return;
      }
      sentinel = next ?? null;
      next?.addEventListener?.('release', () => {
        if (sentinel === next) sentinel = null;
      });
    } catch {
      // API refusée ou indisponible : on continue sans verrou, sans erreur visible.
      sentinel = null;
    } finally {
      pending = false;
    }
  };

  const onVisibility = () => {
    if (disposed || !wanted) return;
    if (doc?.visibilityState === 'visible' && !sentinel) void acquire();
  };

  doc?.addEventListener('visibilitychange', onVisibility);

  return {
    setActive(active: boolean) {
      if (disposed) return;
      if (active === wanted) return;
      wanted = active;
      if (active) void acquire();
      else release();
    },
    dispose() {
      disposed = true;
      wanted = false;
      doc?.removeEventListener('visibilitychange', onVisibility);
      release();
    },
    isHeld: () => sentinel !== null,
  };
}
