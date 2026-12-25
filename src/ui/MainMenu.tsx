import { useBankBalance } from '../economy/bank';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { GAME_INFO } from '../config/settings';
import { formatChips } from '../economy/walletStore';
import { getCurrentGame } from '../game/engineBridge';
import { useGameStore } from '../game/store';
import { isCoarsePointer } from '../game/input/InputManager';
import AudioPanel from './AudioPanel';
import RankBadge from './phase26/RankBadge';
import RoyalCrest from './RoyalCrest';
import { useMeta } from '../games/meta/metaStore';
import { ROOM_LIST, type RoomId } from '../data/rooms';
import { isDevMode } from '../config/devMode';
import { clearPersistedSessions, readPersistedSession } from '../games/sessionPersist';
import { resumeSavedSession } from '../games/resumeSession';
import { audio } from '../audio';
import FullscreenButton from './FullscreenButton';

// Phase 27 — hubs secondaires chargés à la demande (bundle initial plus léger).
const BonusHub = lazy(() => import('./bonus/BonusHub'));
const MetaHub = lazy(() => import('./meta/MetaHub'));
const SocialHub = lazy(() => import('./social/SocialHub'));
const PolishHub = lazy(() => import('./polish/PolishHub'));
const P12Hub = lazy(() => import('./p12/P12Hub'));
const Phase19Hub = lazy(() => import('./phase19/Phase19Hub'));
const GrandTournoiPanel = lazy(() => import('./phase26/GrandTournoiPanel'));
const DecorationShopPanel = lazy(() => import('./phase26/DecorationShopPanel'));
const BoutiquePanel = lazy(() => import('./phase39/BoutiquePanel'));
const ChallengesPanel = lazy(() => import('./arcade/ChallengesPanel'));
import { L, msg, t } from '../polish/polish';
import { usePolish } from '../polish/polishStore';

interface MainMenuProps {
  ready: boolean;
}

type PolishTab = 'install' | 'lang' | 'tutorial' | 'help' | 'demo' | 'perf';

