import { useEffect, useState } from 'react';
import { avatarAccent, rc } from '../../net/onlineLogic';
import {
  useOnlineStore,
  type BaccaratRound,
  type BjHand,
  type CrapsRound,
  type PokerState,
  type RouletteRound,
  type TableState,
} from '../../net/onlineStore';
import { AvatarBadge, CardView, ChatBox, GAME_LABEL, LEVEL_LABEL } from './parts';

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
            {seat.isBot && seat.level && <span className="online-seat__tag">{LEVEL_LABEL[seat.level] ?? seat.level}</span>}
            {table.game === 'poker' && table.mode === 'sng' && seat.id === meId && <span className="online-seat__tag">vous</span>}
          </div>
        ) : (
          <div key={i} className="online-seat online-seat--empty">
            libre
          </div>
        ),
      )}
    </div>
  );
}

// ------------------------------------------------------------------ ROULETTE
function RouletteView({ table, meId, balance }: { table: TableState; meId: string; balance: number }) {
  const round = table.round as RouletteRound | null | undefined;
  const result = round?.result ?? null;
  const myBets = round?.bets?.[meId] ?? [];
  const [amount, setAmount] = useState(Math.max(table.minBet, Math.min(50, table.maxBet)));
  const [number, setNumber] = useState(17);
  const betting = table.phase === 'betting';
  const act = useOnlineStore((s) => s.action);
  const myPayout = result?.payouts?.[meId];
  const zones: Array<{ label: string; type: string; selector: number; className?: string }> = [
    { label: 'Rouge', type: 'red', selector: 0, className: 'zone--red' },
    { label: 'Noir', type: 'black', selector: 0, className: 'zone--black' },
    { label: 'Pair', type: 'even', selector: 0 },
    { label: 'Impair', type: 'odd', selector: 0 },
    { label: '1–18', type: 'low', selector: 0 },
    { label: '19–36', type: 'high', selector: 0 },
    { label: 'Douzaine 1', type: 'dozen', selector: 1 },
    { label: 'Douzaine 2', type: 'dozen', selector: 2 },
    { label: 'Douzaine 3', type: 'dozen', selector: 3 },
    { label: 'Colonne 1', type: 'column', selector: 1 },
    { label: 'Colonne 2', type: 'column', selector: 2 },
    { label: 'Colonne 3', type: 'column', selector: 3 },
  ];
  const stake = Math.max(table.minBet, Math.min(table.maxBet, Math.min(amount, balance)));
  return (
    <div className="online-game">
      <p className="online-game__status">
        {betting ? `Mises ouvertes` : `Résultat`} · {table.name}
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
              Plein {number}
              <small>{rc(stake)}</small>
            </button>
          </span>
        </div>
      )}
      {myBets.length > 0 && (
        <div className="online-bets">
          <span>Vos mises :</span>
          {myBets.map((b, i) => (
            <span key={i} className="online-chip online-chip--static">
              {b.type} {b.type === 'straight' ? b.numbers.join(',') : ''} · {rc(b.amount)}
            </span>
          ))}
          {betting && (
            <button type="button" className="btn btn--ghost btn--compact" onClick={() => void act('roulette:undo')}>
              Annuler la dernière
            </button>
          )}
        </div>
      )}
      {result && (
        <div className="online-result">
          <span className={`online-number online-number--${result.color}`}>{result.number}</span>
          <span>
            {result.color === 'red' ? 'Rouge' : result.color === 'black' ? 'Noir' : 'Zéro'}
            {myPayout ? ` · vous : ${rc(myPayout.returned ?? 0)} rendus (${(myPayout.net ?? 0) >= 0 ? '+' : ''}${Math.round(myPayout.net ?? 0)} RC)` : ''}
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
  const round = table.round as BaccaratRound | null | undefined;
  const result = round?.result ?? null;
  const mine = round?.bets?.[meId];
  const [amount, setAmount] = useState(Math.max(table.minBet, Math.min(50, table.maxBet)));
  const betting = table.phase === 'betting';
  const act = useOnlineStore((s) => s.action);
  const stake = Math.max(table.minBet, Math.min(table.maxBet, Math.min(amount, balance)));
  const labels: Record<string, string> = { player: 'Joueur', banker: 'Banque', tie: 'Égalité' };
  const myPayout = result?.payouts?.[meId];
  return (
    <div className="online-game">
      <p className="online-game__status">{betting ? 'Mises ouvertes' : 'Résultat'} · {table.name} · Banque : commission 5 %</p>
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
          <span>Vos mises :</span>
          {mine.player > 0 && <span className="online-chip online-chip--static">Joueur · {rc(mine.player)}</span>}
          {mine.banker > 0 && <span className="online-chip online-chip--static">Banque · {rc(mine.banker)}</span>}
          {mine.tie > 0 && <span className="online-chip online-chip--static">Égalité · {rc(mine.tie)}</span>}
        </div>
      )}
      {result && (
        <div className="online-result online-result--cards">
          <div className="online-hand">
            <span className="online-hand__label">Joueur · {result.playerTotal}</span>
            <div className="online-cards">
              {result.player.map((c, i) => (
                <CardView key={i} card={c} />
              ))}
            </div>
          </div>
          <div className="online-hand">
            <span className="online-hand__label">Banque · {result.bankerTotal}</span>
            <div className="online-cards">
              {result.banker.map((c, i) => (
                <CardView key={i} card={c} />
              ))}
            </div>
          </div>
          <p className="online-result__text">
            {result.outcome === 'player' ? 'Le Joueur gagne' : result.outcome === 'banker' ? 'La Banque gagne' : 'Égalité'}
            {myPayout ? ` · vous : ${rc(myPayout.returned ?? 0)} rendus (${(myPayout.net ?? 0) >= 0 ? '+' : ''}${Math.round(myPayout.net ?? 0)} RC)` : ''}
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

function CrapsView({ table, meId, balance }: { table: TableState; meId: string; balance: number }) {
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
        {betting ? 'Mises ouvertes' : 'Lancer'} · {point ? `Point : ${point}` : 'Come-out'} · {table.name}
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
          <span>En jeu :</span>
          {myBets.pass > 0 && <span className="online-chip online-chip--static">Pass · {rc(myBets.pass)}</span>}
          {myBets.dontPass > 0 && <span className="online-chip online-chip--static">Don’t Pass · {rc(myBets.dontPass)}</span>}
        </div>
      )}
      {result && (
        <div className="online-result">
          <span className="online-dice" aria-label={`Dés ${result.dice[0]} et ${result.dice[1]}`}>
            {result.dice.map((d, i) => (
              <span key={i} className="online-die">{'⚀⚁⚂⚃⚄⚅'[d - 1]}</span>
            ))}
          </span>
          <span>
            Total {result.total} · {result.events.map((e) => CRAPS_EVENTS[e] ?? e).join(', ')}
            {myPayout ? ` · vous : ${rc(myPayout.returned ?? 0)} rendus` : ''}
          </span>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ BLACKJACK
function BlackjackView({ table, meId, balance }: { table: TableState; meId: string; balance: number }) {
  const bj = table.blackjack;
  const [amount, setAmount] = useState(Math.max(table.minBet, Math.min(50, table.maxBet)));
  const act = useOnlineStore((s) => s.action);
  const me = useOnlineStore((s) => s.profile);
  const nameOf = (id: string) => (id === meId ? 'Vous' : table.seats.find((s) => s?.id === id)?.name ?? 'Joueur');
  const myHand: BjHand | undefined = bj?.hands?.[meId];
  const betting = table.phase === 'betting';
  const myTurn = table.phase === 'player' && bj?.actor === meId && !!myHand && !myHand.done;
  const dealerTotal = bj && bj.dealer.length > 0 ? handTotal(bj.dealer) : 0;
  const stake = Math.max(table.minBet, Math.min(table.maxBet, Math.min(amount, balance)));
  const outcomeLabel: Record<string, string> = { win: 'Gagné', lose: 'Perdu', push: 'Égalité', blackjack: 'Blackjack !' };
  return (
    <div className="online-game">
      <p className="online-game__status">{betting ? 'Placez votre mise' : myTurn ? 'À vous de jouer' : 'Manche en cours'} · {table.name}</p>
      <div className="online-hand">
        <span className="online-hand__label">Croupier {bj && bj.dealer.length > 0 ? `· ${dealerTotal}` : ''}</span>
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
            {myHand ? `Mise placée : ${rc(myHand.bet)}` : `Miser ${rc(stake)}`}
          </button>
        </>
      )}
      <div className="online-hands">
        {Object.entries(bj?.hands ?? {}).map(([id, h]) => (
          <div key={id} className={`online-hand${bj?.actor === id ? ' online-hand--active' : ''}`}>
            <span className="online-hand__label">
              {id === meId ? `${me?.pseudo ?? 'Vous'} (vous)` : nameOf(id)} · {rc(h.bet)}
              {h.outcome ? ` · ${outcomeLabel[h.outcome] ?? h.outcome} (${Math.round(h.returned)} RC)` : ''}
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
          <button type="button" className="btn btn--gold" onClick={() => void act('bj:hit')}>Tirer</button>
          <button type="button" className="btn btn--ghost" onClick={() => void act('bj:stand')}>Rester</button>
          <button type="button" className="btn btn--ghost" disabled={myHand.cards.length !== 2 || myHand.doubled} onClick={() => void act('bj:double')}>Doubler</button>
        </div>
      )}
      {table.phase === 'result' && table.blackjack && (
        <p className="online-muted">Manche terminée. La suivante ouvre les mises automatiquement.</p>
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
function PokerSeat({ seat, isActor, isMe, isButton }: { seat: NonNullable<PokerState['seats']>[number]; isActor: boolean; isMe: boolean; isButton: boolean }) {
  return (
    <div className={`online-poker-seat${isActor ? ' online-poker-seat--turn' : ''}${seat.folded ? ' online-poker-seat--folded' : ''}`}>
      <div className="online-poker-seat__top">
        <span className="online-poker-seat__name" style={{ color: avatarAccent(seat.isBot ? 'wolf' : 'fox') }}>
          {seat.name}
          {isMe ? ' (vous)' : ''} {isButton ? '· 🎲 bouton' : ''}
        </span>
        <span className="online-poker-seat__stack">{rc(seat.stack)}</span>
      </div>
      <div className="online-cards">
        {seat.folded
          ? <span className="online-muted">couché</span>
          : seat.hole.length > 0
            ? seat.hole.map((c, i) => <CardView key={i} card={c} />)
            : <><CardView hidden /><CardView hidden /></>}
        {seat.allIn && <span className="online-chip online-chip--static">Tapis</span>}
      </div>
      {seat.bet > 0 && <span className="online-poker-seat__bet">Mise : {rc(seat.bet)}</span>}
      {!seat.connected && <span className="online-seat__tag">déconnecté</span>}
    </div>
  );
}

function PokerButton({ table, meId }: { table: TableState; meId: string }) {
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
          Racheter {rc(table.buyIn ?? 0)}
        </button>
      )}
      {myTurn && (
        <div className="online-actions">
          <button type="button" className="btn btn--ghost" onClick={() => void act('poker:fold')}>Se coucher</button>
          {toCall === 0 ? (
            <button type="button" className="btn btn--gold" onClick={() => void act('poker:check')}>Parler</button>
          ) : (
            <button type="button" className="btn btn--gold" onClick={() => void act('poker:call')}>Suivre {rc(toCall)}</button>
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
                aria-label="Montant de la relance"
              />
              <button type="button" className="btn btn--gold" onClick={() => void act('poker:raise', { amount: raiseValue })}>Relancer à {rc(raiseValue)}</button>
            </>
          )}
          <button type="button" className="btn btn--ghost" onClick={() => void act('poker:allin')}>Tapis</button>
        </div>
      )}
      {!myTurn && table.phase === 'hand' && <p className="online-muted">En attente du joueur…</p>}
      {result && table.phase === 'handover' && (
        <div className="online-poker-result">
          <strong>
            {result.type === 'fold' ? 'Victoire par abandon' : 'Abattage'} :{' '}
            {result.winners.map((id) => (id === meId ? 'vous' : seats.find((s) => s.id === id)?.name ?? 'Joueur')).join(', ')} — pot {rc(result.pot)}
          </strong>
          {result.revealed.map((r) => (
            <span key={r.id} className="online-poker-result__hand">
              {seats.find((s) => s.id === r.id)?.name ?? 'Joueur'} : {r.hole.map((c) => `${c.r}${c.s}`).join(' ')} — {r.hand}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function PokerView({ table, meId }: { table: TableState; meId: string }) {
  const poker = table.poker;
  if (!poker) return <p className="online-muted">En attente de la main…</p>;
  const seats = poker.seats ?? [];
  const actorId = poker.actor !== null && poker.actor !== undefined ? seats[poker.actor]?.id : null;
  return (
    <div className="online-game">
      <p className="online-game__status">
        {table.name} · {table.mode === 'sng' ? `Sit & Go · cagnotte ${rc(table.prizePool ?? 0)}` : `Cash game · blinds ${rc(table.smallBlind ?? 0)}/${rc(table.bigBlind ?? 0)}`} · Pot {rc(poker.pot ?? 0)}
        {poker.currentBet ? ` · à suivre ${rc(poker.currentBet)}` : ''}
        {table.phase === 'countdown' ? ' · départ dans un instant…' : ''}
      </p>
      {table.mode === 'sng' && table.phase === 'finished' && (
        <p className="online-result__text">Tournoi terminé. Merci d’avoir joué !</p>
      )}
      <div className="online-board">
        <span className="online-hand__label">Tableau</span>
        <div className="online-cards">
          {(poker.community ?? []).map((c, i) => (
            <CardView key={i} card={c} />
          ))}
          {(poker.community ?? []).length === 0 && <span className="online-muted">Les cartes du tableau arrivent après les mises.</span>}
        </div>
      </div>
      <div className="online-poker-seats">
        {seats.map((s) => (
          <PokerSeat key={s.id} seat={s} isActor={actorId === s.id} isMe={s.id === meId} isButton={s.seat === poker.button} />
        ))}
      </div>
      <PokerButton table={table} meId={meId} />
    </div>
  );
}

// ------------------------------------------------------------------ TABLE
export default function OnlineTable() {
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
    <div className="online-table" role="dialog" aria-modal="true" aria-label={`Table en ligne : ${GAME_LABEL[table.game] ?? table.game}`}>
      <div className="online-table__card">
        <div className="online-table__head">
          <div>
            <p className="online-eyebrow">Table en ligne</p>
            <h2 className="online-title">{GAME_LABEL[table.game] ?? table.game}</h2>
          </div>
          <div className="online-table__meta">
            <span className="online-table__balance">{rc(profile.balance)}</span>
            {table.deadline !== null && remaining > 0 && <span className="online-table__timer">{remaining} s</span>}
            <button type="button" className="btn btn--ghost btn--compact" onClick={leave}>
              {done ? 'Fermer la table' : 'Quitter la table'}
            </button>
          </div>
        </div>
        <SeatStrip table={table} />
        <div className="online-table__body">
          <div className="online-table__game">
            {table.game === 'roulette' && <RouletteView table={table} meId={meId} balance={table.maxBet > 0 ? limitFor(table, profile.balance) : 0} />}
            {table.game === 'baccarat' && <BaccaratView table={table} meId={meId} balance={limitFor(table, profile.balance)} />}
            {table.game === 'craps' && <CrapsView table={table} meId={meId} balance={limitFor(table, profile.balance)} />}
            {table.game === 'blackjack' && <BlackjackView table={table} meId={meId} balance={limitFor(table, profile.balance)} />}
            {table.game === 'poker' && <PokerView table={table} meId={meId} />}
          </div>
          <aside className="online-table__side">
            <ChatBox title="Chat de table" messages={tableChat} meId={meId} onSend={sendTableChat} />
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
