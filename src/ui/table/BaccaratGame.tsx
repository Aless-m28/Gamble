import { audio } from '../../audio';
import { formatChips, useWallet } from '../../economy/walletStore';
import { type BaccaratBets } from '../../games/baccarat';
import { BACCARAT_CHIPS, useTableStore } from '../../games/tableStore';
import { PlayingCard } from './BlackjackGame';

const CHIP_STYLES: Record<number, string> = {
  20: 'chip--green',
  40: 'chip--green',
  100: 'chip--black',
  200: 'chip--gold',
  500: 'chip--purple',
};

const ZONES: Array<{ side: keyof BaccaratBets; label: string; pay: string; cls: string }> = [
  { side: 'player', label: 'Joueur', pay: '1:1', cls: 'is-player' },
  { side: 'banker', label: 'Banque', pay: '0,95:1', cls: 'is-banker' },
  { side: 'tie', label: 'Égalité', pay: '8:1', cls: 'is-tie' },
];

function outcomeText(round: { outcome: 'player' | 'banker' | 'tie'; natural: boolean }): string {
  if (round.outcome === 'tie') return 'Égalité';
  return `${round.outcome === 'player' ? 'Joueur' : 'Banque'} gagne${round.natural ? ' (naturel)' : ''}`;
}

/** Baccarat Punto Banco : mises Joueur / Banque / Égalité, distribution animée, commission 5 %. */
export default function BaccaratGame() {
  const chip = useTableStore((s) => s.chip);
  const betting = useTableStore((s) => s.baBetting);
  const lastBets = useTableStore((s) => s.baLastBets);
  const phase = useTableStore((s) => s.baPhase);
  const round = useTableStore((s) => s.baRound);
  const payouts = useTableStore((s) => s.baPayouts);
  const notice = useTableStore((s) => s.notice);
  const balance = useWallet((s) => s.balance);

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
            <section className="ba__side" aria-label="Main de la Banque">
              <header className="ba__side-head">
                <h2 className="ba__side-title">Banque</h2>
                <span className={`ba__total${round.outcome === 'banker' ? ' is-winner' : ''}`}>{round.bankerTotal}</span>
              </header>
              <div className="bj__cards">
                {round.banker.map((card, i) => (
                  <PlayingCard key={`bb-${i}`} card={card} delay={i * 130 + 140} />
                ))}
              </div>
            </section>

            <div className="ba__outcome">
              <strong>{phase === 'dealing' ? 'Distribution…' : outcomeText(round)}</strong>
              {phase !== 'dealing' && round.natural && <span>Naturel</span>}
            </div>

            <section className="ba__side" aria-label="Main du Joueur">
              <header className="ba__side-head">
                <h2 className="ba__side-title">Joueur</h2>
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
              Misez sur le Joueur, la Banque ou l’Égalité, puis touchez « Distribuer ». Le plus proche de 9 gagne ; la 3e carte suit la
              table de tirage fixe. Banque : 0,95:1 (commission 5 %), Égalité : 8:1, et en cas d’égalité Joueur et Banque récupèrent leur mise.
            </p>
          </div>
        )}
      </div>

      <section className="ba__zones" aria-label="Zones de mise">
        {ZONES.map((z) => {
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
                aria-label={`Miser sur ${z.label}, paiement ${z.pay}`}
              >
                <span className="ba-zone__label">{z.label}</span>
                <span className="ba-zone__pay">paie {z.pay}</span>
                {amount > 0 && <span className="ba-zone__amount">{formatChips(amount)} RC</span>}
                {earned > 0 && <span className="ba-zone__earned">+{formatChips(earned)} rendus</span>}
              </button>
              {amount > 0 && (
                <button
                  type="button"
                  className="ba-zone__minus"
                  disabled={dealing}
                  aria-label={`Retirer un jeton de ${z.label}`}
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
            {notice}
          </p>
        )}
        <div className="table-dock__row">
          <div className="table-dock__chips" role="group" aria-label="Valeur du jeton">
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
            Mise totale : <strong>{formatChips(totalBet)} RC</strong>
            {totalBet > balance && <span className="table-dock__warn"> · solde insuffisant</span>}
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
            Effacer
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
            Mise max
          </button>
          <button
            type="button"
            className="table-btn"
            disabled={dealing || lastTotal === 0 || totalBet > 0}
            title={totalBet > 0 ? 'Effacez les mises pour répéter la mise précédente' : 'Reprendre les mises du dernier tour'}
            onClick={() => {
              audio.unlock();
              useTableStore.getState().repeatBaccaratBets();
            }}
          >
            Répéter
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
            {dealing ? 'Distribution…' : `Distribuer · ${formatChips(totalBet)} RC`}
          </button>
        </div>
      </footer>
    </div>
  );
}
