import { useEffect, useState } from 'react';
import { useBankBalance } from '../../economy/bank';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import {
  activeHand,
  canDouble,
  canSplit,
  handValue,
  type BlackjackHand,
  type Card,
} from '../../games/blackjack';
import { BLACKJACK_CHIPS, tableLimitsFor, useTableStore } from '../../games/tableStore';
import { L, msg, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

const CHIP_STYLES: Record<number, string> = {
  10: 'chip--blue',
  25: 'chip--blue',
  50: 'chip--gold',
  100: 'chip--black',
  250: 'chip--black',
  500: 'chip--purple',
};

export function PlayingCard({ card, hidden = false, delay = 0 }: { card: Card; hidden?: boolean; delay?: number }) {
  const lang = usePolish((s) => s.lang);
  const red = card.suit === '♥' || card.suit === '♦';
  if (hidden) {
    return <span className="pcard pcard--back" aria-label={L(lang, 'Carte cachée', 'Hole card')} />;
  }
  const suitName =
    card.suit === '♥'
      ? L(lang, 'cœur', 'hearts')
      : card.suit === '♦'
        ? L(lang, 'carreau', 'diamonds')
        : card.suit === '♠'
          ? L(lang, 'pique', 'spades')
          : L(lang, 'trèfle', 'clubs');
  return (
    <span
      className={`pcard${red ? ' is-red' : ''}`}
      style={delay > 0 ? { animationDelay: `${delay}ms` } : undefined}
      aria-label={L(lang, `${card.rank} de ${suitName}`, `${card.rank} of ${suitName}`)}
    >
      <span className="pcard__corner pcard__corner--tl" aria-hidden="true">
        <span>{card.rank}</span>
        <span>{card.suit}</span>
      </span>
      <span className="pcard__suit pcard__suit--center" aria-hidden="true">
        {card.suit}
      </span>
      <span className="pcard__corner pcard__corner--br" aria-hidden="true">
        <span>{card.rank}</span>
        <span>{card.suit}</span>
      </span>
    </span>
  );
}

function resultLabel(lang: Lang, hand: BlackjackHand): { text: string; cls: string } | null {
  if (!hand.result) return null;
  if (hand.result === 'blackjack') return { text: 'Blackjack 3:2', cls: 'is-win' };
  if (hand.result === 'win') return { text: L(lang, 'Gagné', 'Win'), cls: 'is-win' };
  if (hand.result === 'push') return { text: L(lang, 'Égalité', 'Push'), cls: 'is-push' };
  return { text: L(lang, 'Perdu', 'Lost'), cls: 'is-lose' };
}

/** Nombre de cartes initiales révélées : la donne est déjà passée à 4 une fois terminée. */
function dealtCount(round: { hands: { cards: unknown[] }[] } | null, revealed: number): number {
  if (!round) return 4;
  if ((round.hands[0]?.cards.length ?? 0) > 2) return 4;
  return Math.min(4, revealed);
}

/** Blackjack complet : sabot 6 jeux, assurance, tirer/rester/doubler/séparer, croupier 16/17. */
export default function BlackjackGame() {
  const lang = usePolish((s) => s.lang);
  const bet = useTableStore((s) => s.bjBet);
  const lastBet = useTableStore((s) => s.bjLastBet);
  const tableId = useTableStore((s) => s.tableId);
  const round = useTableStore((s) => s.bjRound);
  const notice = useTableStore((s) => s.notice);
  const chip = useTableStore((s) => s.chip);
  const balance = useBankBalance();

  const phase = round?.phase ?? 'idle';
  const active = round ? activeHand(round) : null;
  const activeIdx = round?.active ?? 0;
  const dealerTotal = round ? handValue(round.dealer) : null;
  const roundToken = useTableStore((s) => s.roundToken);
  const busy = phase === 'dealer';
  const limits = tableLimitsFor('blackjack', Date.now(), tableId);
  const repeatDisabled =
    lastBet <= 0 ||
    lastBet > balance ||
    lastBet < limits.min ||
    lastBet > limits.max ||
    (round !== null && phase !== 'settled');
  const repeatTitle =
    lastBet <= 0
      ? L(lang, 'Aucune mise précédente à répéter', 'No previous bet to repeat')
      : lastBet > balance
        ? L(lang, 'Solde insuffisant pour répéter la mise précédente', 'Not enough balance to repeat the previous bet')
        : lastBet < limits.min || lastBet > limits.max
          ? L(
              lang,
              `Mise précédente hors limites de la table (${limits.min} à ${limits.max} RC)`,
              `Previous bet outside table limits (${limits.min} to ${limits.max} RC)`,
            )
          : L(
              lang,
              `Répéter exactement la mise précédente · ${formatChips(lastBet)} RC`,
              `Repeat the exact previous bet · ${formatChips(lastBet)} RC`,
            );

  // Phase 18 — distribution carte par carte : les 4 cartes initiales sont
  // révélées une à une (environ 420 ms d'intervalle) avec le son du sabot.
  // Les actions ne s'ouvrent qu'une fois la donne terminée.
  const [revealState, setRevealState] = useState<{ token: number; count: number }>({ token: -1, count: 0 });
  const busyHit = (round?.hands[0]?.cards.length ?? 0) > 2;
  const revealed = !round ? 0 : busyHit ? 4 : revealState.token === roundToken ? revealState.count : 0;
  useEffect(() => {
    if (!round || busyHit) return;
    let count = 0;
    const id = window.setInterval(() => {
      count += 1;
      setRevealState({ token: roundToken, count });
      if (count <= 4) audio.cardDeal();
      if (count >= 4) window.clearInterval(id);
    }, 420);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundToken]);
  const dealDone = !round || revealed >= 4 || busyHit;
  const orderKeys = round ? ['d-0', 'p-0-0', 'd-1', 'p-0-1'] : [];
  const visibleKeys = new Set(orderKeys.slice(0, dealtCount(round, revealed)));
  const isRevealed = (key: string, index: number) => !round ? true : visibleKeys.has(key) || (round.hands[0]?.cards.length ?? 0) > 2 || index > 1;

  const deal = () => {
    audio.unlock();
    useTableStore.getState().dealBlackjack();
  };

  const repeatIdle = () => {
    audio.unlock();
    useTableStore.getState().bjRepeatBet();
  };

  const replay = () => {
    audio.unlock();
    const store = useTableStore.getState();
    store.bjRepeatBet();
    const after = useTableStore.getState();
    if (after.notice) return;
    after.bjClearRound();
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
            <section className="bj__side" aria-label={L(lang, 'Main du croupier', 'Dealer’s hand')}>
              <header className="bj__side-head">
                <h2 className="bj__side-title">{L(lang, 'Croupier', 'Dealer')}</h2>
                <span className="bj__total" aria-live="polite">
                  {dealDone && !round.holeHidden && dealerTotal
                    ? `${dealerTotal.total}${dealerTotal.soft ? L(lang, ' souple', ' soft') : ''}`
                    : '?'}
                </span>
              </header>
              <div className="bj__cards">
                {round.dealer.map((card, i) => (
                  <PlayingCard
                    key={`d-${i}`}
                    card={card}
                    hidden={(i === 1 && round.holeHidden) || !isRevealed(`d-${i}`, i)}
                    delay={i * 90}
                  />
                ))}
              </div>
            </section>

            <section className="bj__hands" aria-label={L(lang, 'Vos mains', 'Your hands')}>
              {round.hands.map((hand, h) => {
                const v = handValue(hand.cards);
                const res = resultLabel(lang, hand);
                const isActive = phase === 'player' && h === activeIdx;
                return (
                  <div key={`hand-${h}`} className={`bj__hand${isActive ? ' is-active' : ''}${res ? ` ${res.cls}` : ''}`}>
                    <div className="bj__hand-head">
                      <span className="bj__hand-title">
                        {round.hands.length > 1 ? L(lang, `Main ${h + 1}`, `Hand ${h + 1}`) : L(lang, 'Votre main', 'Your hand')}
                        {isActive && <span className="bj__turn"> · {L(lang, 'à vous', 'your turn')}</span>}
                      </span>
                      <span className="bj__total">
                        {v.total}
                        {v.soft ? L(lang, ' souple', ' soft') : ''}
                        {hand.doubled ? ' · ×2' : ''}
                      </span>
                    </div>
                    <div className="bj__cards">
                      {hand.cards.map((card, i) => (
                        <PlayingCard
                          key={`p-${h}-${i}`}
                          card={card}
                          delay={i * 90}
                          hidden={h === 0 && i <= 1 && !isRevealed(`p-${h}-${i}`, i)}
                        />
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
                {L(lang, 'Assurance :', 'Insurance:')} {formatChips(round.insuranceBet)} RC —{' '}
                {round.insuranceResult === 'win'
                  ? L(lang, 'gagnée (payée 2:1)', 'won (pays 2:1)')
                  : round.insuranceResult === 'lose'
                    ? L(lang, 'perdue', 'lost')
                    : L(lang, 'en jeu', 'in play')}
              </p>
            )}
          </>
        ) : (
          <div className="bj__welcome">
            <p className="bj__welcome-title">{L(lang, 'Bienvenue à la table de blackjack', 'Welcome to the blackjack table')}</p>
            <p className="bj__welcome-text">
              {L(
                lang,
                'Choisissez votre mise, puis touchez « Distribuer ». Le croupier tire à 16 et reste à 17. Blackjack naturel payé 3:2.',
                'Choose your bet, then tap “Deal”. The dealer hits on 16 and stands on 17. A natural blackjack pays 3:2.',
              )}
            </p>
          </div>
        )}
      </div>

      <footer className="table-dock">
        {notice && (
          <p className="slot__notice" role="alert">
            {msg(lang, notice)}
          </p>
        )}

        {phase === 'insurance' && round && dealDone && (
          <div className="bj__insurance" role="alertdialog" aria-label={L(lang, 'Assurance', 'Insurance')}>
            <p>
              {L(
                lang,
                `Le croupier montre un As. Prendre l’assurance (${formatChips(round.initialBet / 2)} RC, payée 2:1 si le croupier a un blackjack) ?`,
                `The dealer shows an Ace. Take insurance (${formatChips(round.initialBet / 2)} RC, pays 2:1 if the dealer has blackjack)?`,
              )}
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
                {L(lang, 'Prendre l’assurance', 'Take insurance')}
              </button>
              <button
                type="button"
                className="table-btn"
                onClick={() => {
                  audio.unlock();
                  useTableStore.getState().takeInsurance(false);
                }}
              >
                {L(lang, 'Non merci', 'No thanks')}
              </button>
            </div>
          </div>
        )}

        {phase === 'player' && round && active && dealDone && (
          <>
            <p className="bj__rules-line">
              {round.hands.length > 1 ? L(lang, `Main ${activeIdx + 1} sur ${round.hands.length} · `, `Hand ${activeIdx + 1} of ${round.hands.length} · `) : ''}
              {L(
                lang,
                `Mise ${formatChips(active.bet)} RC · Touchez une main pour la jouer.`,
                `Bet ${formatChips(active.bet)} RC · Tap a hand to play it.`,
              )}
            </p>
            <div className="table-dock__actions">
              <button type="button" className="table-btn table-btn--primary" onClick={() => useTableStore.getState().bjHit()}>
                {L(lang, 'Tirer', 'Hit')}
              </button>
              <button type="button" className="table-btn" onClick={() => useTableStore.getState().bjStand()}>
                {L(lang, 'Rester', 'Stand')}
              </button>
              <button
                type="button"
                className="table-btn"
                disabled={!canDoubleNow}
                title={
                  !canDoubleNow
                    ? L(lang, 'Double réservé aux mains de deux cartes (solde compris)', 'Double is only for two-card hands (balance permitting)')
                    : L(lang, 'Doubler la mise et tirer une carte', 'Double the bet and draw one card')
                }
                onClick={() => useTableStore.getState().bjDouble()}
              >
                {L(lang, 'Doubler', 'Double')}
              </button>
              <button
                type="button"
                className="table-btn"
                disabled={!canSplitNow}
                title={
                  !canSplitNow
                    ? L(lang, 'Split réservé à deux cartes de même valeur (4 mains max)', 'Split is only for two cards of equal value (4 hands max)')
                    : L(lang, 'Séparer en deux mains', 'Split into two hands')
                }
                onClick={() => useTableStore.getState().bjSplit()}
              >
                {L(lang, 'Séparer', 'Split')}
              </button>
            </div>
          </>
        )}

        {busy && <p className="bj__rules-line bj__rules-line--center">{L(lang, 'Le croupier retourne sa carte et tire une carte à la fois…', 'The dealer reveals the hole card and draws one card at a time…')}</p>}
        {!dealDone && phase !== 'idle' && phase !== 'settled' && <p className="bj__rules-line bj__rules-line--center">{L(lang, 'Distribution des cartes…', 'Dealing cards…')}</p>}

        {(phase === 'idle' || phase === 'settled') && (
          <>
            {phase === 'settled' && round && (
              <p className="bj__rules-line bj__rules-line--center">
                {L(
                  lang,
                  `Main terminée · Misé ${formatChips(round.totalStaked)} RC · Rendu ${formatChips(round.totalReturned)} RC`,
                  `Hand over · Bet ${formatChips(round.totalStaked)} RC · Returned ${formatChips(round.totalReturned)} RC`,
                )}
              </p>
            )}
            <div className="table-dock__row">
              <div className="bj__bet-box">
                <button
                  type="button"
                  className="table-btn table-btn--small"
                  disabled={bet <= 10 || bet > balance}
                  aria-label={L(lang, 'Baisser la mise', 'Decrease bet')}
                  onClick={() => useTableStore.getState().setBjBet(Math.max(10, bet - 10))}
                >
                  −
                </button>
                <span className="bj__bet-value">
                  {L(lang, 'Mise', 'Bet')} <strong>{formatChips(bet)} RC</strong>
                </span>
                <button
                  type="button"
                  className="table-btn table-btn--small"
                  disabled={bet >= 500 || bet + 10 > balance}
                  aria-label={L(lang, 'Augmenter la mise', 'Increase bet')}
                  onClick={() => useTableStore.getState().setBjBet(Math.min(500, bet + 10))}
                >
                  +
                </button>
              </div>
              <div className="table-dock__chips" role="group" aria-label={L(lang, 'Valeur du jeton', 'Chip value')}>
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
                  <button
                    type="button"
                    className="table-btn table-btn--primary lot33-repeat"
                    data-testid="repeat-blackjack"
                    disabled={repeatDisabled}
                    title={repeatTitle}
                    onClick={replay}
                  >
                    {lastBet > 0
                      ? L(lang, `Répéter · ${formatChips(lastBet)} RC`, `Repeat · ${formatChips(lastBet)} RC`)
                      : L(lang, 'Répéter', 'Repeat')}
                  </button>
                  <button type="button" className="table-btn" onClick={() => useTableStore.getState().bjClearRound()}>
                    {L(lang, 'Changer la mise', 'Change bet')}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="table-btn lot33-repeat"
                    data-testid="repeat-blackjack"
                    disabled={repeatDisabled}
                    title={repeatTitle}
                    onClick={repeatIdle}
                  >
                    {lastBet > 0
                      ? L(lang, `Répéter · ${formatChips(lastBet)} RC`, `Repeat · ${formatChips(lastBet)} RC`)
                      : L(lang, 'Répéter', 'Repeat')}
                  </button>
                  <button type="button" className="table-btn" onClick={() => useTableStore.getState().bjMaxBet()}>
                    {L(lang, 'Mise max', 'Max bet')}
                  </button>
                  <button type="button" className="table-btn table-btn--primary" disabled={bet > balance} onClick={deal}>
                    {L(lang, `Distribuer · ${formatChips(bet)} RC`, `Deal · ${formatChips(bet)} RC`)}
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
