import { useBankBalance } from '../../economy/bank';
import { audio } from '../../audio';
import { formatChips } from '../../economy/walletStore';
import { type BaccaratBets } from '../../games/baccarat';
import { BACCARAT_CHIPS, useTableStore } from '../../games/tableStore';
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

const ZONES: Array<{ side: keyof BaccaratBets; fr: string; en: string; payFr: string; payEn: string; cls: string }> = [
  { side: 'player', fr: 'Joueur', en: 'Player', payFr: '1:1', payEn: '1:1', cls: 'is-player' },
  { side: 'banker', fr: 'Banque', en: 'Banker', payFr: '0,95:1', payEn: '0.95:1', cls: 'is-banker' },
  { side: 'tie', fr: 'Égalité', en: 'Tie', payFr: '8:1', payEn: '8:1', cls: 'is-tie' },
];

function outcomeText(lang: Lang, round: { outcome: 'player' | 'banker' | 'tie'; natural: boolean }): string {
  if (round.outcome === 'tie') return L(lang, 'Égalité', 'Tie');
  const side = round.outcome === 'player' ? L(lang, 'Joueur', 'Player') : L(lang, 'Banque', 'Banker');
  return round.natural
    ? L(lang, `${side} gagne (naturel)`, `${side} wins (natural)`)
    : L(lang, `${side} gagne`, `${side} wins`);
}

/** Baccarat Punto Banco : mises Joueur / Banque / Égalité, distribution animée, commission 5 %. */
export default function BaccaratGame() {
  const lang = usePolish((s) => s.lang);
  const chip = useTableStore((s) => s.chip);
  const betting = useTableStore((s) => s.baBetting);
  const lastBets = useTableStore((s) => s.baLastBets);
  const phase = useTableStore((s) => s.baPhase);
  const round = useTableStore((s) => s.baRound);
  const payouts = useTableStore((s) => s.baPayouts);
  const notice = useTableStore((s) => s.notice);
  const balance = useBankBalance();

  const dealing = phase === 'dealing';
  const totalBet = betting.player + betting.banker + betting.tie;
  const lastTotal = lastBets.player + lastBets.banker + lastBets.tie;
  const canDeal = !dealing && totalBet > 0 && totalBet <= balance;
  const showRound = round !== null && phase !== 'betting';

  const place = (side: keyof BaccaratBets) => {
    audio.unlock();
    useTableStore.getState().placeBaccaratBet(side);
  };

  return (
    <div className="table-stage ba">
      <div className="ba__felt" aria-live="polite">
        {showRound && round ? (
          <div className="ba__table">
            <section className="ba__side" aria-label={L(lang, 'Main de la Banque', 'Banker’s hand')}>
              <header className="ba__side-head">
                <h2 className="ba__side-title">{L(lang, 'Banque', 'Banker')}</h2>
                <span className={`ba__total${round.outcome === 'banker' ? ' is-winner' : ''}`}>{round.bankerTotal}</span>
              </header>
              <div className="bj__cards">
                {round.banker.map((card, i) => (
                  <PlayingCard key={`bb-${i}`} card={card} delay={i * 130 + 140} />
                ))}
              </div>
            </section>

            <div className="ba__outcome">
              <strong>{phase === 'dealing' ? L(lang, 'Distribution…', 'Dealing…') : outcomeText(lang, round)}</strong>
              {phase !== 'dealing' && round.natural && <span>{L(lang, 'Naturel', 'Natural')}</span>}
            </div>

            <section className="ba__side" aria-label={L(lang, 'Main du Joueur', 'Player’s hand')}>
              <header className="ba__side-head">
                <h2 className="ba__side-title">{L(lang, 'Joueur', 'Player')}</h2>
                <span className={`ba__total${round.outcome === 'player' ? ' is-winner' : ''}`}>{round.playerTotal}</span>
              </header>
              <div className="bj__cards">
                {round.player.map((card, i) => (
                  <PlayingCard key={`bp-${i}`} card={card} delay={i * 130} />
                ))}
              </div>
            </section>
          </div>
        ) : (
          <div className="bj__welcome">
            <p className="bj__welcome-title">Baccarat Punto Banco</p>
            <p className="bj__welcome-text">
              {L(
                lang,
                'Misez sur le Joueur, la Banque ou l’Égalité, puis touchez « Distribuer ». Le plus proche de 9 gagne ; la 3e carte suit la table de tirage fixe. Banque : 0,95:1 (commission 5 %), Égalité : 8:1, et en cas d’égalité Joueur et Banque récupèrent leur mise.',
                'Bet on Player, Banker or Tie, then tap “Deal”. Closest to 9 wins; the 3rd card follows the fixed drawing table. Banker: 0.95:1 (5% commission), Tie: 8:1, and on a tie Player and Banker get their bets back.',
              )}
            </p>
          </div>
        )}
      </div>

      <section className="ba__zones" aria-label={L(lang, 'Zones de mise', 'Betting areas')}>
        {ZONES.map((z) => {
          const label = L(lang, z.fr, z.en);
          const pay = L(lang, z.payFr, z.payEn);
          const amount = betting[z.side];
          const isWinner = showRound && phase !== 'dealing' && round?.outcome === z.side;
          const line = payouts?.lines.find((l) => l.bet === z.side);
          const earned = showRound && phase !== 'dealing' && line ? line.returned : 0;
          return (
            <div key={z.side} className={`ba-zone ${z.cls}${amount > 0 ? ' has-chip' : ''}${isWinner ? ' is-winner' : ''}`}>
              <button
                type="button"
                className="ba-zone__main"
                disabled={dealing}
                onClick={() => place(z.side)}
                aria-label={L(lang, `Miser sur ${label}, paiement ${pay}`, `Bet on ${label}, pays ${pay}`)}
              >
                <span className="ba-zone__label">{label}</span>
                <span className="ba-zone__pay">{L(lang, `paie ${pay}`, `pays ${pay}`)}</span>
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
            className="table-btn"
            disabled={dealing || lastTotal === 0 || totalBet > 0}
            title={
              totalBet > 0
                ? L(lang, 'Effacez les mises pour répéter la mise précédente', 'Clear your bets to repeat the previous bet')
                : L(lang, 'Reprendre les mises du dernier tour', 'Repeat the last round’s bets')
            }
            onClick={() => {
              audio.unlock();
              useTableStore.getState().repeatBaccaratBets();
            }}
          >
            {L(lang, 'Répéter', 'Repeat')}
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
