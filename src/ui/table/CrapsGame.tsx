import { useBankBalance } from '../../economy/bank';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import { CRAPS_RTP_INFO, crapsAtRisk, type CrapsBetKind } from '../../games/craps';
import { CRAPS_CHIPS, tableLimitsFor, useTableStore } from '../../games/tableStore';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

const CHIP_STYLES: Record<number, string> = {
  10: 'chip--blue',
  20: 'chip--green',
  50: 'chip--gold',
  100: 'chip--black',
  200: 'chip--purple',
};

const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function DieFace({ value, rolling = false }: { value: number; rolling?: boolean }) {
  const lang = usePolish((s) => s.lang);
  if (rolling || value < 1 || value > 6) {
    return (
      <span className={`cr-die cr-die--rolling${rolling ? ' is-rolling' : ''}`} aria-hidden="true">
        <span className="cr-die__dot cr-die__dot--mid" />
      </span>
    );
  }
  const pips = PIPS[value] ?? [4];
  return (
    <span className="cr-die" role="img" aria-label={L(lang, `Dé : ${value}`, `Die: ${value}`)}>
      {Array.from({ length: 9 }).map((_, i) => (
        <span key={i} className={`cr-die__cell${pips.includes(i) ? ' is-on' : ''}`} />
      ))}
    </span>
  );
}

interface SpotProps {
  kind: CrapsBetKind;
  label: string;
  pay: string;
  amount: number;
  disabled?: boolean;
  tone?: 'pass' | 'dont' | 'come' | 'odds' | 'place';
  onPlace: (kind: CrapsBetKind) => void;
}

function BetSpot({ kind, label, pay, amount, disabled, tone = 'pass', onPlace }: SpotProps) {
  const lang = usePolish((s) => s.lang);
  return (
    <button
      type="button"
      className={`cr-spot cr-spot--${tone}${amount > 0 ? ' has-bet' : ''}`}
      onClick={() => onPlace(kind)}
      disabled={disabled}
      aria-label={`${label} — ${pay}${amount > 0 ? L(lang, ` — ${amount} en jeu`, ` — ${amount} at stake`) : ''}`}
    >
      <span className="cr-spot__label">{label}</span>
      <span className="cr-spot__pay">{pay}</span>
      <span className="cr-spot__amount">{amount > 0 ? `${formatChips(amount)} RC` : '—'}</span>
    </button>
  );
}

