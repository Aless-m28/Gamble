import { useEffect, useRef, useState } from 'react';
import { audio } from '../../audio';
import { formatChips, useWallet } from '../../economy/walletStore';
import { ARCADE_CHIPS, useArcadeStore } from '../../games/arcadeStore';
import { cardLabel, rankLabel, type HighCardCard, type HighCardRound } from '../../games/highcard';
import { SICBO_SUM_ODDS, sicboAtRisk, spotAmount, type SicboSpot } from '../../games/sicbo';
import { WHEEL_SEGMENTS, wheelAtRisk, type WheelBetKey } from '../../games/wheel';

const CHIP_STYLES: Record<number, string> = {
  10: 'chip--blue',
  20: 'chip--green',
  50: 'chip--gold',
  100: 'chip--black',
};

export function ChipRow({ disabled }: { disabled?: boolean }) {
  const chip = useArcadeStore((s) => s.chip);
  return (
    <div className="table-dock__chips" role="group" aria-label="Jetons">
      {ARCADE_CHIPS.map((value) => (
        <button
          key={value}
          type="button"
          className={`chip-btn ${CHIP_STYLES[value] ?? 'chip--blue'}${chip === value ? ' is-active' : ''}`}
          onClick={() => {
            audio.unlock();
            useArcadeStore.getState().setChip(value);
          }}
          disabled={disabled}
          aria-pressed={chip === value}
        >
          {value}
        </button>
      ))}
    </div>
  );
}

// ============================================================ ROUE DE LA FORTUNE

const SECTOR_ANGLE = 360 / WHEEL_SEGMENTS.length;

function wheelGradient(): string {
  const parts: string[] = [];
  WHEEL_SEGMENTS.forEach((seg, i) => {
    const color = seg.color === 'red' ? '#c8282c' : seg.color === 'black' ? '#17171d' : '#12824a';
    const badge = seg.multiplier ? '#d4a53a' : color;
    parts.push(`${badge} ${i * SECTOR_ANGLE}deg ${(i + 1) * SECTOR_ANGLE}deg`);
  });
  return `conic-gradient(${parts.join(', ')})`;
}

