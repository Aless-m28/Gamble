import { formatChips } from '../../economy/walletStore';
import { topMultiplier } from '../../slots/engine';
import { theoreticalSlotRtp } from '../../slots/rtp';
import type { SlotMachineConfig } from '../../slots/types';
import { L, msg } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import PaylineDiagram from '../widgets/PaylineDiagram';
import SymbolIcon from '../widgets/SymbolIcon';

interface PaytableModalProps {
  config: SlotMachineConfig;
  activeLines: number;
  onClose: () => void;
}

/** Table de paiement consultable : gains par symbole, lignes et règle du jackpot. */
export default function PaytableModal({ config, activeLines, onClose }: PaytableModalProps) {
  const lang = usePolish((s) => s.lang);
  const symbols = [...config.symbols].sort((a, b) => topMultiplier(config, b.id) - topMultiplier(config, a.id));
  const ratePercent = Math.round(config.jackpot.contributionRate * 100);
  const jackpotSymbol = config.symbols.find((s) => s.id === config.jackpot.symbol);
  const jackpotLine = config.paylines.find((l) => l.id === 1);
  const jackpotSymbolLabel = jackpotSymbol ? msg(lang, jackpotSymbol.label) : '';

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="paytable-title">
      <div className="modal__card modal__card--wide slot-modal">
        <p className="modal__eyebrow">
          {msg(lang, config.name)} · {L(lang, 'Gains', 'Payouts')}
        </p>
        <h2 id="paytable-title" className="modal__title">
          {L(lang, 'Table de paiement', 'Paytable')}
        </h2>
        <div className="modal__rule" aria-hidden="true" />

        <section className="slot-paytable">
          <p className="slot-modal__hint">
            {L(lang, 'Les gains sont des multiples de la ', 'Payouts are multiples of the ')}
            <strong>{L(lang, 'mise par ligne', 'bet per line')}</strong>
            {L(
              lang,
              '. Un alignement se compte toujours à partir du rouleau de gauche.',
              '. Winning lines always count from the leftmost reel.',
            )}
          </p>
          <div className="paytable-list">
            {symbols.map((symbol) => {
              const entries = config.paytable
                .filter((entry) => entry.symbol === symbol.id)
                .sort((a, b) => b.count - a.count);
              const symbolLabel = msg(lang, symbol.label);
              return (
                <div key={symbol.id} className="paytable-row">
                  <div className="paytable-row__symbol" style={{ color: symbol.glow }}>
                    <span className="paytable-row__icon">
                      <SymbolIcon art={symbol.art} title={symbolLabel} />
                    </span>
                    <span className="paytable-row__name">{symbolLabel}</span>
                  </div>
                  <div className="paytable-row__pays">
                    {entries.map((entry) => (
                      <span key={`${entry.symbol}-${entry.count}`} className="paytable-pay">
                        <strong>{entry.count}×</strong> {formatChips(entry.multiplier)}
                        {L(lang, '× mise', '× bet')}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="slot-lines">
          <h3 className="slot-modal__heading">{L(lang, 'Lignes de paiement', 'Paylines')}</h3>
          <p className="slot-modal__hint">
            {L(lang, 'Vous jouez actuellement ', 'You are currently playing ')}
            <strong>{activeLines}</strong> {activeLines > 1 ? L(lang, 'lignes sur ', 'lines out of ') : L(lang, 'ligne sur ', 'line out of ')}
            {config.paylines.length}
            {L(
              lang,
              '. Les lignes dorées sont actives ; les pointillés sont inactifs.',
              '. Gold lines are active; dotted lines are inactive.',
            )}
          </p>
          <div className="lines-grid">
            {config.paylines.map((line, index) => {
              const active = index < activeLines;
              return (
                <div key={line.id} className={`lines-grid__item${active ? ' is-active' : ''}`}>
                  <PaylineDiagram lines={[line]} activeCount={1} className="lines-grid__diagram" />
                  <span className="lines-grid__name">
                    {line.id}. {msg(lang, line.name)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <p className="table-rules__rtp">{L(lang, `RTP théorique : lignes ${(theoreticalSlotRtp(config, activeLines).lines * 100).toFixed(1)} % · jackpot ${(theoreticalSlotRtp(config, activeLines).jackpot * 100).toFixed(1)} % · total ${(theoreticalSlotRtp(config, activeLines).total * 100).toFixed(1)} % (mise par défaut, jackpot de départ).`, `Theoretical RTP: lines ${(theoreticalSlotRtp(config, activeLines).lines * 100).toFixed(1)}% · jackpot ${(theoreticalSlotRtp(config, activeLines).jackpot * 100).toFixed(1)}% · total ${(theoreticalSlotRtp(config, activeLines).total * 100).toFixed(1)}% (default bet, seeded jackpot).`)}</p>

        <section className="slot-jackpot-rule">
          <h3 className="slot-modal__heading">{L(lang, 'Jackpot progressif', 'Progressive jackpot')}</h3>
          <p className="slot-modal__hint">
            <strong>
              {L(
                lang,
                `${ratePercent} % de chaque mise totale`,
                `${ratePercent}% of every total bet`,
              )}
            </strong>{' '}
            {L(
              lang,
              ` alimente la cagnotte de cette machine. Elle monte à chaque tour et repart à ${formatChips(config.jackpot.seed)} Royal Chips après un jackpot.`,
              ` feeds this machine’s jackpot. It grows with every spin and resets to ${formatChips(config.jackpot.seed)} Royal Chips after a jackpot.`,
            )}
          </p>
          <div className="jackpot-rule__combo">
            {jackpotSymbol && (
              <>
                <span className="paytable-row__icon" style={{ color: jackpotSymbol.glow }}>
                  <SymbolIcon art={jackpotSymbol.art} title={jackpotSymbolLabel} />
                </span>
                <SymbolIcon art={jackpotSymbol.art} className="jackpot-rule__icon" />
                <SymbolIcon art={jackpotSymbol.art} className="jackpot-rule__icon" />
              </>
            )}
            <span className="jackpot-rule__text">
              {L(
                lang,
                `= trois « ${jackpotSymbolLabel} » alignés sur la ligne ${jackpotLine ? `« ${msg(lang, jackpotLine.name)} »` : 'centrale'} : vous remportez toute la cagnotte, en plus du gain de la ligne.`,
                `= three “${jackpotSymbolLabel}” symbols lined up on the ${jackpotLine ? `“${msg(lang, jackpotLine.name)}”` : 'centre'} line: you win the whole jackpot on top of the line payout.`,
              )}
            </span>
          </div>
          <p className="modal__note slot-modal__note">
            {L(
              lang,
              'Monnaie virtuelle uniquement : les Royal Chips sont offerts et n’ont aucune valeur réelle.',
              'Virtual currency only: Royal Chips are free and have no real value.',
            )}
          </p>
        </section>

        <div className="modal__actions">
          <button type="button" className="btn btn--gold" onClick={onClose}>
            {L(lang, 'Fermer', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
}
