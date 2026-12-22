import { useBankBalance } from '../../economy/bank';
import { useState } from 'react';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import { evaluateBest, type Card, type HandValue, type PokerHand, type PokerPlayerState } from '../../games/poker';
import {
  POKER_SNG_BUY_IN,
  POKER_SNG_PRIZE,
  useTableStore,
  type PokerMode,
} from '../../games/tableStore';
import { L, msg, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { PlayingCard } from './BlackjackGame';

const STYLE_LABEL: Record<string, { fr: string; en: string }> = {
  humain: { fr: 'Vous', en: 'You' },
  prudent: { fr: 'Prudent', en: 'Tight' },
  agressif: { fr: 'Agressif', en: 'Aggressive' },
  bluffeur: { fr: 'Bluffeur', en: 'Bluffer' },
  mathematique: { fr: 'Mathématique', en: 'Mathematical' },
};

const STYLE_ICON: Record<string, string> = {
  humain: '★',
  prudent: '🛡',
  agressif: '⚔',
  bluffeur: '🎭',
  mathematique: '📐',
};

function styleLabel(lang: Lang, style: string): string {
  const s = STYLE_LABEL[style];
  return s ? L(lang, s.fr, s.en) : style;
}

function bestHandLabel(hand: PokerHand, seat: number): HandValue | null {
  const p = hand.players[seat];
  if (!p || p.folded || p.out || hand.community.length < 3) return null;
  try {
    return evaluateBest([...p.cards, ...hand.community]);
  } catch {
    return null;
  }
}

function SeatBadge({ player, hand, isButton, isTurn }: { player: PokerPlayerState; hand: PokerHand; isButton: boolean; isTurn: boolean }) {
  const lang = usePolish((s) => s.lang);
  const showdown = hand.phase === 'complete' && hand.outcome?.showdown;
  const revealed = showdown && hand.outcome?.reveal.includes(player.index);
  const value = revealed ? hand.outcome?.hands[player.index] : undefined;
  const won = (hand.outcome?.winnings[player.index] ?? 0) > 0;
  const cls = [
    'pk-seat',
    player.folded ? 'is-folded' : '',
    player.out ? 'is-out' : '',
    isTurn ? 'is-turn' : '',
    won ? 'is-winner' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={cls}>
      <div className="pk-seat__head">
        <span className="pk-seat__style" title={styleLabel(lang, player.style)}>
          {STYLE_ICON[player.style] ?? '♠'} {styleLabel(lang, player.style)}
        </span>
        {isButton && (
          <span className="pk-seat__button" title={L(lang, 'Bouton (parle en dernier)', 'Button (acts last)')}>
            D
          </span>
        )}
      </div>
      <div className="pk-seat__name">{player.name}</div>
      <div className="pk-seat__cards">
        {player.out ? (
          <span className="pk-seat__out">{L(lang, 'Éliminé', 'Eliminated')}</span>
        ) : player.folded ? (
          <span className="pk-seat__out">{L(lang, 'Couché', 'Folded')}</span>
        ) : (
          player.cards.map((card, i) => <PlayingCard key={`${hand.handNumber}-${i}`} card={card} hidden={!revealed} />)
        )}
      </div>
      <div className="pk-seat__stack">
        {formatChips(player.stack)} <span>{L(lang, 'jetons', 'chips')}</span>
      </div>
      {player.bet > 0 && (
        <div className="pk-seat__bet">
          {L(lang, 'Mise', 'Bet')} {formatChips(player.bet)}
        </div>
      )}
      {value && <div className="pk-seat__handname">{msg(lang, value.name)}</div>}
      {player.lastAction && !showdown && <div className="pk-seat__action">{msg(lang, player.lastAction)}</div>}
      {won && <div className="pk-seat__win">+{formatChips(hand.outcome?.winnings[player.index] ?? 0)}</div>}
    </div>
  );
}

function ModeChoice() {
  const lang = usePolish((s) => s.lang);
  const mode = useTableStore((s) => s.pokerMode);
  const notice = useTableStore((s) => s.notice);
  const balance = useBankBalance();
  const choose = (m: PokerMode) => {
    audio.unlock();
    useTableStore.getState().setPokerMode(m);
  };
  const start = () => {
    audio.unlock();
    useTableStore.getState().startPokerHand();
  };
  const sngAffordable = balance >= POKER_SNG_BUY_IN;
  return (
    <div className="table-dock pk__welcome">
      <p className="pk__welcome-title">{L(lang, 'Choisissez votre partie', 'Choose your game')}</p>
      <div className="pk__modes">
        <button
          type="button"
          className={`pk-mode ${mode === 'cash' ? 'is-active' : ''}`}
          onClick={() => choose('cash')}
          aria-pressed={mode === 'cash'}
        >
          <span className="pk-mode__title">Cash game</span>
          <span className="pk-mode__desc">
            {L(
              lang,
              `Blindes 10 / 20 · vous jouez avec votre solde (${formatChips(balance)} RC) · les adversaires se recavent à 1 000 jetons.`,
              `10 / 20 blinds · you play with your balance (${formatChips(balance)} RC) · opponents reload to 1,000 chips.`,
            )}
          </span>
        </button>
        <button
          type="button"
          className={`pk-mode ${mode === 'sng' ? 'is-active' : ''}`}
          onClick={() => choose('sng')}
          aria-pressed={mode === 'sng'}
        >
          <span className="pk-mode__title">Sit &amp; Go</span>
          <span className="pk-mode__desc">
            {L(
              lang,
              `Inscription ${formatChips(POKER_SNG_BUY_IN)} RC · 1 000 jetons chacun · blindes qui montent toutes les 4 mains · éliminations · récompense ${formatChips(POKER_SNG_PRIZE)} RC pour le vainqueur.`,
              `Entry ${formatChips(POKER_SNG_BUY_IN)} RC · 1,000 chips each · blinds rise every 4 hands · eliminations · ${formatChips(POKER_SNG_PRIZE)} RC prize for the winner.`,
            )}
          </span>
        </button>
      </div>
      <div className="table-dock__row">
        <p className="pk__welcome-note">
          {L(
            lang,
            'Texas Hold’em à 5 joueurs : vous contre 4 adversaires aux styles prudent, agressif, bluffeur et mathématique.',
            'Five-player Texas Hold’em: you against 4 opponents with tight, aggressive, bluffer and mathematical styles.',
          )}
          {mode === 'sng' && !sngAffordable && (
            <span className="table-dock__warn"> {L(lang, 'Solde insuffisant pour le Sit & Go.', 'Not enough balance for Sit & Go.')}</span>
          )}
        </p>
        <div className="table-dock__actions">
          <button type="button" className="table-btn table-btn--primary" onClick={start}>
            {L(lang, 'S’asseoir et distribuer', 'Sit down and deal')}
          </button>
        </div>
      </div>
      {notice && <p className="table-dock__warn pk__notice">{msg(lang, notice)}</p>}
    </div>
  );
}

/** Poker Texas Hold'em : mode cash game ou Sit & Go, 4 adversaires gérés par l'ordinateur. */
export default function PokerGame() {
  const lang = usePolish((s) => s.lang);
  const hand = useTableStore((s) => s.pokerHand);
  const mode = useTableStore((s) => s.pokerMode);
  const notice = useTableStore((s) => s.notice);
  const sngDone = useTableStore((s) => s.pokerSngDone);
  const sngResult = useTableStore((s) => s.pokerSngResult);
  const balance = useBankBalance();

  const [raiseTo, setRaiseTo] = useState(0);

  const legal =
    hand && hand.phase === 'betting' && hand.toAct === 0
      ? (() => {
          const p = hand.players[0];
          if (!p) return null;
          const callAmount = Math.max(0, Math.min(p.stack, hand.currentBet - p.bet));
          const canCheck = p.bet >= hand.currentBet;
          const maxRaiseTo = p.bet + p.stack;
          const canRaise = maxRaiseTo > hand.currentBet;
          const minRaiseTo = Math.min(maxRaiseTo, hand.currentBet + hand.minRaise);
          return { callAmount, canCheck, canRaise, minRaiseTo, maxRaiseTo };
        })()
      : null;

  if (!hand) return <ModeChoice />;

  const human = hand.players[0];
  const pot = hand.players.reduce((sum, p) => sum + p.totalBet, 0);
  const myValue = human && !human.folded && hand.community.length >= 3 && hand.phase === 'betting' ? bestHandLabel(hand, 0) : null;
  const complete = hand.phase === 'complete';
  const actingBot = hand.phase === 'betting' && hand.toAct > 0 ? hand.players[hand.toAct] : null;
  const waitingHuman = hand.phase === 'betting' && hand.toAct === 0;
  const logTail = hand.log.slice(-4);

  const raiseValue = legal ? (raiseTo === 0 ? legal.minRaiseTo : Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, raiseTo))) : 0;

  const act = (action: Parameters<ReturnType<typeof useTableStore.getState>['pokerAction']>[0]) => {
    audio.unlock();
    setRaiseTo(0);
    useTableStore.getState().pokerAction(action);
  };

  const quickRaise = (fraction: number) => {
    if (!legal) return;
    const potAfter = pot + legal.callAmount;
    const target = hand.currentBet + Math.max(hand.minRaise, potAfter * fraction);
    const rounded = Math.round(target / 10) * 10;
    const clamped = Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, rounded));
    setRaiseTo(clamped);
    audio.click();
  };

  const nextHand = () => {
    audio.unlock();
    useTableStore.getState().startPokerHand();
  };

  const resetSession = () => {
    audio.unlock();
    useTableStore.getState().resetPokerSession();
  };

  const canStartNext =
    complete &&
    !sngDone &&
    ((mode === 'cash' && balance > 0) || (mode === 'sng' && hand.players.filter((p) => p.stack > 0).length > 1));
  const humanAlive = !human?.out && (human?.stack ?? 0) > 0;

  return (
    <div className="table-stage pk">
      <div className="pk__opponents">
        {hand.players.slice(1).map((p) => (
          <SeatBadge key={p.id} player={p} hand={hand} isButton={hand.button === p.index} isTurn={hand.toAct === p.index} />
        ))}
      </div>

      <div className="pk__center">
        <div className="pk__meta">
          <span className="pk__badge">{mode === 'cash' ? 'Cash game' : 'Sit & Go'}</span>
          <span>
            {L(lang, `Main #${hand.handNumber}`, `Hand #${hand.handNumber}`)} · {L(lang, 'Blindes', 'Blinds')} {hand.smallBlind}/{hand.bigBlind}
          </span>
          <span className="pk__pot">
            {L(lang, 'Pot', 'Pot')} <strong>{formatChips(pot)}</strong>
          </span>
        </div>
        <div className="pk__community" aria-label={L(lang, 'Cartes communes', 'Community cards')}>
          {Array.from({ length: 5 }).map((_, i) => {
            const card = hand.community[i];
            return card ? (
              <PlayingCard key={`${hand.handNumber}-${i}-${card.rank}${card.suit}`} card={card} delay={i * 60} />
            ) : (
              <span key={`empty-${i}-${hand.handNumber}`} className="pk__slot" aria-hidden="true" />
            );
          })}
        </div>
        {actingBot && <p className="pk__turn">{L(lang, `Au tour de ${actingBot.name}…`, `${actingBot.name}’s turn…`)}</p>}
        {waitingHuman && <p className="pk__turn pk__turn--you">{L(lang, 'À vous de jouer', 'Your turn to act')}</p>}
        {complete && hand.outcome && (
          <div className="pk__outcome" role="status" aria-live="polite">
            {hand.outcome.showdown
              ? Object.entries(hand.outcome.winnings)
                  .filter(([, amount]) => amount > 0)
                  .map(([idx]) => {
                    const p = hand.players[Number(idx)];
                    const hv = hand.outcome?.hands[Number(idx)];
                    return (
                      <span key={idx}>
                        {L(
                          lang,
                          `${p?.name} remporte le pot avec ${msg(lang, hv?.name ?? '') || 'la meilleure main'}`,
                          `${p?.name} wins the pot with ${msg(lang, hv?.name ?? '') || 'the best hand'}`,
                        )}
                      </span>
                    );
                  })
              : (() => {
                  const winnerIdx = Number(Object.keys(hand.outcome.winnings)[0] ?? -1);
                  const w = hand.players[winnerIdx];
                  return (
                    <span>
                      {L(
                        lang,
                        `${w?.name} remporte le pot (${formatChips(pot)} jetons) — tous les autres se sont couchés`,
                        `${w?.name} wins the pot (${formatChips(pot)} chips) — everyone else folded`,
                      )}
                    </span>
                  );
                })()}
          </div>
        )}
      </div>

      <div className="table-dock pk__dock">
        {human && (
          <div className="pk__self">
            <div className="pk__self-head">
              <span className="pk__self-name">{L(lang, 'Vous', 'You')}</span>
              {hand.button === 0 && (
                <span className="pk-seat__button" title={L(lang, 'Bouton (parle en dernier)', 'Button (acts last)')}>
                  D
                </span>
              )}
              <span className="pk__self-stack">
                {mode === 'sng' ? `${formatChips(human.stack)} ${L(lang, 'jetons', 'chips')}` : `${formatChips(balance)} RC`}
              </span>
              {human.bet > 0 && (
                <span className="pk__self-bet">
                  {L(lang, 'Mise', 'Bet')} {formatChips(human.bet)}
                </span>
              )}
              {myValue && <span className="pk__self-hand">{msg(lang, myValue.name)}</span>}
              {human.folded && <span className="pk__self-folded">{L(lang, 'Couché', 'Folded')}</span>}
            </div>
            {!human.out && (
              <div className="pk__self-cards" aria-label={L(lang, 'Vos cartes', 'Your cards')}>
                {human.cards.map((card: Card, i: number) => (
                  <PlayingCard key={`${hand.handNumber}-${i}`} card={card} delay={i * 80} />
                ))}
              </div>
            )}
          </div>
        )}

        {notice && <p className="table-dock__warn pk__notice">{msg(lang, notice)}</p>}

        {legal && (
          <div className="pk__actions">
            <div className="pk__actions-main">
              <button type="button" className="table-btn" onClick={() => act({ type: 'fold' })}>
                {L(lang, 'Se coucher', 'Fold')}
              </button>
              {legal.canCheck ? (
                <button type="button" className="table-btn" onClick={() => act({ type: 'check' })}>
                  {L(lang, 'Parole', 'Check')}
                </button>
              ) : (
                <button type="button" className="table-btn" onClick={() => act({ type: 'call' })}>
                  {L(lang, `Suivre ${formatChips(legal.callAmount)}`, `Call ${formatChips(legal.callAmount)}`)}
                </button>
              )}
              {legal.canRaise && (
                <button type="button" className="table-btn table-btn--primary" onClick={() => act({ type: 'raise', to: raiseValue })}>
                  {raiseValue >= legal.maxRaiseTo
                    ? L(lang, `Tapis ${formatChips(legal.maxRaiseTo)}`, `All-in ${formatChips(legal.maxRaiseTo)}`)
                    : L(lang, `Relancer à ${formatChips(raiseValue)}`, `Raise to ${formatChips(raiseValue)}`)}
                </button>
              )}
              {legal.canRaise && (
                <button type="button" className="table-btn" onClick={() => act({ type: 'allin' })} disabled={raiseValue >= legal.maxRaiseTo}>
                  {L(lang, 'Tapis', 'All-in')}
                </button>
              )}
            </div>
            {legal.canRaise && legal.maxRaiseTo > legal.minRaiseTo && (
              <div className="pk__raise">
                <input
                  type="range"
                  className="pk__slider"
                  min={legal.minRaiseTo}
                  max={legal.maxRaiseTo}
                  step={Math.max(5, Math.min(20, Math.round(hand.bigBlind / 2)))}
                  value={raiseValue}
                  onChange={(e) => setRaiseTo(Number(e.target.value))}
                  aria-label={L(lang, 'Montant de la relance', 'Raise amount')}
                />
                <button type="button" className="table-btn table-btn--small pk__quick" onClick={() => quickRaise(0.5)}>
                  {L(lang, '½ pot', '½ pot')}
                </button>
                <button type="button" className="table-btn table-btn--small pk__quick" onClick={() => quickRaise(1)}>
                  {L(lang, 'Pot', 'Pot')}
                </button>
                <button type="button" className="table-btn table-btn--small pk__quick" onClick={() => setRaiseTo(legal.maxRaiseTo)}>
                  {L(lang, 'Tapis', 'All-in')}
                </button>
              </div>
            )}
          </div>
        )}

        {complete && (
          <div className="pk__next">
            {canStartNext && (
              <button type="button" className="table-btn table-btn--primary" onClick={nextHand}>
                {L(lang, 'Main suivante', 'Next hand')}
              </button>
            )}
            {sngDone && !humanAlive && sngResult === 'lost' && (
              <button type="button" className="table-btn table-btn--primary" onClick={resetSession}>
                {L(lang, 'Nouvelle partie', 'New game')}
              </button>
            )}
            {sngDone && sngResult === 'won' && (
              <button type="button" className="table-btn table-btn--primary" onClick={resetSession}>
                {L(lang, 'Rejouer un Sit & Go', 'Play another Sit & Go')}
              </button>
            )}
            {complete && !sngDone && !canStartNext && mode === 'cash' && (
              <span className="table-dock__warn">
                {L(lang, 'Solde épuisé : quittez la table pour recharger vos Royal Chips.', 'Out of balance: leave the table to top up your Royal Chips.')}
              </span>
            )}
            {!sngDone && !complete && null}
            {!sngDone && complete && mode === 'sng' && humanAlive && (
              <button type="button" className="table-btn" onClick={resetSession}>
                {L(lang, 'Changer de partie', 'Change game')}
              </button>
            )}
          </div>
        )}

        {logTail.length > 0 && (
          <ul className="pk__log" aria-label={L(lang, 'Journal des coups', 'Hand history')}>
            {logTail.map((line, i) => (
              <li key={`${hand.handNumber}-${hand.log.length - logTail.length + i}`}>{msg(lang, line)}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
