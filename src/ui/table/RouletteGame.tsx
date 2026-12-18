import { audio } from '../../audio';
import { formatChips, useWallet } from '../../economy/walletStore';
import {
  makeRouletteBetKey,
  ROULETTE_PAYOUTS,
  rouletteBetNumbers,
  rouletteColor,
  totalRouletteBet,
  type RouletteBetType,
} from '../../games/roulette';
import { ROULETTE_CHIPS, useTableStore, type RouletteMatMode } from '../../games/tableStore';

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

const MODES: Array<{ id: RouletteMatMode; label: string }> = [
  { id: 'straight', label: 'Plein' },
  { id: 'split', label: 'Cheval' },
  { id: 'street', label: 'Transversale' },
  { id: 'corner', label: 'Carré' },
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
  const chip = useTableStore((s) => s.chip);
  const bets = useTableStore((s) => s.rouletteBets);
  const lastBets = useTableStore((s) => s.rouletteLastBets);
  const mode = useTableStore((s) => s.rouletteMode);
  const phase = useTableStore((s) => s.roulettePhase);
  const result = useTableStore((s) => s.rouletteResult);
  const history = useTableStore((s) => s.rouletteHistory);
  const notice = useTableStore((s) => s.notice);
  const balance = useWallet((s) => s.balance);

  const spinning = phase === 'spinning';
  const totalBet = totalRouletteBet(bets);
  const canSpin = !spinning && totalBet > 0 && totalBet <= balance;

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
      useTableStore.setState({ notice: mode === 'corner' ? 'Choisissez un numéro de 1 à 32 pour un carré.' : 'Choisissez un numéro de 1 à 36.' });
      audio.error();
      return;
    }
    place(bet.type, bet.numbers);
  };

  const onSpin = () => {
    audio.unlock();
    useTableStore.getState().spinRoulette();
  };

  const spinningText = spinning ? 'La bille tourne…' : 'Choisissez une zone et posez vos jetons.';

  return (
    <div className="table-stage">
      <div className="roulette__status" aria-live="polite">
        {phase === 'result' && result ? (
          <div className="roulette__result">
            <span className={`roulette__result-ball ${colorClass(result.result)}`}>{result.result}</span>
            <span className="roulette__result-text">
              {roletteColorLabel(result.result)} · {result.totalReturned > 0 ? `+${formatChips(result.totalReturned)} RC rendus` : 'aucun gain'}
            </span>
          </div>
        ) : (
          <p className="roulette__hint">{phase === 'spinning' ? 'La bille tourne…' : spinningText}</p>
        )}
        <div className="roulette__history" aria-label="Derniers tirages">
          {history.length === 0 ? (
            <span className="roulette__history-empty">Derniers tirages : —</span>
          ) : (
            <>
              <span className="roulette__history-label">Derniers tirages</span>
              {history.slice(0, 12).map((n, i) => (
                <span key={`${n}-${i}`} className={`roulette__history-num ${colorClass(n)}`}>
                  {n}
                </span>
              ))}
            </>
          )}
        </div>
      </div>

      <section className="roulette__panel" aria-label="Tapis de roulette">
        <div className="roulette__modes" role="group" aria-label="Type de mise sur les numéros">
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
              {m.label}
            </button>
          ))}
          <span className="roulette__modes-hint">
            {mode === 'straight'
              ? 'Plein 35:1 — touchez un numéro.'
              : mode === 'split'
                ? 'Cheval 17:1 — touchez un numéro, la paire voisine est jouée.'
                : mode === 'street'
                  ? 'Transversale 8:1 — les 3 numéros de la colonne.'
                  : 'Carré 8:1 — le bloc de 4 numéros autour du numéro touché.'}
          </span>
        </div>

        <div className="roulette__board-scroll">
          <div className="roulette__board">
            <button
              type="button"
              className={`rk rk--zero ${amountOn('straight', [0]) > 0 ? 'has-chip' : ''}`}
              disabled={spinning}
              onClick={() => onNumber(0)}
              aria-label="Numéro 0, plein 35 contre 1"
            >
              <span className="rk__num">0</span>
              {amountOn('straight', [0]) > 0 && <span className="rk__chip">{formatChips(amountOn('straight', [0]))}</span>}
            </button>

            <div className="roulette__grid">
              {Array.from({ length: 36 }, (_, i) => i + 1).map((n) => {
                const bet = numberBetForMode(mode, n);
                const amount = bet ? amountOn(bet.type, bet.numbers) : 0;
                return (
                  <button
                    key={n}
                    type="button"
                    className={`rk rk--num ${colorClass(n)}${amount > 0 ? ' has-chip' : ''}`}
                    disabled={spinning}
                    onClick={() => onNumber(n)}
                    aria-label={`Numéro ${n} ${roletteColorLabel(n)}`}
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
                    aria-label={`Colonne ${c}, 2 contre 1`}
                  >
                    <span className="rk__num">Col. {c}</span>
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
                    aria-label={`${d === 1 ? '1re' : d === 2 ? '2e' : '3e'} douzaine, 2 contre 1`}
                  >
                    <span className="rk__num">{d === 1 ? '1re 12' : d === 2 ? '2e 12' : '3e 12'}</span>
                    <span className="rk__pay">2:1</span>
                    {amount > 0 && <span className="rk__chip">{formatChips(amount)}</span>}
                  </button>
                );
              })}
            </div>

            <div className="roulette__simples">
              {(
                [
                  { type: 'low', label: '1-18', aria: 'Manque, 1 à 18' },
                  { type: 'even', label: 'PAIR', aria: 'Pair' },
                  { type: 'red', label: 'ROUGE', aria: 'Rouge', red: true },
                  { type: 'black', label: 'NOIR', aria: 'Noir', dark: true },
                  { type: 'odd', label: 'IMPAIR', aria: 'Impair' },
                  { type: 'high', label: '19-36', aria: 'Passe, 19 à 36' },
                ] as Array<{ type: RouletteBetType; label: string; aria: string; red?: boolean; dark?: boolean }>
              ).map((s) => {
                const nums = rouletteBetNumbers(s.type);
                const amount = amountOn(s.type, nums);
                return (
                  <button
                    key={s.type}
                    type="button"
                    className={`rk rk--outside rk--simple${s.red ? ' is-red' : ''}${s.dark ? ' is-black' : ''}${amount > 0 ? ' has-chip' : ''}`}
                    disabled={spinning}
                    onClick={() => place(s.type, nums)}
                    aria-label={`${s.aria}, ${ROULETTE_PAYOUTS[s.type]} contre 1`}
                  >
                    <span className="rk__num">{s.label}</span>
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
            {notice}
          </p>
        )}
        <div className="table-dock__row">
          <div className="table-dock__chips" role="group" aria-label="Valeur du jeton">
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
            Mise totale : <strong>{formatChips(totalBet)} RC</strong>
            {totalBet > balance && <span className="table-dock__warn"> · solde insuffisant</span>}
          </p>
        </div>
        <div className="table-dock__actions">
          <button type="button" className="table-btn" disabled={spinning || bets.length === 0} onClick={() => useTableStore.getState().undoRouletteBet()}>
            Annuler
          </button>
          <button type="button" className="table-btn" disabled={spinning || bets.length === 0} onClick={() => useTableStore.getState().clearRouletteBets()}>
            Effacer
          </button>
          <button type="button" className="table-btn" disabled={spinning} onClick={() => useTableStore.getState().maxRouletteChip()}>
            Mise max
          </button>
          <button
            type="button"
            className="table-btn"
            disabled={spinning || lastBets.length === 0 || bets.length > 0}
            title={bets.length > 0 ? 'Effacez le tapis pour répéter la mise précédente' : 'Reprendre les mises du dernier tour'}
            onClick={() => useTableStore.getState().repeatRouletteBets()}
          >
            Répéter
          </button>
          <button type="button" className="table-btn table-btn--primary" disabled={!canSpin} onClick={onSpin}>
            {spinning ? 'La bille tourne…' : `Lancer la bille · ${formatChips(totalBet)} RC`}
          </button>
        </div>
      </footer>
    </div>
  );
}

function roletteColorLabel(n: number): string {
  const c = rouletteColor(n);
  return c === 'green' ? 'Zéro vert' : c === 'red' ? 'Rouge' : 'Noir';
}
