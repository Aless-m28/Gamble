import { audio } from '../../audio';
import { formatChips, useWallet } from '../../economy/walletStore';
import {
  activeHand,
  canDouble,
  canSplit,
  handValue,
  type BlackjackHand,
  type Card,
} from '../../games/blackjack';
import { BLACKJACK_CHIPS, useTableStore } from '../../games/tableStore';

const CHIP_STYLES: Record<number, string> = {
  10: 'chip--blue',
  25: 'chip--blue',
  50: 'chip--gold',
  100: 'chip--black',
  250: 'chip--black',
  500: 'chip--purple',
};

export function PlayingCard({ card, hidden = false, delay = 0 }: { card: Card; hidden?: boolean; delay?: number }) {
  const red = card.suit === '♥' || card.suit === '♦';
  if (hidden) {
    return <span className="pcard pcard--back" aria-label="Carte cachée" />;
  }
  return (
    <span
      className={`pcard${red ? ' is-red' : ''}`}
      style={delay > 0 ? { animationDelay: `${delay}ms` } : undefined}
      aria-label={`${card.rank} de ${card.suit === '♥' ? 'cœur' : card.suit === '♦' ? 'carreau' : card.suit === '♠' ? 'pique' : 'trèfle'}`}
    >
      <span className="pcard__rank">{card.rank}</span>
      <span className="pcard__suit">{card.suit}</span>
    </span>
  );
}

function resultLabel(hand: BlackjackHand): { text: string; cls: string } | null {
  if (!hand.result) return null;
  if (hand.result === 'blackjack') return { text: 'Blackjack 3:2', cls: 'is-win' };
  if (hand.result === 'win') return { text: 'Gagné', cls: 'is-win' };
  if (hand.result === 'push') return { text: 'Égalité', cls: 'is-push' };
  return { text: 'Perdu', cls: 'is-lose' };
}

