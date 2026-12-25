import { useState } from 'react';
import { useBankBalance } from '../../economy/bank';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import {
  makeRouletteBetKey,
  ROULETTE_PAYOUTS,
  rouletteBetNumbers,
  rouletteColor,
  totalRouletteBet,
  type RouletteBetType,
} from '../../games/roulette';
import { rouletteStats } from '../../games/rouletteStats';
import { rtpLine } from '../../games/rtp';
import { ANNOUNCED_DEFS, announcedMaxReturn, announcedNumbers, realTableRows, type AnnouncedKind } from '../../games/phase19/announcedBets';
import { ROULETTE_CHIPS, tableLimitsFor, useTableStore, type RouletteMatMode } from '../../games/tableStore';
import { L, msg, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

const CHIP_STYLES: Record<number, string> = {
  5: 'chip--red',
  10: 'chip--blue',
  20: 'chip--green',
  25: 'chip--blue',
  40: 'chip--green',
  50: 'chip--gold',
  100: 'chip--black',
  200: 'chip--gold',
  250: 'chip--black',
  500: 'chip--purple',
};

const MODES: Array<{ id: RouletteMatMode; fr: string; en: string }> = [
  { id: 'straight', fr: 'Plein', en: 'Straight' },
  { id: 'split', fr: 'Cheval', en: 'Split' },
  { id: 'street', fr: 'Transversale', en: 'Street' },
  { id: 'corner', fr: 'Carré', en: 'Corner' },
];

const SIMPLE_BETS: Array<{ type: RouletteBetType; fr: string; en: string; ariaFr: string; ariaEn: string; red?: boolean; dark?: boolean }> = [
  { type: 'low', fr: '1-18', en: '1-18', ariaFr: 'Manque, 1 à 18', ariaEn: 'Low, 1 to 18' },
  { type: 'even', fr: 'PAIR', en: 'EVEN', ariaFr: 'Pair', ariaEn: 'Even' },
  { type: 'red', fr: 'ROUGE', en: 'RED', ariaFr: 'Rouge', ariaEn: 'Red', red: true },
  { type: 'black', fr: 'NOIR', en: 'BLACK', ariaFr: 'Noir', ariaEn: 'Black', dark: true },
  { type: 'odd', fr: 'IMPAIR', en: 'ODD', ariaFr: 'Impair', ariaEn: 'Odd' },
  { type: 'high', fr: '19-36', en: '19-36', ariaFr: 'Passe, 19 à 36', ariaEn: 'High, 19 to 36' },
];

function numberBetForMode(mode: RouletteMatMode, n: number): { type: RouletteBetType; numbers: number[] } | null {
  if (mode === 'straight') return { type: 'straight', numbers: [n] };
  if (n === 0) return mode === 'split' ? { type: 'split', numbers: [0, 1] } : null;
  if (mode === 'split') {
    const col = Math.floor((n - 1) / 3);
    const partner = col < 11 ? n + 3 : n - 3;
    return { type: 'split', numbers: [n, partner] };
  }
  if (mode === 'street') {
    const start = Math.floor((n - 1) / 3) * 3 + 1;
    return { type: 'street', numbers: [start, start + 1, start + 2] };
  }
  // Carré : bloc de 4 numéros (2 rangées × 2 colonnes).
  let start = n % 3 === 0 ? n - 1 : n;
  if (start > 32) start -= 3;
  if (start <= 0 || start > 32 || (start - 1) % 3 === 2) return null;
  return { type: 'corner', numbers: [start, start + 1, start + 3, start + 4] };
}

function colorClass(n: number): string {
  const c = rouletteColor(n);
  return c === 'green' ? 'is-green' : c === 'red' ? 'is-red' : 'is-black';
}

/** Roulette européenne jouable : tapis cliquable, jetons, roue 3D animée, historique. */
export default function RouletteGame() {
  const lang = usePolish((s) => s.lang);
  const chip = useTableStore((s) => s.chip);
  const bets = useTableStore((s) => s.rouletteBets);
  const lastBets = useTableStore((s) => s.rouletteLastBets);
  const tableId = useTableStore((s) => s.tableId);
  const mode = useTableStore((s) => s.rouletteMode);
  const phase = useTableStore((s) => s.roulettePhase);
  const result = useTableStore((s) => s.rouletteResult);
  const history = useTableStore((s) => s.rouletteHistory);
  const notice = useTableStore((s) => s.notice);
  const balance = useBankBalance();
  const [annKind, setAnnKind] = useState<AnnouncedKind>('voisins');
  const [neighbor, setNeighbor] = useState(0);

  const spinning = phase === 'spinning';
  const totalBet = totalRouletteBet(bets);
  const canSpin = !spinning && totalBet > 0 && totalBet <= balance;
  const lastTotal = totalRouletteBet(lastBets);
  const limits = tableLimitsFor('roulette', Date.now(), tableId);
  const repeatDisabled =
    spinning || lastBets.length === 0 || lastTotal > balance || lastTotal < limits.min || lastTotal > limits.max;
  const repeatTitle =
    lastBets.length === 0
      ? L(lang, 'Aucune mise précédente à répéter', 'No previous bet to repeat')
      : lastTotal > balance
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

  const place = (type: RouletteBetType, numbers: number[]) => {
    audio.unlock();
    useTableStore.getState().placeRouletteBet(type, numbers);
  };

  const amountOn = (type: RouletteBetType, numbers: number[]): number => {
    const key = makeRouletteBetKey(type, numbers);
    return bets.find((b) => b.key === key)?.amount ?? 0;
  };

  const onNumber = (n: number) => {
    const bet = numberBetForMode(mode, n);
    if (!bet) {
      useTableStore.setState({
        notice:
          mode === 'corner'
            ? L(lang, 'Choisissez un numéro de 1 à 32 pour un carré.', 'Pick a number from 1 to 32 for a corner bet.')
            : L(lang, 'Choisissez un numéro de 1 à 36.', 'Pick a number from 1 to 36.'),
      });
      audio.error();
      return;
    }
    place(bet.type, bet.numbers);
  };

  const onSpin = () => {
    audio.unlock();
    useTableStore.getState().spinRoulette();
  };

  const spinningText = spinning
    ? L(lang, 'La bille tourne…', 'The ball is spinning…')
    : L(lang, 'Choisissez une zone et posez vos jetons.', 'Pick a spot and place your chips.');

  const modeHint =
    mode === 'straight'
      ? L(lang, 'Plein 35:1 — touchez un numéro.', 'Straight 35:1 — tap a number.')
      : mode === 'split'
        ? L(lang, 'Cheval 17:1 — touchez un numéro, la paire voisine est jouée.', 'Split 17:1 — tap a number and the adjacent pair is bet.')
        : mode === 'street'
          ? L(lang, 'Transversale 11:1 — les 3 numéros de la colonne.', 'Street 11:1 — the 3 numbers in the row.')
          : L(lang, 'Carré 8:1 — le bloc de 4 numéros autour du numéro touché.', 'Corner 8:1 — the block of 4 numbers around the tapped number.');

  const colorLabel = (n: number) => colorLabelFor(lang, n);

  const placeAnnounced = (kind: AnnouncedKind, chosen = 0) => {
    audio.unlock();
    useTableStore.getState().placeRouletteAnnounced(kind, chosen);
    setAnnKind(kind);
  };

  const annMax = announcedMaxReturn(annKind, chip, annKind === 'neighbors' ? neighbor : 0);
  const annNumbers = announcedNumbers(annKind, annKind === 'neighbors' ? neighbor : 0);
  const annUnits = ANNOUNCED_DEFS.find((d) => d.kind === annKind)?.units ?? 0;

  return (
    <div className="table-stage">
      <div className="roulette__status" aria-live="polite">
        {phase === 'result' && result ? (
          <div className="roulette__result">
            <span className={`roulette__result-ball ${colorClass(result.result)}`}>{result.result}</span>
            <span className="roulette__result-text">
              {colorLabel(result.result)} ·{' '}
              {result.totalReturned > 0
                ? L(lang, `+${formatChips(result.totalReturned)} RC rendus`, `+${formatChips(result.totalReturned)} RC returned`)
                : L(lang, 'aucun gain', 'no win')}
            </span>
          </div>
        ) : (
          <p className="roulette__hint">{spinning ? L(lang, 'La bille tourne…', 'The ball is spinning…') : spinningText}</p>
        )}
        <div className="roulette__stats" aria-live="polite">
          {(() => {
            const st = rouletteStats(history);
            if (st.spins === 0) return null;
            return (
              <>
                <span className="roulette__stat">
                  {L(lang, 'Dernier', 'Last')} : <strong>{st.last ?? '—'}</strong>
                </span>
                <span className="roulette__stat">
                  {L(lang, 'Chaud', 'Hot')} :{' '}
                  <strong>{st.hot.filter((x) => x.count > 0).map((x) => `${x.number}×${x.count}`).join(', ') || '—'}</strong>
                </span>
                <span className="roulette__stat">
                  {L(lang, 'Froid', 'Cold')} : <strong>{st.cold.map((x) => x.number).join(', ')}</strong>
                </span>
                <span className="roulette__stat">
                  {L(lang, 'Rouge / Noir / Zéro', 'Red / Black / Zero')} : {st.reds} / {st.blacks} / {st.greens}
                </span>
              </>
            );
          })()}
        </div>
        <div className="roulette__history" aria-label={L(lang, 'Derniers tirages', 'Latest numbers')}>
          {history.length === 0 ? (
            <span className="roulette__history-empty">{L(lang, 'Derniers tirages : —', 'Latest numbers: —')}</span>
          ) : (
            <>
              <span className="roulette__history-label">{L(lang, 'Derniers tirages', 'Latest numbers')}</span>
              {history.slice(0, 12).map((n, i) => (
                <span key={`${n}-${i}`} className={`roulette__history-num ${colorClass(n)}`}>
                  {n}
                </span>
              ))}
            </>
          )}
        </div>
        <p className="roulette__rtp">{rtpLine('roulette', lang)}</p>
      </div>

      <section className="roulette__panel" aria-label={L(lang, 'Tapis de roulette', 'Roulette layout')}>
        <div className="roulette__modes" role="group" aria-label={L(lang, 'Type de mise sur les numéros', 'Number bet type')}>
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`roulette__mode${mode === m.id ? ' is-active' : ''}`}
              aria-pressed={mode === m.id}
              disabled={spinning}
              onClick={() => {
                audio.unlock();
                useTableStore.getState().setRouletteMode(m.id);
              }}
            >
              {L(lang, m.fr, m.en)}
            </button>
          ))}
          <span className="roulette__modes-hint">{modeHint}</span>
        </div>

        <div className="p19-announced" role="group" aria-label={L(lang, 'Mises annoncées de la roulette française', 'French roulette call bets')}>
          <div className="p19-announced__head">
            <strong>{L(lang, 'Mises annoncées', 'Call bets')}</strong>
            <span>{L(lang, 'Disposition réelle du tapis : 0 à gauche, rangée du haut 3-2-1.', 'Real table layout: 0 on the left, top row 3-2-1.')}</span>
          </div>
          <div className="p19-announced__list">
            {ANNOUNCED_DEFS.map((d) => (
              <button
                key={d.kind}
                type="button"
                className={`p19-announced__btn${annKind === d.kind ? ' is-active' : ''}`}
                disabled={spinning}
                aria-pressed={annKind === d.kind}
                title={L(
                  lang,
                  `${d.numbersCount} numéros · ${d.units} jetons · retour max ${formatChips(announcedMaxReturn(d.kind, chip, d.kind === 'neighbors' ? neighbor : 0))} RC`,
                  `${d.numbersCount} numbers · ${d.units} chips · max return ${formatChips(announcedMaxReturn(d.kind, chip, d.kind === 'neighbors' ? neighbor : 0))} RC`,
                )}
                onClick={() => placeAnnounced(d.kind, d.kind === 'neighbors' ? neighbor : 0)}
              >
                <span className="p19-announced__icon" aria-hidden="true">{d.kind === 'voisins' ? '🎯' : d.kind === 'tiers' ? '🎡' : d.kind === 'orphelins' ? '🎲' : '📍'}</span>
                <span>{L(lang, d.fr, d.en)}</span>
                <small>
                  {d.units} × {formatChips(chip)} = {formatChips(d.units * chip)} RC · {d.numbersCount} {L(lang, 'numéros', 'numbers')}
                </small>
              </button>
            ))}
          </div>
          <div className="p19-announced__neighbor">
            <label>
              {L(lang, 'Pivot voisins en pleine piste (0–36)', 'Full-track neighbours pivot (0–36)')}
              <input
                type="number"
                min={0}
                max={36}
                value={neighbor}
                disabled={spinning}
                onChange={(e) => setNeighbor(Math.max(0, Math.min(36, Math.round(Number(e.target.value) || 0))))}
                aria-label={L(lang, 'Numéro pivot pour les voisins en pleine piste', 'Pivot number for full-track neighbours')}
              />
            </label>
            <button type="button" className="table-btn table-btn--small" disabled={spinning} onClick={() => placeAnnounced('neighbors', neighbor)}>
              {L(lang, 'Jouer les 5 voisins', 'Bet the 5 neighbours')}
            </button>
            <span className="p19-announced__detail">
              {L(lang, 'Sélection', 'Selection')} : {annNumbers.join(' · ')} — {annUnits} {L(lang, 'jetons', 'chips')} · {L(lang, 'retour max', 'max return')} {formatChips(annMax)} RC
            </span>
          </div>
        </div>

        <div className="roulette__board-scroll">
          <div className="roulette__board">
            <button
              type="button"
              className={`rk rk--zero ${amountOn('straight', [0]) > 0 ? 'has-chip' : ''}`}
              disabled={spinning}
              onClick={() => onNumber(0)}
              aria-label={L(lang, 'Numéro 0, plein 35 contre 1', 'Number 0, straight 35 to 1')}
            >
              <span className="rk__num">0</span>
              {amountOn('straight', [0]) > 0 && <span className="rk__chip">{formatChips(amountOn('straight', [0]))}</span>}
            </button>

            <div className="roulette__grid">
              {realTableRows().flat().map((n) => {
                const bet = numberBetForMode(mode, n);
                const amount = bet ? amountOn(bet.type, bet.numbers) : 0;
                return (
                  <button
                    key={n}
                    type="button"
                    className={`rk rk--num ${colorClass(n)}${amount > 0 ? ' has-chip' : ''}`}
                    disabled={spinning}
                    onClick={() => onNumber(n)}
                    aria-label={L(lang, `Numéro ${n} ${colorLabel(n)}`, `Number ${n} ${colorLabel(n)}`)}
                  >
                    <span className="rk__num">{n}</span>
                    {amount > 0 && <span className="rk__chip">{formatChips(amount)}</span>}
                  </button>
                );
              })}
            </div>

            <div className="roulette__cols">
              {[1, 2, 3].map((c) => {
                const nums = rouletteBetNumbers('column', c);
                const amount = amountOn('column', nums);
                return (
                  <button
                    key={c}
                    type="button"
                    className={`rk rk--outside rk--column${amount > 0 ? ' has-chip' : ''}`}
                    disabled={spinning}
                    onClick={() => place('column', nums)}
                    aria-label={L(lang, `Colonne ${c}, 2 contre 1`, `Column ${c}, 2 to 1`)}
                  >
                    <span className="rk__num">{L(lang, `Col. ${c}`, `Col. ${c}`)}</span>
                    <span className="rk__pay">2:1</span>
                    {amount > 0 && <span className="rk__chip">{formatChips(amount)}</span>}
                  </button>
                );
              })}
            </div>

            <div className="roulette__dozens">
              {[1, 2, 3].map((d) => {
                const nums = rouletteBetNumbers('dozen', d);
                const amount = amountOn('dozen', nums);
                return (
                  <button
                    key={d}
                    type="button"
                    className={`rk rk--outside rk--dozen${amount > 0 ? ' has-chip' : ''}`}
                    disabled={spinning}
                    onClick={() => place('dozen', nums)}
                    aria-label={
                      lang === 'en'
                        ? `${d === 1 ? '1st' : d === 2 ? '2nd' : '3rd'} dozen, 2 to 1`
                        : `${d === 1 ? '1re' : d === 2 ? '2e' : '3e'} douzaine, 2 contre 1`
                    }
                  >
                    <span className="rk__num">
                      {lang === 'en' ? `${d === 1 ? '1st' : d === 2 ? '2nd' : '3rd'} 12` : `${d === 1 ? '1re' : d === 2 ? '2e' : '3e'} 12`}
                    </span>
                    <span className="rk__pay">2:1</span>
                    {amount > 0 && <span className="rk__chip">{formatChips(amount)}</span>}
                  </button>
                );
              })}
            </div>

            <div className="roulette__simples">
              {SIMPLE_BETS.map((s) => {
                const nums = rouletteBetNumbers(s.type);
                const amount = amountOn(s.type, nums);
                return (
                  <button
                    key={s.type}
                    type="button"
                    className={`rk rk--outside rk--simple${s.red ? ' is-red' : ''}${s.dark ? ' is-black' : ''}${amount > 0 ? ' has-chip' : ''}`}
                    disabled={spinning}
                    onClick={() => place(s.type, nums)}
                    aria-label={
                      lang === 'en'
                        ? `${s.ariaEn}, ${ROULETTE_PAYOUTS[s.type]} to 1`
                        : `${s.ariaFr}, ${ROULETTE_PAYOUTS[s.type]} contre 1`
                    }
                  >
                    <span className="rk__num">{L(lang, s.fr, s.en)}</span>
                    {amount > 0 && <span className="rk__chip">{formatChips(amount)}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <footer className="table-dock">
        {notice && (
          <p className="slot__notice" role="alert">
            {msg(lang, notice)}
          </p>
        )}
        <div className="table-dock__row">
          <div className="table-dock__chips" role="group" aria-label={L(lang, 'Valeur du jeton', 'Chip value')}>
            {ROULETTE_CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                className={`chip-btn ${CHIP_STYLES[c] ?? 'chip--gold'}${chip === c ? ' is-active' : ''}`}
                aria-pressed={chip === c}
                disabled={spinning}
                onClick={() => {
                  audio.unlock();
                  useTableStore.getState().setChip(c);
                }}
              >
                {c}
              </button>
            ))}
          </div>
          <p className="table-dock__total">
            {L(lang, 'Mise totale :', 'Total bet:')} <strong>{formatChips(totalBet)} RC</strong>
            {totalBet > balance && <span className="table-dock__warn"> · {L(lang, 'solde insuffisant', 'insufficient balance')}</span>}
          </p>
        </div>
        <div className="table-dock__actions">
          <button
            type="button"
            className="table-btn"
            disabled={spinning || bets.length === 0}
            onClick={() => useTableStore.getState().undoRouletteBet()}
          >
            {L(lang, 'Annuler', 'Undo')}
          </button>
          <button
            type="button"
            className="table-btn"
            disabled={spinning || bets.length === 0}
            onClick={() => useTableStore.getState().clearRouletteBets()}
          >
            {L(lang, 'Effacer', 'Clear')}
          </button>
          <button type="button" className="table-btn" disabled={spinning} onClick={() => useTableStore.getState().maxRouletteChip()}>
            {L(lang, 'Mise max', 'Max bet')}
          </button>
          <button
            type="button"
            className="table-btn lot33-repeat"
            data-testid="repeat-roulette"
            disabled={repeatDisabled}
            title={repeatTitle}
            onClick={() => {
              audio.unlock();
              useTableStore.getState().repeatRouletteBets();
            }}
          >
            {lastTotal > 0
              ? L(lang, `Répéter · ${formatChips(lastTotal)} RC`, `Repeat · ${formatChips(lastTotal)} RC`)
              : L(lang, 'Répéter', 'Repeat')}
          </button>
          <button type="button" className="table-btn table-btn--primary" disabled={!canSpin} onClick={onSpin}>
            {spinning
              ? L(lang, 'La bille tourne…', 'The ball is spinning…')
              : L(lang, `Lancer la bille · ${formatChips(totalBet)} RC`, `Spin the ball · ${formatChips(totalBet)} RC`)}
          </button>
        </div>
      </footer>
    </div>
  );
}

function colorLabelFor(lang: Lang, n: number): string {
  const c = rouletteColor(n);
  if (c === 'green') return L(lang, 'Zéro vert', 'Green zero');
  return c === 'red' ? L(lang, 'Rouge', 'Red') : L(lang, 'Noir', 'Black');
}
