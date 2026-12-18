import { useState } from 'react';
import { audio } from '../../audio';
import { formatChips, useWallet } from '../../economy/walletStore';
import { evaluateBest, type Card, type HandValue, type PokerHand, type PokerPlayerState } from '../../games/poker';
import {
  POKER_SNG_BUY_IN,
  POKER_SNG_PRIZE,
  useTableStore,
  type PokerMode,
} from '../../games/tableStore';
import { PlayingCard } from './BlackjackGame';

const STYLE_LABEL: Record<string, string> = {
  humain: 'Vous',
  prudent: 'Prudent',
  agressif: 'Agressif',
  bluffeur: 'Bluffeur',
  mathematique: 'Mathématique',
};

const STYLE_ICON: Record<string, string> = {
  humain: '★',
  prudent: '🛡',
  agressif: '⚔',
  bluffeur: '🎭',
  mathematique: '📐',
};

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
        <span className="pk-seat__style" title={STYLE_LABEL[player.style] ?? ''}>
          {STYLE_ICON[player.style] ?? '♠'} {STYLE_LABEL[player.style] ?? player.style}
        </span>
        {isButton && <span className="pk-seat__button" title="Bouton (parle en dernier)">D</span>}
      </div>
      <div className="pk-seat__name">{player.name}</div>
      <div className="pk-seat__cards">
        {player.out ? (
          <span className="pk-seat__out">Éliminé</span>
        ) : player.folded ? (
          <span className="pk-seat__out">Couché</span>
        ) : (
          player.cards.map((card, i) => (
            <PlayingCard key={i} card={card} hidden={!revealed} />
          ))
        )}
      </div>
      <div className="pk-seat__stack">
        {formatChips(player.stack)} <span>jetons</span>
      </div>
      {player.bet > 0 && <div className="pk-seat__bet">Mise {formatChips(player.bet)}</div>}
      {value && <div className="pk-seat__handname">{value.name}</div>}
      {player.lastAction && !showdown && <div className="pk-seat__action">{player.lastAction}</div>}
      {won && <div className="pk-seat__win">+{formatChips(hand.outcome?.winnings[player.index] ?? 0)}</div>}
    </div>
  );
}

function ModeChoice() {
  const mode = useTableStore((s) => s.pokerMode);
  const notice = useTableStore((s) => s.notice);
  const balance = useWallet((s) => s.balance);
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
      <p className="pk__welcome-title">Choisissez votre partie</p>
      <div className="pk__modes">
        <button
          type="button"
          className={`pk-mode ${mode === 'cash' ? 'is-active' : ''}`}
          onClick={() => choose('cash')}
          aria-pressed={mode === 'cash'}
        >
          <span className="pk-mode__title">Cash game</span>
          <span className="pk-mode__desc">
            Blindes 10 / 20 · vous jouez avec votre solde ({formatChips(balance)} RC) · les adversaires se recavent à 1 000 jetons.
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
            Inscription {formatChips(POKER_SNG_BUY_IN)} RC · 1 000 jetons chacun · blindes qui montent toutes les 4 mains · éliminations · récompense {formatChips(POKER_SNG_PRIZE)} RC pour le vainqueur.
          </span>
        </button>
      </div>
      <div className="table-dock__row">
        <p className="pk__welcome-note">
          Texas Hold’em à 5 joueurs : vous contre 4 adversaires aux styles prudent, agressif, bluffeur et mathématique.
          {mode === 'sng' && !sngAffordable && <span className="table-dock__warn"> Solde insuffisant pour le Sit &amp; Go.</span>}
        </p>
        <div className="table-dock__actions">
          <button type="button" className="table-btn table-btn--primary" onClick={start}>
            S’asseoir et distribuer
          </button>
        </div>
      </div>
      {notice && <p className="table-dock__warn pk__notice">{notice}</p>}
    </div>
  );
}

