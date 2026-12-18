import { useEffect, useRef, useState } from 'react';
import { Game } from '../game/Game';
import { useGameStore } from '../game/store';
import CreditsModal from './CreditsModal';
import Hud from './Hud';
import MainMenu from './MainMenu';
import PauseMenu from './PauseMenu';
import SlotInfoPanel from './SlotInfoPanel';
import TouchControls from './TouchControls';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameReady, setGameReady] = useState(false);

  const screen = useGameStore((s) => s.screen);
  const panel = useGameStore((s) => s.panel);
  const isTouch = useGameStore((s) => s.isTouch);
  const error = useGameStore((s) => s.error);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let game: Game | null = null;
    useGameStore.getState().startGameLoading();

    Game.create(canvas, (progress, label) => {
      if (!cancelled) useGameStore.getState().setLoading(progress, label);
    })
      .then((instance) => {
        if (cancelled) {
          instance.dispose();
          return;
        }
        game = instance;
        instance.start();
        if (import.meta.env.DEV) {
          // Outil de développement uniquement (absent du build de production).
          (window as unknown as Record<string, unknown>).__royale = {
            teleport: (x: number, z: number, yaw: number, pitch?: number) => instance.teleport(x, z, yaw, pitch),
            state: () => instance.getPlayerState(),
          };
        }
        setGameReady(true);
      })
      .catch((err: unknown) => {
        console.error('Échec du démarrage du moteur 3D', err);
        useGameStore
          .getState()
          .setError(
            'Le moteur 3D n’a pas pu démarrer. Vérifiez que WebGL est activé dans votre navigateur, puis rechargez la page.',
          );
      });

    return () => {
      cancelled = true;
      game?.dispose();
    };
  }, []);

  return (
    <div className={`app app--${screen}`}>
      <canvas ref={canvasRef} className="viewport" aria-label="Vue 3D du casino" />

      {error && (
        <div className="fatal-error" role="alert">
          <div className="fatal-error__card">
            <h2>Impossible de lancer le casino</h2>
            <p>{error}</p>
            <button type="button" className="btn btn--gold" onClick={() => window.location.reload()}>
              Recharger la page
            </button>
          </div>
        </div>
      )}

      {!error && screen === 'menu' && (
        <>
          <MainMenu ready={gameReady} />
          {panel === 'credits' && <CreditsModal />}
        </>
      )}

      {!error && screen === 'playing' && (
        <>
          <Hud />
          {isTouch && panel === null && <TouchControls />}
          {panel === 'pause' && <PauseMenu />}
          {panel === 'slot' && <SlotInfoPanel />}
        </>
      )}
    </div>
  );
}
