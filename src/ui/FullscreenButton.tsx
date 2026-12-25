import { useCallback, useEffect, useState } from 'react';
import { audio } from '../audio';
import { usePolish } from '../polish/polishStore';
import { L } from '../polish/polish';
import { noteFullscreenUsed } from '../games/mobileTracking';

/**
 * Lot 37 — bouton « Plein écran » compact (44 px).
 * API Fullscreen sur les navigateurs compatibles ; repli iOS par classe CSS
 * `is-pseudo-fullscreen` (Safari iPhone n'expose pas l'API pour une page) ;
 * bouton masqué si aucun des deux n'est disponible.
 */
export type FullscreenMode = 'native' | 'ios' | 'none';

type FsElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
};

type FsDocument = Document & {
  webkitFullscreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  msExitFullscreen?: () => Promise<void> | void;
};

export function detectFullscreenMode(opts?: {
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
  docEl?: unknown;
}): FullscreenMode {
  let el: unknown = opts?.docEl;
  if (el === undefined) {
    try {
      if (typeof document === 'undefined') return 'none';
      el = document.documentElement;
    } catch {
      return 'none';
    }
  }
  if (el && typeof el === 'object') {
    const e = el as FsElement;
    if (
      typeof e.requestFullscreen === 'function' ||
      typeof e.webkitRequestFullscreen === 'function' ||
      typeof e.msRequestFullscreen === 'function'
    ) {
      return 'native';
    }
  }
  let ua = opts?.userAgent;
  let platform = opts?.platform;
  let touch = opts?.maxTouchPoints;
  if (ua === undefined) {
    try {
      if (typeof navigator === 'undefined') return 'none';
      ua = navigator.userAgent || '';
      platform = platform ?? navigator.platform;
      touch = touch ?? navigator.maxTouchPoints;
    } catch {
      return 'none';
    }
  }
  const iosUa = /iPad|iPhone|iPod/i.test(ua);
  const ipadDesktop = platform === 'MacIntel' && (touch ?? 0) > 1;
  return iosUa || ipadDesktop ? 'ios' : 'none';
}

function activeFullscreenElement(): Element | null {
  try {
    if (typeof document === 'undefined') return null;
    const d = document as FsDocument;
    return d.fullscreenElement ?? d.webkitFullscreenElement ?? d.msFullscreenElement ?? null;
  } catch {
    return null;
  }
}

interface FullscreenButtonProps {
  /** `fab` : bouton flottant du HUD en jeu ; `menu` : bouton compact de l'accueil. */
  variant?: 'fab' | 'menu';
  className?: string;
}

export default function FullscreenButton({ variant = 'fab', className }: FullscreenButtonProps) {
  const lang = usePolish((s) => s.lang);
  const [mode, setMode] = useState<FullscreenMode>('none');
  const [active, setActive] = useState(false);

  useEffect(() => {
    const nextMode = detectFullscreenMode();
    setMode(nextMode);
    if (nextMode === 'ios') {
      try {
        setActive(document.documentElement.classList.contains('is-pseudo-fullscreen'));
      } catch {
        setActive(false);
      }
    } else if (nextMode === 'native') {
      setActive(activeFullscreenElement() !== null);
    }
    const sync = () => {
      if (nextMode === 'ios') {
        try {
          setActive(document.documentElement.classList.contains('is-pseudo-fullscreen'));
        } catch {
          setActive(false);
        }
      } else if (nextMode === 'native') {
        setActive(activeFullscreenElement() !== null);
      }
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    document.addEventListener('MSFullscreenChange', sync);
    window.addEventListener('royale-fullscreen-change', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
      document.removeEventListener('MSFullscreenChange', sync);
      window.removeEventListener('royale-fullscreen-change', sync);
    };
  }, []);

  const toggle = useCallback(async () => {
    if (mode === 'none') return;
    audio.unlock();
    audio.click();
    if (mode === 'ios') {
      try {
        const root = document.documentElement;
        const next = !root.classList.contains('is-pseudo-fullscreen');
        root.classList.toggle('is-pseudo-fullscreen', next);
        setActive(next);
        window.dispatchEvent(new Event('royale-fullscreen-change'));
        if (next) noteFullscreenUsed();
      } catch {
        /* ignoré */
      }
      return;
    }
    const d = document as FsDocument;
    if (activeFullscreenElement()) {
      try {
        if (typeof d.exitFullscreen === 'function') await d.exitFullscreen();
        else if (typeof d.webkitExitFullscreen === 'function') await d.webkitExitFullscreen();
        else if (typeof d.msExitFullscreen === 'function') await d.msExitFullscreen();
      } catch {
        /* ignoré */
      }
      return;
    }
    const el = document.documentElement as FsElement;
    try {
      if (typeof el.requestFullscreen === 'function') await el.requestFullscreen();
      else if (typeof el.webkitRequestFullscreen === 'function') await el.webkitRequestFullscreen();
      else if (typeof el.msRequestFullscreen === 'function') await el.msRequestFullscreen();
      noteFullscreenUsed();
    } catch {
      /* refus du navigateur : l'état reste inchangé */
    }
  }, [mode, active]);

  // Échap quitte le plein écran (natif ou simulé iOS) sans fermer la table :
  // le listener est en phase de capture pour passer avant les raccourcis du jeu.
  useEffect(() => {
    if (mode === 'none') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      try {
        if (mode === 'ios') {
          const root = document.documentElement;
          if (!root.classList.contains('is-pseudo-fullscreen')) return;
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          root.classList.remove('is-pseudo-fullscreen');
          setActive(false);
          window.dispatchEvent(new Event('royale-fullscreen-change'));
          return;
        }
        if (!activeFullscreenElement()) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        const d = document as FsDocument;
        if (typeof d.exitFullscreen === 'function') void d.exitFullscreen();
        else if (typeof d.webkitExitFullscreen === 'function') void d.webkitExitFullscreen();
        else if (typeof d.msExitFullscreen === 'function') void d.msExitFullscreen();
        window.dispatchEvent(new Event('royale-fullscreen-change'));
      } catch {
        /* ignoré */
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [mode]);

  if (mode === 'none') return null;

  const label = active
    ? L(lang, 'Quitter le plein écran', 'Exit fullscreen')
    : L(lang, 'Plein écran', 'Fullscreen');
  const cls = `${variant === 'menu' ? 'fs-btn' : 'fs-fab'}${active ? ' is-active' : ''}${className ? ` ${className}` : ''}`;

  return (
    <button
      type="button"
      className={cls}
      data-testid="fullscreen-btn"
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={() => void toggle()}
    >
      <span aria-hidden="true">{active ? '⤢' : '⛶'}</span>
    </button>
  );
}
