import { formatChips, useWallet } from '../../economy/walletStore';
import { useTableStore } from '../../games/tableStore';

interface TableHistoryProps {
  onClose: () => void;
}

function formatTime(at: number): string {
  if (!at) return '—';
  return new Date(at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

const GAME_LABEL: Record<string, string> = {
  roulette: 'Roulette',
  blackjack: 'Blackjack',
  baccarat: 'Baccarat',
  poker: 'Poker Texas Hold’em',
  craps: 'Craps',
};

/** Historique des parties jouées à cette table, avec statistiques et détail de chaque main. */
export default function TableHistory({ onClose }: TableHistoryProps) {
  const tableId = useTableStore((s) => s.tableId);
  const tableName = useTableStore((s) => s.tableName);
  const all = useWallet((s) => s.tableHistory);
  const entries = all.filter((e) => e.tableId === tableId);
  const totalStaked = entries.reduce((sum, e) => sum + e.staked, 0);
  const totalReturned = entries.reduce((sum, e) => sum + e.returned, 0);
  const net = totalReturned - totalStaked;
  const wins = entries.filter((e) => e.net > 0).length;

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="table-history-title">
      <div className="modal__card modal__card--wide slot-modal">
        <p className="modal__eyebrow">{tableName} · Vos parties</p>
        <h2 id="table-history-title" className="modal__title">
          Historique
        </h2>
        <div className="modal__rule" aria-hidden="true" />

        <div className="history-stats">
          <div>
            <span className="history-stats__label">Parties jouées</span>
            <span className="history-stats__value">{entries.length}</span>
          </div>
          <div>
            <span className="history-stats__label">Misé</span>
            <span className="history-stats__value">{formatChips(totalStaked)}</span>
          </div>
          <div>
            <span className="history-stats__label">Rendu</span>
            <span className="history-stats__value history-stats__value--win">{formatChips(totalReturned)}</span>
          </div>
          <div>
            <span className="history-stats__label">Résultat net</span>
            <span className={`history-stats__value ${net >= 0 ? 'history-stats__value--win' : 'history-stats__value--lose'}`}>
              {net >= 0 ? '+' : '−'}
              {formatChips(Math.abs(net))}
            </span>
          </div>
        </div>
        <p className="slot-modal__hint">
          {entries.length > 0
            ? `${wins} partie${wins > 1 ? 's' : ''} gagnante${wins > 1 ? 's' : ''} sur ${entries.length}. Les 60 dernières parties sont conservées dans ce navigateur.`
            : 'Aucune partie jouée à cette table pour le moment.'}
        </p>

        {entries.length > 0 && (
          <div className="history-table-wrap">
            <table className="history-table">
              <thead>
                <tr>
                  <th scope="col">Heure</th>
                  <th scope="col">Détail</th>
                  <th scope="col">Misé</th>
                  <th scope="col">Rendu</th>
                  <th scope="col">Net</th>
                  <th scope="col">Solde</th>
                </tr>
              </thead>
              <tbody>
                {entries.slice(0, 30).map((entry) => (
                  <tr key={entry.id} className={entry.net > 0 ? 'is-win' : 'is-lose'}>
                    <td>
                      {formatTime(entry.at)}
                      <span className="history-table__detail">{GAME_LABEL[entry.game] ?? entry.game}</span>
                    </td>
                    <td className="history-table__detail-cell">{entry.detail}</td>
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
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