/** Poker Texas Hold'em : mode cash game ou Sit & Go, 4 adversaires gérés par l'ordinateur. */
export default function PokerGame() {
  const hand = useTableStore((s) => s.pokerHand);
  const mode = useTableStore((s) => s.pokerMode);
  const notice = useTableStore((s) => s.notice);
  const sngDone = useTableStore((s) => s.pokerSngDone);
  const sngResult = useTableStore((s) => s.pokerSngResult);
  const balance = useWallet((s) => s.balance);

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
            Main #{hand.handNumber} · Blindes {hand.smallBlind}/{hand.bigBlind}
          </span>
          <span className="pk__pot">
            Pot <strong>{formatChips(pot)}</strong>
          </span>
        </div>
        <div className="pk__community" aria-label="Cartes communes">
          {Array.from({ length: 5 }).map((_, i) => {
            const card = hand.community[i];
            return card ? (
              <PlayingCard key={`${hand.handNumber}-${i}-${card.rank}${card.suit}`} card={card} delay={i * 60} />
            ) : (
              <span key={`empty-${i}-${hand.handNumber}`} className="pk__slot" aria-hidden="true" />
            );
          })}
        </div>
        {actingBot && <p className="pk__turn">Au tour de {actingBot.name}…</p>}
        {waitingHuman && <p className="pk__turn pk__turn--you">À vous de jouer</p>}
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
                        {p?.name} remporte le pot avec {hv?.name ?? 'la meilleure main'}
                      </span>
                    );
                  })
              : (() => {
                  const winnerIdx = Number(Object.keys(hand.outcome.winnings)[0] ?? -1);
                  const w = hand.players[winnerIdx];
                  return <span>{w?.name} remporte le pot ({formatChips(pot)} jetons) — tous les autres se sont couchés</span>;
                })()}
          </div>
        )}
      </div>

      <div className="table-dock pk__dock">
        {human && (
          <div className="pk__self">
            <div className="pk__self-head">
              <span className="pk__self-name">{mode === 'sng' ? 'Vous' : 'Vous'}</span>
              {hand.button === 0 && <span className="pk-seat__button" title="Bouton (parle en dernier)">D</span>}
              <span className="pk__self-stack">
                {mode === 'sng' ? `${formatChips(human.stack)} jetons` : `${formatChips(balance)} RC`}
              </span>
              {human.bet > 0 && <span className="pk__self-bet">Mise {formatChips(human.bet)}</span>}
              {myValue && <span className="pk__self-hand">{myValue.name}</span>}
              {human.folded && <span className="pk__self-folded">Couché</span>}
            </div>
            {!human.out && (
              <div className="pk__self-cards" aria-label="Vos cartes">
                {human.cards.map((card: Card, i: number) => (
                  <PlayingCard key={i} card={card} delay={i * 80} />
                ))}
              </div>
            )}
          </div>
        )}

        {notice && <p className="table-dock__warn pk__notice">{notice}</p>}

        {legal && (
          <div className="pk__actions">
            <div className="pk__actions-main">
              <button type="button" className="table-btn" onClick={() => act({ type: 'fold' })}>
                Se coucher
              </button>
              {legal.canCheck ? (
                <button type="button" className="table-btn" onClick={() => act({ type: 'check' })}>
                  Parole
                </button>
              ) : (
                <button type="button" className="table-btn" onClick={() => act({ type: 'call' })}>
                  Suivre {formatChips(legal.callAmount)}
                </button>
              )}
              {legal.canRaise && (
                <button type="button" className="table-btn table-btn--primary" onClick={() => act({ type: 'raise', to: raiseValue })}>
                  {raiseValue >= legal.maxRaiseTo ? `Tapis ${formatChips(legal.maxRaiseTo)}` : `Relancer à ${formatChips(raiseValue)}`}
                </button>
              )}
              {legal.canRaise && (
                <button type="button" className="table-btn" onClick={() => act({ type: 'allin' })} disabled={raiseValue >= legal.maxRaiseTo}>
                  Tapis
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
                  aria-label="Montant de la relance"
                />
                <button type="button" className="table-btn table-btn--small pk__quick" onClick={() => quickRaise(0.5)}>
                  ½ pot
                </button>
                <button type="button" className="table-btn table-btn--small pk__quick" onClick={() => quickRaise(1)}>
                  Pot
                </button>
                <button type="button" className="table-btn table-btn--small pk__quick" onClick={() => setRaiseTo(legal.maxRaiseTo)}>
                  Tapis
                </button>
              </div>
            )}
          </div>
        )}

        {complete && (
          <div className="pk__next">
            {canStartNext && (
              <button type="button" className="table-btn table-btn--primary" onClick={nextHand}>
                Main suivante
              </button>
            )}
            {sngDone && !humanAlive && sngResult === 'lost' && (
              <button type="button" className="table-btn table-btn--primary" onClick={resetSession}>
                Nouvelle partie
              </button>
            )}
            {sngDone && sngResult === 'won' && (
              <button type="button" className="table-btn table-btn--primary" onClick={resetSession}>
                Rejouer un Sit &amp; Go
              </button>
            )}
            {complete && !sngDone && !canStartNext && mode === 'cash' && (
              <span className="table-dock__warn">Solde épuisé : quittez la table pour recharger vos Royal Chips.</span>
            )}
            {!sngDone && !complete && null}
            {!sngDone && complete && mode === 'sng' && humanAlive && (
              <button type="button" className="table-btn" onClick={resetSession}>
                Changer de partie
              </button>
            )}
          </div>
        )}

        {logTail.length > 0 && (
          <ul className="pk__log" aria-label="Journal des coups">
            {logTail.map((line, i) => (
              <li key={`${hand.handNumber}-${hand.log.length - logTail.length + i}`}>{line}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
