import { useDemoLedger } from '../../economy/demoLedger';
import { formatChips, useWallet } from '../../economy/walletStore';
import type { SlotMachineConfig } from '../../slots/types';
import { L, msg, type Lang } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

interface HistoryModalProps {
  config: SlotMachineConfig;
  onClose: () => void;
}

function formatTime(at: number, lang: Lang): string {
  if (!at) return '—';
  const d = new Date(at);
  return d.toLocaleTimeString(lang === 'en' ? 'en-GB' : 'fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/** Historique des tours joués sur cette machine (gains et pertes), avec totaux. */
export default function HistoryModal({ config, onClose }: HistoryModalProps) {
  const lang = usePolish((s) => s.lang);
  const realHistory = useWallet((s) => s.history);
  const demoActive = usePolish((s) => s.demo.active);
  const demoHistory = useDemoLedger((s) => s.history);
  const history = demoActive ? demoHistory : realHistory;
  const entries = history.filter((entry) => entry.machineId === config.id);
  const totalBet = entries.reduce((sum, e) => sum + e.bet, 0);
  const totalWin = entries.reduce((sum, e) => sum + e.totalWin, 0);
  const net = totalWin - totalBet;
  const wins = entries.filter((e) => e.totalWin > 0).length;
  const kept = Math.min(60, history.length);

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="history-title">
      <div className="modal__card modal__card--wide slot-modal">
        <p className="modal__eyebrow">
          {msg(lang, config.name)} · {L(lang, 'Vos parties', 'Your sessions')}
        </p>
        <h2 id="history-title" className="modal__title">
          {L(lang, 'Historique', 'History')}
        </h2>
        <div className="modal__rule" aria-hidden="true" />

        <div className="history-stats">
          <div>
            <span className="history-stats__label">{L(lang, 'Tours joués', 'Spins played')}</span>
            <span className="history-stats__value">{entries.length}</span>
          </div>
          <div>
            <span className="history-stats__label">{L(lang, 'Misé', 'Wagered')}</span>
            <span className="history-stats__value">{formatChips(totalBet)}</span>
          </div>
          <div>
            <span className="history-stats__label">{L(lang, 'Gagné', 'Won')}</span>
            <span className="history-stats__value history-stats__value--win">{formatChips(totalWin)}</span>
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
                `${wins} tour${wins > 1 ? 's' : ''} gagnant${wins > 1 ? 's' : ''} sur ${entries.length}. Les ${kept} dernier${kept > 1 ? 's' : ''} tour${kept > 1 ? 's' : ''} ${kept > 1 ? 'sont conservés' : 'est conservé'} dans ce navigateur.`,
                `${wins} winning spin${wins > 1 ? 's' : ''} out of ${entries.length}. The last ${kept} spin${kept > 1 ? 's are' : ' is'} kept in this browser.`,
              )
            : L(lang, 'Aucun tour joué sur cette machine pour le moment.', 'No spins played on this machine yet.')}
        </p>

        {entries.length > 0 && (
          <div className="history-table-wrap">
            <table className="history-table">
              <thead>
                <tr>
                  <th scope="col">{L(lang, 'Heure', 'Time')}</th>
                  <th scope="col">{L(lang, 'Mise', 'Bet')}</th>
                  <th scope="col">{L(lang, 'Gain', 'Win')}</th>
                  <th scope="col">{L(lang, 'Net', 'Net')}</th>
                  <th scope="col">{L(lang, 'Solde', 'Balance')}</th>
                </tr>
              </thead>
              <tbody>
                {entries.slice(0, 30).map((entry) => (
                  <tr key={entry.id} className={entry.totalWin > 0 ? 'is-win' : 'is-lose'}>
                    <td>{formatTime(entry.at, lang)}</td>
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
            {L(lang, 'Fermer', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
}
