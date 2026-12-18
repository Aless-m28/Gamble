import { GAME_INFO } from '../config/settings';
import { formatChips, useWallet } from '../economy/walletStore';
import { getCurrentGame } from '../game/engineBridge';
import { useGameStore } from '../game/store';
import { isCoarsePointer } from '../game/input/InputManager';

interface MainMenuProps {
  ready: boolean;
}

export default function MainMenu({ ready }: MainMenuProps) {
  const progress = useGameStore((s) => s.loadingProgress);
  const label = useGameStore((s) => s.loadingLabel);
  const balance = useWallet((s) => s.balance);

  const play = () => {
    if (!ready) return;
    useGameStore.getState().enterGame();
    if (!isCoarsePointer()) getCurrentGame()?.requestPointerLock();
  };

  return (
    <div className="menu">
      <div className="menu__vignette" />
      <header className="menu__top">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">
            ♛
          </span>
          <span className="brand__name">{GAME_INFO.title}</span>
        </div>
        <div className="wallet-pill" title="Solde virtuel">
          <span className="wallet-pill__chip" aria-hidden="true" />
          <span className="wallet-pill__value">{formatChips(balance)}</span>
          <span className="wallet-pill__unit">{GAME_INFO.currency}</span>
        </div>
      </header>

      <main className="menu__center">
        <p className="menu__eyebrow">Las Vegas · 10 salles à explorer</p>
        <h1 className="menu__title">
          <span>Royale</span>
          <span className="menu__title-gold">Casino</span>
        </h1>
        <div className="menu__rule" aria-hidden="true">
          <span />
          <i>♦</i>
          <span />
        </div>
        <p className="menu__tagline">{GAME_INFO.tagline}</p>

        <div className="menu__actions">
          <button type="button" className="btn btn--gold btn--large" onClick={play} disabled={!ready}>
            {ready ? 'Jouer' : 'Chargement…'}
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => useGameStore.getState().openPanel('map')}
            disabled={!ready}
          >
            Plan du casino
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => useGameStore.getState().openPanel('credits')}
          >
            Crédits
          </button>
        </div>

        {!ready && (
          <div className="menu__loading" role="status" aria-live="polite">
            <div className="menu__loading-bar">
              <span style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <p>
              {label} · {Math.round(progress * 100)} %
            </p>
          </div>
        )}
      </main>

      <footer className="menu__footer">
        <p>
          <strong>Monnaie virtuelle uniquement.</strong> Les Royal Chips sont offerts et n’ont aucune valeur réelle.
        </p>
        <p className="menu__footer-keys">PC : ZQSD / WASD · Souris · E · Échap — Mobile : joystick tactile</p>
      </footer>
    </div>
  );
}
