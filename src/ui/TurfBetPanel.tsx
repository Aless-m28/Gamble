import { useEffect, useMemo, useState } from 'react';
import { forecastKey, type TurfBetError, type TurfBetType } from '../games/turf/turf';
import { useTurfRoomStore } from '../games/turf/turfRoomStore';
import { useBankBalance } from '../economy/bank';
import { useProfile } from '../progression/profileStore';
import { L } from '../polish/polish';
import { usePolish } from '../polish/polishStore';

const BET_TYPES: TurfBetType[] = ['win', 'place', 'forecast'];
const QUICK_STAKES = [10, 25, 50, 100, 250, 500];

function typeLabel(type: TurfBetType, lang: Parameters<typeof L>[0]): string {
  if (type === 'win') return L(lang, 'Gagnant', 'Win');
  if (type === 'place') return L(lang, 'Placé (3 premiers)', 'Place (top 3)');
  return L(lang, 'Couplé gagnant', 'Forecast');
}

function typeHint(type: TurfBetType, lang: Parameters<typeof L>[0]): string {
  if (type === 'win') return L(lang, 'Choisissez le cheval qui finira 1er.', 'Pick the horse that will finish 1st.');
  if (type === 'place') return L(lang, 'Choisissez un cheval qui finira dans les 3 premiers.', 'Pick a horse that will finish in the top 3.');
  return L(lang, 'Choisissez deux chevaux : ils doivent finir 1er et 2e, dans le désordre.', 'Pick two horses: they must finish 1st and 2nd, in any order.');
}

function errorText(error: TurfBetError, lang: Parameters<typeof L>[0]): string {
  switch (error) {
    case 'course-fermee':
      return L(lang, 'Les paris sont fermés pour cette course.', 'Betting is closed for this race.');
    case 'solde-insuffisant':
      return L(lang, 'Solde insuffisant pour cette mise.', 'Not enough chips for this stake.');
    case 'mise-invalide':
      return L(lang, 'Mise invalide : entier ≥ 1 RC.', 'Invalid stake: whole number ≥ 1 RC.');
    case 'cheval-repete':
      return L(lang, 'Choisissez deux chevaux différents.', 'Pick two different horses.');
    case 'cheval-non-partant':
      return L(lang, 'Ce cheval ne part pas.', 'This horse is not running.');
    case 'trop-peu-de-partants':
      return L(lang, 'Trop peu de partants pour ce pari.', 'Too few runners for this bet.');
    default:
      return L(lang, 'Choix indisponible.', 'Choice unavailable.');
  }
}

/**
 * Étape 3 — fiche de pari du guichet du Turf : 8 partants et leurs cotes,
 * trois paris (gagnant, placé, couplé gagnant désordre), jetons rapides + saisie
 * libre, validation (débit) et annulation avant le départ (remboursement).
 */
