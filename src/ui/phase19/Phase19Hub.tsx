import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { audio } from '../../audio';
import { getCurrentGame } from '../../game/engineBridge';
import { useGameStore } from '../../game/store';
import { useTableStore } from '../../games/tableStore';
import { ANNOUNCED_RULES_EN, ANNOUNCED_RULES_FR } from '../../games/phase19/announcedBets';
import { L, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import CasinoLifePanel from './CasinoLifePanel';
import HoldemTable from './HoldemTable';
import Holdem4Game from '../phase28/Holdem4Game';
import P29TablesGame from '../phase29/P29TablesGame';
import LoyaltyPanel from './LoyaltyPanel';
import MultiVideoPokerGame from './MultiVideoPokerGame';
import TournamentsPanel from './TournamentsPanel';
import HelpButton from '../help/HelpButton';

type Tab = 'games' | 'tournaments' | 'loyalty' | 'life';

const TABS: Array<{ id: Tab; icon: string; fr: string; en: string }> = [
  { id: 'games', icon: '🃏', fr: 'Jeux', en: 'Games' },
  { id: 'tournaments', icon: '🏆', fr: 'Tournois', en: 'Tournaments' },
  { id: 'loyalty', icon: '👤', fr: 'Profil & fidélité', en: 'Profile & loyalty' },
  { id: 'life', icon: '🌆', fr: 'Vie du casino', en: 'Casino life' },
];

export default function Phase19Hub({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
  const [tab, setTab] = useState<Tab>('games');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const openRoulette = () => {
    audio.unlock();
    const game = getCurrentGame();
    game?.teleportToRoom('roulette');
    useGameStore.getState().enterGame();
    useTableStore.getState().enterTable('rl-1');
    onClose();
  };

  return createPortal(
    <div className="modal p19-modal" role="dialog" aria-modal="true" aria-labelledby="p19-title">
      <div className="modal__card p19-card">
        <header className="p19-head">
          <div>
            <p className="modal__eyebrow">{L(lang, 'Royale Casino · Phase 19 · Monnaie virtuelle uniquement', 'Royale Casino · Phase 19 · Virtual currency only')}</p>
            <h2 id="p19-title" className="modal__title">{L(lang, 'Le Casino Vivant', 'The Living Casino')}</h2>
          </div>
          <div className="p19-head__actions">
            <HelpButton id={tab === 'tournaments' ? 'tournoi' : 'videopoker'} ctx={{ tourPhase: tab === 'tournaments' ? 'idle' : undefined }} />
            <button type="button" className="prog-close" aria-label={L(lang, 'Fermer', 'Close')} onClick={onClose}>✕</button>
          </div>
        </header>

        <nav className="p19-tabs" role="tablist" aria-label={L(lang, 'Sections du casino vivant', 'Living casino sections')}>
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`p19-tab${tab === t.id ? ' is-active' : ''}`}
              onClick={() => { audio.unlock(); audio.click(); setTab(t.id); }}
            >
              <span aria-hidden="true">{t.icon}</span> {L(lang, t.fr, t.en)}
            </button>
          ))}
        </nav>

        <div className="p19-body">
          {tab === 'games' && (
            <div className="p19-games">
              <section className="p19-section p28-section">
                <Holdem4Game />
              </section>
              <section className="p19-section p29-section">
                <P29TablesGame />
              </section>
              <section className="p19-section">
                <HoldemTable />
              </section>
              <section className="p19-section p19-roulette-call">
                <div>
                  <p className="modal__eyebrow">{L(lang, 'Roulette française · mises annoncées', 'French roulette · call bets')}</p>
                  <h3>{L(lang, 'Voisins du zéro, tiers, orphelins et voisins en pleine piste', 'Neighbours of zero, thirds, orphans and full-track neighbours')}</h3>
                  <p className="p19-text">{L(lang, ANNOUNCED_RULES_FR, ANNOUNCED_RULES_EN)}</p>
                </div>
                <div className="p19-actions">
                  <button type="button" className="btn btn--gold" onClick={openRoulette}>
                    {L(lang, 'Ouvrir une table de roulette', 'Open a roulette table')}
                  </button>
                </div>
              </section>
              <section className="p19-section">
                <MultiVideoPokerGame />
              </section>
            </div>
          )}
          {tab === 'tournaments' && <TournamentsPanel />}
          {tab === 'loyalty' && <LoyaltyPanel />}
          {tab === 'life' && <CasinoLifePanel />}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function phase19TabLabel(lang: Lang, tab: Tab): string {
  const t = TABS.find((x) => x.id === tab);
  return t ? L(lang, t.fr, t.en) : '';
}