/** Blackjack complet : sabot 6 jeux, assurance, tirer/rester/doubler/séparer, croupier 16/17. */
export default function BlackjackGame() {
  const bet = useTableStore((s) => s.bjBet);
  const round = useTableStore((s) => s.bjRound);
  const notice = useTableStore((s) => s.notice);
  const chip = useTableStore((s) => s.chip);
  const balance = useWallet((s) => s.balance);

  const phase = round?.phase ?? 'idle';
  const active = round ? activeHand(round) : null;
  const activeIdx = round?.active ?? 0;
  const dealerTotal = round ? handValue(round.dealer) : null;
  const showDealerTotal = round && !round.holeHidden;
  const busy = phase === 'dealer';

  const deal = () => {
    audio.unlock();
    useTableStore.getState().dealBlackjack();
  };

  const replay = () => {
    audio.unlock();
    useTableStore.getState().bjClearRound();
    useTableStore.getState().dealBlackjack();
  };

  const stakeForAction = active?.bet ?? bet;
  const canDoubleNow = round ? canDouble(round) && balance >= stakeForAction : false;
  const canSplitNow = round ? canSplit(round) && balance >= stakeForAction : false;

  return (
    <div className="table-stage bj">
      <div className="bj__felt" aria-live="polite">
        {round ? (
          <>
            <section className="bj__side" aria-label="Main du croupier">
              <header className="bj__side-head">
                <h2 className="bj__side-title">Croupier</h2>
                <span className="bj__total">
                  {showDealerTotal && dealerTotal ? `${dealerTotal.total}${dealerTotal.soft ? ' souple' : ''}` : '?'}
                </span>
              </header>
              <div className="bj__cards">
                {round.dealer.map((card, i) => (
                  <PlayingCard key={`d-${i}`} card={card} hidden={i === 1 && round.holeHidden} delay={i * 90} />
                ))}
              </div>
            </section>

            <section className="bj__hands" aria-label="Vos mains">
              {round.hands.map((hand, h) => {
                const v = handValue(hand.cards);
                const res = resultLabel(hand);
                const isActive = phase === 'player' && h === activeIdx;
                return (
                  <div key={`hand-${h}`} className={`bj__hand${isActive ? ' is-active' : ''}${res ? ` ${res.cls}` : ''}`}>
                    <div className="bj__hand-head">
                      <span className="bj__hand-title">
                        {round.hands.length > 1 ? `Main ${h + 1}` : 'Votre main'}
                        {isActive && <span className="bj__turn"> · à vous</span>}
                      </span>
                      <span className="bj__total">
                        {v.total}
                        {v.soft ? ' souple' : ''}
                        {hand.doubled ? ' · ×2' : ''}
                      </span>
                    </div>
                    <div className="bj__cards">
                      {hand.cards.map((card, i) => (
                        <PlayingCard key={`p-${h}-${i}`} card={card} delay={i * 90} />
                      ))}
                    </div>
                    <div className="bj__hand-foot">
                      <span className="bj__bet">{formatChips(hand.bet)} RC</span>
                      {res && <span className="bj__res">{res.text}</span>}
                    </div>
                  </div>
                );
              })}
            </section>

            {round.insuranceBet > 0 && (
              <p className="bj__insurance-note">
                Assurance : {formatChips(round.insuranceBet)} RC —{' '}
                {round.insuranceResult === 'win' ? 'gagnée (payée 2:1)' : round.insuranceResult === 'lose' ? 'perdue' : 'en jeu'}
              </p>
            )}
          </>
        ) : (
          <div className="bj__welcome">
            <p className="bj__welcome-title">Bienvenue à la table de blackjack</p>
            <p className="bj__welcome-text">
              Choisissez votre mise, puis touchez « Distribuer ». Le croupier tire à 16 et reste à 17. Blackjack naturel payé 3:2.
            </p>
          </div>
        )}
      </div>

      <footer className="table-dock">
        {notice && (
          <p className="slot__notice" role="alert">
            {notice}
          </p>
        )}

        {phase === 'insurance' && round && (
          <div className="bj__insurance" role="alertdialog" aria-label="Assurance">
            <p>
              Le croupier montre un <strong>As</strong>. Prendre l’assurance ({formatChips(round.initialBet / 2)} RC, payée 2:1 si le
              croupier a un blackjack) ?
            </p>
            <div className="bj__insurance-actions">
              <button
                type="button"
                className="table-btn table-btn--primary"
                disabled={balance < round.initialBet / 2}
                onClick={() => {
                  audio.unlock();
                  useTableStore.getState().takeInsurance(true);
                }}
              >
                Prendre l’assurance
              </button>
              <button
                type="button"
                className="table-btn"
                onClick={() => {
                  audio.unlock();
                  useTableStore.getState().takeInsurance(false);
                }}
              >
                Non merci
              </button>
            </div>
          </div>
        )}

        {phase === 'player' && round && active && (
          <>
            <p className="bj__rules-line">
              {round.hands.length > 1 ? `Main ${activeIdx + 1} sur ${round.hands.length} · ` : ''}Mise {formatChips(active.bet)} RC · Touchez une
              main pour la jouer.
            </p>
            <div className="table-dock__actions">
              <button type="button" className="table-btn table-btn--primary" onClick={() => useTableStore.getState().bjHit()}>
                Tirer
              </button>
              <button type="button" className="table-btn" onClick={() => useTableStore.getState().bjStand()}>
                Rester
              </button>
              <button type="button" className="table-btn" disabled={!canDoubleNow} title={!canDoubleNow ? 'Double réservé aux mains de deux cartes (solde compris)' : 'Doubler la mise et tirer une carte'} onClick={() => useTableStore.getState().bjDouble()}>
                Doubler
              </button>
              <button type="button" className="table-btn" disabled={!canSplitNow} title={!canSplitNow ? 'Split réservé à deux cartes de même valeur (4 mains max)' : 'Séparer en deux mains'} onClick={() => useTableStore.getState().bjSplit()}>
                Séparer
              </button>
            </div>
          </>
        )}

        {busy && <p className="bj__rules-line bj__rules-line--center">Le croupier joue…</p>}

        {(phase === 'idle' || phase === 'settled') && (
          <>
            {phase === 'settled' && round && (
              <p className="bj__rules-line bj__rules-line--center">
                Main terminée · Misé {formatChips(round.totalStaked)} RC · Rendu {formatChips(round.totalReturned)} RC
              </p>
            )}
            <div className="table-dock__row">
              <div className="bj__bet-box">
                <button
                  type="button"
                  className="table-btn table-btn--small"
                  disabled={bet <= 10 || bet > balance}
                  aria-label="Baisser la mise"
                  onClick={() => useTableStore.getState().setBjBet(Math.max(10, bet - 10))}
                >
                  −
                </button>
                <span className="bj__bet-value">
                  Mise <strong>{formatChips(bet)} RC</strong>
                </span>
                <button
                  type="button"
                  className="table-btn table-btn--small"
                  disabled={bet >= 500 || bet + 10 > balance}
                  aria-label="Augmenter la mise"
                  onClick={() => useTableStore.getState().setBjBet(Math.min(500, bet + 10))}
                >
                  +
                </button>
              </div>
              <div className="table-dock__chips" role="group" aria-label="Valeur du jeton">
                {BLACKJACK_CHIPS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`chip-btn ${CHIP_STYLES[c] ?? 'chip--gold'}${chip === c ? ' is-active' : ''}`}
                    aria-pressed={chip === c}
                    onClick={() => {
                      audio.unlock();
                      useTableStore.getState().setBjBet(c);
                    }}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <div className="table-dock__actions">
              {phase === 'settled' ? (
                <>
                  <button type="button" className="table-btn table-btn--primary" disabled={balance < bet} onClick={replay}>
                    Rejouer · {formatChips(bet)} RC
                  </button>
                  <button type="button" className="table-btn" onClick={() => useTableStore.getState().bjClearRound()}>
                    Changer la mise
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="table-btn" onClick={() => useTableStore.getState().bjRepeatBet()}>
                    Répéter
                  </button>
                  <button type="button" className="table-btn" onClick={() => useTableStore.getState().bjMaxBet()}>
                    Mise max
                  </button>
                  <button
                    type="button"
                    className="table-btn table-btn--primary"
                    disabled={bet > balance}
                    onClick={deal}
                  >
                    Distribuer · {formatChips(bet)} RC
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </footer>
    </div>
  );
}
