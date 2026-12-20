import { useEffect } from 'react';
import { audio } from '../../audio';
import { bankBalance, useBankBalance } from '../../economy/bank';
import { formatChips, useWallet } from '../../economy/walletStore';
import { getCurrentGame } from '../../game/engineBridge';
import { useGameStore } from '../../game/store';
import {
  FORTUNE_BETS,
  FORTUNE_RULES,
  FORTUNE_SECTORS,
  FORTUNE_SPIN_MS,
  fortuneRtpLine,
} from '../../games/fortunewheel/fortuneWheel';
import { useFortuneWheelStore } from '../../games/fortunewheel/fortuneWheelStore';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import HelpButton from '../help/HelpButton';

/** Phrase du meneur qui annonce le résultat (mise à jour à chaque tour). */
export function hostAnnouncement(lang: 'fr' | 'en', outcome: { index: number; multiplier: number; returned: number; net: number }): string {
  const sector = outcome.index + 1;
  if (outcome.multiplier >= 5) {
    return L(
      lang,
      `Léo, le meneur : « Secteur ${sector}, multiplicateur ×${outcome.multiplier} ! Superbe gain de ${formatChips(outcome.returned)} RC ! »`,
      `Léo, the host: “Sector ${sector}, ×${outcome.multiplier} multiplier! Superb ${formatChips(outcome.returned)} RC win!”`,
    );
  }
  if (outcome.net > 0) {
    return L(
      lang,
      `Léo, le meneur : « Secteur ${sector}, ×${outcome.multiplier}. Vous repartez avec ${formatChips(outcome.returned)} RC. »`,
      `Léo, the host: “Sector ${sector}, ×${outcome.multiplier}. You walk away with ${formatChips(outcome.returned)} RC.”`,
    );
  }
  if (outcome.net === 0) {
    return L(
      lang,
      `Léo, le meneur : « Secteur ${sector}, ×1. Mise remboursée, on reste dans la course. »`,
      `Léo, the host: “Sector ${sector}, ×1. Stake returned, you stay in the game.”`,
    );
  }
  return L(
    lang,
    `Léo, le meneur : « Secteur ${sector}, secteur perdant. La roue se souviendra de vous ! »`,
    `Léo, the host: “Sector ${sector}, losing sector. The wheel will remember you!”`,
  );
}

