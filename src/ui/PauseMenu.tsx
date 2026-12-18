import { QUALITY_ORDER, QUALITY_PRESETS } from '../config/settings';
import { getCurrentGame } from '../game/engineBridge';
import { useGameStore } from '../game/store';

export default function PauseMenu() {
  const quality = useGameStore((s) => s.quality);
  const isTouch = useGameStore((s) => s.isTouch);

  const resume = () => getCurrentGame()?.resume();

  const quitToMenu = () => {
    useGameStore.getState().goToMenu();
    const game = getCurrentGame();
    game?.resetPlayer();
    game?.exitPointerLock();
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <div className="modal__card modal__card--pause">
        <p className="modal__eyebrow">Royale Casino</p>
        <h2 id="pause-title" className="modal__title">
          Pause
        </h2>
        <div className="modal__rule" aria-hidden="true" />

        <section className="pause-section">
          <h3>Qualité graphique</h3>
          <div className="quality-grid" role="radiogroup" aria-label="Qualité graphique">
            {QUALITY_ORDER.map((level) => (
              <button
                key={level}
                type="button"
                role="radio"
                aria-checked={quality === level}
                className={`quality-btn${quality === level ? ' is-active' : ''}`}
                onClick={() => useGameStore.getState().setQuality(level)}
              >
                {QUALITY_PRESETS[level].label}
              </button>
            ))}
          </div>
          <p className="pause-hint">
            La qualité s’applique immédiatement : reflets au sol, ombres et bloom s’adaptent à la puissance de
            l’appareil.
          </p>
        </section>

        <section className="pause-section">
          <h3>Commandes</h3>
          <ul className="pause-keys">
            {isTouch ? (
              <>
                <li>
                  <kbd>Joystick</kbd> se déplacer
                </li>
                <li>
                  <kbd>Glisser à droite</kbd> regarder autour
                </li>
                <li>
                  <kbd>Interagir</kbd> examiner une machine
                </li>
              </>
            ) : (
              <>
                <li>
                  <kbd>ZQSD</kbd> / <kbd>WASD</kbd> se déplacer
                </li>
                <li>
                  <kbd>Souris</kbd> regarder autour
                </li>
                <li>
                  <kbd>E</kbd> interagir
                </li>
                <li>
                  <kbd>Échap</kbd> pause
                </li>
              </>
            )}
          </ul>
        </section>

        <div className="modal__actions modal__actions--stack">
          <button type="button" className="btn btn--gold" onClick={resume}>
            Reprendre
          </button>
          <button type="button" className="btn btn--ghost" onClick={quitToMenu}>
            Retour au menu principal
          </button>
        </div>
      </div>
    </div>
  );
}
