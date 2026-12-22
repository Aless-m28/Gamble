import { useEffect, useRef } from 'react';
import { audio } from '../../audio';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { backToHall } from './backToHall';
import { quickHelpFor, shortcutKeysLabel, type QuickHelpId } from './tableHelp';

/** Bouton « ? Aide » qui ouvre l'écran d'aide rapide de la table. */
export function QuickHelpButton({ onClick }: { onClick: () => void }) {
  const lang = usePolish((s) => s.lang);
  return (
    <button
      type="button"
      className="slot-icon-btn t40-qhelp-btn"
      data-testid="quick-help-open"
      aria-haspopup="dialog"
      aria-label={L(lang, 'Aide rapide de la table', 'Quick table help')}
      title={L(lang, 'Aide rapide : règles de la table et raccourcis', 'Quick help: table rules and shortcuts')}
      onClick={() => {
        audio.unlock();
        audio.click();
        onClick();
      }}
    >
      ? {L(lang, 'Aide', 'Help')}
    </button>
  );
}

/**
 * Phase 40 — aide rapide contextuelle : règles de la table où l'on est,
 * raccourcis clavier de la table et bouton retour clair vers le hall.
 */
export default function TableQuickHelp({
  id,
  onClose,
  onHall,
}: {
  id: QuickHelpId;
  onClose: () => void;
  onHall?: () => void;
}) {
  const lang = usePolish((s) => s.lang);
  const help = quickHelpFor(id);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previous = useRef<Element | null>(null);

  useEffect(() => {
    previous.current = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      audio.click();
      onClose();
    };
    // Capture : Échap referme l'aide rapide sans fermer la table ni l'overlay dessous.
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      (previous.current as HTMLElement | null)?.focus?.();
    };
  }, [onClose]);

  const goHall = () => {
    audio.unlock();
    audio.click();
    onClose();
    if (onHall) onHall();
    else backToHall();
  };

  return (
    <div className="t40-qhelp" role="dialog" aria-modal="true" aria-labelledby="t40-qhelp-title" data-testid="quick-help" data-quick-help={id}>
      <div className="t40-qhelp__card">
        <header className="t40-qhelp__head">
          <div>
            <p className="t40-eyebrow">{L(lang, 'AIDE RAPIDE · TABLE EN COURS', 'QUICK HELP · CURRENT TABLE')}</p>
            <h2 id="t40-qhelp-title" className="t40-qhelp__title">{L(lang, help.titleFr, help.titleEn)}</h2>
          </div>
          <button ref={closeRef} type="button" className="slot-icon-btn" onClick={onClose} data-testid="quick-help-close" aria-label={L(lang, 'Fermer l’aide', 'Close help')}>
            ✕
          </button>
        </header>

        <section className="t40-qhelp__section">
          <h3>{L(lang, 'Règles de la table', 'Table rules')}</h3>
          <ul className="t40-qhelp__rules">
            {(lang === 'en' ? help.rulesEn : help.rulesFr).map((line) => <li key={line}>{line}</li>)}
          </ul>
        </section>

        <section className="t40-qhelp__section">
          <h3>{L(lang, 'Raccourcis clavier', 'Keyboard shortcuts')}</h3>
          <ul className="t40-qhelp__keys">
            {help.shortcuts.map((sc) => (
              <li key={sc.fr}>
                <kbd className="t3d__kbd">{shortcutKeysLabel(sc)}</kbd>
                <span>{L(lang, sc.fr, sc.en)}</span>
              </li>
            ))}
            <li>
              <kbd className="t3d__kbd">{L(lang, 'Échap', 'Esc')}</kbd>
              <span>{L(lang, 'Fermer cette aide ou quitter la table', 'Close this help or leave the table')}</span>
            </li>
          </ul>
        </section>

        <footer className="t40-qhelp__foot">
          <button type="button" className="table-btn table-btn--primary t40-hall-btn" onClick={goHall} data-testid="quick-help-hall">
            ← {L(lang, 'Retour au hall', 'Back to the hall')}
          </button>
          <button type="button" className="table-btn" onClick={onClose}>
            {L(lang, 'Fermer', 'Close')}
          </button>
        </footer>
      </div>
    </div>
  );
}
