import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { audio } from '../audio';
import type { RoomId } from '../data/rooms';
import { isArcadeTableKind } from '../data/tables';
import { useWallet } from '../economy/walletStore';
import type { Game } from '../game/Game';
import { getCurrentGame } from '../game/engineBridge';
import { isCoarsePointer } from '../game/input/InputManager';
import { useGameStore } from '../game/store';
import { useSlotStore } from '../slots/slotStore';
import { useTableStore } from '../games/tableStore';
import { useOnlineStore } from '../net/onlineStore';
import { useProfile } from '../progression/profileStore';
import { perf } from '../game/perf/perfMonitor';
import { useBonusStore } from '../games/bonus/bonusStore';
import Hud from './Hud';
import MainMenu from './MainMenu';
import OnlineBar from './online/OnlineBar';
import { NoticeToast } from './online/parts';
import ProgressToasts from './progression/ProgressToasts';
import VfxLayer from './VfxLayer';
import TouchControls from './TouchControls';
import SessionBar from './SessionBar';
import DayNightBadge from './phase28/DayNightBadge';
import GrandSoirBanner from './phase29/GrandSoirBanner';
import CasinoLifeTicker from './phase19/CasinoLifeTicker';
import { useLoyaltyStore } from '../games/phase19/loyaltyStore';
import { useHoldemStore } from '../games/phase19/holdemStore';
import { useTournamentStore } from '../games/phase19/tournamentStore';
import { useRankStore } from '../games/phase26/rankStore';
import { useDecorStore } from '../games/phase26/decorStore';
import { useGrandTournoiStore } from '../games/phase26/grandTournoiStore';
import { useCasinoLifeStore } from '../games/phase19/casinoLifeStore';
import { useSessionStore, DEMO_RELOAD_AMOUNT } from '../economy/session';
import { usePolish } from '../polish/polishStore';
import { useCareerStore } from '../games/phase20/careerStore';
import { L, msg } from '../polish/polish';
import { useLeagueStore } from '../games/phase21/leagueStore';
import { SvgSprite } from './icons/UiIcon';
import '../styles/phase25.css';
import '../styles/phase26.css';
import '../styles/phase27.css';
import '../styles/phase28.css';
import '../styles/phase31.css';
import '../styles/phase34.css';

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
// Phase 34 — Grand Quiz du Royal et Blackjack Switch, chargés au clic.
const StudioQuizOverlay = lazy(() => import('./studio/StudioQuizOverlay'));
const SwitchOverlay = lazy(() => import('./studio/SwitchOverlay'));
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
  const roomFadeToken = useGameStore((s) => s.roomFadeToken);
  const room = useGameStore((s) => s.room);
  const isTouch = useGameStore((s) => s.isTouch);
  const perfVisible = useGameStore((s) => s.perfVisible);
  const error = useGameStore((s) => s.error);
  const inMachine = useSlotStore((s) => s.machineId !== null);
  const inTable = useTableStore((s) => s.tableId !== null);
  const onlineTable = useOnlineStore((s) => s.table !== null);
  const demoActive = usePolish((s) => s.demo.active);
  const demoBalance = usePolish((s) => s.demo.balance);
  const lang = usePolish((s) => s.lang);

  // Connexion automatique au serveur multijoueur si le build en configure un (sinon solo).
  useEffect(() => {
    useOnlineStore.getState().init();
  }, []);

  // Phase 27 — aucune animation en arrière-plan : l'onglet caché met le CSS en pause
  // (data-tab-hidden) et le moteur 3D saute le rendu tant que document.hidden est vrai.
  useEffect(() => {
    const sync = () => {
      document.documentElement.dataset.tabHidden = document.hidden ? 'true' : 'false';
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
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
            (window as unknown as Record<string, unknown>).__royale = {
              teleport: (x: number, z: number, yaw: number, pitch?: number) => instance.teleport(x, z, yaw, pitch),
              state: () => instance.getPlayerState(),
              room: () => instance.getRoomId(),
              rooms: () => instance.getRoomIds(),
              roomTo: (id: RoomId) => instance.teleportToRoom(id),
              slot: () => useSlotStore.getState(),
              wallet: () => useWallet.getState(),
              enterMachine: (id: string) => useSlotStore.getState().enterMachine(id),
              spin: () => useSlotStore.getState().spin(),
              leave: () => useSlotStore.getState().leaveMachine(),
              table: () => useTableStore.getState(),
              enterTable: (id: string) => useTableStore.getState().enterTable(id),
              leaveTable: () => useTableStore.getState().leaveTable(),
              slotDebug: () => instance.getSlotDebug(),
              online: () => useOnlineStore.getState(),
              progress: () => useProfile.getState(),
              career: () => useCareerStore.getState(),
              league: () => useLeagueStore.getState(),
              unlockPrestige: () => useCareerStore.setState({ completed: ['ch1-premier-pas', 'ch2-roue-tourne'] }),
              bonus: () => useBonusStore.getState(),
              perf: () => perf.snapshot(),
              perfReset: () => perf.resetRoomStats(),
              openHub: (tab: string) => useGameStore.getState().openPanel(tab as never),
              p12: () => useGameStore.getState().p12,
              openP12: (game: string, tableId?: string) => useGameStore.getState().openP12(game as never, tableId),
              closeP12: () => useGameStore.getState().closeP12(),
              astral: () => useGameStore.getState().astral,
              openAstral: (game: string) => useGameStore.getState().openAstral(game as never),
              closeAstral: () => useGameStore.getState().closeAstral(),
              fortuneWheel: () => useGameStore.getState().fortuneWheel,
              openFortuneWheel: () => useGameStore.getState().openFortuneWheel(),
              closeFortuneWheel: () => useGameStore.getState().closeFortuneWheel(),
              buildTimings: () => instance.getBuildTimings(),
              roomDebug: (id: RoomId) => instance.getRoomDebug(id),
              roomBuildCounts: () => instance.getRoomBuildCounts(),
              visualStats: () => instance.getVisualStats(),
              renderStats: () => instance.getRenderStats(),
              camera: () => instance.getCameraState(),
              holdem: () => useHoldemStore.getState(),
              startHoldem: () => useHoldemStore.getState().start(),
              holdemAct: (action: Parameters<ReturnType<typeof useHoldemStore.getState>['act']>[0]) => useHoldemStore.getState().act(action),
              tournaments: () => useTournamentStore.getState(),
              rank: () => useRankStore.getState(),
              decor: () => useDecorStore.getState(),
              grand: () => useGrandTournoiStore.getState(),
              loyalty: () => useLoyaltyStore.getState(),
              casinoLife: () => useCasinoLifeStore.getState(),
              session: () => useSessionStore.getState(),
              enterRoulette: () => {
                useGameStore.getState().enterGame();
                useTableStore.getState().enterTable('rl-1');
              },
            };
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

      <CasinoLifeTicker visible={!error && screen === 'playing' && (room === 'hall' || room === 'bar')} />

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
          <OnlineBar />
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
      {!error && <ProgressToasts />}
      {!error && screen === 'playing' && <SessionBar />}
      {!error && screen === 'playing' && <DayNightBadge />}
      {!error && screen === 'playing' && <GrandSoirBanner />}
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
              <Hud />
              <OnlineBar />
              {isTouch && panel === null && !phase4 && !bankOpen && <TouchControls />}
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
            {panel === 'map' && (
              <MapModal
                currentRoom={room}
                onPick={pickRoomFromPause}
                onClose={() => useGameStore.getState().openPanel('pause')}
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
          </Suspense>
          {perfVisible && <PerfOverlay />}
          <NoticeToast />
        </>
      )}
      {roomFadeToken > 0 && <div key={`room-fade-${roomFadeToken}`} className="room-fade" aria-hidden="true" />}
      <Suspense fallback={null}>
        <HelpOverlay />
      </Suspense>
    </div>
  );
}
