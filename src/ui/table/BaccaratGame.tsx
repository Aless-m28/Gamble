import { useBankBalance } from '../../economy/bank';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import {
  BACCARAT_DECKS,
  BACCARAT_RESHUFFLE_AT,
  BACCARAT_RTP,
  BACCARAT_RTP_INFO,
  baccaratDealSteps,
  baccaratReveal,
  type BaccaratBets,
} from '../../games/baccarat';
import { BACCARAT_CHIPS, tableLimitsFor, useTableStore, type BaccaratHandRecord } from '../../games/tableStore';
import { L, msg, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { PlayingCard } from './BlackjackGame';

const CHIP_STYLES: Record<number, string> = {
  20: 'chip--green',
  40: 'chip--green',
  100: 'chip--black',
  200: 'chip--gold',
  500: 'chip--purple',
};

const ZONES: Array<{
  side: keyof BaccaratBets;
  fr: string;
  en: string;
  payFr: string;
  payEn: string;
  rtpFr: string;
  rtpEn: string;
  cls: string;
}> = [
  { side: 'player', fr: 'Joueur', en: 'Player', payFr: '1:1', payEn: '1:1', rtpFr: 'RTP 98,76 %', rtpEn: 'RTP 98.76%', cls: 'is-player' },
  { side: 'banker', fr: 'Banque', en: 'Banker', payFr: '0,95:1', payEn: '0.95:1', rtpFr: 'RTP 98,94 %', rtpEn: 'RTP 98.94%', cls: 'is-banker' },
  { side: 'tie', fr: 'Égalité', en: 'Tie', payFr: '8:1', payEn: '8:1', rtpFr: 'RTP 85,64 %', rtpEn: 'RTP 85.64%', cls: 'is-tie' },
];

function outcomeText(lang: Lang, round: { outcome: 'player' | 'banker' | 'tie'; natural: boolean }): string {
  if (round.outcome === 'tie') return L(lang, 'Égalité', 'Tie');
  const side = round.outcome === 'player' ? L(lang, 'Joueur', 'Player') : L(lang, 'Banque', 'Banker');
  return round.natural
    ? L(lang, `${side} gagne (naturel)`, `${side} wins (natural)`)
    : L(lang, `${side} gagne`, `${side} wins`);
}

function outcomeLetter(o: BaccaratHandRecord['outcome']): string {
  return o === 'banker' ? 'B' : o === 'player' ? 'P' : 'T';
}

function HistoryPanel({ lang, history }: { lang: Lang; history: BaccaratHandRecord[] }) {
  if (history.length === 0) return null;
  return (
    <section className="ba__history" aria-label={L(lang, 'Historique des mains B/P/T', 'B/P/T hand history')}>
      <div className="ba__bead" aria-label={L(lang, 'Grille des résultats', 'Outcome bead plate')}>
        {[...history].reverse().slice(-24).map((h) => (
          <span
            key={`bead-${h.id}`}
            className={`ba__bead-dot is-${h.outcome}`}
            title={L(
              lang,
              `Joueur ${h.playerTotal} · Banque ${h.bankerTotal} · ${h.outcome === 'banker' ? 'Banque' : h.outcome === 'player' ? 'Joueur' : 'Égalité'}`,
              `Player ${h.playerTotal} · Banker ${h.bankerTotal} · ${h.outcome === 'banker' ? 'Banker' : h.outcome === 'player' ? 'Player' : 'Tie'}`,
            )}
          >
            {outcomeLetter(h.outcome)}
          </span>
        ))}
      </div>
      <table className="ba__history-table">
        <thead>
          <tr>
            <th scope="col">{L(lang, 'Main', 'Hand')}</th>
            <th scope="col">{L(lang, 'Joueur', 'Player')}</th>
            <th scope="col">{L(lang, 'Banque', 'Banker')}</th>
            <th scope="col">{L(lang, 'Résultat', 'Result')}</th>
            <th scope="col">{L(lang, 'Net', 'Net')}</th>
          </tr>
        </thead>
        <tbody>
          {history.slice(0, 8).map((h) => (
            <tr key={`row-${h.id}`} className={h.net > 0 ? 'is-win' : h.net < 0 ? 'is-lose' : ''}>
              <td>#{h.id}</td>
              <td>
                {h.playerTotal}
                <span className="ba__hist-cards">{h.playerCards}c</span>
              </td>
              <td>
                {h.bankerTotal}
                <span className="ba__hist-cards">{h.bankerCards}c</span>
              </td>
              <td>
                <span className={`ba__badge is-${h.outcome}`}>{outcomeLetter(h.outcome)}</span>
                {h.natural && <span className="ba__natural">{L(lang, 'Nat.', 'Nat.')}</span>}
              </td>
              <td>
                {h.net > 0 ? '+' : h.net < 0 ? '−' : ''}
                {formatChips(Math.abs(h.net))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/**
 * Baccarat Punto Banco (Phase 21) : sabot de 6 jeux visible, croupier pas à pas,
 * grandes cartes lisibles, RTP affichés, historique B/P/T en colonnes et grille,
 * tapis procédural soigné (aucun draw call WebGL supplémentaire).
 */
export default function BaccaratGame() {
  const lang = usePolish((s) => s.lang);
  const chip = useTableStore((s) => s.chip);
  const betting = useTableStore((s) => s.baBetting);
  const lastBets = useTableStore((s) => s.baLastBets);
  const tableId = useTableStore((s) => s.tableId);
  const phase = useTableStore((s) => s.baPhase);
  const round = useTableStore((s) => s.baRound);
  const payouts = useTableStore((s) => s.baPayouts);
  const notice = useTableStore((s) => s.notice);
  const step = useTableStore((s) => s.baStep);
  const history = useTableStore((s) => s.baHistory);
  const shoeLeft = useTableStore((s) => s.baShoe.length);
  const shoeSerial = useTableStore((s) => s.baShoeSerial);
  const balance = useBankBalance();

  const dealing = phase === 'dealing';
  const totalBet = betting.player + betting.banker + betting.tie;
  const lastTotal = lastBets.player + lastBets.banker + lastBets.tie;
  const canDeal = !dealing && totalBet > 0 && totalBet <= balance;
  const limits = tableLimitsFor('baccarat', Date.now(), tableId);
  const repeatDisabled =
    dealing || lastTotal === 0 || lastTotal > balance || lastTotal < limits.min || lastTotal > limits.max;
  const repeatTitle =
    lastTotal === 0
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
  const showRound = round !== null && phase !== 'betting';
  const totalCards = BACCARAT_DECKS * 52;
  const shownLeft = shoeLeft === 0 ? totalCards : shoeLeft;
  const fullReveal = round
    ? dealing
      ? baccaratReveal(round, step)
      : { playerCards: round.player.length, bankerCards: round.banker.length, step: 0, totalSteps: 0, done: true }
    : null;
  const playerShown = fullReveal?.playerCards ?? 0;
  const bankerShown = fullReveal?.bankerCards ?? 0;
  const steps = round ? baccaratDealSteps(round) : [];
  const nextSide = dealing && step < steps.length ? steps[step] : null;

  const place = (side: keyof BaccaratBets) => {
    audio.unlock();
    useTableStore.getState().placeBaccaratBet(side);
  };

  return (
    <div className="table-stage ba">
      <div className="ba__felt" aria-live="polite">
        <div className="ba__topbar">
          <div className={`ba__shoe${dealing ? ' is-dealing' : ''}`} key={`shoe-${shoeSerial}`} aria-label={L(lang, 'Sabot de 6 jeux', 'Six-deck shoe')}>
            <span className="ba__shoe-stack" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            <span className="ba__shoe-meta">
              <strong>{L(lang, 'Sabot · 6 jeux', 'Shoe · 6 decks')}</strong>
              <span>
                {shownLeft}/{totalCards} {L(lang, 'cartes', 'cards')} · {L(lang, 'remélange à', 'reshuffle at')} {BACCARAT_RESHUFFLE_AT}
              </span>
            </span>
          </div>
          <p className="ba__rtp-line">
            {L(lang, 'RTP', 'RTP')} · {L(lang, 'Joueur', 'Player')} {BACCARAT_RTP.player.toLocaleString('fr-FR')} % ·{' '}
            {L(lang, 'Banque', 'Banker')} {BACCARAT_RTP.banker.toLocaleString('fr-FR')} % · {L(lang, 'Égalité', 'Tie')}{' '}
            {BACCARAT_RTP.tie.toLocaleString('fr-FR')} %
          </p>
        </div>

        {showRound && round ? (
          <div className="ba__table">
            <section className="ba__side" aria-label={L(lang, 'Main de la Banque', 'Banker’s hand')}>
              <header className="ba__side-head">
                <h2 className="ba__side-title">{L(lang, 'Banque', 'Banker')}</h2>
                <span className={`ba__total${!dealing && round.outcome === 'banker' ? ' is-winner' : ''}`}>
                  {bankerShown >= round.banker.length ? round.bankerTotal : '…'}
                </span>
              </header>
              <div className="bj__cards ba__cards">
                {round.banker.map((card, i) =>
                  i < bankerShown ? (
                    <PlayingCard key={`bb-${i}-${round.bankerTotal}-${bankerShown}`} card={card} delay={0} />
                  ) : (
                    <span key={`bb-back-${i}`} className="ba__cardback" aria-label={L(lang, 'Carte face cachée', 'Face-down card')}>
                      ♠
                    </span>
                  ),
                )}
              </div>
            </section>

            <div className="ba__outcome">
              {dealing ? (
                <>
                  <strong>
                    {L(lang, 'Le croupier distribue', 'The dealer deals')} · {Math.min(step, steps.length)}/{steps.length}
                  </strong>
                  {nextSide && (
                    <span>
                      {L(lang, 'Prochaine carte :', 'Next card:')} {nextSide === 'player' ? L(lang, 'Joueur', 'Player') : L(lang, 'Banque', 'Banker')}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <strong>{outcomeText(lang, round)}</strong>
                  {round.natural && <span>{L(lang, 'Naturel', 'Natural')}</span>}
                </>
              )}
            </div>

            <section className="ba__side" aria-label={L(lang, 'Main du Joueur', 'Player’s hand')}>
              <header className="ba__side-head">
                <h2 className="ba__side-title">{L(lang, 'Joueur', 'Player')}</h2>
                <span className={`ba__total${!dealing && round.outcome === 'player' ? ' is-winner' : ''}`}>
                  {playerShown >= round.player.length ? round.playerTotal : '…'}
                </span>
              </header>
              <div className="bj__cards ba__cards">
                {round.player.map((card, i) =>
                  i < playerShown ? (
                    <PlayingCard key={`bp-${i}-${round.playerTotal}-${playerShown}`} card={card} delay={0} />
                  ) : (
                    <span key={`bp-back-${i}`} className="ba__cardback" aria-label={L(lang, 'Carte face cachée', 'Face-down card')}>
                      ♠
                    </span>
                  ),
                )}
              </div>
            </section>
          </div>
        ) : (
          <div className="bj__welcome ba__welcome">
            <p className="bj__welcome-title">Baccarat Punto Banco</p>
            <p className="bj__welcome-text">
              {L(
                lang,
                'Sabot de 6 jeux (312 cartes) remélangé quand il reste moins de 52 cartes. Misez sur le Joueur, la Banque ou l’Égalité puis touchez « Distribuer » : le croupier retourne les cartes une à une. Le Joueur tire à 5 ou moins et s’arrête à 6-7 ; la Banque suit la table de tirage fixe (tire à 5 ou moins, s’arrête à 6-7). Banque : 0,95:1 avec commission de 5 %, Égalité : 8:1, égalité = mises Joueur et Banque rendues.',
                'Six-deck shoe (312 cards) reshuffled when fewer than 52 remain. Bet on Player, Banker or Tie then tap “Deal”: the dealer turns the cards one by one. Player draws on 5 or less and stands on 6-7; Banker follows the fixed drawing table (draws on 5 or less, stands on 6-7). Banker: 0.95:1 with 5% commission, Tie: 8:1, tie = Player and Banker bets returned.',
              )}
            </p>
            <p className="ba__rtp-explain">{L(lang, BACCARAT_RTP_INFO.fr, BACCARAT_RTP_INFO.en)}</p>
          </div>
        )}

        <HistoryPanel lang={lang} history={history} />
      </div>

      <p className="ba__rtp-strip">{L(lang, BACCARAT_RTP_INFO.fr, BACCARAT_RTP_INFO.en)}</p>

      <section className="ba__zones" aria-label={L(lang, 'Zones de mise', 'Betting areas')}>
        {ZONES.map((z) => {
          const label = L(lang, z.fr, z.en);
          const pay = L(lang, z.payFr, z.payEn);
          const rtp = L(lang, z.rtpFr, z.rtpEn);
          const amount = betting[z.side];
          const isWinner = showRound && !dealing && round?.outcome === z.side;
          const line = payouts?.lines.find((l) => l.bet === z.side);
          const earned = showRound && !dealing && line ? line.returned : 0;
          return (
            <div key={z.side} className={`ba-zone ${z.cls}${amount > 0 ? ' has-chip' : ''}${isWinner ? ' is-winner' : ''}`}>
              <button
                type="button"
                className="ba-zone__main"
                disabled={dealing}
                onClick={() => place(z.side)}
                aria-label={L(lang, `Miser sur ${label}, paiement ${pay}, ${rtp}`, `Bet on ${label}, pays ${pay}, ${rtp}`)}
              >
                <span className="ba-zone__label">{label}</span>
                <span className="ba-zone__pay">
                  {L(lang, `paie ${pay}`, `pays ${pay}`)} · {rtp}
                </span>
                {amount > 0 && <span className="ba-zone__amount">{formatChips(amount)} RC</span>}
                {earned > 0 && (
                  <span className="ba-zone__earned">
                    {L(lang, `+${formatChips(earned)} rendus`, `+${formatChips(earned)} returned`)}
                  </span>
                )}
              </button>
              {amount > 0 && (
                <button
                  type="button"
                  className="ba-zone__minus"
                  disabled={dealing}
                  aria-label={L(lang, `Retirer un jeton de ${label}`, `Remove a chip from ${label}`)}
                  onClick={() => {
                    audio.unlock();
                    useTableStore.getState().undoBaccaratBet(z.side);
                  }}
                >
                  −
                </button>
              )}
            </div>
          );
        })}
      </section>

      <footer className="table-dock">
        {notice && (
          <p className="slot__notice" role="alert">
            {msg(lang, notice)}
          </p>
        )}
        <div className="table-dock__row">
          <div className="table-dock__chips" role="group" aria-label={L(lang, 'Valeur du jeton', 'Chip value')}>
            {BACCARAT_CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                className={`chip-btn ${CHIP_STYLES[c] ?? 'chip--gold'}${chip === c ? ' is-active' : ''}`}
                aria-pressed={chip === c}
                disabled={dealing}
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
            disabled={dealing || totalBet === 0}
            onClick={() => {
              audio.unlock();
              useTableStore.getState().clearBaccaratBets();
            }}
          >
            {L(lang, 'Effacer', 'Clear')}
          </button>
          <button
            type="button"
            className="table-btn"
            disabled={dealing}
            onClick={() => {
              audio.unlock();
              useTableStore.getState().baMaxBet('player');
            }}
          >
            {L(lang, 'Mise max', 'Max bet')}
          </button>
          <button
            type="button"
            className="table-btn lot33-repeat"
            data-testid="repeat-baccarat"
            disabled={repeatDisabled}
            title={repeatTitle}
            onClick={() => {
              audio.unlock();
              useTableStore.getState().repeatBaccaratBets();
            }}
          >
            {lastTotal > 0
              ? L(lang, `Répéter · ${formatChips(lastTotal)} RC`, `Repeat · ${formatChips(lastTotal)} RC`)
              : L(lang, 'Répéter', 'Repeat')}
          </button>
          <button
            type="button"
            className="table-btn table-btn--primary"
            disabled={!canDeal}
            onClick={() => {
              audio.unlock();
              useTableStore.getState().dealBaccarat();
            }}
          >
            {dealing ? L(lang, 'Distribution…', 'Dealing…') : L(lang, `Distribuer · ${formatChips(totalBet)} RC`, `Deal · ${formatChips(totalBet)} RC`)}
          </button>
        </div>
      </footer>
    </div>
  );
}
