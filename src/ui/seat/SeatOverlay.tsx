import { useEffect, useState } from 'react';
import { useGameStore } from '../../game/store';
import { BAR_DRINKS, barDrinkPriceView, formatBuffRemaining, type BarDrinkId } from '../../game/barDrinks';
import { SUNBED_SPOTS } from '../../game/seatSpots';
import { casinoEventAt, isHappyHour } from '../../events/casinoEvents';
import { useWallet } from '../../economy/walletStore';
import { getCurrentGame } from '../../game/engineBridge';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

/**
 * Panneau du siège : assis au bar (carte des boissons, discuter, se lever),
 * allongé sur un transat du Lagon (changer de transat, se relever) ou installé
 * dans le bassin (se détendre, sortir). Les contrôles de marche sont suspendus.
 *
 * Étape 2 — pendant le Happy Hour, les cinq boissons affichent leur prix barré
 * et le prix réduit, et le bonus d'XP de carrière est doublé. Hors événement,
 * la carte reste identique.
 */
export default function SeatOverlay() {
  const seat = useGameStore((s) => s.seat);
  const seatSpot = useGameStore((s) => s.seatSpot);
  const barDrinks = useGameStore((s) => s.barDrinks);
  const drinkXpBuff = useGameStore((s) => s.drinkXpBuff);
  const poolRelax = useGameStore((s) => s.poolRelax);
  const seatMessage = useGameStore((s) => s.seatMessage);
  const balance = useWallet((s) => s.balance);
  const lang = usePolish((s) => s.lang);
  // Horloge locale (1 s) pour le bonus de boisson et le Happy Hour (prix barrés,
  // compte à rebours). Seul ce panneau se rafraîchit : le rendu 3D ne bouge pas.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!drinkXpBuff && seat !== 'bar') return undefined;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [drinkXpBuff, seat]);
  if (!seat) return null;

  const leave = () => {
    const game = getCurrentGame();
    if (game) game.leaveSeat(true);
    else useGameStore.getState().leaveSeat();
  };
  const isBar = seat === 'bar';
  const isSunbed = seat === 'sunbed';
  const buffLeft = drinkXpBuff ? Math.max(0, drinkXpBuff.until - now) : 0;
  const buffActive = !!drinkXpBuff && buffLeft > 0;
  // Étape 2 — Happy Hour : prix à moitié et bonus d'XP de carrière doublé.
  const happyHour = isHappyHour(now);
  const happyEndsAt = happyHour ? casinoEventAt(now).active?.endsAt ?? now : now;
  const happyLeft = Math.max(0, happyEndsAt - now);

  const title = isBar
    ? `🍸 Bar Le Royale · tabouret ${seatSpot + 1}/${3}`
    : isSunbed
      ? `🛋️ Le Lagon · transat ${seatSpot + 1}/${SUNBED_SPOTS.length}`
      : '🏊 Le Lagon · bassin';
  const meta = isBar
    ? `${happyHour ? `Happy Hour · ${formatBuffRemaining(happyLeft)} · ` : ''}${buffActive && drinkXpBuff ? `XP de carrière +${drinkXpBuff.percent} % · ${formatBuffRemaining(buffLeft)} · ` : ''}Ambiance +${barDrinks} · solde ${balance.toLocaleString('fr-FR')} RC`
    : isSunbed
      ? 'Allongé au bord du bassin'
      : poolRelax
        ? 'Détente · respiration lente'
        : 'Installé dans l’eau';
  const aria = isBar ? 'Assis au bar' : isSunbed ? 'Allongé sur un transat du Lagon' : 'Dans le bassin du Lagon';
  const drinksAria = 'Carte des boissons';

  return (
    <section className={`seat-overlay seat-overlay--${seat}`} role="region" aria-label={aria}>
      <header className="seat-overlay__head">
        <span className="seat-overlay__title">{title}</span>
        <span className="seat-overlay__meta">{meta}</span>
      </header>
      {isBar && happyHour && (
        <p className="seat-overlay__happy" data-testid="seat-happy-hour" role="status">
          {L(lang, `🍸 Happy Hour : boissons à moitié prix et bonus d’XP de carrière doublé · ${formatBuffRemaining(happyLeft)} restantes`, `🍸 Happy Hour: half-price drinks and double career XP bonus · ${formatBuffRemaining(happyLeft)} left`)}
        </p>
      )}
      {seatMessage && (
        <p className="seat-overlay__msg" role="status">
          {seatMessage}
        </p>
      )}
      {isBar && (
        <div className="seat-drinks" role="group" aria-label={drinksAria}>
          {BAR_DRINKS.map((drink) => {
            const view = barDrinkPriceView(drink, now);
            const price = view.price;
            const canAfford = balance >= price;
            const active = drinkXpBuff?.drinkName === drink.name && buffActive;
            const effectLabel = view.effectLabel;
            return (
              <button
                key={drink.id}
                type="button"
                className={`seat-drink${active ? ' seat-drink--active' : ''}${view.discounted ? ' seat-drink--happy' : ''}`}
                data-testid={`seat-drink-${drink.id}`}
                onClick={() => useGameStore.getState().orderDrink(drink.id as BarDrinkId)}
                disabled={!canAfford}
                title={canAfford ? undefined : `Il manque ${price - balance} RC`}
                aria-label={`${drink.name} · ${price} RC · ${effectLabel}`}
              >
                <span className="seat-drink__name">{drink.name}</span>
                <span className="seat-drink__effect">{effectLabel}</span>
                {view.discounted ? (
                  <span className="seat-drink__price seat-drink__price--happy">
                    <s className="seat-drink__price-old" data-testid={`seat-drink-old-${drink.id}`}>
                      {view.originalPrice} RC
                    </s>
                    <span className="seat-drink__price-new" data-testid={`seat-drink-new-${drink.id}`}>
                      {price} RC
                    </span>
                  </span>
                ) : (
                  <span className="seat-drink__price">{drink.price} RC</span>
                )}
              </button>
            );
          })}
        </div>
      )}
      <div className="seat-overlay__actions">
        {isBar ? (
          <>
            <button
              type="button"
              className="seat-btn"
              onClick={() => useGameStore.getState().talkToBarman()}
            >
              Discuter avec le barman
            </button>
            <button type="button" className="seat-btn seat-btn--ghost" onClick={leave}>
              Se lever · Échap
            </button>
          </>
        ) : isSunbed ? (
          <>
            <button
              type="button"
              className="seat-btn seat-btn--primary"
              onClick={() => useGameStore.getState().nextSunbed()}
            >
              Changer de transat
            </button>
            <button type="button" className="seat-btn seat-btn--ghost" onClick={leave}>
              Se relever · Échap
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
