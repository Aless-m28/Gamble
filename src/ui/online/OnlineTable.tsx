import { useEffect, useState } from 'react';
import { avatarAccent, rc } from '../../net/onlineLogic';
import {
  useOnlineStore,
  type BaccaratRound,
  type BjHand,
  type CrapsRound,
  type PokerState,
  type RouletteRound,
  type SeatInfo,
  type TableState,
} from '../../net/onlineStore';
import { L, msg, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { AvatarBadge, CardView, ChatBox, gameLabel, levelLabel } from './parts';

const CHIPS = [10, 25, 50, 100, 250, 500];

function useRemaining(table: TableState, receivedAt: number): number {
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    const compute = () => {
      if (table.deadline === null) {
        setRemaining(0);
        return;
      }
      const estimatedServerNow = table.now + (Date.now() - receivedAt);
      setRemaining(Math.max(0, Math.ceil((table.deadline - estimatedServerNow) / 1000)));
    };
    compute();
    const id = window.setInterval(compute, 400);
    return () => window.clearInterval(id);
  }, [table.deadline, table.now, receivedAt]);
  return remaining;
}

function CompactChips({ value, onChange, min, max, disabled }: { value: number; onChange: (v: number) => void; min: number; max: number; disabled?: boolean }) {
  const options = CHIPS.filter((c) => c >= min && c <= max);
  const list = options.length > 0 ? options : [min];
  const current = Math.max(min, Math.min(max, value));
  return (
    <div className="online-chips">
      {list.map((c) => (
        <button
          key={c}
          type="button"
          className={`online-chip${current === c ? ' online-chip--on' : ''}`}
          onClick={() => onChange(c)}
          disabled={disabled}
        >
          {rc(c)}
        </button>
      ))}
      <button type="button" className="online-chip" onClick={() => onChange(Math.max(min, Math.min(max, current * 2)))} disabled={disabled}>
        ×2
      </button>
    </div>
  );
}

function SeatStrip({ table }: { table: TableState }) {
  const lang = usePolish((s) => s.lang);
  const meId = useOnlineStore((s) => s.profile?.id);
  return (
    <div className="online-seats">
      {table.seats.map((seat, i) =>
        seat ? (
          <div key={i} className={`online-seat${!seat.connected ? ' online-seat--off' : ''}`}>
            <AvatarBadge avatar={seat.avatar} size={26} />
            <span className="online-seat__name">
              {seat.name}
              {seat.isBot ? ' 🤖' : ''}
            </span>
            {seat.isBot && seat.level && <span className="online-seat__tag">{levelLabel(lang, seat.level)}</span>}
            {table.game === 'poker' && table.mode === 'sng' && seat.id === meId && <span className="online-seat__tag">{L(lang, 'vous', 'you')}</span>}
          </div>
        ) : (
          <div key={i} className="online-seat online-seat--empty">
            {L(lang, 'libre', 'open')}
          </div>
        ),
      )}
    </div>
  );
}

