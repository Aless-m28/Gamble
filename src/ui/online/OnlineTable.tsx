import { useEffect, useMemo, useRef, useState } from 'react';
import {
  useOnlineStore,
  type BjHand,
  type Card,
  type P2PGame,
  type PokerSeatState,
  type PokerState,
  type TableState,
} from '../../net/onlineStore';
import { jt } from '../../net/onlineLogic';
import { L, msg, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { AvatarBadge, CardView, ChatBox, levelLabel } from './parts';

function useRemaining(table: TableState): number {
  const anchor = useRef({ at: Date.now(), table });
  if (anchor.current.table !== table) anchor.current = { at: Date.now(), table };
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (table.deadline === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [table.deadline]);
  if (table.deadline === null) return 0;
  const elapsed = now - anchor.current.at;
  return Math.max(0, Math.ceil((table.deadline - (table.now + elapsed)) / 1000));
}

function TimerChip({ table }: { table: TableState }) {
  const remaining = useRemaining(table);
  if (table.deadline === null || remaining <= 0) return null;
  return <span className="online-table__timer" data-testid="p2p-timer">{remaining} s</span>;
}

function PlayerTags({ seat, meId, hostId, lang }: { seat: { id?: string; isBot?: boolean; level?: string | null; connected?: boolean }; meId: string; hostId?: string | null; lang: Lang }) {
  return (
    <>
      {seat.id === hostId && <span className="online-seat__tag">{L(lang, 'hôte', 'host')}</span>}
      {seat.id === meId && <span className="online-seat__tag">{L(lang, 'vous', 'you')}</span>}
      {seat.isBot && seat.level && <span className="online-seat__tag">{levelLabel(lang, seat.level)}</span>}
      {seat.isBot && <span className="online-seat__tag">{L(lang, 'bot', 'bot')}</span>}
      {seat.connected === false && <span className="online-seat__tag online-seat__tag--warn">{L(lang, 'hors ligne', 'offline')}</span>}
    </>
  );
}

// ------------------------------------------------------------------ POKER

/** Tableau des cartes communes (composant séparé pour garder la clé par main). */
function PokerBoard({ poker, handNo }: { poker: PokerState; handNo: number }) {
  const lang = usePolish((s) => s.lang);
  if (poker.community.length === 0) {
    return <p className="online-muted" data-hand-no={handNo}>{L(lang, 'Aucune carte commune pour l’instant.', 'No community cards yet.')}</p>;
  }
  return (
    <div className="online-cards" data-hand-no={handNo}>
      {poker.community.map((c, i) => (
        <CardView key={`${poker.handNo ?? 0}-b-${i}`} card={c} />
      ))}
    </div>
  );
}

function pokerPhaseText(lang: Lang, poker: PokerState): string {
  if (poker.phase === 'complete') return L(lang, 'Main terminée', 'Hand over');
  if (poker.phase === 'waiting') return L(lang, 'En attente de la main…', 'Waiting for the hand…');
  return L(lang, 'Enchères en cours', 'Betting in progress');
}

function PokerTable({ table, poker, meId }: { table: TableState; poker: PokerState; meId: string }) {
  const lang = usePolish((s) => s.lang);
  const action = useOnlineStore((s) => s.action);
  const myIndex = poker.seats.findIndex((s) => s.id === meId);
  const mine = myIndex >= 0 ? poker.seats[myIndex] : undefined;
  const myTurn = poker.phase === 'betting' && poker.actor !== null && poker.actor === myIndex && !!mine && !mine.folded && !mine.allIn;
  const toCall = mine ? Math.max(0, (poker.currentBet ?? 0) - mine.bet) : 0;
  const canCheck = toCall <= 0;
  const minRaiseTo = Math.max(poker.minRaise ?? 0, (poker.currentBet ?? 0) + 1);
  const maxRaiseTo = mine ? mine.bet + mine.stack : 0;
  const canRaise = !!mine && !mine.allIn && !mine.folded && maxRaiseTo > (poker.currentBet ?? 0) && maxRaiseTo >= minRaiseTo;
  const [raiseTo, setRaiseTo] = useState(minRaiseTo);
  useEffect(() => {
    setRaiseTo((prev) => {
      const next = Math.min(Math.max(prev, minRaiseTo), Math.max(minRaiseTo, maxRaiseTo));
      return Number.isFinite(next) ? next : minRaiseTo;
    });
  }, [minRaiseTo, maxRaiseTo]);
  const actorSeat = poker.actor !== null ? poker.seats[poker.actor] : undefined;
  const result = poker.lastResult;

  const send = (act: string, payload: Record<string, unknown> = {}) => {
    void action(act, payload);
  };

  return (
    <div className="online-game" data-p2p-game="poker">
      <p className="online-game__status" data-testid="p2p-poker-status">
        {pokerPhaseText(lang, poker)} · {L(lang, 'Main', 'Hand')} #{poker.handNo} · {L(lang, 'Pot', 'Pot')} {jt(poker.pot)}
        {poker.phase === 'betting' && actorSeat && (
          <> · {actorSeat.id === meId ? `⚡ ${L(lang, 'À toi de jouer', 'Your turn')}` : `${L(lang, 'À', 'Turn:')} ${actorSeat.name}`}</>
        )}
      </p>

      <div className="online-board">
        <span className="online-eyebrow">{L(lang, 'Cartes communes', 'Community cards')}</span>
        <PokerBoard handNo={poker.handNo ?? 0} poker={poker} />
      </div>

      {result && (
        <div className="online-poker-result" data-testid="p2p-poker-result">
          <strong>
            {result.type === 'fold'
              ? L(lang, 'Victoire sans abattage', 'Win without showdown')
              : L(lang, 'Abattage', 'Showdown')}
            {' · '}
            {L(lang, 'Pot', 'Pot')} {jt(result.pot)}
          </strong>
          {result.winners.map((wid) => {
            const ws = poker.seats.find((s) => s.id === wid);
            return (
              <span key={wid}>
                🏆 {ws?.name ?? L(lang, 'Joueur', 'Player')} +{jt(result.payouts[wid] ?? 0)}
              </span>
            );
          })}
          {result.revealed.map((r) => {
            const rs = poker.seats.find((s) => s.id === r.id);
            return (
              <span key={`rev-${r.id}`} className="online-poker-result__hand">
                {rs?.name ?? L(lang, 'Joueur', 'Player')} : {r.hole.map((c) => `${c.r}${c.s}`).join(' ')} — {msg(lang, r.hand)}
              </span>
            );
          })}
          <span className="online-muted">{L(lang, 'Prochaine main dans quelques secondes…', 'Next hand in a few seconds…')}</span>
        </div>
      )}

      <div className="online-poker-seats">
        {poker.seats.map((seat) => (
          <PokerSeatCard key={seat.id} seat={seat} meId={meId} hostId={table.hostId} isTurn={poker.phase === 'betting' && poker.actor === seat.seat} />
        ))}
      </div>

      {mine && (
        <div className="online-poker-actions" data-testid="p2p-poker-actions">
          {myTurn ? (
            <>
              <p className="online-game__status">
                {L(lang, 'À toi', 'Your move')} · {L(lang, 'à suivre', 'to call')} {jt(toCall)} · {L(lang, 'tapis', 'stack')} {jt(mine.stack)}
              </p>
              <div className="online-actions">
                <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-poker-fold" onClick={() => send('poker:fold')}>
                  {L(lang, 'Se coucher', 'Fold')}
                </button>
                {canCheck ? (
                  <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-poker-check" onClick={() => send('poker:check')}>
                    {L(lang, 'Parole', 'Check')}
                  </button>
                ) : (
                  <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-poker-call" onClick={() => send('poker:call')}>
                    {L(lang, 'Suivre', 'Call')} {jt(toCall)}
                  </button>
                )}
                <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-poker-allin" disabled={mine.stack <= 0} onClick={() => send('poker:allin')}>
                  {L(lang, 'Tapis', 'All-in')} {jt(mine.stack)}
                </button>
              </div>
              {canRaise && (
                <div className="online-row p2p-raise-row">
                  <label className="online-field online-field--inline">
                    <span>{L(lang, 'Relancer à (JT)', 'Raise to (JT)')}</span>
                    <input
                      className="online-input online-input--num"
                      type="number"
                      data-testid="p2p-poker-raise-to"
                      min={minRaiseTo}
                      max={maxRaiseTo}
                      step={10}
                      value={raiseTo}
                      onChange={(e) => setRaiseTo(Math.trunc(Number(e.target.value) || minRaiseTo))}
                      onKeyDown={(e) => e.stopPropagation()}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn--gold btn--compact"
                    data-testid="p2p-poker-raise"
                    onClick={() => {
                      const to = Math.min(Math.max(Math.trunc(raiseTo), minRaiseTo), maxRaiseTo);
                      send('poker:raise', { amount: to });
                    }}
                  >
                    {L(lang, 'Relancer', 'Raise')}
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="online-muted" data-testid="p2p-poker-wait">
              {mine.folded
                ? L(lang, 'Tu es couché pour cette main. Attends la fin de la main.', 'You folded this hand. Wait for the hand to finish.')
                : mine.allIn
                  ? L(lang, 'Tu es à tapis : la suite se joue toute seule.', 'You are all-in: the rest plays out automatically.')
                  : poker.phase === 'betting' && actorSeat
                    ? L(lang, `En attente de ${actorSeat.name}…`, `Waiting for ${actorSeat.name}…`)
                    : L(lang, 'En attente de la prochaine action…', 'Waiting for the next action…')}
            </p>
          )}
        </div>
      )}
      {!mine && (
        <p className="online-muted" data-testid="p2p-poker-wait">
          {L(lang, 'Tu n’as pas de siège dans cette main : tu regardes la table.', 'You have no seat in this hand: you are watching the table.')}
        </p>
      )}
    </div>
  );
}

function PokerSeatCard({ seat, meId, hostId, isTurn }: { seat: PokerSeatState; meId: string; hostId?: string | null; isTurn: boolean }) {
  const lang = usePolish((s) => s.lang);
  const handNo = useOnlineStore((s) => s.table?.poker?.handNo ?? 0);
  const known = seat.hole.length > 0;
  return (
    <div
      className={`online-poker-seat${isTurn ? ' online-poker-seat--turn' : ''}${seat.folded ? ' online-poker-seat--folded' : ''}`}
      data-testid={`p2p-seat-${seat.seat}`}
      data-seat-id={seat.id}
    >
      <div className="online-poker-seat__top">
        <span className="online-poker-seat__name">
          {seat.name}
          <PlayerTags seat={seat} meId={meId} hostId={hostId} lang={lang} />
        </span>
        <span className="online-poker-seat__stack" data-testid={`p2p-stack-${seat.name}`}>{jt(seat.stack)}</span>
      </div>
      <div className="online-cards">
        {known
          ? seat.hole.map((c, i) => <CardView key={`${handNo}-h-${i}`} card={c} />)
          : !seat.folded && !seat.allIn
            ? [0, 1].map((i) => <CardView key={`${handNo}-h-${i}`} hidden />)
            : null}
      </div>
      <div className="online-poker-seat__bet">
        {seat.bet > 0 ? `${L(lang, 'Mise', 'Bet')} : ${jt(seat.bet)}` : ''}
        {seat.folded ? ` · ${L(lang, 'couché', 'folded')}` : seat.allIn ? ` · ${L(lang, 'tapis', 'all-in')}` : ''}
      </div>
    </div>
  );
}

// --------------------------------------------------------------- BLACKJACK

function handTotal(cards: Card[]): number {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.r === 'A') {
      aces++;
      total += 11;
    } else if (c.r === 'K' || c.r === 'Q' || c.r === 'J' || c.r === '10') total += 10;
    else total += Number(c.r) || 0;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return total;
}

function bjOutcomeLabel(lang: Lang, hand: BjHand): string {
  switch (hand.outcome) {
    case 'blackjack': return L(lang, 'Blackjack !', 'Blackjack!');
    case 'win': return L(lang, 'Gagné', 'Won');
    case 'push': return L(lang, 'Égalité', 'Push');
    case 'lose': return L(lang, 'Perdu', 'Lost');
    default: return hand.done ? L(lang, 'Terminé', 'Done') : L(lang, 'En jeu', 'Playing');
  }
}

function BlackjackHandView({
  hand,
  name,
  avatar,
  active,
  me,
  hostId,
  id,
  lang,
}: {
  hand?: BjHand;
  name: string;
  avatar: string;
  active: boolean;
  me: boolean;
  hostId?: string | null;
  id?: string;
  lang: Lang;
}) {
  const meId = useOnlineStore((s) => s.me.id);
  const cards = hand?.cards ?? [];
  const total = handTotal(cards);
  const tags = { id, connected: true as const };
  return (
    <div className={`online-hand${active ? ' online-hand--active' : ''}`} data-testid={`p2p-bj-player-${name}`}>
      <div className="online-poker-seat__top">
        <span className="online-poker-seat__name">
          <AvatarBadge avatar={avatar} size={22} /> {name}
          <PlayerTags seat={{ ...tags, isBot: id?.startsWith('bot-') }} meId={meId} hostId={hostId} lang={lang} />
        </span>
        <span className="online-hand__label">
          {hand ? `${L(lang, 'Mise', 'Bet')} ${jt(hand.bet)}` : L(lang, 'Pas de mise', 'No bet')}
        </span>
      </div>
      {hand ? (
        <>
          <div className="online-cards">
            {cards.map((c, i) => (
              <CardView key={`${id ?? name}-c-${i}`} card={c} />
            ))}
            <span className="online-hand__total" data-testid={`p2p-bj-total-${name}`}>{cards.length > 0 ? total : '—'}</span>
          </div>
          <span className="online-muted">
            {bjOutcomeLabel(lang, hand)}
            {hand.returned > 0 ? ` · ${L(lang, 'retour', 'returned')} ${jt(hand.returned)}` : ''}
            {me && active ? ` · ${L(lang, 'à toi', 'your turn')}` : ''}
          </span>
        </>
      ) : (
        <span className="online-muted">{L(lang, 'En attente de sa mise…', 'Waiting for their bet…')}</span>
      )}
    </div>
  );
}

function BlackjackTable({ table, meId }: { table: TableState; meId: string; hostId?: string | null }) {
  const lang = usePolish((s) => s.lang);
  const bj = table.blackjack;
  const action = useOnlineStore((s) => s.action);
  const [bet, setBet] = useState(50);
  if (!bj) return null;
  const humans = table.seats.filter((s): s is NonNullable<typeof s> => !!s && !s.isBot);
  const mySeat = table.seats.find((s) => s?.id === meId) ?? null;
  const myStack = mySeat?.stack ?? 0;
  const myHand = bj.hands[meId];
  const myActive = bj.phase === 'player' && bj.actor === meId;
  const phase = bj.phase;
  const dealerTotal = handTotal(bj.dealer);
  const hideHole = phase === 'player' || phase === 'betting';
  const clampBet = (n: number) => Math.max(table.minBet, Math.min(table.maxBet, Math.min(Math.max(0, myStack), Math.round(n) || 0)));
  const canBet = phase === 'betting' && !myHand && myStack >= table.minBet;
  const send = (act: string, payload: Record<string, unknown> = {}) => {
    void action(act, payload);
  };
  const myActionText =
    phase === 'betting'
      ? L(lang, 'Place ta mise d’entraînement', 'Place your practice bet')
      : phase === 'player'
        ? bj.actor
          ? `${L(lang, 'Au tour de', 'Turn:')} ${table.seats.find((s) => s?.id === bj.actor)?.name ?? '…'}`
          : L(lang, 'Distribution…', 'Dealing…')
        : phase === 'dealer'
          ? L(lang, 'La banque joue…', 'Dealer plays…')
          : phase === 'result'
            ? L(lang, 'Résultats de la manche', 'Round results')
            : L(lang, 'Manche terminée', 'Round over');

  return (
    <div className="online-game" data-p2p-game="blackjack">
      <p className="online-game__status" data-testid="p2p-bj-status">{myActionText}</p>

      <div className="online-board p2p-bj-dealer">
        <span className="online-eyebrow">{L(lang, 'Banque', 'Dealer')}</span>
        <div className="online-cards">
          {bj.dealer.map((c, i) => (
            <CardView key={`dealer-${i}`} card={c} hidden={hideHole && i > 0} />
          ))}
          <span className="online-hand__total" data-testid="p2p-bj-dealer-total">
            {bj.dealer.length === 0 ? '—' : hideHole ? `${handTotal(bj.dealer.slice(0, 1))} + ?` : dealerTotal}
          </span>
        </div>
      </div>

      <div className="online-hands">
        {humans.map((h) => (
          <BlackjackHandView
            key={h.id ?? h.index}
            id={h.id}
            name={h.name}
            avatar={h.avatar}
            hand={h.id ? bj.hands[h.id] : undefined}
            active={bj.phase === 'player' && bj.actor === h.id}
            me={h.id === meId}
            hostId={table.hostId}
            lang={lang}
          />
        ))}
      </div>

      {phase === 'betting' && (
        <div className="online-poker-actions" data-testid="p2p-bj-bet-panel">
          {myHand ? (
            <p className="online-game__status" data-testid="p2p-bj-bet-placed">
              {L(lang, `Mise placée : ${jt(myHand.bet)} — en attente des autres joueurs ou de la distribution…`, `Bet placed: ${jt(myHand.bet)} — waiting for other players or the deal…`)}
            </p>
          ) : canBet ? (
            <>
              <div className="online-chips">
                {[10, 50, 100, 250].map((v) => (
                  <button
                    key={v}
                    type="button"
                    className={`online-chip${bet === v ? ' online-chip--on' : ''}`}
                    disabled={v > myStack}
                    onClick={() => setBet(clampBet(v))}
                  >
                    {jt(v)}
                  </button>
                ))}
              </div>
              <div className="online-row">
                <label className="online-field online-field--inline">
                  <span>{L(lang, 'Mise (jetons d’entraînement)', 'Bet (practice chips)')}</span>
                  <input
                    className="online-input online-input--num"
                    type="number"
                    data-testid="p2p-bj-bet-input"
                    min={table.minBet}
                    max={Math.min(table.maxBet, myStack)}
                    step={10}
                    value={bet}
                    onChange={(e) => setBet(clampBet(Number(e.target.value)))}
                    onKeyDown={(e) => e.stopPropagation()}
                  />
                </label>
                <button
                  type="button"
                  className="btn btn--gold btn--compact"
                  data-testid="p2p-bj-bet"
                  onClick={() => send('bj:bet', { amount: clampBet(bet) })}
                >
                  {L(lang, `Miser ${jt(clampBet(bet))}`, `Bet ${jt(clampBet(bet))}`)}
                </button>
              </div>
              <p className="online-muted">
                {L(lang, `Mise de ${table.minBet} à ${table.maxBet} JT. Le temps de mise est limité, la manche se lance ensuite automatiquement.`, `Bet from ${table.minBet} to ${table.maxBet} JT. Betting time is limited, then the round starts automatically.`)}
              </p>
            </>
          ) : (
            <p className="online-muted">{L(lang, 'Jetons d’entraînement en cours de recharge…', 'Practice chips are being refilled…')}</p>
          )}
        </div>
      )}

      {phase === 'player' && myHand && (
        <div className="online-poker-actions" data-testid="p2p-bj-actions">
          {myActive ? (
            <div className="online-actions">
              <button type="button" className="btn btn--gold btn--compact" data-testid="p2p-bj-hit" onClick={() => send('bj:hit')}>
                {L(lang, 'Tirer', 'Hit')}
              </button>
              <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-bj-stand" onClick={() => send('bj:stand')}>
                {L(lang, 'Rester', 'Stand')}
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--compact"
                data-testid="p2p-bj-double"
                disabled={myHand.cards.length !== 2 || myHand.doubled || myStack < myHand.bet}
                onClick={() => send('bj:double')}
              >
                {L(lang, 'Doubler', 'Double')}
              </button>
            </div>
          ) : (
            <p className="online-muted" data-testid="p2p-bj-wait">
              {myHand.done
                ? L(lang, 'Ta main est terminée. En attente des autres joueurs…', 'Your hand is done. Waiting for the other players…')
                : L(lang, 'En attente de ton tour…', 'Waiting for your turn…')}
            </p>
          )}
        </div>
      )}

      {phase === 'result' && (
        <div className="online-poker-result" data-testid="p2p-bj-result">
          <strong>
            {L(lang, 'Banque', 'Dealer')} : {dealerTotal}
            {dealerTotal > 21 ? ` — ${L(lang, 'la banque saute !', 'dealer busts!')}` : ''}
          </strong>
          {humans.map((h) => {
            const hand = h.id ? bj.hands[h.id] : undefined;
            if (!hand) return null;
            return (
              <span key={`res-${h.id ?? h.index}`}>
                {h.name} : {handTotal(hand.cards)} — {bjOutcomeLabel(lang, hand)}
                {hand.returned > 0 ? ` (+${jt(hand.returned)})` : ''}
              </span>
            );
          })}
          <span className="online-muted">{L(lang, 'Nouvelle manche dans quelques secondes…', 'Next round in a few seconds…')}</span>
        </div>
      )}

      {phase === 'dealer' && (
        <p className="online-muted">{L(lang, 'La banque tire ses cartes…', 'The dealer draws…')}</p>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ TABLE

function tableStatusText(lang: Lang, table: TableState): string {
  const n = table.seats.filter((s) => s && !s.isBot).length;
  if (table.game === 'poker') {
    return L(lang, `Poker entre amis · ${n} joueur${n > 1 ? 's' : ''} · jetons d’entraînement`, `Poker with friends · ${n} player${n > 1 ? 's' : ''} · practice chips`);
  }
  return L(lang, `Blackjack entre amis · ${n} joueur${n > 1 ? 's' : ''} · jetons d’entraînement`, `Blackjack with friends · ${n} player${n > 1 ? 's' : ''} · practice chips`);
}

export default function OnlineTable() {
  const lang = usePolish((s) => s.lang);
  const table = useOnlineStore((s) => s.table);
  const me = useOnlineStore((s) => s.me);
  const mode = useOnlineStore((s) => s.mode);
  const hostLeft = useOnlineStore((s) => s.hostLeft);
  const hostLeftReason = useOnlineStore((s) => s.hostLeftReason);
  const tableChat = useOnlineStore((s) => s.tableChat);
  const sendTableChat = useOnlineStore((s) => s.sendTableChat);
  const leaveTable = useOnlineStore((s) => s.leaveTable);
  const clearHostLeft = useOnlineStore((s) => s.clearHostLeft);
  const p2pStatus = useOnlineStore((s) => s.p2pStatus);
  const mySeat = useMemo(() => table?.seats.find((s) => s?.id === me.id) ?? null, [table, me.id]);

  if (!table) return null;
  const game: P2PGame = table.game;
  const disconnected = mode === 'guest' && p2pStatus !== 'connected';
  const finished = table.phase === 'finished';

  return (
    <div
      className="online-table"
      role="dialog"
      aria-modal="true"
      aria-label={L(lang, `Table entre amis : ${game === 'poker' ? 'Poker' : 'Blackjack'} (entraînement)`, `Table with friends: ${game === 'poker' ? 'Poker' : 'Blackjack'} (practice)`)}
      data-p2p-table={game}
    >
      <div className="online-table__card">
        <div className="online-table__head">
          <div>
            <p className="online-eyebrow">{L(lang, 'Multi entre amis · sans serveur', 'Play with friends · serverless')}</p>
            <h2 className="online-title">{tableStatusText(lang, table)}</h2>
            <div className="online-table__meta">
              <span className="online-seat">{L(lang, 'Salle', 'Room')} <strong data-testid="p2p-table-code">{table.code}</strong></span>
              <span className="online-seat p2p-training-pill">🎲 {L(lang, 'Jetons d’entraînement', 'Practice chips')}</span>
              <span className="online-table__balance" data-testid="p2p-my-stack">
                {L(lang, 'Ta cave', 'Your stack')} : {jt(mySeat?.stack ?? 0)}
              </span>
              <TimerChip table={table} />
            </div>
          </div>
          <div className="online-actions">
            <button type="button" className="btn btn--ghost btn--compact" data-testid="p2p-leave-table" onClick={() => leaveTable()}>
              {L(lang, 'Quitter la table', 'Leave table')}
            </button>
          </div>
        </div>
        <p className="online-muted p2p-table-note">
          {L(lang, 'Aucun RC réel en jeu : ces jetons d’entraînement sont remis à 1 000 à chaque nouvelle session et ton solde solo n’est jamais modifié.', 'No real RC at stake: these practice chips reset to 1,000 each new session and your solo balance is never changed.')}
        </p>

        <div className="online-table__body">
          <div className="online-table__game">
            {game === 'poker' && table.poker ? (
              <PokerTable table={table} poker={table.poker} meId={me.id} />
            ) : game === 'blackjack' ? (
              <BlackjackTable table={table} meId={me.id} hostId={table.hostId} />
            ) : (
              <p className="online-muted">{L(lang, 'En attente de la partie…', 'Waiting for the game…')}</p>
            )}
          </div>
          <aside className="online-table__side">
            <ChatBox
              title={L(lang, 'Chat de la table', 'Table chat')}
              messages={tableChat}
              disabled={disconnected}
              meId={me.id}
              onSend={sendTableChat}
            />
            <div className="p2p-table-players">
              {table.seats.filter((s): s is NonNullable<typeof s> => !!s).map((s) => (
                <span key={s.id ?? s.index} className={`online-seat${s.connected ? '' : ' online-seat--off'}`}>
                  <AvatarBadge avatar={s.avatar} size={20} /> {s.name}
                  <PlayerTags seat={s} meId={me.id} hostId={table.hostId} lang={lang} />
                </span>
              ))}
            </div>
          </aside>
        </div>
      </div>

      {hostLeft && (
        <div className="p2p-overlay" role="alertdialog" aria-modal="true" aria-label={L(lang, 'L’hôte a quitté la table', 'The host left the table')}>
          <div className="p2p-overlay__card">
            <h2 className="online-title">{L(lang, 'L’hôte a quitté la table', 'The host left the table')}</h2>
            <p className="online-text">{msg(lang, hostLeftReason || 'La session d’entraînement est terminée.')}</p>
            <p className="online-muted">
              {L(lang, 'Sans serveur, la table vit dans le navigateur de l’hôte : quand il part ou ferme l’onglet, la partie s’arrête. Aucun solde solo n’a été touché.', 'With no server, the table lives in the host’s browser: when they leave or close the tab, the game stops. No solo balance was touched.')}
            </p>
            <button type="button" className="btn btn--gold" data-testid="p2p-host-left-close" onClick={() => clearHostLeft()}>
              {L(lang, 'Retour au salon', 'Back to the lobby')}
            </button>
          </div>
        </div>
      )}

      {!hostLeft && finished && (
        <div className="p2p-overlay" role="alertdialog" aria-modal="true" aria-label={L(lang, 'Session terminée', 'Session over')}>
          <div className="p2p-overlay__card">
            <h2 className="online-title">{L(lang, 'Session d’entraînement terminée', 'Practice session over')}</h2>
            <p className="online-text">
              {L(lang, 'Il faut au moins deux joueurs avec des jetons pour continuer. Tes jetons d’entraînement seront remis à 1 000 à la prochaine session.', 'At least two players with chips are needed to continue. Your practice chips will reset to 1,000 next session.')}
            </p>
            <button type="button" className="btn btn--gold" onClick={() => leaveTable()}>
              {L(lang, 'Fermer la table', 'Close table')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
