import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { audio } from '../../audio';
import { useGameStore, type Phase41Tab } from '../../game/store';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import EventsView from './EventsView';
import LiveTournamentView from './LiveTournamentView';
import TrackingView from './TrackingView';

const TABS: Array<{ id: Phase41Tab; icon: string; fr: string; en: string }> = [
  { id: 'tournament', icon: '🏆', fr: 'Tournoi en direct', en: 'Live tournament' },
  { id: 'events', icon: '🎆', fr: 'Événements', en: 'Events' },
  { id: 'tracking', icon: '🎯', fr: 'Suivi', en: 'Tracking' },
];

const TITLES: Record<Phase41Tab, { fr: string; en: string }> = {
  tournament: { fr: 'Tournoi Royal en direct', en: 'Royal Live Tournament' },
  events: { fr: 'Événements saisonniers', en: 'Seasonal events' },
  tracking: { fr: 'Suivi des succès & missions', en: 'Achievements & missions tracking' },
};

/**
 * Phase 41 — hub plein écran (tournoi en direct, événements saisonniers,
 * suivi des succès/missions), ouvert depuis le menu, la pause, le HUD ou la
 * borne de la salle des Tournois. Chargé à la demande (lazy) par App.
 */
export default function Phase41Hub() {
  const tab = useGameStore((s) => s.p41);
  const lang = usePolish((s) => s.lang);

  useEffect(() => {
    if (!tab) return undefined;
    audio.unlock();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        useGameStore.getState().closeP41();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab]);

  if (!tab) return null;
  const title = TITLES[tab];

  return createPortal(
    <div className="modal p41-modal" role="dialog" aria-modal="true" aria-labelledby="p41-title" data-testid="p41-hub">
      <div className="modal__card p41-card">
        <header className="p41-head">
          <div className="p41-head__titles">
            <p className="modal__eyebrow">{L(lang, 'Royale Casino · Phase 41 · 100 % local, hors-ligne', 'Royale Casino · Phase 41 · 100% local, offline')}</p>
            <h2 id="p41-title" className="modal__title">{L(lang, title.fr, title.en)}</h2>
          </div>
          <button
            type="button"
            className="prog-close p41-close"
            data-testid="p41-close"
            aria-label={L(lang, 'Fermer', 'Close')}
            onClick={() => useGameStore.getState().closeP41()}
          >
            ✕
          </button>
        </header>

        <nav className="p41-tabs" role="tablist" aria-label={L(lang, 'Sections Phase 41', 'Phase 41 sections')}>
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              data-testid={`p41-tab-${t.id}`}
              className={`p41-tab${tab === t.id ? ' is-active' : ''}`}
              onClick={() => {
                audio.unlock();
                audio.click();
                useGameStore.getState().openP41(t.id);
              }}
            >
              <span aria-hidden="true">{t.icon}</span> {L(lang, t.fr, t.en)}
            </button>
          ))}
        </nav>

        <div className="p41-body">
          {tab === 'tournament' && <LiveTournamentView />}
          {tab === 'events' && <EventsView />}
          {tab === 'tracking' && <TrackingView />}
        </div>
      </div>
    </div>,
    document.body,
  );
}
