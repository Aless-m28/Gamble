import { formatChips } from '../../economy/walletStore';
import { topMultiplier } from '../../slots/engine';
import type { SlotMachineConfig } from '../../slots/types';
import PaylineDiagram from '../widgets/PaylineDiagram';
import SymbolIcon from '../widgets/SymbolIcon';

interface PaytableModalProps {
  config: SlotMachineConfig;
  activeLines: number;
  onClose: () => void;
}

/** Table de paiement consultable : gains par symbole, lignes et règle du jackpot. */
export default function PaytableModal({ config, activeLines, onClose }: PaytableModalProps) {
  const symbols = [...config.symbols].sort((a, b) => topMultiplier(config, b.id) - topMultiplier(config, a.id));
  const ratePercent = Math.round(config.jackpot.contributionRate * 100);
  const jackpotSymbol = config.symbols.find((s) => s.id === config.jackpot.symbol);
  const jackpotLine = config.paylines.find((l) => l.id === 1);

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="paytable-title">
      <div className="modal__card modal__card--wide slot-modal">
        <p className="modal__eyebrow">{config.name} · Gains</p>
        <h2 id="paytable-title" className="modal__title">
          Table de paiement
        </h2>
        <div className="modal__rule" aria-hidden="true" />

        <section className="slot-paytable">
          <p className="slot-modal__hint">
            Les gains sont des multiples de la <strong>mise par ligne</strong>. Un alignement se compte toujours à
            partir du rouleau de gauche.
          </p>
          <div className="paytable-list">
            {symbols.map((symbol) => {
              const entries = config.paytable
                .filter((entry) => entry.symbol === symbol.id)
                .sort((a, b) => b.count - a.count);
              return (
                <div key={symbol.id} className="paytable-row">
                  <div className="paytable-row__symbol" style={{ color: symbol.glow }}>
                    <span className="paytable-row__icon">
                      <SymbolIcon art={symbol.art} title={symbol.label} />
                    </span>
                    <span className="paytable-row__name">{symbol.label}</span>
                  </div>
                  <div className="paytable-row__pays">
                    {entries.map((entry) => (
                      <span key={`${entry.symbol}-${entry.count}`} className="paytable-pay">
                        <strong>{entry.count}×</strong> {formatChips(entry.multiplier)}× mise
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="slot-lines">
          <h3 className="slot-modal__heading">Lignes de paiement</h3>
          <p className="slot-modal__hint">
            Vous jouez actuellement <strong>{activeLines}</strong> ligne{activeLines > 1 ? 's' : ''} sur{' '}
            {config.paylines.length}. Les lignes dorées sont actives ; les pointillés sont inactifs.
          </p>
          <div className="lines-grid">
            {config.paylines.map((line, index) => {
              const active = index < activeLines;
              return (
                <div key={line.id} className={`lines-grid__item${active ? ' is-active' : ''}`}>
                  <PaylineDiagram lines={[line]} activeCount={1} className="lines-grid__diagram" />
                  <span className="lines-grid__name">
                    {line.id}. {line.name}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="slot-jackpot-rule">
          <h3 className="slot-modal__heading">Jackpot progressif</h3>
          <p className="slot-modal__hint">
            <strong>{ratePercent} % de chaque mise totale</strong> alimente la cagnotte de cette machine. Elle monte à
            chaque tour et repart à {formatChips(config.jackpot.seed)} Royal Chips après un jackpot.
          </p>
          <div className="jackpot-rule__combo">
            {jackpotSymbol && (
              <>
                <span className="paytable-row__icon" style={{ color: jackpotSymbol.glow }}>
                  <SymbolIcon art={jackpotSymbol.art} title={jackpotSymbol.label} />
                </span>
                <SymbolIcon art={jackpotSymbol.art} className="jackpot-rule__icon" />
                <SymbolIcon art={jackpotSymbol.art} className="jackpot-rule__icon" />
              </>
            )}
            <span className="jackpot-rule__text">
              = trois « {jackpotSymbol?.label ?? ''} » alignés sur la ligne {jackpotLine ? `« ${jackpotLine.name} »` : 'centrale'} :
              vous remportez toute la cagnotte, en plus du gain de la ligne.
            </span>
          </div>
          <p className="modal__note slot-modal__note">
            Monnaie virtuelle uniquement : les Royal Chips sont offerts et n’ont aucune valeur réelle.
          </p>
        </section>

        <div className="modal__actions">
          <button type="button" className="btn btn--gold" onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
