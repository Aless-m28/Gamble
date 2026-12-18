import { GAME_INFO } from '../config/settings';
import { zoneName } from '../data/rooms';
import { formatChips, useWallet } from '../economy/walletStore';
import { useGameStore } from '../game/store';

export default function Hud() {
  const prompt = useGameStore((s) => s.prompt);
  const isTouch = useGameStore((s) => s.isTouch);
  const room = useGameStore((s) => s.room);
  const balance = useWallet((s) => s.balance);

  return (
    <div className="hud">
      <div className="hud__top">
        <div className="hud__topleft">
          <div className="brand brand--small">
            <span className="brand__mark" aria-hidden="true">
              ♛
            </span>
            <span className="brand__name">{GAME_INFO.title}</span>
          </div>
          {room && (
            <div className="hud__room" role="status" aria-live="polite">
              <span className="hud__room-pin" aria-hidden="true" />
              {zoneName(room)}
            </div>
          )}
        </div>
        <div className="hud__topright">
          <div className="wallet-pill wallet-pill--hud" title="Solde virtuel">
            <span className="wallet-pill__chip" aria-hidden="true" />
            <span className="wallet-pill__value">{formatChips(balance)}</span>
            <span className="wallet-pill__unit">{GAME_INFO.currency}</span>
          </div>
          <div className="hud__compass" title="Boussole : la flèche indique le nord du casino" aria-label="Boussole">
            <span className="hud__compass-needle" aria-hidden="true">
              <i className="hud__compass-north">N</i>
            </span>
          </div>
        </div>
      </div>

      {!isTouch && <div className="hud__crosshair" aria-hidden="true" />}

      {prompt && (
        <div className="hud__prompt" role="status">
          {isTouch ? (
            <span className="hud__prompt-label">{prompt.label}</span>
          ) : (
            <>
              <kbd>E</kbd>
              <span>{prompt.label}</span>
            </>
          )}
        </div>
      )}

      <div className="hud__bottom">
        {isTouch ? (
          <p className="hud__hint">Joystick pour marcher · glissez à droite pour regarder</p>
        ) : (
          <p className="hud__hint">
            <kbd>Z</kbd>
            <kbd>Q</kbd>
            <kbd>S</kbd>
            <kbd>D</kbd> se déplacer · souris regarder · <kbd>E</kbd> interagir · <kbd>Échap</kbd> menu
          </p>
        )}
        <button
          type="button"
          className="hud__pause"
          aria-label="Ouvrir le menu pause"
          onClick={() => useGameStore.getState().setPaused(true)}
        >
          {isTouch ? 'Pause' : 'Échap'}
        </button>
      </div>
    </div>
  );
}
