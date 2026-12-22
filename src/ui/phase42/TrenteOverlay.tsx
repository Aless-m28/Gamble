import { useEffect } from 'react';
import { audio } from '../../audio';
import { useBankBalance } from '../../economy/bank';
import { formatChips } from '../../economy/walletStore';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import {
  TRENTE_CHIPS,
  TRENTE_EGALITE_PAYOUT,
  TRENTE_MAX_STAKE,
  TRENTE_MIN_STAKE,
  TRENTE_RULES_EN,
  TRENTE_RULES_FR,
  TRENTE_SUIT_SYMBOL,
  trenteCardLabel,
  trenteRankLabel,
  type TrenteBet,
  type TrenteCard,
  type TrenteOutcome,
} from '../../games/phase42/trente';
import { useTrenteStore } from '../../games/phase42/trenteStore';
import '../../styles/phase42-trente.css';

function betLabel(lang: 'fr' | 'en', bet: TrenteBet): string {
  if (bet === 'noir') return L(lang, 'NOIR ♠♣', 'BLACK ♠♣');
  if (bet === 'rouge') return L(lang, 'ROUGE ♥♦', 'RED ♥♦');
  return L(lang, 'ÉGALITÉ', 'TIE');
}

function outcomeLabel(lang: 'fr' | 'en', outcome: TrenteOutcome): string {
  if (outcome === 'noir') return L(lang, 'NOIR gagne', 'BLACK wins');
  if (outcome === 'rouge') return L(lang, 'ROUGE gagne', 'RED wins');
  return L(lang, 'ÉGALITÉ', 'TIE');
}

function CardChip({ card }: { card: TrenteCard }) {
  const red = card.suit === 'hearts' || card.suit === 'diamonds';
  return (
    <span
      className={`p42-trente-card${red ? ' is-red' : ' is-black'}`}
      aria-label={trenteCardLabel(card)}
      title={trenteCardLabel(card)}
    >
      <span className="p42-trente-card__rank">{trenteRankLabel(card.rank)}</span>
      <span className="p42-trente-card__suit" aria-hidden="true">{TRENTE_SUIT_SYMBOL[card.suit]}</span>
    </span>
  );
}

/**
 * Phase 42 — Trente & Quarante Royal (overlay chargé au clic).
 * Une donne = un débit, une résolution et un crédit synchrones : aucune mise
 * en suspens, donc aucune reprise nécessaire pour ce jeu.
 */
