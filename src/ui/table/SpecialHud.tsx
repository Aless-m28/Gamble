import { useEffect, useState, type ReactNode } from 'react';
import { audio } from '../../audio';
import { useBankBalance } from '../../economy/bank';
import { formatChips } from '../../economy/walletStore';
import { isTopCameraKind, tableScreenPoint, type TableCameraKind, type TableCameraMood } from '../../game/camera/tableCamera';
import { useTableStore } from '../../games/tableStore';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import FullscreenButton from '../FullscreenButton';
import { useGameStore } from '../../game/store';
import { backToHall } from './backToHall';
import ShortcutBar from './ShortcutBar';
import TableQuickHelp, { QuickHelpButton } from './TableQuickHelp';
import { readTableViewPreference, saveTableViewPreference } from './tableViewPref';
import type { QuickHelpId } from './tableHelp';

/** Phase 40 — préférence 3D/2D partagée avec les tables classiques (3D par défaut sur écran large). */
export function useSpecialView(): ['3d' | '2d', () => void] {
  const [view, setView] = useState<'3d' | '2d'>(() => readTableViewPreference());
  const toggle = () => {
    setView((v) => {
      const next = v === '3d' ? '2d' : '3d';
      saveTableViewPreference(next);
      audio.unlock();
      audio.click();
      return next;
    });
  };
  return [view, toggle];
}

/** Projette un point local de la table spéciale vers l'écran, selon le cadrage courant. */
export function useTablePoint(kind: TableCameraKind, mood: TableCameraMood = 'none') {
  const cameraView = useTableStore((s) => s.cameraView);
  const [aspect, setAspect] = useState(() => window.innerWidth / Math.max(1, window.innerHeight));
  useEffect(() => {
    const onResize = () => setAspect(window.innerWidth / Math.max(1, window.innerHeight));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const pt = (x: number, z: number, y = 0.93) =>
    tableScreenPoint(kind, { x, y, z }, aspect, mood, cameraView, window.innerHeight);
  return { pt, cameraView };
}

interface SpecialHudProps {
  id: QuickHelpId;
  camKind: TableCameraKind;
  testId?: string;
  title: string;
  titleEn: string;
  eyebrow: string;
  icon?: string;
  meta?: ReactNode;
  onClose: () => void;
  onToggle2D: () => void;
  children: ReactNode;
  dock?: ReactNode;
  className?: string;
}

/**
 * Phase 40 — enveloppe HUD transparente des tables spéciales jouées en 3D :
 * en-tête compact, aide rapide, bascule 2D, retour hall, dock d'actions et
 * rappel des raccourcis. La scène 3D reste visible derrière.
 */
export default function SpecialHud({
  id,
  camKind,
  testId,
  title,
  titleEn,
  eyebrow,
  icon,
  meta,
  onClose,
  onToggle2D,
  children,
  dock,
  className,
}: SpecialHudProps) {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const cameraView = useTableStore((s) => s.cameraView);
  const [helpOpen, setHelpOpen] = useState(false);
  const canTop = isTopCameraKind(camKind);
  const label = L(lang, title, titleEn);

  return (
    <div
      className={`t40-hud${className ? ` ${className}` : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      data-testid={testId}
      data-p40-hud={camKind}
    >
      <header className="t40-top">
        <div className="t40-title">
          <p className="t40-eyebrow">{eyebrow}</p>
          <h2 className="t40-name">{icon ? `${icon} ` : ''}{label}</h2>
          {meta && <div className="t40-meta">{meta}</div>}
        </div>
        <div className="t40-actions">
          <div className="wallet-pill wallet-pill--slot" title={L(lang, 'Solde virtuel', 'Virtual balance')}>
            <span className="wallet-pill__chip" aria-hidden="true" />
            <span className="wallet-pill__value">{formatChips(balance)}</span>
            <span className="wallet-pill__unit">Royal Chips</span>
          </div>
          {canTop && (
            <button
              type="button"
              className="slot-icon-btn t40-cam-btn"
              data-testid="p40-cam-btn"
              onClick={() => {
                audio.unlock();
                audio.click();
                useTableStore.getState().toggleCameraView();
              }}
              title={L(lang, 'Basculer entre la vue de dessus et la vue au siège (touche V)', 'Switch between top-down view and seat view (V key)')}
            >
              {cameraView === 'top' ? L(lang, 'Vue au siège', 'Seat view') : L(lang, 'Vue de dessus', 'Top view')} <kbd className="t3d__kbd">V</kbd>
            </button>
          )}
          <button
            type="button"
            className="slot-icon-btn t40-view-btn"
            data-testid="p40-view-btn"
            onClick={onToggle2D}
            title={L(lang, 'Basculer entre la vue de table 3D et la fenêtre 2D', 'Switch between the 3D table view and the 2D window')}
          >
            {L(lang, 'Vue 2D', '2D view')}
          </button>
          <QuickHelpButton onClick={() => setHelpOpen(true)} />
          <FullscreenButton variant="menu" className="t40-fs-btn" />
          <button
            type="button"
            className="slot-icon-btn t40-pause-btn"
            data-testid="p40-pause-btn"
            aria-label={L(lang, 'Budget et pauses', 'Budget & breaks')}
            title={L(lang, 'Budget et pauses', 'Budget & breaks')}
            onClick={() => {
              audio.unlock();
              audio.click();
              useGameStore.getState().setPaused(true);
            }}
          >
            <span aria-hidden="true">⏸</span>
          </button>
          <button
            type="button"
            className="slot-icon-btn t40-hall-btn"
            data-testid="p40-hall-btn"
            onClick={() => {
              audio.unlock();
              audio.click();
              backToHall();
            }}
            title={L(lang, 'Retourner dans le hall du casino', 'Return to the casino hall')}
          >
            ← {L(lang, 'Hall', 'Hall')}
          </button>
          <button type="button" className="slot-icon-btn slot-icon-btn--quit" data-testid="p40-close-btn" onClick={onClose}>
            {L(lang, 'Quitter', 'Leave')}
          </button>
        </div>
      </header>

      <div className="t40-body">{children}</div>

      <footer className="t40-dock">
        {dock}
        <ShortcutBar id={id} />
      </footer>

      {helpOpen && <TableQuickHelp id={id} onClose={() => setHelpOpen(false)} />}
    </div>
  );
}