export default function MainMenu({ ready }: MainMenuProps) {
  const progress = useGameStore((s) => s.loadingProgress);
  const label = useGameStore((s) => s.loadingLabel);
  const balance = useBankBalance();
  const [showChallenges, setShowChallenges] = useState(false);
  const [showAudio, setShowAudio] = useState(false);
  const [showBonus, setShowBonus] = useState(false);
  const [showMeta, setShowMeta] = useState(false);
  const [showSocial, setShowSocial] = useState(false);
  const [polishTab, setPolishTab] = useState<PolishTab | null>(null);
  const [showP12, setShowP12] = useState(false);
  const [showPhase19, setShowPhase19] = useState(false);
  const [showGrand, setShowGrand] = useState(false);
  const [showDecor, setShowDecor] = useState(false);
  const [showBoutique, setShowBoutique] = useState(false);
  const showcase = useMeta((s) => s.showcase);
  const syncMeta = useMeta((s) => s.syncProgress);
  const passTier = useMeta((s) => s.pass.xp);
  const lang = usePolish((s) => s.lang);
  const tutorialDone = usePolish((s) => s.tutorial.done);
  const demoActive = usePolish((s) => s.demo.active);
  const demoBalance = usePolish((s) => s.demo.balance);
  const tutorialOpened = useRef(false);
  // Lot 37 — bouton « Reprendre ta partie » : visible seulement si une sauvegarde existe.
  const [hasSession, setHasSession] = useState(() => readPersistedSession() !== null);
  const tr = (key: string, vars?: Record<string, string | number>) => t(lang, key, vars);
  // Lot 45 : accès direct à la salle Le Turf depuis le menu et « Salles & jeux ».
  const enterRoom = (roomId: RoomId) => {
    if (!ready) return;
    audio.unlock();
    audio.click();
    const store = useGameStore.getState();
    store.closePanel();
    store.enterGame();
    const game = getCurrentGame();
    if (game) {
      game.teleportToRoom(roomId);
      if (!isCoarsePointer()) game.requestPointerLock();
    }
  };
  // Étape 6 : le nombre de salles affiché vient de la liste réelle des salles (jamais codé en dur).
  const roomCount = ROOM_LIST.length;
  const passLevel = Math.floor(passTier / 150);
  const dev = isDevMode();

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.coin = showcase.coin || 'coin-gold';
    root.dataset.cardback = showcase.cardBack || 'back-classic';
    root.dataset.banner = showcase.banner || '';
  }, [showcase.coin, showcase.cardBack, showcase.banner]);
  useEffect(() => {
    const id = window.setTimeout(() => syncMeta(), 0);
    return () => window.clearTimeout(id);
  }, [syncMeta]);
  useEffect(() => {
    const sync = () => setHasSession(readPersistedSession() !== null);
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener('royale-session-change', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('royale-session-change', sync);
    };
  }, [ready]);
  // Tutoriel guidé au premier lancement (relançable depuis le menu).
  useEffect(() => {
    if (ready && !tutorialDone && !tutorialOpened.current) {
      tutorialOpened.current = true;
      const id = window.setTimeout(() => setPolishTab('tutorial'), 400);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [ready, tutorialDone]);

  const play = () => {
    if (!ready) return;
    // Lot 38 — « Jouer » repart à zéro : la sauvegarde précédente est effacée proprement.
    clearPersistedSessions();
    setHasSession(false);
    useGameStore.getState().enterGame();
    if (!isCoarsePointer()) getCurrentGame()?.requestPointerLock();
  };
  const resume = async () => {
    if (!ready) return;
    audio.unlock();
    audio.click();
    const resumed = await resumeSavedSession();
    if (!resumed) setHasSession(false);
    else setHasSession(readPersistedSession() !== null);
  };

  return (
    <div className="menu p32-menu p46-menu">
      <div className="menu__vignette" />
      <header className="menu__top">
        <div className="brand brand--p32">
          <span className="brand__mark" aria-hidden="true">
            <RoyalCrest className="brand__crest" />
          </span>
          <span className="brand__text">
            <span className="brand__name">{GAME_INFO.title}</span>
            <span className="brand__sub">{tr('menu.eyebrow', { count: roomCount })}</span>
          </span>
        </div>
        <div className="menu__top-right">
          <RankBadge />
          <FullscreenButton variant="menu" />
          <div className="wallet-pill" title={lang === 'en' ? 'Virtual balance' : 'Solde virtuel'}>
            <span className="wallet-pill__chip" aria-hidden="true" />
            <span className="wallet-pill__value">{formatChips(balance)}</span>
            <span className="wallet-pill__unit">{GAME_INFO.currency}</span>
          </div>
        </div>
      </header>

      <div className="menu__led" aria-hidden="true">
        <div className="menu__led-track">
          <span>{tr('menu.ticker', { count: roomCount })}</span>
          <span>{tr('menu.ticker', { count: roomCount })}</span>
        </div>
      </div>

      <main className="menu__center p32-menu__center p46-menu__center">
        <section className="p32-hero p46-hero">
          <div className="p32-hero__crest-wrap p46-hero__crest-wrap" aria-hidden="true">
            <RoyalCrest className="p32-hero__crest" />
          </div>
          <p className="menu__eyebrow">{tr('menu.eyebrow', { count: roomCount })}</p>
          <h1 className="menu__title p32-title">
            <span>Royale</span>
            <span className="menu__title-gold">Casino</span>
          </h1>
          <div className="menu__rule" aria-hidden="true">
            <span />
            <i>◆</i>
            <span />
          </div>
          <p className="menu__tagline">{msg(lang, GAME_INFO.tagline)}</p>

          {demoActive && (
            <p className="polish-hint p32-demo-hint" role="status">
              🧪 {tr('menu.demoBanner')} : <strong>{demoBalance.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')} RC</strong> · {tr('menu.demoBannerHint')}
            </p>
          )}

          <div className="p32-hero__actions p46-hero__actions">
            <button type="button" className="btn btn--gold btn--large p32-play" onClick={play} disabled={!ready}>
              <span className="p32-play__ico" aria-hidden="true">♠</span>
              {ready ? tr('menu.play') : tr('menu.loading')}
            </button>
            {hasSession && (
              <button
                type="button"
                className="btn btn--gold p32-resume"
                data-testid="resume-session"
                onClick={() => void resume()}
                disabled={!ready}
              >
                <span aria-hidden="true">▶</span> {L(lang, 'Reprendre ta partie', 'Resume your game')}
              </button>
            )}
            <div className="p32-hero__row p46-hero__row">
              <button
                type="button"
                className="btn btn--gold p31-menu-bank-btn"
                onClick={() => useGameStore.getState().openBank()}
                disabled={!ready}
                data-testid="menu-bank"
              >
                🏦 {L(lang, 'Banque', 'Bank')}
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => useGameStore.getState().openPanel('map')}
                disabled={!ready}
              >
                🗺️ {L(lang, 'Salles', 'Rooms')}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setShowChallenges(true)}>
                🎯 {L(lang, 'Défis', 'Daily')}
              </button>
            </div>
            <button
              type="button"
              className="btn p45-menu-btn p46-friends-btn"
              data-testid="menu-p45-online"
              onClick={() => useGameStore.getState().openPanel('online')}
            >
              <span className="p46-friends__label">👥 {L(lang, 'Entre amis · entraînement', 'Play with friends · practice')}</span>
              <small>{L(lang, 'Jetons d’entraînement, sans compte', 'Practice chips, no account')}</small>
            </button>
          </div>

          {!ready && (
            <div className="menu__loading" role="status" aria-live="polite">
              <div className="menu__loading-bar">
                <span style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
              <p>
                {msg(lang, label)} · {Math.round(progress * 100)} %
              </p>
            </div>
          )}
        </section>

        <aside className="p32-panel p46-panel" aria-label={L(lang, 'Le salon et les services', 'Salon and services')}>
          <header className="p32-panel__head">
            <span className="p32-panel__kicker">{L(lang, 'Le Salon', 'The Salon')}</span>
            <span className="p32-panel__title">{L(lang, 'Salles & services', 'Rooms & services')}</span>
            <span className="p32-panel__ornament" aria-hidden="true" />
          </header>

          <nav className="p46-panel__groups" aria-label={L(lang, 'Accès rapide', 'Quick access')}>
            <section className="p46-group">
              <h2 className="p46-group__title">{L(lang, 'Salles & tournois', 'Rooms & tournaments')}</h2>
              <div className="p32-panel__grid menu__actions p46-group__grid">
                <button type="button" className="btn btn--gold p32-chip p46-chip" onClick={() => setShowPhase19(true)}>
                  ✨ {L(lang, 'Casino vivant', 'Living casino')}
                </button>
                <button type="button" className="btn btn--gold p32-chip p46-chip" onClick={() => setShowP12(true)}>
                  🌌 {L(lang, 'Salles & jeux', 'Rooms & games')}
                </button>
                <button type="button" className="btn btn--gold p32-chip p46-chip" data-testid="menu-turf" disabled={!ready} onClick={() => enterRoom('turf')}>
                  🏇 {L(lang, 'Le Turf', 'Le Turf')}
                </button>
                <button type="button" className="btn btn--ghost p32-chip p46-chip" onClick={() => setShowP12(true)}>
                  🎁 {L(lang, 'Saison 2', 'Season 2')}
                </button>
                <button type="button" className="btn btn--gold p26-menu-grand-btn p32-chip p46-chip" onClick={() => setShowGrand(true)}>
                  🏟️ {L(lang, 'Grand Tournoi', 'Grand Tournament')}
                </button>
                <button type="button" className="btn btn--gold p41-menu-btn p32-chip p46-chip" data-testid="menu-p41-tournament" onClick={() => useGameStore.getState().openP41('tournament')}>
                  🏆 {L(lang, 'Tournoi en direct', 'Live tournament')}
                </button>
                <button type="button" className="btn btn--gold p41-menu-btn p32-chip p46-chip" data-testid="menu-p41-events" onClick={() => useGameStore.getState().openP41('events')}>
                  🎆 {L(lang, 'Événements', 'Events')}
                </button>
                <button type="button" className="btn btn--gold p21-menu-league-btn p32-chip p46-chip" onClick={() => useGameStore.getState().openPanel('league')}>
                  🏆 {L(lang, 'Ligue hebdo', 'Weekly league')}
                </button>
                <button type="button" className="btn btn--gold menu__career-btn p32-chip p46-chip" onClick={() => useGameStore.getState().openPanel('career')}>
                  🎬 {L(lang, 'Carrière', 'Career')}
                </button>
                {dev && (
                  <button type="button" className="btn btn--ghost p41-menu-btn p32-chip p46-chip" data-testid="menu-p41-tracking" onClick={() => useGameStore.getState().openP41('tracking')}>
                    🎯 {L(lang, 'Suivi P41', 'P41 tracking')}
                  </button>
                )}
              </div>
            </section>

            <section className="p46-group">
              <h2 className="p46-group__title">{L(lang, 'Profil & boutique', 'Profile & shop')}</h2>
              <div className="p32-panel__grid menu__actions p46-group__grid">
                <button type="button" className="btn btn--ghost menu__hub-btn p32-chip p46-chip" onClick={() => useGameStore.getState().openPanel('profile')}>
                  👤 {L(lang, 'Profil', 'Profile')}
                </button>
                <button type="button" className="btn btn--ghost menu__hub-btn p32-chip p46-chip" onClick={() => useGameStore.getState().openPanel('wallet')}>
                  💰 {L(lang, 'Portefeuille', 'Wallet')}
                </button>
                <button type="button" className="btn btn--ghost menu__hub-btn p32-chip p46-chip" onClick={() => useGameStore.getState().openPanel('missions')}>
                  📜 {L(lang, 'Missions', 'Missions')}
                </button>
                <button type="button" className="btn btn--ghost menu__hub-btn p32-chip p46-chip" onClick={() => useGameStore.getState().openPanel('leaderboard')}>
                  🏆 {L(lang, 'Classements', 'Leaderboards')}
                </button>
                <button type="button" className="btn btn--ghost menu__hub-btn p32-chip p46-chip" onClick={() => useGameStore.getState().openPanel('achievements')}>
                  🎖️ {L(lang, 'Succès', 'Achievements')}
                </button>
                <button type="button" className="btn btn--ghost menu__hub-btn p32-chip p46-chip" onClick={() => useGameStore.getState().openPanel('shop')}>
                  🛍️ {L(lang, 'Boutique', 'Shop')}
                </button>
                <button type="button" className="btn btn--gold p39-menu-boutique-btn p32-chip p46-chip" onClick={() => setShowBoutique(true)}>
                  🛍️ {L(lang, 'Boutique du Royale', 'Royale Shop')}
                </button>
                <button type="button" className="btn btn--gold p26-menu-decor-btn p32-chip p46-chip" onClick={() => setShowDecor(true)}>
                  🛋️ {L(lang, 'Décorations', 'Decorations')}
                </button>
                <button type="button" className="btn btn--gold menu__bonus-btn p32-chip p46-chip" onClick={() => setShowBonus(true)}>
                  🎁 {L(lang, 'Bonus', 'Bonus')}
                </button>
                <button type="button" className="btn btn--ghost menu__meta-btn p32-chip p46-chip" onClick={() => setShowMeta(true)}>
                  🎫 {L(lang, 'Pass', 'Pass')}{passLevel > 0 ? ` · ${tr('menu.tier')} ${passLevel}` : ''}
                </button>
                <button type="button" className="btn btn--ghost menu__social-btn p32-chip p46-chip" onClick={() => setShowSocial(true)}>
                  👥 {L(lang, 'Social', 'Social')}
                </button>
              </div>
            </section>

            <section className="p46-group">
              <h2 className="p46-group__title">{L(lang, 'Aide & réglages', 'Help & settings')}</h2>
              <div className="p32-panel__grid menu__actions p46-group__grid">
                <button type="button" className="btn btn--ghost p32-chip p46-chip" onClick={() => setPolishTab('tutorial')}>
                  🎓 {L(lang, 'Tutoriel', 'Tutorial')}
                </button>
                <button type="button" className="btn btn--ghost p32-chip p46-chip" onClick={() => setPolishTab('install')}>
                  📲 {L(lang, 'Installer', 'Install')}
                </button>
                <button type="button" className="btn btn--ghost p32-chip p46-chip" onClick={() => setPolishTab('install')}>
                  ⚙️ {L(lang, 'Réglages', 'Settings')}
                </button>
                <button type="button" className="btn btn--ghost p32-chip p46-chip" onClick={() => setShowAudio(true)}>
                  🔊 {L(lang, 'Son', 'Sound')}
                </button>
                <button type="button" className="btn btn--ghost p32-chip p46-chip" onClick={() => useGameStore.getState().openPanel('credits')}>
                  {L(lang, 'Crédits', 'Credits')}
                </button>
              </div>
            </section>
          </nav>

          <footer className="p32-panel__foot">
            <span className="p32-panel__dot" aria-hidden="true" />
            {L(lang, 'Monnaie 100 % virtuelle · aucun achat', '100% virtual currency · no purchase')}
          </footer>
        </aside>
      </main>

      <Suspense fallback={null}>
      {showPhase19 && <Phase19Hub onClose={() => setShowPhase19(false)} />}

      {showGrand && <GrandTournoiPanel onClose={() => setShowGrand(false)} />}

      {showBoutique && <BoutiquePanel onClose={() => setShowBoutique(false)} />}

      {showDecor && <DecorationShopPanel onClose={() => setShowDecor(false)} />}

      {showBonus && <BonusHub onClose={() => setShowBonus(false)} onOpenMeta={() => { setShowBonus(false); setShowMeta(true); }} />}

      {showMeta && <MetaHub onClose={() => setShowMeta(false)} />}

      {showSocial && <SocialHub onClose={() => setShowSocial(false)} />}

      {showP12 && (
        <P12Hub
          onClose={() => setShowP12(false)}
          onOpenAstral={(game) => { setShowP12(false); useGameStore.getState().openAstral(game); }}
          onEnterRoom={(roomId) => { setShowP12(false); enterRoom(roomId); }}
        />
      )}

      {polishTab && <PolishHub initialTab={polishTab} onClose={() => setPolishTab(null)} />}
      </Suspense>

      {showAudio && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="menu-audio-title">
          <div className="modal__card modal__card--wide slot-modal">
            <p className="modal__eyebrow">{tr('menu.audioEyebrow')}</p>
            <h2 id="menu-audio-title" className="modal__title">
              {tr('menu.audioTitle')}
            </h2>
            <div className="modal__rule" aria-hidden="true" />
            <AudioPanel />
            <div className="modal__actions">
              <button type="button" className="btn btn--gold" onClick={() => setShowAudio(false)}>
                {tr('menu.close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showChallenges && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="menu-challenge-title">
          <div className="modal__card modal__card--wide slot-modal">
            <p className="modal__eyebrow">{tr('menu.challengeEyebrow')}</p>
            <h2 id="menu-challenge-title" className="modal__title">
              {tr('menu.challengeTitle')}
            </h2>
            <div className="modal__rule" aria-hidden="true" />
            <ChallengesPanel />
            <div className="modal__actions">
              <button type="button" className="btn btn--gold" onClick={() => setShowChallenges(false)}>
                {tr('menu.close')}
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="menu__footer">
        <p>
          <strong>{tr('menu.virtual')}</strong> {tr('menu.virtualBody')}
        </p>
        <p className="menu__footer-keys">{tr('menu.keys')}</p>
      </footer>
    </div>
  );
}