// ------------------------------------------------------------------ ROULETTE
function RouletteView({ table, meId, balance }: { table: TableState; meId: string; balance: number }) {
  const lang = usePolish((s) => s.lang);
  const round = table.round as RouletteRound | null | undefined;
  const result = round?.result ?? null;
  const myBets = round?.bets?.[meId] ?? [];
  const [amount, setAmount] = useState(Math.max(table.minBet, Math.min(50, table.maxBet)));
  const [number, setNumber] = useState(17);
  const betting = table.phase === 'betting';
  const act = useOnlineStore((s) => s.action);
  const myPayout = result?.payouts?.[meId];
  const zones: Array<{ label: string; type: string; selector: number; className?: string }> = [
    { label: L(lang, 'Rouge', 'Red'), type: 'red', selector: 0, className: 'zone--red' },
    { label: L(lang, 'Noir', 'Black'), type: 'black', selector: 0, className: 'zone--black' },
    { label: L(lang, 'Pair', 'Even'), type: 'even', selector: 0 },
    { label: L(lang, 'Impair', 'Odd'), type: 'odd', selector: 0 },
    { label: '1–18', type: 'low', selector: 0 },
    { label: '19–36', type: 'high', selector: 0 },
    { label: L(lang, 'Douzaine 1', 'Dozen 1'), type: 'dozen', selector: 1 },
    { label: L(lang, 'Douzaine 2', 'Dozen 2'), type: 'dozen', selector: 2 },
    { label: L(lang, 'Douzaine 3', 'Dozen 3'), type: 'dozen', selector: 3 },
    { label: L(lang, 'Colonne 1', 'Column 1'), type: 'column', selector: 1 },
    { label: L(lang, 'Colonne 2', 'Column 2'), type: 'column', selector: 2 },
    { label: L(lang, 'Colonne 3', 'Column 3'), type: 'column', selector: 3 },
  ];
  const stake = Math.max(table.minBet, Math.min(table.maxBet, Math.min(amount, balance)));
  return (
    <div className="online-game">
      <p className="online-game__status">
        {betting ? L(lang, 'Mises ouvertes', 'Betting open') : L(lang, 'Résultat', 'Result')} · {table.name}
      </p>
      <CompactChips value={amount} onChange={setAmount} min={table.minBet} max={Math.max(table.minBet, Math.min(table.maxBet, balance))} disabled={!betting} />
      {betting && (
        <div className="online-zones">
          {zones.map((z) => (
            <button key={z.label} type="button" className={`online-zone ${z.className ?? ''}`} onClick={() => void act('roulette:bet', { type: z.type, selector: z.selector, amount: stake })}>
              {z.label}
              <small>{rc(stake)}</small>
            </button>
          ))}
          <span className="online-plein">
            <input className="online-input online-input--num" type="number" min={0} max={36} value={number} onChange={(e) => setNumber(Math.max(0, Math.min(36, Math.trunc(Number(e.target.value) || 0))))} />
            <button type="button" className="online-zone" onClick={() => void act('roulette:bet', { type: 'straight', selector: number, amount: stake })}>
              {L(lang, 'Plein', 'Straight')} {number}
              <small>{rc(stake)}</small>
            </button>
          </span>
        </div>
      )}
      {myBets.length > 0 && (
        <div className="online-bets">
          <span>{L(lang, 'Vos mises :', 'Your bets:')}</span>
          {myBets.map((b, i) => (
            <span key={i} className="online-chip online-chip--static">
              {b.type} {b.type === 'straight' ? b.numbers.join(',') : ''} · {rc(b.amount)}
            </span>
          ))}
          {betting && (
            <button type="button" className="btn btn--ghost btn--compact" onClick={() => void act('roulette:undo')}>
              {L(lang, 'Annuler la dernière', 'Undo last bet')}
            </button>
          )}
        </div>
      )}
      {result && (
        <div className="online-result">
          <span className={`online-number online-number--${result.color}`}>{result.number}</span>
          <span>
            {result.color === 'red' ? L(lang, 'Rouge', 'Red') : result.color === 'black' ? L(lang, 'Noir', 'Black') : L(lang, 'Zéro', 'Zero')}
            {myPayout ? L(lang, ` · vous : ${rc(myPayout.returned ?? 0)} rendus (${(myPayout.net ?? 0) >= 0 ? '+' : ''}${Math.round(myPayout.net ?? 0)} RC)`, ` · you: ${rc(myPayout.returned ?? 0)} returned (${(myPayout.net ?? 0) >= 0 ? '+' : ''}${Math.round(myPayout.net ?? 0)} RC)`) : ''}
          </span>
        </div>
      )}
      {table.history.length > 0 && (
        <div className="online-history">
          {[...table.history].reverse().map((n, i) => (
            <span key={i} className={`online-number online-number--sm online-number--${n === 0 ? 'green' : [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36].includes(Number(n)) ? 'red' : 'black'}`}>
              {n}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ BACCARAT
function BaccaratView({ table, meId, balance }: { table: TableState; meId: string; balance: number }) {
  const lang = usePolish((s) => s.lang);
  const round = table.round as BaccaratRound | null | undefined;
  const result = round?.result ?? null;
  const mine = round?.bets?.[meId];
  const [amount, setAmount] = useState(Math.max(table.minBet, Math.min(50, table.maxBet)));
  const betting = table.phase === 'betting';
  const act = useOnlineStore((s) => s.action);
  const stake = Math.max(table.minBet, Math.min(table.maxBet, Math.min(amount, balance)));
  const labels: Record<string, string> = { player: L(lang, 'Joueur', 'Player'), banker: L(lang, 'Banque', 'Banker'), tie: L(lang, 'Égalité', 'Tie') };
  const myPayout = result?.payouts?.[meId];
  return (
    <div className="online-game">
      <p className="online-game__status">{betting ? L(lang, 'Mises ouvertes', 'Betting open') : L(lang, 'Résultat', 'Result')} · {table.name} · {L(lang, 'Banque : commission 5 %', 'Banker: 5% commission')}</p>
      <CompactChips value={amount} onChange={setAmount} min={table.minBet} max={Math.max(table.minBet, Math.min(table.maxBet, balance))} disabled={!betting} />
      {betting && (
        <div className="online-zones online-zones--three">
          {(['player', 'banker', 'tie'] as const).map((on) => (
            <button key={on} type="button" className={`online-zone online-zone--big${on === 'player' ? ' zone--red' : on === 'banker' ? ' zone--black' : ' zone--green'}`} onClick={() => void act('bet', { on, amount: stake })}>
              {labels[on]}
              <small>{rc(stake)}</small>
            </button>
          ))}
        </div>
      )}
      {mine && (mine.player > 0 || mine.banker > 0 || mine.tie > 0) && (
        <div className="online-bets">
          <span>{L(lang, 'Vos mises :', 'Your bets:')}</span>
          {mine.player > 0 && <span className="online-chip online-chip--static">{L(lang, 'Joueur', 'Player')} · {rc(mine.player)}</span>}
          {mine.banker > 0 && <span className="online-chip online-chip--static">{L(lang, 'Banque', 'Banker')} · {rc(mine.banker)}</span>}
          {mine.tie > 0 && <span className="online-chip online-chip--static">{L(lang, 'Égalité', 'Tie')} · {rc(mine.tie)}</span>}
        </div>
      )}
      {result && (
        <div className="online-result online-result--cards">
          <div className="online-hand">
            <span className="online-hand__label">{L(lang, 'Joueur', 'Player')} · {result.playerTotal}</span>
            <div className="online-cards">
              {result.player.map((c, i) => (
                <CardView key={i} card={c} />
              ))}
            </div>
          </div>
          <div className="online-hand">
            <span className="online-hand__label">{L(lang, 'Banque', 'Banker')} · {result.bankerTotal}</span>
            <div className="online-cards">
              {result.banker.map((c, i) => (
                <CardView key={i} card={c} />
              ))}
            </div>
          </div>
          <p className="online-result__text">
            {result.outcome === 'player' ? L(lang, 'Le Joueur gagne', 'Player wins') : result.outcome === 'banker' ? L(lang, 'La Banque gagne', 'Banker wins') : L(lang, 'Égalité', 'Tie')}
            {myPayout ? L(lang, ` · vous : ${rc(myPayout.returned ?? 0)} rendus (${(myPayout.net ?? 0) >= 0 ? '+' : ''}${Math.round(myPayout.net ?? 0)} RC)`, ` · you: ${rc(myPayout.returned ?? 0)} returned (${(myPayout.net ?? 0) >= 0 ? '+' : ''}${Math.round(myPayout.net ?? 0)} RC)`) : ''}
          </p>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ CRAPS
const CRAPS_EVENTS: Record<string, string> = {
  'pass-win': 'Pass gagne', 'pass-lose': 'Pass perd', 'dont-push': 'Don’t Pass poussé (12)', 'point-etabli': 'Point établi',
  'pass-win-point': 'Point touché : Pass gagne', 'seven-out': 'Sept : Don’t Pass gagne', relance: 'Relance',
};
const CRAPS_EVENTS_EN: Record<string, string> = {
  'pass-win': 'Pass wins', 'pass-lose': 'Pass loses', 'dont-push': 'Don’t Pass pushed (12)', 'point-etabli': 'Point established',
  'pass-win-point': 'Point hit: Pass wins', 'seven-out': 'Seven: Don’t Pass wins', relance: 'New come-out roll',
};
function crapsEvent(lang: Lang, key: string): string {
  return lang === 'en' ? CRAPS_EVENTS_EN[key] ?? key : CRAPS_EVENTS[key] ?? key;
}

function CrapsView({ table, meId, balance }: { table: TableState; meId: string; balance: number }) {
  const lang = usePolish((s) => s.lang);
  const round = table.round as CrapsRound | null | undefined;
  const result = round?.result ?? null;
  const [amount, setAmount] = useState(Math.max(table.minBet, Math.min(50, table.maxBet)));
  const betting = table.phase === 'betting';
  const act = useOnlineStore((s) => s.action);
  const stake = Math.max(table.minBet, Math.min(table.maxBet, Math.min(amount, balance)));
  const point = round?.crapsPhase === 'point' ? round.point : null;
  const myBets = round?.bets?.[meId];
  const myPayout = result?.payouts?.[meId];
  return (
    <div className="online-game">
      <p className="online-game__status">
        {betting ? L(lang, 'Mises ouvertes', 'Betting open') : L(lang, 'Lancer', 'Roll')} · {point ? L(lang, `Point : ${point}`, `Point: ${point}`) : 'Come-out'} · {table.name}
      </p>
      <CompactChips value={amount} onChange={setAmount} min={table.minBet} max={Math.max(table.minBet, Math.min(table.maxBet, balance))} disabled={!betting} />
      {betting && (
        <div className="online-zones online-zones--three">
          <button type="button" className="online-zone online-zone--big zone--green" onClick={() => void act('bet', { on: 'pass', amount: stake })}>
            Pass line
            <small>{rc(stake)}</small>
          </button>
          <button type="button" className="online-zone online-zone--big zone--black" onClick={() => void act('bet', { on: 'dontPass', amount: stake })}>
            Don’t Pass
            <small>{rc(stake)}</small>
          </button>
        </div>
      )}
      {myBets && (myBets.pass > 0 || myBets.dontPass > 0) && (
        <div className="online-bets">
          <span>{L(lang, 'En jeu :', 'In play:')}</span>
          {myBets.pass > 0 && <span className="online-chip online-chip--static">Pass · {rc(myBets.pass)}</span>}
          {myBets.dontPass > 0 && <span className="online-chip online-chip--static">Don’t Pass · {rc(myBets.dontPass)}</span>}
        </div>
      )}
      {result && (
        <div className="online-result">
          <span className="online-dice" aria-label={L(lang, `Dés ${result.dice[0]} et ${result.dice[1]}`, `Dice ${result.dice[0]} and ${result.dice[1]}`)}>
            {result.dice.map((d, i) => (
              <span key={i} className="online-die">{'⚀⚁⚂⚃⚄⚅'[d - 1]}</span>
            ))}
          </span>
          <span>
            {L(lang, 'Total', 'Total')} {result.total} · {result.events.map((e) => crapsEvent(lang, e)).join(', ')}
            {myPayout ? L(lang, ` · vous : ${rc(myPayout.returned ?? 0)} rendus`, ` · you: ${rc(myPayout.returned ?? 0)} returned`) : ''}
          </span>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ BLACKJACK
function BlackjackView({ table, meId, balance }: { table: TableState; meId: string; balance: number }) {
  const lang = usePolish((s) => s.lang);
  const bj = table.blackjack;
  const [amount, setAmount] = useState(Math.max(table.minBet, Math.min(50, table.maxBet)));
  const act = useOnlineStore((s) => s.action);
  const me = useOnlineStore((s) => s.profile);
  const nameOf = (id: string) => (id === meId ? L(lang, 'Vous', 'You') : table.seats.find((s) => s?.id === id)?.name ?? L(lang, 'Joueur', 'Player'));
  const myHand: BjHand | undefined = bj?.hands?.[meId];
  const betting = table.phase === 'betting';
  const myTurn = table.phase === 'player' && bj?.actor === meId && !!myHand && !myHand.done;
  const dealerTotal = bj && bj.dealer.length > 0 ? handTotal(bj.dealer) : 0;
  const stake = Math.max(table.minBet, Math.min(table.maxBet, Math.min(amount, balance)));
  const outcomeLabel: Record<string, string> = { win: L(lang, 'Gagné', 'Win'), lose: L(lang, 'Perdu', 'Loss'), push: L(lang, 'Égalité', 'Push'), blackjack: 'Blackjack !' };
  return (
    <div className="online-game">
      <p className="online-game__status">{betting ? L(lang, 'Placez votre mise', 'Place your bet') : myTurn ? L(lang, 'À vous de jouer', 'Your turn') : L(lang, 'Manche en cours', 'Hand in progress')} · {table.name}</p>
      <div className="online-hand">
        <span className="online-hand__label">{L(lang, 'Croupier', 'Dealer')} {bj && bj.dealer.length > 0 ? `· ${dealerTotal}` : ''}</span>
        <div className="online-cards">
          {(bj?.dealer ?? []).map((c, i) => (
            <CardView key={i} card={c} />
          ))}
        </div>
      </div>
      {betting && (
        <>
          <CompactChips value={amount} onChange={setAmount} min={table.minBet} max={Math.max(table.minBet, Math.min(table.maxBet, balance))} />
          <button type="button" className="btn btn--gold" disabled={!!myHand} onClick={() => void act('bj:bet', { amount: stake })}>
            {myHand ? L(lang, `Mise placée : ${rc(myHand.bet)}`, `Bet placed: ${rc(myHand.bet)}`) : L(lang, `Miser ${rc(stake)}`, `Bet ${rc(stake)}`)}
          </button>
        </>
      )}
      <div className="online-hands">
        {Object.entries(bj?.hands ?? {}).map(([id, h]) => (
          <div key={id} className={`online-hand${bj?.actor === id ? ' online-hand--active' : ''}`}>
            <span className="online-hand__label">
              {id === meId ? L(lang, `${me?.pseudo ?? 'Vous'} (vous)`, `${me?.pseudo ?? 'You'} (you)`) : nameOf(id)} · {rc(h.bet)}
              {h.outcome ? ` · ${outcomeLabel[h.outcome] ?? msg(lang, h.outcome)} (${Math.round(h.returned)} RC)` : ''}
            </span>
            <div className="online-cards">
              {h.cards.map((c, i) => (
                <CardView key={i} card={c} />
              ))}
              <span className="online-hand__total">{h.cards.length > 0 ? handTotal(h.cards) : ''}</span>
            </div>
          </div>
        ))}
      </div>
      {myTurn && (
        <div className="online-actions">
          <button type="button" className="btn btn--gold" onClick={() => void act('bj:hit')}>{L(lang, 'Tirer', 'Hit')}</button>
          <button type="button" className="btn btn--ghost" onClick={() => void act('bj:stand')}>{L(lang, 'Rester', 'Stand')}</button>
          <button type="button" className="btn btn--ghost" disabled={myHand.cards.length !== 2 || myHand.doubled} onClick={() => void act('bj:double')}>{L(lang, 'Doubler', 'Double')}</button>
        </div>
      )}
      {table.phase === 'result' && table.blackjack && (
        <p className="online-muted">{L(lang, 'Manche terminée. La suivante ouvre les mises automatiquement.', 'Hand over. The next hand opens betting automatically.')}</p>
      )}
    </div>
  );
}

function handTotal(cards: Array<{ r: string }>): number {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.r === 'A') { total += 11; aces++; }
    else if (['10', 'J', 'Q', 'K'].includes(c.r)) total += 10;
    else total += Number(c.r);
  }
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return total;
}

// ------------------------------------------------------------------ POKER
function PokerSeat({ seat, isActor, isMe, isButton, handNo }: { seat: NonNullable<PokerState['seats']>[number]; isActor: boolean; isMe: boolean; isButton: boolean; handNo: number }) {
  const lang = usePolish((s) => s.lang);
  return (
    <div className={`online-poker-seat${isActor ? ' online-poker-seat--turn' : ''}${seat.folded ? ' online-poker-seat--folded' : ''}`}>
      <div className="online-poker-seat__top">
        <span className="online-poker-seat__name" style={{ color: avatarAccent(seat.isBot ? 'wolf' : 'fox') }}>
          {seat.name}
          {isMe ? L(lang, ' (vous)', ' (you)') : ''} {isButton ? L(lang, '· 🎲 bouton', '· 🎲 button') : ''}
        </span>
        <span className="online-poker-seat__stack">{rc(seat.stack)}</span>
      </div>
      <div className="online-cards">
        {seat.folded
          ? <span className="online-muted">{L(lang, 'couché', 'folded')}</span>
          : seat.hole.length > 0
            ? seat.hole.map((c, i) => <CardView key={`${handNo}-h-${i}`} card={c} />)
            : <><CardView key={`${handNo}-hb-0`} hidden /><CardView key={`${handNo}-hb-1`} hidden /></>}
        {seat.allIn && <span className="online-chip online-chip--static">{L(lang, 'Tapis', 'All in')}</span>}
      </div>
      {seat.bet > 0 && <span className="online-poker-seat__bet">{L(lang, 'Mise :', 'Bet:')} {rc(seat.bet)}</span>}
      {!seat.connected && <span className="online-seat__tag">{L(lang, 'déconnecté', 'disconnected')}</span>}
    </div>
  );
}

function PokerButton({ table, meId }: { table: TableState; meId: string }) {
  const lang = usePolish((s) => s.lang);
  const poker = table.poker;
  const act = useOnlineStore((s) => s.action);
  const [raiseTo, setRaiseTo] = useState(0);
  if (!poker) return null;
  const seats = poker.seats ?? [];
  const me = seats.find((s) => s.id === meId);
  const actorId = poker.actor !== null && poker.actor !== undefined ? seats[poker.actor]?.id : null;
  const myTurn = table.phase === 'hand' && actorId === meId && !!me && !me.folded;
  const toCall = me ? Math.max(0, Math.min(me.stack, (poker.currentBet ?? 0) - me.bet)) : 0;
  const minRaise = poker.minRaise ?? (poker.currentBet ?? 0) + (table.bigBlind ?? 10);
  const maxRaise = me ? me.bet + me.stack : 0;
  const canRaise = !!me && me.stack > toCall && maxRaise > (poker.currentBet ?? 0) && minRaise <= maxRaise;
  const raiseValue = raiseTo > 0 ? raiseTo : minRaise;
  const result = poker.lastResult;
  return (
    <div className="online-poker-actions">
      {me && me.stack === 0 && table.mode === 'cash' && table.phase !== 'countdown' && (
        <button type="button" className="btn btn--ghost" onClick={() => void act('poker:rebuy')}>
          {L(lang, 'Racheter', 'Rebuy')} {rc(table.buyIn ?? 0)}
        </button>
      )}
      {myTurn && (
        <div className="online-actions">
          <button type="button" className="btn btn--ghost" onClick={() => void act('poker:fold')}>{L(lang, 'Se coucher', 'Fold')}</button>
          {toCall === 0 ? (
            <button type="button" className="btn btn--gold" onClick={() => void act('poker:check')}>{L(lang, 'Parler', 'Check')}</button>
          ) : (
            <button type="button" className="btn btn--gold" onClick={() => void act('poker:call')}>{L(lang, 'Suivre', 'Call')} {rc(toCall)}</button>
          )}
          {canRaise && (
            <>
              <input
                className="online-input online-input--num"
                type="number"
                min={minRaise}
                max={maxRaise}
                step={table.bigBlind ?? 10}
                value={raiseValue}
                onChange={(e) => setRaiseTo(Math.max(minRaise, Math.min(maxRaise, Math.trunc(Number(e.target.value) || minRaise))))}
                aria-label={L(lang, 'Montant de la relance', 'Raise amount')}
              />
              <button type="button" className="btn btn--gold" onClick={() => void act('poker:raise', { amount: raiseValue })}>{L(lang, 'Relancer à', 'Raise to')} {rc(raiseValue)}</button>
            </>
          )}
          <button type="button" className="btn btn--ghost" onClick={() => void act('poker:allin')}>{L(lang, 'Tapis', 'All in')}</button>
        </div>
      )}
      {!myTurn && table.phase === 'hand' && <p className="online-muted">{L(lang, 'En attente du joueur…', 'Waiting for a player…')}</p>}
      {result && table.phase === 'handover' && (
        <div className="online-poker-result">
          <strong>
            {result.type === 'fold' ? L(lang, 'Victoire par abandon', 'Win by fold') : L(lang, 'Abattage', 'Showdown')} :{' '}
            {result.winners.map((id) => (id === meId ? L(lang, 'vous', 'you') : seats.find((s) => s.id === id)?.name ?? L(lang, 'Joueur', 'Player'))).join(', ')} — {L(lang, 'pot', 'pot')} {rc(result.pot)}
          </strong>
          {result.revealed.map((r) => (
            <span key={r.id} className="online-poker-result__hand">
              {seats.find((s) => s.id === r.id)?.name ?? L(lang, 'Joueur', 'Player')} : {r.hole.map((c) => `${c.r}${c.s}`).join(' ')} — {msg(lang, r.hand)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function PokerView({ table, meId }: { table: TableState; meId: string }) {
  const lang = usePolish((s) => s.lang);
  const poker = table.poker;
  if (!poker) return <p className="online-muted">{L(lang, 'En attente de la main…', 'Waiting for the hand…')}</p>;
  const seats = poker.seats ?? [];
  const actorId = poker.actor !== null && poker.actor !== undefined ? seats[poker.actor]?.id : null;
  return (
    <div className="online-game">
      <p className="online-game__status">
        {table.name} · {table.mode === 'sng' ? L(lang, `Sit & Go · cagnotte ${rc(table.prizePool ?? 0)}`, `Sit & Go · prize pool ${rc(table.prizePool ?? 0)}`) : `Cash game · blinds ${rc(table.smallBlind ?? 0)}/${rc(table.bigBlind ?? 0)}`} · {L(lang, 'Pot', 'Pot')} {rc(poker.pot ?? 0)}
        {poker.currentBet ? L(lang, ` · à suivre ${rc(poker.currentBet)}`, ` · to call ${rc(poker.currentBet)}`) : ''}
        {table.phase === 'countdown' ? L(lang, ' · départ dans un instant…', ' · starting shortly…') : ''}
      </p>
      {table.mode === 'sng' && table.phase === 'finished' && (
        <p className="online-result__text">{L(lang, 'Tournoi terminé. Merci d’avoir joué !', 'Tournament over. Thanks for playing!')}</p>
      )}
      <div className="online-board">
        <span className="online-hand__label">{L(lang, 'Tableau', 'Board')}</span>
        <div className="online-cards">
          {(poker.community ?? []).map((c, i) => (
            <CardView key={`${poker.handNo ?? 0}-b-${i}`} card={c} />
          ))}
          {(poker.community ?? []).length === 0 && <span className="online-muted">{L(lang, 'Les cartes du tableau arrivent après les mises.', 'Board cards are dealt after the betting round.')}</span>}
        </div>
      </div>
      <div className="online-poker-seats">
        {seats.map((s) => (
          <PokerSeat key={s.id} seat={s} isActor={actorId === s.id} isMe={s.id === meId} isButton={s.seat === poker.button} handNo={poker.handNo ?? 0} />
        ))}
      </div>
      <PokerButton table={table} meId={meId} />
    </div>
  );
}

// ------------------------------------------------------------------ SALLE PAR CODE
function RoomLobby({ table, meId }: { table: TableState; meId: string }) {
  const lang = usePolish((s) => s.lang);
  const startTable = useOnlineStore((s) => s.startTable);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const code = table.code ?? '';
  const isHost = table.hostId === meId;
  const humans = table.seats.filter((s): s is SeatInfo => !!s && !s.isBot);
  const free = Math.max(0, table.maxSeats - table.seats.filter(Boolean).length);
  const copyCode = () => {
    if (!code) return;
    try {
      void navigator.clipboard?.writeText(code);
    } catch {
      // presse-papiers indisponible : le code reste visible à l'écran
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  const start = async () => {
    if (busy) return;
    setBusy(true);
    await startTable();
    setBusy(false);
  };
  return (
    <div className="online-game online-room">
      <div className="online-room__code-box">
        <span className="online-eyebrow">{L(lang, 'Code de la salle', 'Room code')}</span>
        <strong className="online-room__code" aria-label={L(lang, `Code de la salle : ${code}`, `Room code: ${code}`)}>{code || '------'}</strong>
        <button type="button" className="btn btn--ghost btn--compact" onClick={copyCode}>
          {copied ? L(lang, 'Code copié ✓', 'Code copied ✓') : L(lang, 'Copier le code', 'Copy code')}
        </button>
      </div>
      <p className="online-muted">
        {L(lang, 'Partagez ce code à 6 caractères : les autres joueurs le saisissent dans « Rejoindre par code ».', 'Share this 6-character code: other players enter it in “Join by code”.')}
      </p>
      <div className="online-room__info">
        <span>
          {gameLabel(lang, table.game)} · {table.game === 'poker' ? (table.mode === 'sng' ? 'Sit & Go' : L(lang, 'Cash game', 'Cash game')) : `${table.minBet}–${table.maxBet} RC`}
        </span>
        <span>{humans.length} {L(lang, humans.length > 1 ? 'joueurs présents' : 'joueur présent', humans.length > 1 ? 'players here' : 'player here')} · {table.maxSeats} {L(lang, 'places', 'seats')}</span>
      </div>
      <ul className="online-room__players">
        {humans.map((h) => (
          <li key={h.id ?? h.index}>
            <AvatarBadge avatar={h.avatar} size={26} />
            <span>{h.name}</span>
            {h.id === table.hostId && <span className="online-seat__tag">{L(lang, 'hôte', 'host')}</span>}
            {h.id === meId && <span className="online-seat__tag">{L(lang, 'vous', 'you')}</span>}
            {!h.connected && <small className="online-muted">{L(lang, 'hors ligne', 'offline')}</small>}
          </li>
        ))}
      </ul>
      <p className="online-muted">
        {free > 0
          ? L(
            lang,
            `${free} place${free > 1 ? 's' : ''} libre${free > 1 ? 's' : ''} : ${isHost ? 'elles seront complétées par des bots au lancement.' : 'l’hôte peut lancer la partie ; les places libres seront complétées par des bots.'}`,
            `${free} open seat${free > 1 ? 's' : ''}: ${isHost ? 'they will be filled with bots when you start.' : 'the host can start the game; open seats will be filled with bots.'}`,
          )
          : L(lang, 'Toutes les places sont occupées.', 'All seats are taken.')}
      </p>
      {isHost ? (
        <div className="online-actions">
          <button type="button" className="btn btn--gold" disabled={busy} onClick={() => void start()}>
            {busy
              ? L(lang, 'Lancement…', 'Starting…')
              : free > 0
                ? L(lang, `Lancer la partie (+${free} bot${free > 1 ? 's' : ''})`, `Start the game (+${free} bot${free > 1 ? 's' : ''})`)
                : L(lang, 'Lancer la partie', 'Start the game')}
          </button>
        </div>
      ) : (
        <p className="online-room__wait" role="status">
          {L(lang, 'En attente que l’hôte lance la partie…', 'Waiting for the host to start the game…')}
        </p>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ TABLE
export default function OnlineTable() {
  const lang = usePolish((s) => s.lang);
  const table = useOnlineStore((s) => s.table);
  const receivedAt = useOnlineStore((s) => s.tableReceivedAt);
  const profile = useOnlineStore((s) => s.profile);
  const tableChat = useOnlineStore((s) => s.tableChat);
  const sendTableChat = useOnlineStore((s) => s.sendTableChat);
  const remaining = useRemaining(table ?? ({ deadline: null, now: 0 } as TableState), receivedAt);
  if (!table || !profile) return null;
  const meId = profile.id;
  const leave = () => useOnlineStore.getState().leaveTable();
  const done = table.phase === 'finished';
  return (
    <div className="online-table" role="dialog" aria-modal="true" aria-label={L(lang, `Table en ligne : ${gameLabel(lang, table.game)}`, `Online table: ${gameLabel(lang, table.game)}`)}>
      <div className="online-table__card">
        <div className="online-table__head">
          <div>
            <p className="online-eyebrow">{L(lang, 'Table en ligne', 'Online table')}</p>
            <h2 className="online-title">{gameLabel(lang, table.game)}</h2>
          </div>
          <div className="online-table__meta">
            <span className="online-table__balance">{rc(profile.balance)}</span>
            {table.deadline !== null && remaining > 0 && <span className="online-table__timer">{remaining} s</span>}
            <button type="button" className="btn btn--ghost btn--compact" onClick={leave}>
              {done ? L(lang, 'Fermer la table', 'Close table') : L(lang, 'Quitter la table', 'Leave table')}
            </button>
          </div>
        </div>
        <SeatStrip table={table} />
        <div className="online-table__body">
          <div className="online-table__game">
            {table.phase === 'lobby' && <RoomLobby table={table} meId={meId} />}
            {table.phase !== 'lobby' && table.game === 'roulette' && <RouletteView table={table} meId={meId} balance={table.maxBet > 0 ? limitFor(table, profile.balance) : 0} />}
            {table.phase !== 'lobby' && table.game === 'baccarat' && <BaccaratView table={table} meId={meId} balance={limitFor(table, profile.balance)} />}
            {table.phase !== 'lobby' && table.game === 'craps' && <CrapsView table={table} meId={meId} balance={limitFor(table, profile.balance)} />}
            {table.phase !== 'lobby' && table.game === 'blackjack' && <BlackjackView table={table} meId={meId} balance={limitFor(table, profile.balance)} />}
            {table.phase !== 'lobby' && table.game === 'poker' && <PokerView table={table} meId={meId} />}
          </div>
          <aside className="online-table__side">
            <ChatBox title={L(lang, 'Chat de table', 'Table chat')} messages={tableChat} meId={meId} onSend={sendTableChat} />
          </aside>
        </div>
      </div>
    </div>
  );
}

/** Limite de mise : solde serveur, plafonné par la mise maximale de la table. */
function limitFor(table: TableState, balance: number): number {
  return Math.max(0, Math.min(Math.floor(balance), table.maxBet));
}
