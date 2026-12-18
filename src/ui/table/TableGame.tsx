import { useEffect } from 'react';
import { audio } from '../../audio';
import { formatChips, useWallet } from '../../economy/walletStore';
import { BLACKJACK_RULES } from '../../games/blackjack';
import { BACCARAT_RULES } from '../../games/baccarat';
import { ROULETTE_RULES } from '../../games/roulette';
import { useTableStore } from '../../games/tableStore';
import BaccaratGame from './BaccaratGame';
import BlackjackGame from './BlackjackGame';
import RouletteGame from './RouletteGame';
import TableHistory from './TableHistory';

/** Règles complètes affichées dans la modale « Règles ». */
function rulesText(kind: 'roulette' | 'blackjack' | 'baccarat'): string {
  if (kind === 'roulette') return ROULETTE_RULES;
  if (kind === 'blackjack') return BLACKJACK_RULES;
  return BACCARAT_RULES;
}

/**
 * Écran d'un jeu de table (Phase 4a) : la caméra 3D est braquée sur la table,
 * cette interface affiche le tapis / les mains, les commandes, le résultat et les modales.
 */
export default function TableGame() {
  const kind = useTableStore((s) => s.kind);
  const tableName = useTableStore((s) => s.tableName);
  const roomName = useTableStore((s) => s.roomName);
  const overlay = useTableStore((s) => s.overlay);
  const banner = useTableStore((s) => s.banner);
  const roundToken = useTableStore((s) => s.roundToken);

  const balance = useWallet((s) => s.balance);
  const muted = useWallet((s) => s.muted);

  // Roulette : filet de sécurité si le rendu 3D ne rappelle pas la fin du tour.
  const rouletteSpinToken = useTableStore((s) => s.rouletteSpinToken);
  useEffect(() => {
    if (kind !== 'roulette' || rouletteSpinToken === 0) return;
    const id = window.setTimeout(() => {
      useTableStore.getState().finishRoulette();
    }, 5600);
    return () => window.clearTimeout(id);
  }, [kind, rouletteSpinToken]);

  // Blackjack : le croupier joue dès que le joueur a terminé ses mains.
  const bjRound = useTableStore((s) => s.bjRound);
  useEffect(() => {
    if (kind !== 'blackjack' || !bjRound || bjRound.phase !== 'dealer') return;
    const id = window.setTimeout(() => {
      useTableStore.getState().bjStepDealer();
    }, 850);
    return () => window.clearTimeout(id);
  }, [kind, bjRound]);

  // Baccarat : distribution animée (2 puis 3 cartes) avant le règlement.
  const baDealToken = useTableStore((s) => s.baDealToken);
  useEffect(() => {
    if (kind !== 'baccarat' || baDealToken === 0) return;
    const id = window.setTimeout(() => {
      useTableStore.getState().finishBaccarat();
    }, 2300);
    return () => window.clearTimeout(id);
  }, [kind, baDealToken]);

  if (!kind) return null;

  const toggleMute = () => {
    audio.unlock();
    useWallet.getState().setMuted(!muted);
    if (muted) audio.click();
  };

  const quit = () => {
    audio.unlock();
    const ok = useTableStore.getState().leaveTable();
    if (!ok) {
      useTableStore.setState({ notice: 'La partie est en cours : attendez la fin du tour pour quitter.' });
      audio.error();
    }
  };

  const openOverlay = (o: 'rules' | 'history') => {
    audio.unlock();
    audio.click();
    useTableStore.getState().openOverlay(o);
  };

  return (
    <div className={`table table--${kind}`}>
      <header className="slot__top table__top">
        <div className="slot__title">
          <p className="slot__eyebrow">{roomName}</p>
          <h1 className="slot__name">{tableName}</h1>
        </div>

        <div className="slot__actions">
          <div className="wallet-pill wallet-pill--slot" title="Solde virtuel">
            <span className="wallet-pill__chip" aria-hidden="true" />
            <span className="wallet-pill__value">{formatChips(balance)}</span>
            <span className="wallet-pill__unit">Royal Chips</span>
          </div>
          <button type="button" className="slot-icon-btn" onClick={toggleMute} aria-pressed={muted} title={muted ? 'Activer le son' : 'Couper le son'}>
            {muted ? 'Muet' : 'Son'}
          </button>
          <button type="button" className="slot-icon-btn" onClick={() => openOverlay('rules')}>
            Règles
          </button>
          <button type="button" className="slot-icon-btn" onClick={() => openOverlay('history')}>
            Historique
          </button>
          <button type="button" className="slot-icon-btn slot-icon-btn--quit" onClick={quit}>
            Quitter
          </button>
        </div>
      </header>

      {banner && (
        <div
          key={`banner-${roundToken}`}
          className={`table__banner ${banner.won ? 'is-win' : banner.net === 0 ? 'is-push' : 'is-lose'}`}
          role="status"
          aria-live="polite"
        >
          <strong className="table__banner-title">{banner.title}</strong>
          <span className="table__banner-net">
            {banner.net >= 0 ? '+' : '−'}
            {formatChips(Math.abs(banner.net))} RC
          </span>
          <span className="table__banner-detail">{banner.detail}</span>
        </div>
      )}

      {kind === 'roulette' && <RouletteGame />}
      {kind === 'blackjack' && <BlackjackGame />}
      {kind === 'baccarat' && <BaccaratGame />}

      {overlay === 'rules' && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="table-rules-title">
          <div className="modal__card modal__card--wide slot-modal">
            <p className="modal__eyebrow">{tableName}</p>
            <h2 id="table-rules-title" className="modal__title">
              Règles du jeu
            </h2>
            <div className="modal__rule" aria-hidden="true" />
            <p className="table-rules__text">{rulesText(kind)}</p>
            <div className="modal__actions">
              <button
                type="button"
                className="btn btn--gold"
                onClick={() => {
                  audio.click();
                  useTableStore.getState().closeOverlay();
                }}
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {overlay === 'history' && (
        <TableHistory
          onClose={() => {
            audio.click();
            useTableStore.getState().closeOverlay();
          }}
        />
      )}
    </div>
  );
}
