import { useGameStore, DRINK_PRICE } from '../../game/store';
import { useWallet } from '../../economy/walletStore';
import { getCurrentGame } from '../../game/engineBridge';

/**
 * Phase 38 — panneau du siège : assis au bar (commander un verre en Royal Chips,
 * discuter avec le barman, se lever) ou installé dans le bassin du Lagon
 * (se détendre, sortir). Les contrôles de marche sont suspendus pendant le siège.
 */
export default function SeatOverlay() {
  const seat = useGameStore((s) => s.seat);
  const barDrinks = useGameStore((s) => s.barDrinks);
  const poolRelax = useGameStore((s) => s.poolRelax);
  const seatMessage = useGameStore((s) => s.seatMessage);
  const balance = useWallet((s) => s.balance);
  if (!seat) return null;

  const leave = () => {
    const game = getCurrentGame();
    if (game) game.leaveSeat(true);
    else useGameStore.getState().leaveSeat();
  };
  const isBar = seat === 'bar';
  const canAfford = balance >= DRINK_PRICE;

  return (
    <section className={`seat-overlay seat-overlay--${seat}`} role="region" aria-label={isBar ? 'Assis au bar' : 'Dans le bassin du Lagon'}>
      <header className="seat-overlay__head">
        <span className="seat-overlay__title">{isBar ? '🍸 Bar Le Royale · tabouret central' : '🏊 Le Lagon · bassin'}</span>
        <span className="seat-overlay__meta">
          {isBar ? `Ambiance +${barDrinks} · solde ${balance.toLocaleString('fr-FR')} RC` : poolRelax ? 'Détente · respiration lente' : 'Installé dans l’eau'}
        </span>
      </header>
      {seatMessage && (
        <p className="seat-overlay__msg" role="status">
          {seatMessage}
        </p>
      )}
      <div className="seat-overlay__actions">
        {isBar ? (
          <>
            <button
              type="button"
              className="seat-btn seat-btn--primary"
              onClick={() => useGameStore.getState().orderDrink()}
              disabled={!canAfford}
              title={canAfford ? undefined : `Il manque ${DRINK_PRICE - balance} RC`}
            >
              Commander un verre · {DRINK_PRICE} RC
            </button>
            <button type="button" className="seat-btn" onClick={() => useGameStore.getState().talkToBarman()}>
              Discuter avec le barman
            </button>
            <button type="button" className="seat-btn seat-btn--ghost" onClick={leave}>
              Se lever · Échap
            </button>
          </>
        ) : (
          <>
            <button type="button" className="seat-btn seat-btn--primary" onClick={() => useGameStore.getState().togglePoolRelax()}>
              {poolRelax ? 'Rouvrir les yeux' : 'Se détendre · respiration lente'}
            </button>
            <button type="button" className="seat-btn seat-btn--ghost" onClick={leave}>
              Sortir du bassin · Échap
            </button>
          </>
        )}
      </div>
    </section>
  );
}
