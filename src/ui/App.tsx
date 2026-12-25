import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { audio } from '../audio';
import type { RoomId } from '../data/rooms';
import { getTable, isArcadeTableKind } from '../data/tables';
import { parseFocusSlot, parseFocusTable } from '../config/focusUrl';
import { applyBaccaratPayoutForce, applyBlackjackPayoutForce, applyCrapsForce, applyRouletteWinForce, parseForce } from '../config/forceOutcome';
import type { Game } from '../game/Game';
import { getCurrentGame } from '../game/engineBridge';
import { isCoarsePointer } from '../game/input/InputManager';
import { useGameStore } from '../game/store';
import { createWakeLockController } from './mobile/wakeLock';
import { installBackNavigation } from './mobile/backNavigation';
import { isMobileExperience } from '../games/mobileTracking';
import { useTurfRoomStore } from '../games/turf/turfRoomStore';
import Hud from './Hud';
import FullscreenButton from './FullscreenButton';
import MainMenu from './MainMenu';
import ProgressToasts from './progression/ProgressToasts';
import VfxLayer from './VfxLayer';
import TouchControls from './TouchControls';
import SessionBar from './SessionBar';
import LangToggle from './LangToggle';
import DayNightBadge from './phase28/DayNightBadge';
import GrandSoirBanner from './phase29/GrandSoirBanner';
import CasinoLifeTicker from './phase19/CasinoLifeTicker';
import EventAmbiance from './phase41/EventAmbiance';
import LiveTournamentTicker, { LiveTournamentClock } from './phase41/LiveTournamentTicker';
import CasinoEventsBanner from './events/CasinoEventsBanner';
import { useLoyaltyStore } from '../games/phase19/loyaltyStore';
import { useSessionStore, DEMO_RELOAD_AMOUNT } from '../economy/session';
import { usePolish } from '../polish/polishStore';
import { L, msg } from '../polish/polish';
import { SvgSprite } from './icons/UiIcon';
import '../styles/phase25.css';
import '../styles/phase26.css';
import '../styles/phase27.css';
import '../styles/phase28.css';
import '../styles/phase31.css';
import '../styles/phase34.css';
import '../styles/phase35.css';
import '../styles/phase36.css';
import '../styles/phase37.css';
import '../styles/phase38.css';
import '../styles/phase39.css';
import '../styles/phase40.css';
import '../styles/phase41.css';
import '../styles/casinoEvents.css';
import SeatOverlay from './seat/SeatOverlay';
import UpdateBanner from './UpdateBanner';
import TurfLivePanel from './TurfLivePanel';
import TurfBetPanel from './TurfBetPanel';