export default function TurfBetPanel() {
  const lang = usePolish((s) => s.lang);
  const phase = useTurfRoomStore((s) => s.phase);
  const bettingLeft = useTurfRoomStore((s) => s.bettingLeft);
  const raceNo = useTurfRoomStore((s) => s.raceNo);
  const odds = useTurfRoomStore((s) => s.odds);
  const forecastOdds = useTurfRoomStore((s) => s.forecastOdds);
  const tickets = useTurfRoomStore((s) => s.tickets);
  const settlement = useTurfRoomStore((s) => s.settlement);
  const closeShop = useTurfRoomStore((s) => s.closeShop);
  const placeBet = useTurfRoomStore((s) => s.placeBet);
  const cancelBet = useTurfRoomStore((s) => s.cancelBet);
  const balance = useBankBalance();

  const [betType, setBetType] = useState<TurfBetType>('win');
  // Sélection et erreur liées à la course affichée : un changement de course repart à vide.
  const [selState, setSelState] = useState<{ raceNo: number; selected: number[]; error: string }>({
    raceNo,
    selected: [],
    error: '',
  });
  const [stakeText, setStakeText] = useState('50');
  const active = selState.raceNo === raceNo ? selState : { raceNo, selected: [] as number[], error: '' };
  const selected = active.selected;
  const error = active.error;
  const setSelected = (fn: (prev: number[]) => number[]): void => {
    setSelState((s) => {
      const base = s.raceNo === raceNo ? s : { raceNo, selected: [] as number[], error: '' };
      return { ...base, selected: fn(base.selected) };
    });
  };
  const setError = (value: string): void => {
    setSelState((s) => {
      const base = s.raceNo === raceNo ? s : { raceNo, selected: [] as number[], error: '' };
      return { ...base, error: value };
    });
  };

  // Échap referme la fiche.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeShop();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeShop]);

  const stake = Number.parseInt(stakeText, 10);
  const stakeOk = Number.isFinite(stake) && stake >= 1 && Number.isInteger(stake);
  const sortedSelected = useMemo(() => [...selected].sort((a, b) => a - b), [selected]);

  let pairOdds: number | null = null;
  let activeOdds: number | null = null;
  if (betType === 'forecast') {
    if (sortedSelected.length === 2) {
      pairOdds = forecastOdds[forecastKey(sortedSelected[0]!, sortedSelected[1]!)] ?? null;
    }
  } else if (sortedSelected.length === 1) {
    const row = odds.find((o) => o.runnerId === sortedSelected[0]);
    activeOdds = row ? (betType === 'win' ? row.win : row.place) : null;
  }
  const chosenOdds = betType === 'forecast' ? pairOdds : activeOdds;
  const selectionReady = betType === 'forecast' ? sortedSelected.length === 2 : sortedSelected.length === 1;
  const canBet = phase === 'betting' && selectionReady && stakeOk && chosenOdds !== null;
  const potential = canBet ? Math.round(stake * chosenOdds!) : 0;

  const toggleRunner = (runnerId: number): void => {
    setError('');
    setSelected((prev) => {
      if (betType === 'forecast') {
        if (prev.includes(runnerId)) return prev.filter((id) => id !== runnerId);
        if (prev.length >= 2) return [prev[0]!, runnerId];
        return [...prev, runnerId];
      }
      return prev.includes(runnerId) ? [] : [runnerId];
    });
  };

  const changeType = (type: TurfBetType): void => {
    setBetType(type);
    setSelected((prev) => (type === 'forecast' ? prev.slice(0, 2) : prev.slice(0, 1)));
    setError('');
  };

  const setStake = (value: number): void => {
    setStakeText(String(value));
    setError('');
  };

  const submit = (): void => {
    if (!canBet) return;
    const result = betType === 'forecast'
      ? placeBet({ type: 'forecast', runnerIds: [sortedSelected[0]!, sortedSelected[1]!], stake })
      : placeBet({ type: betType, runnerId: sortedSelected[0]!, stake });
    if (!result.ok) {
      setError(errorText(result.error, lang));
      return;
    }
    setError('');
    setSelected(() => []);
    useProfile.getState().pushToast({
      kind: 'info',
      icon: '🎫',
      text: L(
        lang,
        `Ticket n°${result.ticket.id} validé · course n°${raceNo} · ${result.ticket.stake} RC à la cote ${result.ticket.odds}`,
        `Ticket #${result.ticket.id} placed · race #${raceNo} · ${result.ticket.stake} RC at odds ${result.ticket.odds}`,
      ),
    });
  };

  const cancel = (ticketId: number): void => {
    const result = cancelBet(ticketId);
    if (!result.ok) {
      setError(errorText(result.error, lang));
      return;
    }
    setError('');
    useProfile.getState().pushToast({
      kind: 'info',
      icon: '↩️',
      text: L(lang, `Ticket n°${ticketId} annulé, mise remboursée.`, `Ticket #${ticketId} cancelled, stake refunded.`),
    });
  };

  const phaseTitle = phase === 'betting'
    ? L(lang, `Départ dans ${bettingLeft} s`, `Start in ${bettingLeft} s`)
    : phase === 'racing'
      ? L(lang, 'Course en cours — paris fermés', 'Race in progress — betting closed')
      : L(lang, 'Arrivée — paris fermés', 'Finish — betting closed');

  return (
    <aside className="turf-bet" role="dialog" aria-label={L(lang, 'Guichet de pari du Turf', 'Turf betting desk')}>
      <header className="turf-bet__head">
        <div className="turf-bet__titles">
          <span className="turf-bet__badge">
            {L(lang, `GUICHET DU TURF · COURSE N°${raceNo}`, `TURF BETTING DESK · RACE #${raceNo}`)}
          </span>
          <span className={`turf-bet__phase turf-bet__phase--${phase}`}>{phaseTitle}</span>
        </div>
        <button
          type="button"
          className="turf-bet__close"
          onClick={closeShop}
          aria-label={L(lang, 'Fermer la fiche de pari', 'Close the betting sheet')}
        >
          ✕
        </button>
      </header>

      {phase === 'betting' ? (
        <>
          <div className="turf-bet__types" role="tablist" aria-label={L(lang, 'Type de pari', 'Bet type')}>
            {BET_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                role="tab"
                aria-selected={betType === type}
                className={`turf-bet__type${betType === type ? ' is-active' : ''}`}
                onClick={() => changeType(type)}
              >
                {typeLabel(type, lang)}
              </button>
            ))}
          </div>
          <p className="turf-bet__hint">{typeHint(betType, lang)}</p>

          <ul className="turf-bet__runners">
            {odds.map((o) => {
              const isPicked = selected.includes(o.runnerId);
              const value = betType === 'win' ? o.win : betType === 'place' ? o.place : null;
              return (
                <li key={o.runnerId}>
                  <button
                    type="button"
                    className={`turf-bet__runner${isPicked ? ' is-picked' : ''}`}
                    aria-pressed={isPicked}
                    onClick={() => toggleRunner(o.runnerId)}
                  >
                    <span className="turf-bet__lane">{o.lane + 1}</span>
                    <span className="turf-bet__name">{o.name}</span>
                    <span className="turf-bet__odds">
                      {value !== null
                        ? L(lang, `cote ${value.toFixed(2)}`, `odds ${value.toFixed(2)}`)
                        : isPicked
                          ? `✓ ${o.runnerId}`
                          : `+ ${o.runnerId}`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {betType === 'forecast' && (
            <p className="turf-bet__pair">
              {sortedSelected.length === 2
                ? L(
                    lang,
                    `Couplé ${sortedSelected[0]}–${sortedSelected[1]} : cote ${pairOdds !== null ? pairOdds.toFixed(2) : '—'}`,
                    `Forecast ${sortedSelected[0]}–${sortedSelected[1]}: odds ${pairOdds !== null ? pairOdds.toFixed(2) : '—'}`,
                  )
                : L(lang, 'Sélectionnez deux chevaux.', 'Select two horses.')}
            </p>
          )}

          <div className="turf-bet__stake">
            <span className="turf-bet__label">{L(lang, 'Mise (Royal Chips)', 'Stake (Royal Chips)')}</span>
            <div className="turf-bet__chips">
              {QUICK_STAKES.map((v) => (
                <button
                  key={v}
                  type="button"
                  className={`turf-bet__chip${stake === v ? ' is-active' : ''}`}
                  onClick={() => setStake(v)}
                >
                  {v}
                </button>
              ))}
            </div>
            <input
              className="turf-bet__input"
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              value={stakeText}
              aria-label={L(lang, 'Montant de la mise en Royal Chips', 'Stake amount in Royal Chips')}
              onChange={(e) => {
                setStakeText(e.target.value);
                setError('');
              }}
            />
          </div>

          <div className="turf-bet__summary">
            <span>{L(lang, `Solde : ${balance} RC`, `Balance: ${balance} RC`)}</span>
            <span>
              {canBet
                ? L(lang, `Gain potentiel : ${potential} RC`, `Potential return: ${potential} RC`)
                : L(lang, 'Choisissez votre pari et la mise.', 'Pick your bet and stake.')}
            </span>
          </div>

          {error && <p className="turf-bet__error" role="alert">{error}</p>}

          <button
            type="button"
            className="turf-bet__submit"
            disabled={!canBet}
            onClick={submit}
          >
            {L(lang, `Valider le pari · ${stakeOk ? stake : '—'} RC`, `Place bet · ${stakeOk ? stake : '—'} RC`)}
          </button>
        </>
      ) : (
        <p className="turf-bet__closed">
          {phase === 'racing'
            ? L(lang, 'Les paris sont fermés pendant la course. Le paiement est automatique à l’arrivée.', 'Betting is closed during the race. Payout is automatic at the finish.')
            : L(lang, 'Course terminée. Le guichet rouvre pour la course suivante.', 'Race over. The desk reopens for the next race.')}
        </p>
      )}

      {tickets.length > 0 && (
        <section className="turf-bet__tickets">
          <h4>{L(lang, 'Vos tickets en cours', 'Your open tickets')}</h4>
          <ul>
            {tickets.map((t) => (
              <li key={t.id} className="turf-bet__ticket">
                <div className="turf-bet__ticket-main">
                  <span className="turf-bet__ticket-type">{typeLabel(t.type, lang)}</span>
                  <span className="turf-bet__ticket-names">{t.names.join(' / ')}</span>
                  <span className="turf-bet__ticket-meta">
                    {L(
                      lang,
                      `Ticket n°${t.id} · ${t.stake} RC · cote ${t.odds.toFixed(2)} · gain max ${t.potential} RC`,
                      `Ticket #${t.id} · ${t.stake} RC · odds ${t.odds.toFixed(2)} · max return ${t.potential} RC`,
                    )}
                  </span>
                </div>
                {phase === 'betting' && (
                  <button type="button" className="turf-bet__cancel" onClick={() => cancel(t.id)}>
                    {L(lang, 'Annuler', 'Cancel')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {settlement && settlement.lines.length > 0 && (
        <section className="turf-bet__tickets">
          <h4>{L(lang, `Résultat course n°${settlement.raceNo}`, `Race #${settlement.raceNo} result`)}</h4>
          <ul>
            {settlement.lines.map((line) => (
              <li key={line.id} className={`turf-bet__ticket${line.won ? ' is-won' : ' is-lost'}`}>
                <div className="turf-bet__ticket-main">
                  <span className="turf-bet__ticket-type">{typeLabel(line.type, lang)}</span>
                  <span className="turf-bet__ticket-names">{line.names.join(' / ')}</span>
                  <span className="turf-bet__ticket-meta">
                    {L(
                      lang,
                      `Mise ${line.stake} RC · cote ${line.odds.toFixed(2)}`,
                      `Stake ${line.stake} RC · odds ${line.odds.toFixed(2)}`,
                    )}
                  </span>
                </div>
                <span className="turf-bet__ticket-pay">
                  {line.won
                    ? L(lang, `+${line.returned} RC`, `+${line.returned} RC`)
                    : L(lang, 'perdu', 'lost')}
                </span>
              </li>
            ))}
          </ul>
          <p className="turf-bet__total">
            {L(
              lang,
              `Total crédité : ${settlement.totalReturned} RC pour ${settlement.totalStaked} RC misés`,
              `Total credited: ${settlement.totalReturned} RC for ${settlement.totalStaked} RC staked`,
            )}
          </p>
        </section>
      )}
    </aside>
  );
}
