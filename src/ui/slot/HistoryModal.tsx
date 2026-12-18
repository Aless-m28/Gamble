import { formatChips, useWallet } from '../../economy/walletStore';
import type { SlotMachineConfig } from '../../slots/types';

interface HistoryModalProps {
  config: SlotMachineConfig;
  onClose: () => void;
}

function formatTime(at: number): string {
  if (!at) return '—';
  const d = new Date(at);
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/** Historique des tours joués sur cette machine (gains et pertes), avec totaux. */
export default function HistoryModal({ config, onClose }: HistoryModalProps) {
  const history = useWallet((s) => s.history);
  const entries = history.filter((entry) => entry.machineId === config.id);
  const totalBet = entries.reduce((sum, e) => sum + e.bet, 0);
  const totalWin = entries.reduce((sum, e) => sum + e.totalWin, 0);
  const net = totalWin - totalBet;
  const wins = entries.filter((e) => e.totalWin > 0).length;

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="history-title">
      <div className="modal__card modal__card--wide slot-modal">
        <p className="modal__eyebrow">{config.name} · Vos parties</p>
        <h2 id="history-title" className="modal__title">
          Historique
        </h2>
        <div className="modal__rule" aria-hidden="true" />

        <div className="history-stats">
          <div>
            <span className="history-stats__label">Tours joués</span>
            <span className="history-stats__value">{entries.length}</span>
          </div>
          <div>
            <span className="history-stats__label">Misé</span>
            <span className="history-stats__value">{formatChips(totalBet)}</span>
          </div>
          <div>
            <span className="history-stats__label">Gagné</span>
            <span className="history-stats__value history-stats__value--win">{formatChips(totalWin)}</span>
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
            ? `${wins} tour${wins > 1 ? 's' : ''} gagnant${wins > 1 ? 's' : ''} sur ${entries.length}. Les ${Math.min(60, history.length)} dernier${Math.min(60, history.length) > 1 ? 's' : ''} tour${Math.min(60, history.length) > 1 ? 's' : ''} ${Math.min(60, history.length) > 1 ? 'sont conservés' : 'est conservé'} dans ce navigateur.`
            : 'Aucun tour joué sur cette machine pour le moment.'}
        </p>

        {entries.length > 0 && (
          <div className="history-table-wrap">
            <table className="history-table">
              <thead>
                <tr>
                  <th scope="col">Heure</th>
                  <th scope="col">Mise</th>
                  <th scope="col">Gain</th>
                  <th scope="col">Net</th>
                  <th scope="col">Solde</th>
                </tr>
              </thead>
              <tbody>
                {entries.slice(0, 30).map((entry) => (
                  <tr key={entry.id} className={entry.totalWin > 0 ? 'is-win' : 'is-lose'}>
                    <td>{formatTime(entry.at)}</td>
                    <td>
                      {formatChips(entry.bet)}
                      <span className="history-table__detail">
                        {entry.activeLines}L × {formatChips(entry.betPerLine)}
                      </span>
                    </td>
                    <td>
                      {entry.totalWin > 0 ? `+${formatChips(entry.totalWin)}` : '0'}
                      {entry.jackpotWin > 0 && <span className="history-table__jackpot">Jackpot</span>}
                    </td>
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