// Phase 27 — les écrans lourds (hubs, overlays, jeux annexes) sont chargés à la demande :
// le bundle initial reste léger et chaque panneau n'est téléchargé qu'à sa première ouverture.
const ArcadeOverlay = lazy(() => import('./arcade/ArcadeOverlay'));
const P12Hub = lazy(() => import('./p12/P12Hub'));
const AstralCascadeGame = lazy(() => import('./astral/AstralCascadeGame'));
const AstralBonusWheel = lazy(() => import('./astral/AstralBonusWheel'));
const ProgressHub = lazy(() => import('./progression/ProgressHub'));
const CareerPanel = lazy(() => import('./phase20/CareerPanel'));
const LeaguePanel = lazy(() => import('./phase21/LeaguePanel'));
const FortuneWheelOverlay = lazy(() => import('./fortunewheel/FortuneWheelOverlay'));
// Phase 33 — jeux et écrans lourds chargés au clic (le premier écran ne télécharge ni Three.js ni les jeux).
const BankPanel = lazy(() => import('./bank/BankPanel').then((m) => ({ default: m.BankPanel })));
const P29TableOverlay = lazy(() => import('./phase29/P29TablesGame').then((m) => ({ default: m.P29TableOverlay })));
const StudTableOverlay = lazy(() => import('./stud/StudTableOverlay'));
const CercleTableOverlay = lazy(() => import('./cercle/CercleTableOverlay'));
// Phase 34 — Grand Quiz du Royal et Blackjack Switch, chargés au clic.
const StudioQuizOverlay = lazy(() => import('./studio/StudioQuizOverlay'));
const SwitchOverlay = lazy(() => import('./studio/SwitchOverlay'));
// Phase 35 — La Vente aux enchères, Cascades et Baccarat Royal, chargés au clic.
const AuctionOverlay = lazy(() => import('./auction/AuctionOverlay'));
const CascadeSlotOverlay = lazy(() => import('./cascade/CascadeSlotOverlay'));
const BaccaratRoyalOverlay = lazy(() => import('./studio/BaccaratRoyalOverlay'));
const OnlineBar = lazy(() => import('./online/OnlineBar'));
const NoticeToast = lazy(() => import('./online/parts').then((m) => ({ default: m.NoticeToast })));
const CreditsModal = lazy(() => import('./CreditsModal'));
const MapModal = lazy(() => import('./MapModal'));
const OnlineLobby = lazy(() => import('./online/OnlineLobby'));
const OnlineTable = lazy(() => import('./online/OnlineTable'));
const PauseMenu = lazy(() => import('./PauseMenu'));
const PerfOverlay = lazy(() => import('./PerfOverlay'));
const Phase4Modal = lazy(() => import('./Phase4Modal'));
const SlotGame = lazy(() => import('./slot/SlotGame'));
const TableGame = lazy(() => import('./table/TableGame'));
const HelpOverlay = lazy(() => import('./help/HelpOverlay'));
// Phase 41 — hub Tournoi Royal en direct / Événements saisonniers / Suivi, chargé au clic.
const Phase41Hub = lazy(() => import('./phase41/Phase41Hub'));