/** Craps 3D : dés animés, come-out / point, Pass, Don't Pass, Come, Don't Come, Odds et Place 6/8. */
export default function CrapsGame() {
  const lang = usePolish((s) => s.lang);
  const chip = useTableStore((s) => s.chip);
  const phase = useTableStore((s) => s.crapsPhase);
  const point = useTableStore((s) => s.crapsPoint);
  const bets = useTableStore((s) => s.crapsBets);
  const lastBets = useTableStore((s) => s.crapsLastBets);
  const tableId = useTableStore((s) => s.tableId);
  const roll = useTableStore((s) => s.crapsRoll);
  const history = useTableStore((s) => s.crapsHistory);
  const notice = useTableStore((s) => s.notice);
  const balance = useBankBalance();

  const rolling = phase === 'rolling';
  const atRisk = crapsAtRisk(bets);
  const lastTotal = crapsAtRisk(lastBets);
  const limits = tableLimitsFor('craps', Date.now(), tableId);
  const repeatDisabled =
    rolling || lastTotal <= 0 || lastTotal > balance + atRisk || lastTotal < limits.min || lastTotal > limits.max;
  const repeatTitle =
    lastTotal <= 0
      ? L(lang, 'Aucune mise précédente à répéter', 'No previous bet to repeat')
      : lastTotal > balance + atRisk
        ? L(lang, 'Solde insuffisant pour répéter la mise précédente', 'Not enough balance to repeat the previous bet')
        : lastTotal < limits.min || lastTotal > limits.max
          ? L(
              lang,
              `Mise précédente hors limites de la table (${limits.min} à ${limits.max} RC)`,
              `Previous bet outside table limits (${limits.min} to ${limits.max} RC)`,
            )
          : L(
              lang,
              `Rejouer exactement la mise précédente · ${formatChips(lastTotal)} RC`,
              `Replay the exact previous bet · ${formatChips(lastTotal)} RC`,
            );
  const showDice = roll && !rolling;
  const pointLabel = point === null ? 'Come-out' : L(lang, `Point : ${point}`, `Point: ${point}`);
  const oddsPassAllowed = point !== null && bets.pass > 0 && !rolling;
  const oddsDontAllowed = point !== null && bets.dontPass > 0 && !rolling;

  const setChip = (value: number) => {
    audio.unlock();
    useTableStore.getState().setChip(value);
  };
  const place = (kind: CrapsBetKind) => {
    audio.unlock();
    useTableStore.getState().placeCrapsBet(kind);
  };
  const clear = () => {
    audio.unlock();
    useTableStore.getState().clearCrapsBets();
  };
  const doRoll = () => {
    audio.unlock();
    useTableStore.getState().rollCraps();
  };
  const repeat = () => {
    audio.unlock();
    useTableStore.getState().repeatCrapsBets();
  };

  const lastLines = showDice ? roll.lines : [];

  return (
    <div className="table-stage cr">
      <div className="cr__status">
        <div className={`cr__puck ${point === null ? 'is-off' : 'is-on'}`}>
          <span className="cr__puck-small">{point === null ? 'OFF' : 'ON'}</span>
          <span className="cr__puck-value">{point === null ? 'Come-out' : point}</span>
        </div>
        <div className="cr__dice" aria-live="polite">
          <DieFace value={showDice ? roll.dice[0] : 0} rolling={rolling} />
          <DieFace value={showDice ? roll.dice[1] : 0} rolling={rolling} />
        </div>
        <div className="cr__info">
          <p className="cr__phase">{rolling ? L(lang, 'Les dés roulent…', 'Dice are rolling…') : pointLabel}</p>
          {showDice ? (
            <>
              <p className="cr__total">
                {roll.dice[0]} + {roll.dice[1]} = <strong>{roll.total}</strong> · {roll.events.map((e) => msg(lang, e)).join(' · ')}
              </p>
              {lastLines.length > 0 && (
                <p className="cr__lines">
                  {lastLines.map((l, i) => (
                    <span key={`${i}-${l.key}`} className={`cr-line cr-line--${l.result}`}>
                      {l.label}{' '}
                      {l.result === 'win'
                        ? `+${l.returned - l.bet}`
                        : l.result === 'push'
                          ? L(lang, 'annulé', 'pushed')
                          : `−${l.bet}`}
                    </span>
                  ))}
                </p>
              )}
            </>
          ) : (
            <p className="cr__total">
              {rolling
                ? L(lang, 'Résultat imminent…', 'Result coming up…')
                : L(lang, 'Placez vos mises puis lancez les dés.', 'Place your bets, then roll the dice.')}
            </p>
          )}
        </div>
      </div>

      <section className="cr__rtp" aria-label={L(lang, 'RTP et équité du craps', 'Craps RTP and fairness')}>
        <strong>{L(lang, 'RTP expliqué', 'RTP explained')}</strong>
        <p>{L(lang, CRAPS_RTP_INFO.fr, CRAPS_RTP_INFO.en)}</p>
      </section>

      <div className="cr__board" aria-label={L(lang, 'Tapis de mises du craps', 'Craps betting layout')}>
        <BetSpot kind="pass" label="Pass Line" pay="1:1" amount={bets.pass} disabled={rolling} tone="pass" onPlace={place} />
        <BetSpot
          kind="dontPass"
          label="Don’t Pass"
          pay={L(lang, '1:1 · 12 annule', '1:1 · 12 pushes')}
          amount={bets.dontPass}
          disabled={rolling}
          tone="dont"
          onPlace={place}
        />
        <BetSpot kind="come" label="Come" pay="1:1" amount={bets.come} disabled={rolling} tone="come" onPlace={place} />
        <BetSpot
          kind="dontCome"
          label="Don’t Come"
          pay={L(lang, '1:1 · 12 annule', '1:1 · 12 pushes')}
          amount={bets.dontCome}
          disabled={rolling}
          tone="dont"
          onPlace={place}
        />
        <BetSpot
          kind="oddsPass"
          label="Odds Pass"
          pay={point === 4 || point === 10 ? '2:1' : point === 5 || point === 9 ? '3:2' : '6:5'}
          amount={bets.oddsPass}
          disabled={!oddsPassAllowed}
          tone="odds"
          onPlace={place}
        />
        <BetSpot
          kind="oddsDont"
          label="Odds Don’t"
          pay={point === 4 || point === 10 ? '1:2' : point === 5 || point === 9 ? '2:3' : '5:6'}
          amount={bets.oddsDont}
          disabled={!oddsDontAllowed}
          tone="odds"
          onPlace={place}
        />
        <BetSpot kind="place6" label="Place 6" pay="7:6" amount={bets.place6} disabled={rolling} tone="place" onPlace={place} />
        <BetSpot kind="place8" label="Place 8" pay="7:6" amount={bets.place8} disabled={rolling} tone="place" onPlace={place} />
      </div>

      {(bets.comePoints.length > 0 || bets.dontComePoints.length > 0) && (
        <div className="cr__travel">
          {bets.comePoints.map((cp, i) => (
            <span key={`come-${cp.point}-${i}`} className="cr-chip cr-chip--come">
              Come {cp.point} · {formatChips(cp.amount)}
            </span>
          ))}
          {bets.dontComePoints.map((cp, i) => (
            <span key={`dc-${cp.point}-${i}`} className="cr-chip cr-chip--dont">
              Don’t Come {cp.point} · {formatChips(cp.amount)}
            </span>
          ))}
        </div>
      )}

      <div className="table-dock cr__dock">
        <div className="table-dock__row">
          <div className="table-dock__chips" role="group" aria-label={L(lang, 'Jetons', 'Chips')}>
            {CRAPS_CHIPS.map((value) => (
              <button
                key={value}
                type="button"
                className={`chip-btn ${CHIP_STYLES[value] ?? 'chip--blue'}${chip === value ? ' is-active' : ''}`}
                onClick={() => setChip(value)}
                disabled={rolling}
                aria-pressed={chip === value}
              >
                {value}
              </button>
            ))}
          </div>
          <p className="table-dock__total">
            {L(lang, 'En jeu :', 'At stake:')} <strong>{formatChips(atRisk)} RC</strong>{' '}
            <span className="cr__balance">· {L(lang, 'Solde', 'Balance')} {formatChips(balance)} RC</span>
          </p>
          <div className="table-dock__actions">
            <button
              type="button"
              className="table-btn lot33-repeat"
              data-testid="repeat-craps"
              disabled={repeatDisabled}
              title={repeatTitle}
              onClick={repeat}
            >
              {lastTotal > 0
                ? L(lang, `Répéter · ${formatChips(lastTotal)} RC`, `Repeat · ${formatChips(lastTotal)} RC`)
                : L(lang, 'Répéter', 'Repeat')}
            </button>
            <button type="button" className="table-btn" onClick={clear} disabled={rolling || atRisk === 0}>
              {L(lang, 'Effacer', 'Clear')}
            </button>
            <button type="button" className="table-btn table-btn--primary" onClick={doRoll} disabled={rolling}>
              {rolling ? L(lang, 'Lancer en cours…', 'Rolling…') : L(lang, 'Lancer les dés', 'Roll the dice')}
            </button>
          </div>
        </div>
        {notice && <p className="table-dock__warn cr__notice">{msg(lang, notice)}</p>}
        {history.length > 0 && (
          <ul className="cr__history" aria-label={L(lang, 'Historique des lancers', 'Roll history')}>
            {history.slice(0, 10).map((h, i) => (
              <li key={`${h.id}-${i}`} className={h.net > 0 ? 'is-win' : h.net < 0 ? 'is-lose' : ''}>
                <span className="cr__history-dice">
                  {h.dice[0]}·{h.dice[1]}
                </span>
                <span className="cr__history-text">{h.events.map((e) => msg(lang, e)).join(' · ')}</span>
                {h.returned > 0 || h.staked > 0 ? (
                  <span className="cr__history-net">
                    {h.net > 0 ? '+' : h.net < 0 ? '−' : ''}
                    {formatChips(Math.abs(h.net))}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