export function WheelGame() {
  const bets = useArcadeStore((s) => s.wheelBets);
  const number = useArcadeStore((s) => s.wheelNumber);
  const spinning = useArcadeStore((s) => s.wheelSpinning);
  const last = useArcadeStore((s) => s.wheelLast);
  const index = useArcadeStore((s) => s.wheelIndex);
  const chip = useArcadeStore((s) => s.chip);
  const notice = useArcadeStore((s) => s.notice);
  const balance = useWallet((s) => s.balance);
  const [rotation, setRotation] = useState(0);
  const rotationRef = useRef(0);

  // Lance la rotation vers le secteur tiré dès que le tour démarre.
  useEffect(() => {
    if (!spinning || !last) return;
    const target = -(last.index * SECTOR_ANGLE + SECTOR_ANGLE / 2);
    const current = rotationRef.current;
    const curMod = ((current % 360) + 360) % 360;
    const targetMod = ((target % 360) + 360) % 360;
    let delta = (targetMod - curMod + 360) % 360;
    delta += 360 * 5;
    const next = current + delta;
    rotationRef.current = next;
    setRotation(next);
  }, [spinning, last]);

  const place = (key: WheelBetKey, n?: number) => {
    audio.unlock();
    useArcadeStore.getState().placeWheelBet(key, n);
  };
  const undo = (key: WheelBetKey) => {
    audio.unlock();
    useArcadeStore.getState().undoWheelBet(key);
  };
  const spin = () => {
    audio.unlock();
    useArcadeStore.getState().spinWheel();
  };
  const atRisk = wheelAtRisk(bets);
  const resultSegment = index !== null ? WHEEL_SEGMENTS[index] : null;

  return (
    <div className="table-stage wh">
      <div className="wh__layout">
        <div className="wh__wheel-wrap">
          <div className="wh__persp">
            <div
              className={`wh__wheel${spinning ? ' is-spinning' : ''}`}
              style={{
                background: wheelGradient(),
                transform: `rotate(${rotation}deg)`,
                transitionDuration: spinning ? '3.2s' : '0s',
              }}
            >
              {WHEEL_SEGMENTS.map((seg) => (
                <span
                  key={seg.index}
                  className={`wh__sector${seg.multiplier ? ' is-badge' : ''}`}
                  style={{ transform: `rotate(${seg.index * SECTOR_ANGLE + SECTOR_ANGLE / 2}deg) translateY(calc(var(--wh-r) * -1))` }}
                >
                  {seg.number === 37 ? '00' : seg.number}
                </span>
              ))}
            </div>
          </div>
          <div className="wh__pointer" aria-hidden="true" />
          <p className="wh__result" role="status" aria-live="polite">
            {spinning
              ? 'La roue tourne…'
              : resultSegment
                ? `Secteur ${resultSegment.number === 37 ? '00' : resultSegment.number} · ${resultSegment.color === 'red' ? 'rouge' : resultSegment.color === 'black' ? 'noir' : 'vert'}${resultSegment.multiplier ? ' · ×2' : ''}`
                : 'Placez vos jetons puis lancez la roue'}
          </p>
        </div>

        <div className="wh__board">
          <div className="wh__grid">
            <button type="button" className={`wh__spot wh__spot--red${bets.red > 0 ? ' has-bet' : ''}`} onClick={() => place('red')} onContextMenu={(e) => { e.preventDefault(); undo('red'); }} disabled={spinning}>
              <span>Rouge</span>
              <small>1:1</small>
              <strong>{bets.red > 0 ? `${formatChips(bets.red)} RC` : '—'}</strong>
            </button>
            <button type="button" className={`wh__spot wh__spot--black${bets.black > 0 ? ' has-bet' : ''}`} onClick={() => place('black')} onContextMenu={(e) => { e.preventDefault(); undo('black'); }} disabled={spinning}>
              <span>Noir</span>
              <small>1:1</small>
              <strong>{bets.black > 0 ? `${formatChips(bets.black)} RC` : '—'}</strong>
            </button>
            <button type="button" className={`wh__spot${bets.even > 0 ? ' has-bet' : ''}`} onClick={() => place('even')} onContextMenu={(e) => { e.preventDefault(); undo('even'); }} disabled={spinning}>
              <span>Pair</span>
              <small>1:1</small>
              <strong>{bets.even > 0 ? `${formatChips(bets.even)} RC` : '—'}</strong>
            </button>
            <button type="button" className={`wh__spot${bets.odd > 0 ? ' has-bet' : ''}`} onClick={() => place('odd')} onContextMenu={(e) => { e.preventDefault(); undo('odd'); }} disabled={spinning}>
              <span>Impair</span>
              <small>1:1</small>
              <strong>{bets.odd > 0 ? `${formatChips(bets.odd)} RC` : '—'}</strong>
            </button>
            <button type="button" className={`wh__spot wh__spot--badge${bets.multiplier > 0 ? ' has-bet' : ''}`} onClick={() => place('multiplier')} onContextMenu={(e) => { e.preventDefault(); undo('multiplier'); }} disabled={spinning}>
              <span>Multiplicateur ×2</span>
              <small>5:1</small>
              <strong>{bets.multiplier > 0 ? `${formatChips(bets.multiplier)} RC` : '—'}</strong>
            </button>
            <button type="button" className={`wh__spot wh__spot--num${bets.numberAmount > 0 ? ' has-bet' : ''}`} onClick={() => place('number', number)} onContextMenu={(e) => { e.preventDefault(); undo('number'); }} disabled={spinning}>
              <span>Numéro {number}</span>
              <small>35:1</small>
              <strong>{bets.numberAmount > 0 ? `${formatChips(bets.numberAmount)} RC` : '—'}</strong>
            </button>
          </div>

          <div className="wh__pick" role="group" aria-label="Choisir un numéro">
            <span className="wh__pick-label">Numéro :</span>
            <button type="button" className="wh__step" onClick={() => place('number', number <= 1 ? 36 : number - 1)} disabled={spinning} aria-label="Numéro précédent">
              −
            </button>
            <strong className="wh__pick-val">{number}</strong>
            <button type="button" className="wh__step" onClick={() => place('number', number >= 36 ? 1 : number + 1)} disabled={spinning} aria-label="Numéro suivant">
              +
            </button>
            <span className="wh__hint">Clic droit sur une case : retirer un jeton.</span>
          </div>
        </div>
      </div>

      <div className="table-dock">
        <div className="table-dock__row">
          <ChipRow disabled={spinning} />
          <p className="table-dock__total">
            En jeu : <strong>{formatChips(atRisk)} RC</strong> <span className="cr__balance">· Solde {formatChips(balance)} RC · jeton {chip} RC</span>
          </p>
          <div className="table-dock__actions">
            <button type="button" className="table-btn" onClick={() => { audio.unlock(); useArcadeStore.getState().clearWheelBets(); }} disabled={spinning || atRisk === 0}>
              Effacer
            </button>
            <button type="button" className="table-btn table-btn--primary" onClick={spin} disabled={spinning}>
              {spinning ? 'La roue tourne…' : 'Lancer la roue'}
            </button>
          </div>
        </div>
        {notice && <p className="table-dock__warn">{notice}</p>}
      </div>
    </div>
  );
}