// StrictMode (développement) monte/démonte l'effet deux fois. Sans ce partage,
// deux moteurs WebGL complets étaient créés en parallèle sur le même canvas et
// saturaient le GPU (gel du rendu après quelques interactions). Le moteur est
// donc créé une seule fois, puis réutilisé par le remontage StrictMode.
interface GameBoot {
  promise: Promise<Game>;
  instance: Game | null;
  consumers: number;
  disposeTimer: number | null;
}
let gameBoot: GameBoot | null = null;

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameReady, setGameReady] = useState(false);

  const screen = useGameStore((s) => s.screen);
  const panel = useGameStore((s) => s.panel);
  const phase4 = useGameStore((s) => s.phase4);
  const p12 = useGameStore((s) => s.p12);
  const astral = useGameStore((s) => s.astral);
  const fortuneWheel = useGameStore((s) => s.fortuneWheel);
  const p29 = useGameStore((s) => s.p29);
  const bankOpen = useGameStore((s) => s.bank);
  const quizOpen = useGameStore((s) => s.quiz);
  const switchOpen = useGameStore((s) => s.bjSwitch);
  const auctionOpen = useGameStore((s) => s.auction);
  const cascadesOpen = useGameStore((s) => s.cascades);
  const baccaratRoyalOpen = useGameStore((s) => s.baccaratRoyal);
  const studOpen = useGameStore((s) => s.stud !== null);
  const cercleOpen = useGameStore((s) => s.cercle !== null);
  const p41Open = useGameStore((s) => s.p41 !== null);
  const turfShopOpen = useTurfRoomStore((s) => s.shopOpen);
  // Phase 40 : en vue 3D d'une table spéciale, le HUD de la salle s'efface pour laisser
  // toute la place au tapis et au HUD transparent de la table.
  const specialOpen = quizOpen || switchOpen || auctionOpen || cascadesOpen || baccaratRoyalOpen || studOpen || p41Open;
  // Étape 2 — Le Cercle masque le HUD de la salle comme les autres tables spéciales.
  const hudHidden = specialOpen || cercleOpen;
  const roomFadeToken = useGameStore((s) => s.roomFadeToken);
  const room = useGameStore((s) => s.room);
  const seat = useGameStore((s) => s.seat);
  const isTouch = useGameStore((s) => s.isTouch);
  const perfVisible = useGameStore((s) => s.perfVisible);
  const error = useGameStore((s) => s.error);
  // Phase 35 — les stores de jeu (machines, tables, multijoueur) sont chargés après le premier écran.
  const [inMachine, setInMachine] = useState(false);
  const [inTable, setInTable] = useState(false);
  // Lot 33 bis — bouton pause tactile unique, visible sur les tables et machines.
  const showPauseFab =
    !error && screen === 'playing' && panel === null && !bankOpen && !p41Open && (inMachine || inTable || studOpen || cercleOpen);
  // Lot 37/38 — bouton plein écran dans le HUD des tables, machines et tables spéciales.
  // Le hall et les salles le rendent directement dans <Hud /> (lot 38).
  const showFullscreenFab =
    !error &&
    screen === 'playing' &&
    panel === null &&
    !bankOpen &&
    !p41Open &&
    (inMachine || inTable || studOpen || cercleOpen);
  const [onlineTable, setOnlineTable] = useState(false);
  const demoActive = usePolish((s) => s.demo.active);
  const demoBalance = usePolish((s) => s.demo.balance);
  const lang = usePolish((s) => s.lang);

  // Phase 40 : signale au filet de sécurité de index.html que l'application a bien démarré.
  useEffect(() => {
    (window as unknown as { __royaleBootReady?: () => void }).__royaleBootReady?.();
  }, []);

  // Lot 32 — l'écran ne se met pas en veille pendant une main (si le navigateur le permet).
  const wakeLockRef = useRef<ReturnType<typeof createWakeLockController> | null>(null);
  useEffect(() => {
    const controller = createWakeLockController();
    wakeLockRef.current = controller;
    return () => {
      controller.dispose();
      if (wakeLockRef.current === controller) wakeLockRef.current = null;
    };
  }, []);
  useEffect(() => {
    wakeLockRef.current?.setActive(screen === 'playing');
  }, [screen]);

  // Lot 32 — bouton retour Android / navigateur : ferme le panneau, sinon hall.
  useEffect(() => installBackNavigation(), []);

  // Connexion automatique au serveur multijoueur et abonnements aux stores de jeu,
  // chargés à la demande (après le premier écran) pour alléger le JS initial.
  useEffect(() => {
    let alive = true;
    const offs: Array<() => void> = [];
    const timers: number[] = [];
    const loadSlots = () => {
      void import('../slots/slotStore').then(({ useSlotStore }) => {
        if (!alive) return;
        setInMachine(useSlotStore.getState().machineId !== null);
        offs.push(useSlotStore.subscribe((s) => setInMachine(s.machineId !== null)));
      });
    };
    const loadTables = () => {
      void import('../games/tableStore').then(({ useTableStore }) => {
        if (!alive) return;
        setInTable(useTableStore.getState().tableId !== null);
        offs.push(useTableStore.subscribe((s) => setInTable(s.tableId !== null)));
      });
    };
    const loadOnline = () => {
      void import('../net/onlineStore').then(({ useOnlineStore }) => {
        if (!alive) return;
        useOnlineStore.getState().init();
        setOnlineTable(useOnlineStore.getState().table !== null);
        offs.push(useOnlineStore.subscribe((s) => setOnlineTable(s.table !== null)));
        // Lot 13 — un lien d'invitation ?join=CODE ouvre le salon et lance la connexion
        // automatiquement, dès l'écran d'accueil comme depuis le bouton PLAY.
        // Lot 24 — un lien spectateur ?watch=CODE ouvre le salon en mode spectateur.
        if (new URLSearchParams(window.location.search).get('join') || new URLSearchParams(window.location.search).get('watch')) {
          useGameStore.getState().openPanel('online');
        }
      });
    };
    timers.push(window.setTimeout(loadSlots, 300));
    timers.push(window.setTimeout(loadTables, 300));
    timers.push(window.setTimeout(loadOnline, 1800));
    return () => {
      alive = false;
      offs.forEach((f) => f());
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  // Lot 39 — sur téléphone, passer l'application en arrière-plan (visibilitychange /
  // pagehide) ouvre le menu pause et suspend la main ; au retour, la main est intacte.
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const pauseNow = () => {
      if (!isMobileExperience()) return;
      const s = useGameStore.getState();
      if (s.screen !== 'playing' || s.error || s.panel === 'pause') return;
      s.setPaused(true);
      getCurrentGame()?.exitPointerLock?.();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') pauseNow();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', pauseNow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', pauseNow);
    };
  }, []);

  // Phase 27 — aucune animation en arrière-plan : l'onglet caché met le CSS en pause
  // (data-tab-hidden) et le moteur 3D saute le rendu tant que document.hidden est vrai.
  useEffect(() => {
    const sync = () => {
      // Phase 43 — toujours réévaluer l'état réel de l'onglet : un drapeau resté à
      // « true » mettait toutes les animations CSS en pause (dont le voile de salle).
      document.documentElement.dataset.tabHidden = document.hidden ? 'true' : 'false';
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('focus', sync);
    window.addEventListener('pageshow', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('focus', sync);
      window.removeEventListener('pageshow', sync);
    };
  }, []);

  // Phase 19 — temps de jeu cumulé (page de profil) et activité IA du jackpot.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (useGameStore.getState().screen === 'playing') useLoyaltyStore.getState().addPlayTime(10);
    }, 10_000);
    return () => window.clearInterval(id);
  }, []);

  // Ambiance du hall dans le menu (démarre réellement après le premier geste, via audio.unlock()).
  useEffect(() => {
    if (screen === 'menu') audio.setAmbience('hall');
  }, [screen]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    useGameStore.getState().startGameLoading();

    if (!gameBoot) {
      const entry: GameBoot = {
        // Import dynamique : Three.js et toute la scène 3D arrivent dans un chunk séparé.
        promise: import('../game/Game').then(({ Game }) =>
          Game.create(canvas, (progress, label) => {
            useGameStore.getState().setLoading(progress, label);
          }),
        ),
        instance: null,
        consumers: 0,
        disposeTimer: null,
      };
      entry.promise = entry.promise.then((inst) => {
        entry.instance = inst;
        return inst;
      });
      gameBoot = entry;
    }
    const boot = gameBoot;
    boot.consumers += 1;
    if (boot.disposeTimer !== null) {
      window.clearTimeout(boot.disposeTimer);
      boot.disposeTimer = null;
    }

    let started = false;
    boot.promise
      .then((instance) => {
        if (cancelled || gameBoot !== boot) return;
        if (!started) {
          started = true;
          instance.start();
          if (import.meta.env.DEV) {
            // Outils de développement uniquement (absents du build de production).
            void import('./devBridge').then(({ attachDevBridge }) => attachDevBridge(instance));
          }
          setGameReady(true);
        }
      })
      .catch((err: unknown) => {
        console.error('3D engine failed to start', err);
        if (gameBoot === boot) gameBoot = null;
        useGameStore
          .getState()
          .setError(
            L(usePolish.getState().lang,
              'Le moteur 3D n’a pas pu démarrer. Vérifiez que WebGL est activé dans votre navigateur, puis rechargez la page.',
              'The 3D engine could not start. Check that WebGL is enabled in your browser, then reload the page.'),
          );
      });

    return () => {
      cancelled = true;
      boot.consumers -= 1;
      // Laisse au remontage StrictMode le temps de reprendre le même moteur avant de libérer.
      boot.disposeTimer = window.setTimeout(() => {
        if (boot.consumers > 0) return;
        if (gameBoot === boot) gameBoot = null;
        boot.instance?.dispose();
      }, 0);
    };
  }, []);

  // Phase 47 (lot 2) : mise au point par URL (?table=poker, ?demo=table) — ouvre directement
  // la table solo demandée. Lot 8 : ?slot=<id|1-12> ouvre directement une machine à sous.
  // Sans paramètre, le comportement reste inchangé.
  useEffect(() => {
    if (!gameReady) return;
    const focus = parseFocusTable(window.location.search);
    // Lot 9 : ?force=win|payout, uniquement avec ?table= et pour les vérifications.
    const force = focus ? parseForce(window.location.search) : null;
    const slotFocus = focus ? null : parseFocusSlot(window.location.search);
    if (!focus && !slotFocus) return;
    const def = focus ? getTable(focus.tableId) : null;
    if (focus && !def) return;
    if (useGameStore.getState().screen !== 'menu') return;
    const store = useGameStore.getState();
    store.enterGame();
    if (focus && def) {
      getCurrentGame()?.teleportToRoom(def.room);
      void import('../games/tableStore').then(({ useTableStore }) => {
        const ts = useTableStore.getState();
        if (ts.cameraView !== focus.view) ts.toggleCameraView();
        useTableStore.getState().enterTable(focus.tableId);
        // Lot 9/10 : force=win (roulette) ou force=payout (blackjack, baccara, craps) ou seven-out (craps). Sans paramètre : rien ne change.
        if (force === 'win' && def.kind === 'roulette') applyRouletteWinForce(useTableStore);
        if (force === 'payout' && def.kind === 'blackjack') applyBlackjackPayoutForce(useTableStore);
        if (force === 'payout' && def.kind === 'baccarat') applyBaccaratPayoutForce(useTableStore);
        if ((force === 'payout' || force === 'seven-out') && def.kind === 'craps') applyCrapsForce(useTableStore, force);
      });
    } else if (slotFocus) {
      getCurrentGame()?.teleportToRoom('slots');
      void import('../slots/slotStore').then(({ useSlotStore }) => useSlotStore.getState().enterMachine(slotFocus));
    }
  }, [gameReady]);

  // Phase 37 : la touche T ouvre (ou referme) le voyage rapide depuis n'importe où en jeu.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyT' && e.key.toLowerCase() !== 't') return;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      const store = useGameStore.getState();
      if (store.screen !== 'playing' || store.error) return;
      e.preventDefault();
      store.toggleFastTravel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Le contexte audio ne peut démarrer qu'après un geste de l'utilisateur.
  useEffect(() => {
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const pickRoomFromMenu = (roomId: RoomId) => {
    const store = useGameStore.getState();
    const game = getCurrentGame();
    store.closePanel();
    store.enterGame();
    game?.teleportToRoom(roomId);
    if (!isCoarsePointer()) game?.requestPointerLock();
  };

  const closeP12 = () => {
    const game = getCurrentGame();
    if (game) game.closeP12();
    else useGameStore.getState().closeP12();
  };

  const closeAstral = () => {
    const game = getCurrentGame();
    if (game) game.closeAstral();
    else useGameStore.getState().closeAstral();
  };

  const closeFortuneWheel = () => {
    const game = getCurrentGame();
    if (game) game.closeFortuneWheel();
    else useGameStore.getState().closeFortuneWheel();
  };

  const pickRoomFromPause = (roomId: RoomId) => {
    const game = getCurrentGame();
    game?.teleportToRoom(roomId);
    game?.closePanelAndResume();
  };

  return (
    <div className={`app app--${screen}${inMachine ? ' app--machine' : ''}${inTable ? ' app--table' : ''}`}>
      <SvgSprite />
      <UpdateBanner />
      <canvas ref={canvasRef} className="viewport" aria-label={L(lang, 'Vue 3D du casino', '3D casino view')} />

      {demoActive && (
        <div className="demo-banner" role="status" aria-live="polite">
          <strong>🧪 {L(lang, 'MODE DÉMO', 'DEMO MODE')}</strong>
          <span>{L(lang, 'solde de démonstration', 'demo balance')} : {demoBalance.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')} RC</span>
          <span>· {L(lang, 'aucune valeur réelle · hors classements', 'no real value · out of leaderboards')}</span>
          <button
            type="button"
            className="btn btn--gold"
            onClick={() => {
              useSessionStore.getState().reloadDemo();
              audio.winSmall();
            }}
          >
            {L(lang, `Recharger +${DEMO_RELOAD_AMOUNT} RC démo (gratuit)`, `Reload +${DEMO_RELOAD_AMOUNT} demo RC (free)`)}
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => window.dispatchEvent(new CustomEvent('royale-open-session'))}
          >
            {L(lang, 'Budget de session', 'Session budget')}
          </button>
          <button type="button" className="btn btn--gold" onClick={() => usePolish.getState().leaveDemo()}>{L(lang, 'Passer en compte complet', 'Switch to full account')}</button>
        </div>
      )}

      <div key={`${screen}-${room ?? 'none'}`} className="room-veil" aria-hidden="true" />

      <EventAmbiance />
      <LiveTournamentClock />
      <CasinoLifeTicker visible={!error && screen === 'playing' && !hudHidden && !inMachine && !inTable && (room === 'hall' || room === 'bar')} />
      <LiveTournamentTicker visible={!error && screen === 'playing' && !hudHidden && !inMachine && !inTable && (room === 'hall' || room === 'tournaments')} />
      {/* Étape 2 — bandeau des Soirées du Cercle : hall et salles, masqué en mode table et en machine. */}
      <CasinoEventsBanner
        visible={
          !error &&
          screen === 'playing' &&
          !hudHidden &&
          !inMachine &&
          !inTable &&
          !onlineTable &&
          panel === null &&
          !bankOpen &&
          !phase4 &&
          !p12 &&
          !astral &&
          !fortuneWheel &&
          !p29 &&
          !seat
        }
      />

      {error && (
        <div className="fatal-error" role="alert">
          <div className="fatal-error__card">
            <h2>{L(lang, 'Impossible de lancer le casino', 'Unable to start the casino')}</h2>
            <p>{msg(lang, error)}</p>
            <button type="button" className="btn btn--gold" onClick={() => window.location.reload()}>
              {L(lang, 'Recharger la page', 'Reload the page')}
            </button>
          </div>
        </div>
      )}

      {!error && screen === 'menu' && (
        <Suspense fallback={null}>
          <MainMenu ready={gameReady} />
          {astral === 'astral-cascade' && <AstralCascadeGame onClose={closeAstral} />}
          {astral === 'astral-bonus' && <AstralBonusWheel onClose={closeAstral} />}
          <Suspense fallback={null}><OnlineBar /></Suspense>
          {panel === 'online' && <OnlineLobby />}
          {panel === 'credits' && <CreditsModal />}
          <ProgressHub />
          {panel === 'career' && <CareerPanel />}
          {panel === 'league' && <LeaguePanel />}
          {panel === 'map' && (
            <MapModal
              currentRoom={null}
              onPick={pickRoomFromMenu}
              onClose={() => useGameStore.getState().closePanel()}
            />
          )}
        </Suspense>
      )}

      {!error && bankOpen && (
        <Suspense fallback={null}>
          <BankPanel onClose={() => (getCurrentGame() ? getCurrentGame()!.closeBank() : useGameStore.getState().closeBank())} />
        </Suspense>
      )}
      {!error && <LangToggle />}
      {!error && <ProgressToasts />}
      {!error && screen === 'playing' && !onlineTable && <SessionBar />}
      {!error && screen === 'playing' && !hudHidden && <DayNightBadge />}
      {!error && screen === 'playing' && !hudHidden && <GrandSoirBanner />}
      {!error && <VfxLayer />}

      {!error && screen === 'playing' && (
        <>
          {inMachine ? (
            <Suspense fallback={null}>
              <SlotGame />
            </Suspense>
          ) : inTable ? (
            <Suspense fallback={null}>
              <TableGame />
            </Suspense>
          ) : (
            <>
              {!specialOpen && <Hud />}
              {room === 'turf' && !seat && !hudHidden && <TurfLivePanel />}
              {room === 'turf' && !seat && !hudHidden && turfShopOpen && <TurfBetPanel />}
              {seat && <SeatOverlay />}
              <Suspense fallback={null}><OnlineBar /></Suspense>
              {isTouch && panel === null && !phase4 && !bankOpen && !seat && !hudHidden && <TouchControls />}
            </>
          )}
          {panel === 'pause' && (
            <Suspense fallback={null}>
              <PauseMenu />
            </Suspense>
          )}
          <Suspense fallback={null}>
            <ProgressHub />
            {panel === 'career' && <CareerPanel />}
            {panel === 'league' && <LeaguePanel />}
            {panel === 'online' && <OnlineLobby />}
            {panel !== 'online' && onlineTable && !inMachine && !inTable && <OnlineTable />}
            {inMachine && panel === null && (
              <button
                type="button"
                className="fast-travel-fab"
                data-help="hud-fast-travel"
                title={L(lang, 'Voyage rapide : ouvrir le plan des salles (touche T)', 'Fast travel: open the room map (T key)')}
                onClick={() => useGameStore.getState().toggleFastTravel()}
              >
                <span aria-hidden="true">🧭</span> {L(lang, 'Voyage rapide', 'Fast travel')} <kbd>T</kbd>
              </button>
            )}
            {panel === 'map' && (
              <MapModal
                currentRoom={room}
                onPick={pickRoomFromPause}
                onClose={() => {
                  const s = useGameStore.getState();
                  if (s.mapOrigin === 'pause') s.openPanel('pause');
                  else s.closePanel();
                }}
              />
            )}
            {phase4 && (isArcadeTableKind(phase4.kind) ? <ArcadeOverlay info={phase4} /> : <Phase4Modal />)}
            {p12 && !astral && <P12Hub onClose={closeP12} initialGame={p12.game} onOpenAstral={(g) => useGameStore.getState().openAstral(g)} />}
            {astral === 'astral-cascade' && <AstralCascadeGame onClose={closeAstral} />}
            {astral === 'astral-bonus' && <AstralBonusWheel onClose={closeAstral} />}
            {fortuneWheel && <FortuneWheelOverlay onClose={closeFortuneWheel} />}
            {p29 && <P29TableOverlay game={p29.game} onClose={() => useGameStore.getState().closeP29()} />}
            {quizOpen && <StudioQuizOverlay onClose={() => useGameStore.getState().closeQuiz()} />}
            {switchOpen && <SwitchOverlay onClose={() => useGameStore.getState().closeSwitch()} />}
            {auctionOpen && <AuctionOverlay onClose={() => useGameStore.getState().closeAuction()} />}
            {cascadesOpen && <CascadeSlotOverlay onClose={() => useGameStore.getState().closeCascades()} />}
            {baccaratRoyalOpen && <BaccaratRoyalOverlay onClose={() => useGameStore.getState().closeBaccaratRoyal()} />}
            {studOpen && <StudTableOverlay />}
            {cercleOpen && <CercleTableOverlay />}
          </Suspense>
          {showFullscreenFab && <FullscreenButton />}
          {showPauseFab && (
            <button
              type="button"
              className="pause-fab"
              data-testid="pause-fab"
              aria-label={L(lang, 'Ouvrir le menu pause', 'Open the pause menu')}
              title={L(lang, 'Pause', 'Pause')}
              onClick={() => {
                audio.unlock();
                useGameStore.getState().setPaused(true);
              }}
            >
              <span aria-hidden="true">⏸</span>
            </button>
          )}
          {perfVisible && <PerfOverlay />}
          <Suspense fallback={null}><NoticeToast /></Suspense>
        </>
      )}
      {roomFadeToken > 0 && <div key={`room-fade-${roomFadeToken}`} className="room-fade" aria-hidden="true" />}
      <Suspense fallback={null}>
        <HelpOverlay />
        {p41Open && <Phase41Hub />}
      </Suspense>
    </div>
  );
}
