import { formatChips, useWallet } from '../../economy/walletStore';
import { useTableStore } from '../../games/tableStore';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import { useDemoLedger } from '../../economy/demoLedger';

interface TableHistoryProps {
  onClose: () => void;
}

function formatTime(at: number, lang: 'fr' | 'en'): string {
  if (!at) return '—';
  return new Date(at).toLocaleTimeString(lang === 'en' ? 'en-US' : 'fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

const GAME_LABEL_FR: Record<string, string> = {
  roulette: 'Roulette',
  blackjack: 'Blackjack',
  baccarat: 'Baccarat',
  poker: 'Poker Texas Hold’em',
  craps: 'Craps',
  wheel: 'Roue de la fortune',
  highcard: 'High Card',
  sicbo: 'Sic Bo',
  keno: 'Keno',
  lottery: 'Loterie',
  precision: 'Précision',
  challenge: 'Défi',
  videopoker: 'Poker vidéo',
  bingo: 'Bingo',
  tournament: 'Tournoi',
  chest: 'Coffre',
};

const GAME_LABEL_EN: Record<string, string> = {
  roulette: 'Roulette',
  blackjack: 'Blackjack',
  baccarat: 'Baccarat',
  poker: 'Texas Hold’em Poker',
  craps: 'Craps',
  wheel: 'Wheel of Fortune',
  highcard: 'High Card',
  sicbo: 'Sic Bo',
  keno: 'Keno',
  lottery: 'Lottery',
  precision: 'Precision',
  challenge: 'Challenge',
  videopoker: 'Video Poker',
  bingo: 'Bingo',
  tournament: 'Tournament',
  chest: 'Chest',
};

/** Historique des parties jouées à cette table, avec statistiques et détail de chaque main. */
export default function TableHistory({ onClose }: TableHistoryProps) {
  const lang = usePolish((s) => s.lang);
  const tableId = useTableStore((s) => s.tableId);
  const tableName = useTableStore((s) => s.tableName);
  const real = useWallet((s) => s.tableHistory);
  const demoActive = usePolish((s) => s.demo.active);
  const demoEntries = useDemoLedger((s) => s.tableHistory);
  const all = demoActive ? demoEntries : real;
  const entries = all.filter((e) => e.tableId === tableId);
  const totalStaked = entries.reduce((sum, e) => sum + e.staked, 0);
  const totalReturned = entries.reduce((sum, e) => sum + e.returned, 0);
  const net = totalReturned - totalStaked;
  const wins = entries.filter((e) => e.net > 0).length;

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="table-history-title">
      <div className="modal__card modal__card--wide slot-modal">
        <p className="modal__eyebrow">
          {msg(lang, tableName)} · {L(lang, 'Vos parties', 'Your sessions')}
        </p>
        <h2 id="table-history-title" className="modal__title">
          {L(lang, 'Historique', 'History')}
        </h2>
        <div className="modal__rule" aria-hidden="true" />

        <div className="history-stats">
          <div>
            <span className="history-stats__label">{L(lang, 'Parties jouées', 'Rounds played')}</span>
            <span className="history-stats__value">{entries.length}</span>
          </div>
          <div>
            <span className="history-stats__label">{L(lang, 'Misé', 'Wagered')}</span>
            <span className="history-stats__value">{formatChips(totalStaked)}</span>
          </div>
          <div>
            <span className="history-stats__label">{L(lang, 'Rendu', 'Returned')}</span>
            <span className="history-stats__value history-stats__value--win">{formatChips(totalReturned)}</span>
          </div>
          <div>
            <span className="history-stats__label">{L(lang, 'Résultat net', 'Net result')}</span>
            <span className={`history-stats__value ${net >= 0 ? 'history-stats__value--win' : 'history-stats__value--lose'}`}>
              {net >= 0 ? '+' : '−'}
              {formatChips(Math.abs(net))}
            </span>
          </div>
        </div>
        <p className="slot-modal__hint">
          {entries.length > 0
            ? L(
                lang,
                `${wins} partie${wins > 1 ? 's' : ''} gagnante${wins > 1 ? 's' : ''} sur ${entries.length}. Les 60 dernières parties sont conservées dans ce navigateur.`,
                `${wins} winning round${wins === 1 ? '' : 's'} out of ${entries.length}. The last 60 rounds are kept in this browser.`,
              )
            : L(lang, 'Aucune partie jouée à cette table pour le moment.', 'No rounds played at this table yet.')}
        </p>

        {entries.length > 0 && (
          <div className="history-table-wrap">
            <table className="history-table">
              <thead>
                <tr>
                  <th scope="col">{L(lang, 'Heure', 'Time')}</th>
                  <th scope="col">{L(lang, 'Détail', 'Detail')}</th>
                  <th scope="col">{L(lang, 'Misé', 'Wagered')}</th>
                  <th scope="col">{L(lang, 'Rendu', 'Returned')}</th>
                  <th scope="col">{L(lang, 'Net', 'Net')}</th>
                  <th scope="col">{L(lang, 'Solde', 'Balance')}</th>
                </tr>
              </thead>
              <tbody>
                {entries.slice(0, 30).map((entry) => (
                  <tr key={entry.id} className={entry.net > 0 ? 'is-win' : 'is-lose'}>
                    <td>
                      {formatTime(entry.at, lang)}
                      <span className="history-table__detail">
                        {lang === 'en' ? (GAME_LABEL_EN[entry.game] ?? entry.game) : (GAME_LABEL_FR[entry.game] ?? entry.game)}
                        {demoActive ? ` · ${L(lang, 'Démo', 'Demo')}` : ''}
                      </span>
                    </td>
                    <td className="history-table__detail-cell">{msg(lang, entry.detail)}</td>
                    <td>{formatChips(entry.staked)}</td>
                    <td>{entry.returned > 0 ? `+${formatChips(entry.returned)}` : '0'}</td>
                    <td>
                      {entry.net >= 0 ? '+' : '−'}
                      {formatChips(Math.abs(entry.net))}
                    </td>
                    <td>{formatChips(entry.balanceAfter)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="modal__actions">
          <button type="button" className="btn btn--gold" onClick={onClose}>
            {L(lang, 'Fermer', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
}