/** Roue de la Fortune du hall : mise réglable, démo, historique et annonce du meneur. */
export default function FortuneWheelOverlay({ onClose }: { onClose?: () => void }) {
  const lang = usePolish((s) => s.lang);
  const bet = useFortuneWheelStore((s) => s.bet);
  const demo = useFortuneWheelStore((s) => s.demo);
  const demoBalance = useFortuneWheelStore((s) => s.demoBalance);
  const spinning = useFortuneWheelStore((s) => s.spinning);
  const last = useFortuneWheelStore((s) => s.last);
  const notice = useFortuneWheelStore((s) => s.notice);
  const history = useFortuneWheelStore((s) => s.history);
  const spinToken = useFortuneWheelStore((s) => s.spinToken);
  const bank = useBankBalance();
  const muted = useWallet((s) => s.muted);

  // Filet de sécurité : règle le tour dès la fin de l'animation 3D.
  useEffect(() => {
    if (!spinning) return;
    const id = window.setTimeout(() => useFortuneWheelStore.getState().finishSpin(), FORTUNE_SPIN_MS + 180);
    return () => window.clearTimeout(id);
  }, [spinning, spinToken]);

  const close = () => {
    audio.unlock();
    useFortuneWheelStore.getState().setOpen(false);
    if (onClose) {
      onClose();
      return;
    }
    const game = getCurrentGame();
    if (game) game.closeFortuneWheel();
    else useGameStore.getState().closeFortuneWheel();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        useFortuneWheelStore.getState().setOpen(false);
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const spin = () => {
    audio.unlock();
    useFortuneWheelStore.getState().spin();
  };

  const displayBalance = demo ? demoBalance : bank;
  const lastReturned = last?.returned ?? 0;
  const stats = FORTUNE_SECTORS.reduce<Record<string, number>>((acc, s) => {
    acc[s.label] = (acc[s.label] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="fw" role="dialog" aria-modal="true" aria-label={L(lang, 'Roue de la Fortune', 'Wheel of Fortune')}>
      <section className="fw__panel">
        <header className="fw__head">
          <div>
            <p className="slot__eyebrow">{L(lang, 'Hall Principal · Grande attraction', 'Main Hall · Main attraction')}</p>
            <h1 className="fw__title">🎡 {L(lang, 'La Roue de la Fortune', 'The Wheel of Fortune')}</h1>
          </div>
          <div className="fw__head-actions">
            <HelpButton id="roue" />
            <button
              type="button"
              className={`slot-icon-btn${demo ? ' is-active' : ''}`}
              aria-pressed={demo}
              onClick={() => {
                audio.unlock();
                useFortuneWheelStore.getState().toggleDemo();
              }}
              disabled={spinning}
            >
              {demo ? L(lang, 'Mode démo · actif', 'Demo mode · on') : L(lang, 'Mode démo', 'Demo mode')}
            </button>
            <button
              type="button"
              className="slot-icon-btn"
              onClick={() => {
                audio.unlock();
                useWallet.getState().setMuted(!muted);
              }}
              aria-pressed={muted}
            >
              {muted ? L(lang, 'Muet', 'Muted') : L(lang, 'Son', 'Sound')}
            </button>
            <button type="button" className="slot-icon-btn slot-icon-btn--quit" onClick={close}>
              {L(lang, 'Quitter', 'Leave')}
            </button>
          </div>
        </header>

        <div className="fw__wallet">
          <div className="wallet-pill wallet-pill--slot" title={L(lang, 'Solde virtuel', 'Virtual balance')}>
            <span className="wallet-pill__chip" aria-hidden="true" />
            <span className="wallet-pill__value">{formatChips(displayBalance)}</span>
            <span className="wallet-pill__unit">{demo ? L(lang, 'RC démo', 'demo RC') : 'Royal Chips'}</span>
          </div>
          {demo && (
            <button type="button" className="btn btn--ghost fw__reload" onClick={() => useFortuneWheelStore.getState().reloadDemo()} disabled={spinning}>
              {L(lang, 'Recharger +10 000 RC démo', 'Reload +10,000 demo RC')}
            </button>
          )}
        </div>

        <div className="fw__stage" aria-live="polite">
          {spinning ? (
            <p className="fw__status">{L(lang, 'La roue tourne… le meneur retient son souffle.', 'The wheel is spinning… the host holds his breath.')}</p>
          ) : last ? (
            <>
              <p className="fw__result">
                {L(lang, 'Secteur', 'Sector')} <strong>{last.index + 1}</strong> · <strong>×{last.multiplier}</strong> ·{' '}
                <strong className={last.net > 0 ? 'is-win' : last.net === 0 ? 'is-push' : 'is-lose'}>
                  {last.net >= 0 ? '+' : '−'}
                  {formatChips(Math.abs(last.net))} RC
                </strong>
              </p>
              <p className="fw__host" role="status">{hostAnnouncement(lang, last)}</p>
            </>
          ) : (
            <p className="fw__status">
              {L(lang, 'Choisissez votre mise, puis lancez la grande roue de 54 secteurs.', 'Choose your bet, then spin the great 54-sector wheel.')}
            </p>
          )}
        </div>

        <div className="fw__bet">
          <span className="fw__label">{L(lang, 'Mise', 'Bet')}</span>
          <button
            type="button"
            className="wh__step"
            onClick={() => useFortuneWheelStore.getState().stepBet(-1)}
            disabled={spinning || bet === FORTUNE_BETS[0]}
            aria-label={L(lang, 'Mise précédente', 'Previous bet')}
          >
            −
          </button>
          <div className="fw__bets" role="group" aria-label={L(lang, 'Choisir la mise', 'Choose the bet')}>
            {FORTUNE_BETS.map((value) => (
              <button
                key={value}
                type="button"
                className={`fw__bet-btn${bet === value ? ' is-active' : ''}`}
                aria-pressed={bet === value}
                disabled={spinning}
                onClick={() => {
                  audio.unlock();
                  useFortuneWheelStore.getState().setBet(value);
                }}
              >
                {value} RC
              </button>
            ))}
          </div>
          <button
            type="button"
            className="wh__step"
            onClick={() => useFortuneWheelStore.getState().stepBet(1)}
            disabled={spinning || bet === FORTUNE_BETS[FORTUNE_BETS.length - 1]}
            aria-label={L(lang, 'Mise suivante', 'Next bet')}
          >
            +
          </button>
        </div>

        <button
          type="button"
          className="table-btn table-btn--primary fw__spin"
          onClick={spin}
          disabled={spinning}
        >
          {spinning
            ? L(lang, 'La roue tourne…', 'The wheel is spinning…')
            : L(lang, `Lancer la roue · ${formatChips(bet)} RC`, `Spin the wheel · ${formatChips(bet)} RC`)}
        </button>
        {notice && <p className="table-dock__warn">{msg(lang, notice)}</p>}

        <div className="fw__rtp">
          <strong>{fortuneRtpLine(lang)}</strong>
          <p>{msg(lang, FORTUNE_RULES.fr)}</p>
          <div className="fw__sectors" aria-label={L(lang, 'Répartition des 54 secteurs', 'Distribution of the 54 sectors')}>
            {Object.entries(stats).map(([label, count]) => (
              <span key={label} className="fw__sector-chip">
                {label} × {count}
              </span>
            ))}
          </div>
        </div>

        <div className="fw__history">
          <div className="fw__history-head">
            <strong>{L(lang, 'Historique', 'History')}</strong>
            <span>{L(lang, '20 derniers tours', 'Last 20 spins')}</span>
            {history.length > 0 && (
              <button type="button" className="btn btn--ghost fw__clear" onClick={() => useFortuneWheelStore.getState().clearHistory()} disabled={spinning}>
                {L(lang, 'Effacer', 'Clear')}
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <p className="fw__empty">{L(lang, 'Aucun tour joué pour le moment.', 'No spins played yet.')}</p>
          ) : (
            <ol className="fw__history-list">
              {history.map((h, i) => (
                <li key={h.id} className={h.net > 0 ? 'is-win' : h.net < 0 ? 'is-lose' : 'is-push'}>
                  <span>#{history.length - i}</span>
                  <span>{L(lang, 'Secteur', 'Sector')} {h.sector + 1}</span>
                  <span>×{h.multiplier}</span>
                  <span>{formatChips(h.bet)} RC</span>
                  <strong>
                    {h.net >= 0 ? '+' : '−'}
                    {formatChips(Math.abs(h.net))} RC
                  </strong>
                  {h.demo && <em>{L(lang, 'démo', 'demo')}</em>}
                </li>
              ))}
            </ol>
          )}
        </div>
        {!demo && last && lastReturned > 0 && (
          <p className="fw__note">
            {L(lang, 'Gains crédités sur le solde réel.', 'Winnings credited to your real balance.')} ({bankBalance().toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')} RC)
          </p>
        )}
      </section>
    </div>
  );
}