// ============================================================ HIGH CARD

function PlayingCard({ card, hidden, delay }: { card: HighCardCard | null; hidden: boolean; delay: number }) {
  const red = card && (card.suit === '♥' || card.suit === '♦');
  return (
    <div className={`hc-card-wrap${card ? ' is-dealt' : ''}`} style={{ transitionDelay: `${delay}ms` }}>
      <div className={`hc-card${hidden ? ' is-hidden' : ''}`} aria-label={card && !hidden ? cardLabel(card) : 'Carte face cachée'}>
        <div className="hc-card__face hc-card__back">
          <span>♛</span>
        </div>
        <div className={`hc-card__face hc-card__front${red ? ' is-red' : ''}`}>
          {card && (
            <>
              <span className="hc-card__corner">{rankLabel(card.rank)}</span>
              <span className="hc-card__suit">{card.suit}</span>
              <span className="hc-card__big">{rankLabel(card.rank)}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function HighCardGame() {
  const round = useArcadeStore((s) => s.hcRound);
  const busy = useArcadeStore((s) => s.hcBusy);
  const chip = useArcadeStore((s) => s.chip);
  const notice = useArcadeStore((s) => s.notice);
  const banner = useArcadeStore((s) => s.banner);
  const balance = useWallet((s) => s.balance);
  const [revealedRound, setRevealedRound] = useState<HighCardRound | null>(null);

  useEffect(() => {
    if (!round) return;
    const id = window.setTimeout(() => setRevealedRound(round), 450);
    return () => window.clearTimeout(id);
  }, [round]);
  const revealed = round !== null && revealedRound === round;

  const draw = () => {
    audio.unlock();
    useArcadeStore.getState().drawHighCard();
  };

  return (
    <div className="table-stage hc">
      <p className="hc__vs">High Card · vous contre le croupier</p>
      <div className="hc__table">
        <div className="hc__side">
          <span className="hc__who">Vous</span>
          <PlayingCard card={round?.player ?? null} hidden={!round} delay={0} />
        </div>
        <span className="hc__mid" aria-hidden="true">
          VS
        </span>
        <div className="hc__side">
          <span className="hc__who">Croupier</span>
          <PlayingCard card={round?.dealer ?? null} hidden={!round || !revealed} delay={220} />
        </div>
      </div>

      <p className="hc__verdict" role="status" aria-live="polite">
        {!round
          ? 'Misez puis tirez une carte : la plus haute carte gagne.'
          : !revealed
            ? 'Le croupier retourne sa carte…'
            : round.result === 'win'
              ? `Vous gagnez avec ${cardLabel(round.player)} contre ${cardLabel(round.dealer)} !`
              : round.result === 'push'
                ? `Égalité (${rankLabel(round.player.rank)}) : mise remboursée.`
                : `Le croupier gagne avec ${cardLabel(round.dealer)}.`}
      </p>

      <div className="table-dock">
        <div className="table-dock__row">
          <ChipRow disabled={busy} />
          <p className="table-dock__total">
            Mise : <strong>{formatChips(chip)} RC</strong> <span className="cr__balance">· Solde {formatChips(balance)} RC</span>
          </p>
          <div className="table-dock__actions">
            <button type="button" className="table-btn table-btn--primary" onClick={draw} disabled={busy}>
              {busy ? 'Distribution…' : `Tirer une carte (${formatChips(chip)} RC)`}
            </button>
          </div>
        </div>
        {notice && <p className="table-dock__warn">{notice}</p>}
        {banner && !busy && <p className="hc__last">Dernier duel : {banner.detail}</p>}
      </div>
    </div>
  );
}

// ============================================================ SIC BO

const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function SicboDie({ value, rolling }: { value: number; rolling?: boolean }) {
  if (rolling || value < 1 || value > 6) {
    return (
      <span className={`cr-die cr-die--rolling${rolling ? ' is-rolling' : ''}`} aria-hidden="true">
        <span className="cr-die__dot cr-die__dot--mid" />
      </span>
    );
  }
  const pips = PIPS[value] ?? [4];
  return (
    <span className="cr-die" role="img" aria-label={`Dé : ${value}`}>
      {Array.from({ length: 9 }).map((_, i) => (
        <span key={i} className={`cr-die__cell${pips.includes(i) ? ' is-on' : ''}`} />
      ))}
    </span>
  );
}

type SicboTab = 'small' | 'sum' | 'triple' | 'pair' | 'single';

function SicboSpotButton({ spot, label, sub, disabled }: { spot: SicboSpot; label: string; sub?: string; disabled?: boolean }) {
  const amount = useArcadeStore((s) => spotAmount(s.sicboBets, spot));
  return (
    <button
      type="button"
      className={`sb__spot${amount > 0 ? ' has-bet' : ''}`}
      onClick={() => {
        audio.unlock();
        useArcadeStore.getState().placeSicboBet(spot);
      }}
      disabled={disabled}
      aria-label={`${label}${sub ? ` ${sub}` : ''}${amount > 0 ? ` — ${amount} en jeu` : ''}`}
    >
      <span className="sb__spot-label">{label}</span>
      {sub && <span className="sb__spot-sub">{sub}</span>}
      <span className="sb__spot-amount">{amount > 0 ? `${formatChips(amount)} RC` : '—'}</span>
    </button>
  );
}

export function SicBoGame() {
  const bets = useArcadeStore((s) => s.sicboBets);
  const dice = useArcadeStore((s) => s.sicboDice);
  const rolling = useArcadeStore((s) => s.sicboRolling);
  const last = useArcadeStore((s) => s.sicboLast);
  const notice = useArcadeStore((s) => s.notice);
  const balance = useWallet((s) => s.balance);
  const [tab, setTab] = useState<SicboTab>('small');

  const atRisk = sicboAtRisk(bets);
  const showDice = dice && !rolling;
  const tabs: { id: SicboTab; label: string }[] = [
    { id: 'small', label: 'Petit / Grand' },
    { id: 'sum', label: 'Somme' },
    { id: 'triple', label: 'Brelan' },
    { id: 'pair', label: 'Paire' },
    { id: 'single', label: 'Simple' },
  ];

  return (
    <div className="table-stage sb">
      <div className="sb__status">
        <div className="sb__dice" aria-live="polite">
          <SicboDie value={showDice ? dice[0] : 0} rolling={rolling} />
          <SicboDie value={showDice ? dice[1] : 0} rolling={rolling} />
          <SicboDie value={showDice ? dice[2] : 0} rolling={rolling} />
        </div>
        <div className="sb__info">
          <p className="sb__total">
            {rolling ? 'Les trois dés roulent…' : showDice ? `${dice[0]} + ${dice[1]} + ${dice[2]} = ${dice[0] + dice[1] + dice[2]}` : 'Placez vos mises puis lancez les trois dés.'}
          </p>
          {showDice && last && last.lines.length > 0 && (
            <p className="cr__lines">
              {last.lines.map((l, i) => (
                <span key={`${i}-${l.key}`} className={`cr-line cr-line--${l.result}`}>
                  {l.label} {l.result === 'win' ? `+${l.returned - l.bet}` : `−${l.bet}`}
                </span>
              ))}
            </p>
          )}
        </div>
      </div>

      <div className="sb__tabs" role="tablist" aria-label="Familles de mises">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`sb__tab${tab === t.id ? ' is-active' : ''}`} onClick={() => { audio.click(); setTab(t.id); }} disabled={rolling}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="sb__board" role="tabpanel">
        {tab === 'small' && (
          <div className="sb__grid sb__grid--2">
            <SicboSpotButton spot={{ type: 'small' }} label="Petit" sub="somme 4 à 10 · 1:1" disabled={rolling} />
            <SicboSpotButton spot={{ type: 'big' }} label="Grand" sub="somme 11 à 17 · 1:1" disabled={rolling} />
          </div>
        )}
        {tab === 'sum' && (
          <div className="sb__grid sb__grid--sum">
            {Array.from({ length: 14 }, (_, i) => i + 4).map((total) => (
              <SicboSpotButton key={total} spot={{ type: 'sum', value: total }} label={String(total)} sub={`${SICBO_SUM_ODDS[total]}:1`} disabled={rolling} />
            ))}
          </div>
        )}
        {tab === 'triple' && (
          <div className="sb__grid sb__grid--6">
            <SicboSpotButton spot={{ type: 'anyTriple' }} label="Tous" sub="30:1" disabled={rolling} />
            {[1, 2, 3, 4, 5, 6].map((v) => (
              <SicboSpotButton key={v} spot={{ type: 'triple', value: v }} label={`${v} ${v} ${v}`} sub="180:1" disabled={rolling} />
            ))}
          </div>
        )}
        {tab === 'pair' && (
          <div className="sb__grid sb__grid--6">
            {[1, 2, 3, 4, 5, 6].map((v) => (
              <SicboSpotButton key={v} spot={{ type: 'pair', value: v }} label={`Paire de ${v}`} sub="10:1" disabled={rolling} />
            ))}
          </div>
        )}
        {tab === 'single' && (
          <div className="sb__grid sb__grid--6">
            {[1, 2, 3, 4, 5, 6].map((v) => (
              <SicboSpotButton key={v} spot={{ type: 'single', value: v }} label={`Simple ${v}`} sub="1:1 · 2:1 · 3:1" disabled={rolling} />
            ))}
          </div>
        )}
      </div>

      <div className="table-dock">
        <div className="table-dock__row">
          <ChipRow disabled={rolling} />
          <p className="table-dock__total">
            En jeu : <strong>{formatChips(atRisk)} RC</strong> <span className="cr__balance">· Solde {formatChips(balance)} RC</span>
          </p>
          <div className="table-dock__actions">
            <button type="button" className="table-btn" onClick={() => { audio.unlock(); useArcadeStore.getState().clearSicboBets(); }} disabled={rolling || atRisk === 0}>
              Effacer
            </button>
            <button type="button" className="table-btn table-btn--primary" onClick={() => { audio.unlock(); useArcadeStore.getState().rollSicbo(); }} disabled={rolling}>
              {rolling ? 'Lancer en cours…' : 'Lancer les dés'}
            </button>
          </div>
        </div>
        {notice && <p className="table-dock__warn">{notice}</p>}
      </div>
    </div>
  );
}