export default function TrenteOverlay({ onClose }: { onClose: () => void }) {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const bet = useTrenteStore((s) => s.bet);
  const stake = useTrenteStore((s) => s.stake);
  const lastRound = useTrenteStore((s) => s.lastRound);
  const lastPayout = useTrenteStore((s) => s.lastPayout);
  const history = useTrenteStore((s) => s.history);
  const roundsPlayed = useTrenteStore((s) => s.roundsPlayed);
  const totalStaked = useTrenteStore((s) => s.totalStaked);
  const totalWon = useTrenteStore((s) => s.totalWon);
  const wins = useTrenteStore((s) => s.wins);
  const ties = useTrenteStore((s) => s.ties);
  const notice = useTrenteStore((s) => s.notice);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const pickBet = (next: TrenteBet) => {
    audio.unlock();
    audio.click();
    useTrenteStore.getState().setBet(next);
  };

  const pickStake = (next: number) => {
    audio.unlock();
    audio.click();
    useTrenteStore.getState().setStake(next);
  };

  const deal = () => {
    audio.unlock();
    const entry = useTrenteStore.getState().deal();
    if (!entry) {
      audio.error();
      return;
    }
    if (entry.net > 0) audio.winSmall();
    else if (entry.net === 0) audio.chip();
    else audio.lose();
  };

  const close = () => {
    audio.unlock();
    audio.click();
    onClose();
  };

  const observed = totalStaked > 0 ? ((totalWon / totalStaked) * 100).toFixed(1) : null;
  const netSession = totalWon - totalStaked;

  let resultText = '';
  if (lastPayout && lastRound) {
    if (lastPayout.won) {
      const kind = lastPayout.bet === 'egalite' ? ` (${TRENTE_EGALITE_PAYOUT}:1)` : '';
      resultText = L(
        lang,
        `Gagné${kind} : +${formatChips(lastPayout.net)} RC nets`,
        `Won${kind}: +${formatChips(lastPayout.net)} net RC`,
      );
    } else if (lastPayout.payout > 0) {
      resultText = L(
        lang,
        `Égalité : mise remboursée à 80 % (${formatChips(lastPayout.payout)} RC rendus, ${formatChips(Math.abs(lastPayout.net))} RC pour la banque)`,
        `Tie: 80% of the stake refunded (${formatChips(lastPayout.payout)} RC back, ${formatChips(Math.abs(lastPayout.net))} RC to the house)`,
      );
    } else {
      resultText = L(
        lang,
        `Perdu : −${formatChips(lastPayout.stake)} RC`,
        `Lost: −${formatChips(lastPayout.stake)} RC`,
      );
    }
  }

  return (
    <div className="p42-trente-backdrop" role="presentation">
      <div
        className="p42-trente"
        role="dialog"
        aria-modal="true"
        aria-labelledby="p42-trente-title"
        data-testid="trente-overlay"
      >
        <header className="p42-trente__head">
          <div>
            <p className="p42-trente__eyebrow">
              {L(lang, 'SALLE DES TOURNOIS · TABLE FRANÇAISE · PHASE 42', 'TOURNAMENT ROOM · FRENCH TABLE · PHASE 42')}
            </p>
            <h2 id="p42-trente-title" className="p42-trente__title">
              🃏 {L(lang, 'Trente & Quarante Royal', 'Trente & Quarante Royal')}
            </h2>
          </div>
          <div className="p42-trente__head-right">
            <span className="p42-trente__balance" title={L(lang, 'Solde virtuel', 'Virtual balance')}>
              💰 <strong>{formatChips(balance)}</strong> RC
            </span>
            <button type="button" className="p42-trente-btn p42-trente-btn--ghost" onClick={close} data-testid="trente-close">
              ✕ {L(lang, 'Fermer', 'Close')}
            </button>
          </div>
        </header>

        <div className="p42-trente__felt" aria-live="polite">
          <div className="p42-trente__rows">
            <section className={`p42-trente-row p42-trente-row--noir${lastRound?.outcome === 'noir' ? ' is-winner' : ''}`} data-testid="trente-row-noir">
              <header>
                <span className="p42-trente-row__name">♠♣ {L(lang, 'NOIR', 'BLACK')}</span>
                <span className="p42-trente-row__total" data-testid="trente-total-noir">
                  {lastRound ? lastRound.noirTotal : '—'}
                </span>
              </header>
              <div className="p42-trente-row__cards">
                {lastRound ? (
                  lastRound.noir.map((card, i) => <CardChip key={`${card.id}-${i}`} card={card} />)
                ) : (
                  <span className="p42-trente-row__empty">{L(lang, 'En attente de la donne…', 'Waiting for the deal…')}</span>
                )}
              </div>
            </section>
            <section className={`p42-trente-row p42-trente-row--rouge${lastRound?.outcome === 'rouge' ? ' is-winner' : ''}`} data-testid="trente-row-rouge">
              <header>
                <span className="p42-trente-row__name">♥♦ {L(lang, 'ROUGE', 'RED')}</span>
                <span className="p42-trente-row__total" data-testid="trente-total-rouge">
                  {lastRound ? lastRound.rougeTotal : '—'}
                </span>
              </header>
              <div className="p42-trente-row__cards">
                {lastRound ? (
                  lastRound.rouge.map((card, i) => <CardChip key={`${card.id}-${i}`} card={card} />)
                ) : (
                  <span className="p42-trente-row__empty">{L(lang, 'En attente de la donne…', 'Waiting for the deal…')}</span>
                )}
              </div>
            </section>
          </div>
          {lastRound && (
            <p
              className={`p42-trente__result${lastPayout && lastPayout.net > 0 ? ' is-win' : lastPayout && lastPayout.net === 0 ? ' is-push' : ' is-lose'}`}
              data-testid="trente-result"
              role="status"
            >
              <strong>{outcomeLabel(lang, lastRound.outcome)}</strong>
              {' · '}
              {lastRound.noirTotal} – {lastRound.rougeTotal}
              {' · '}
              {resultText}
            </p>
          )}
        </div>

        <section className="p42-trente__controls" aria-label={L(lang, 'Paris', 'Bets')}>
          <div className="p42-trente__group">
            <span className="p42-trente__label">{L(lang, 'Votre pari', 'Your bet')}</span>
            <div className="p42-trente__bets" role="group" aria-label={L(lang, 'Choisir un pari', 'Choose a bet')}>
              {(['noir', 'rouge', 'egalite'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  className={`p42-trente-btn p42-trente-btn--bet p42-trente-btn--${b}${bet === b ? ' is-active' : ''}`}
                  aria-pressed={bet === b}
                  data-testid={`trente-bet-${b}`}
                  onClick={() => pickBet(b)}
                >
                  {betLabel(lang, b)}
                </button>
              ))}
            </div>
          </div>

          <div className="p42-trente__group">
            <span className="p42-trente__label">
              {L(lang, `Mise : ${formatChips(stake)} RC`, `Stake: ${formatChips(stake)} RC`)}
              <span className="p42-trente__limits"> ({TRENTE_MIN_STAKE}–{TRENTE_MAX_STAKE} RC)</span>
            </span>
            <div className="p42-trente__stakes" role="group" aria-label={L(lang, 'Choisir une mise', 'Choose a stake')}>
              {TRENTE_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className={`p42-trente-btn p42-trente-btn--chip${stake === chip ? ' is-active' : ''}`}
                  aria-pressed={stake === chip}
                  data-testid={`trente-stake-${chip}`}
                  onClick={() => pickStake(chip)}
                >
                  {chip} RC
                </button>
              ))}
              <label className="p42-trente__range">
                <span className="p42-trente__sr">{L(lang, 'Mise personnalisée', 'Custom stake')}</span>
                <input
                  type="range"
                  min={TRENTE_MIN_STAKE}
                  max={TRENTE_MAX_STAKE}
                  step={5}
                  value={stake}
                  data-testid="trente-stake-range"
                  onChange={(e) => useTrenteStore.getState().setStake(Number(e.target.value))}
                />
              </label>
            </div>
          </div>

          <div className="p42-trente__deal-row">
            <button
              type="button"
              className="p42-trente-btn p42-trente-btn--gold p42-trente-btn--deal"
              onClick={deal}
              data-testid="trente-deal"
            >
              🎴 {L(lang, `Distribuer (${formatChips(stake)} RC)`, `Deal (${formatChips(stake)} RC)`)}
            </button>
            <span className="p42-trente__hint">
              {L(lang, 'Noir/Rouge 1:1 · Égalité rembourse 80 % · Égalité 8:1', 'Black/Red 1:1 · Tie refunds 80% · Tie bet 8:1')}
            </span>
          </div>
          {notice === 'insufficient' && (
            <p className="p42-trente__notice" role="alert" data-testid="trente-notice">
              {L(lang, 'Solde insuffisant pour cette mise. Baissez la mise ou rechargez votre portefeuille.', 'Not enough balance for this stake. Lower the stake or top up your wallet.')}
            </p>
          )}
        </section>

        <section className="p42-trente__bottom">
          <div className="p42-trente__history">
            <h3>{L(lang, 'Dernières donnes', 'Recent deals')}</h3>
            {history.length === 0 ? (
              <p className="p42-trente__muted">{L(lang, 'Aucune donne pour le moment.', 'No deals yet.')}</p>
            ) : (
              <ul>
                {history.slice(0, 6).map((h) => (
                  <li key={h.id} className={h.net > 0 ? 'is-win' : h.net === 0 ? 'is-push' : 'is-lose'}>
                    <span>{h.noirTotal}–{h.rougeTotal}</span>
                    <span>{outcomeLabel(lang, h.outcome)}</span>
                    <span>{betLabel(lang, h.bet)} · {h.stake} RC</span>
                    <strong>{h.net > 0 ? `+${h.net}` : h.net < 0 ? `−${Math.abs(h.net)}` : '0'} RC</strong>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="p42-trente__stats">
            <h3>{L(lang, 'Session', 'Session')}</h3>
            <p>
              {L(lang, `${roundsPlayed} donne${roundsPlayed > 1 ? 's' : ''}`, `${roundsPlayed} deal${roundsPlayed === 1 ? '' : 's'}`)}
              {' · '}
              {L(lang, `${wins} gagnée${wins > 1 ? 's' : ''}`, `${wins} won`)}
              {' · '}
              {L(lang, `${ties} égalité${ties > 1 ? 's' : ''}`, `${ties} tie${ties === 1 ? '' : 's'}`)}
            </p>
            <p>
              {L(lang, 'Net de session', 'Session net')} :{' '}
              <strong className={netSession > 0 ? 'is-win' : netSession < 0 ? 'is-lose' : ''}>
                {netSession > 0 ? '+' : netSession < 0 ? '−' : ''}{formatChips(Math.abs(netSession))} RC
              </strong>
              {observed && <> · {L(lang, 'RTP observé', 'Observed RTP')} {observed} %</>}
            </p>
            <details className="p42-trente__rules">
              <summary>{L(lang, 'Règles complètes', 'Full rules')}</summary>
              <p>{lang === 'en' ? TRENTE_RULES_EN : TRENTE_RULES_FR}</p>
            </details>
          </div>
        </section>
      </div>
    </div>
  );
}
