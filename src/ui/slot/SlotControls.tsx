import { useBankBalance } from '../../economy/bank';
import { formatChips, useWallet } from '../../economy/walletStore';
import { useSlotStore } from '../../slots/slotStore';
import type { SlotMachineConfig } from '../../slots/types';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';
import PaylineDiagram from '../widgets/PaylineDiagram';
import Stepper from '../widgets/Stepper';

interface SlotControlsProps {
  config: SlotMachineConfig;
}

/**
 * Pupitre de jeu : mise par ligne, nombre de lignes actives (avec schéma),
 * bouton Tourner et accès à la table de paiement et à l'historique.
 */
export default function SlotControls({ config }: SlotControlsProps) {
  const lang = usePolish((s) => s.lang);
  const balance = useBankBalance();
  const betPerLine = useWallet((s) => s.betPerLine);
  const activeLines = useWallet((s) => s.activeLines);
  const phase = useSlotStore((s) => s.phase);
  const lastSpinBet = useSlotStore((s) => s.lastSpinBet);
  const spin = useSlotStore((s) => s.spin);
  const repeatLastSpin = useSlotStore((s) => s.repeatLastSpin);
  const setBetPerLine = useSlotStore((s) => s.setBetPerLine);
  const setActiveLines = useSlotStore((s) => s.setActiveLines);
  const openOverlay = useSlotStore((s) => s.openOverlay);

  const spinning = phase === 'spinning';
  const steps = config.betSteps;
  let betIndex = steps.indexOf(betPerLine);
  if (betIndex === -1) {
    // Mise enregistrée absente de cette machine : on prend la plus proche.
    betIndex = steps.reduce((best, step, i) => (Math.abs(step - betPerLine) < Math.abs((steps[best] ?? step) - betPerLine) ? i : best), 0);
  }
  const currentBet = steps[betIndex] ?? config.defaultBetPerLine;
  const maxLines = config.paylines.length;
  const cost = currentBet * activeLines;
  const canAfford = balance >= cost;
  const betLabel = L(lang, 'Mise par ligne', 'Bet per line');
  const lastCost = lastSpinBet ? lastSpinBet.betPerLine * lastSpinBet.activeLines : 0;
  const repeatDisabled = spinning || !lastSpinBet || lastCost > balance;
  const repeatTitle = !lastSpinBet
    ? L(lang, 'Aucune mise précédente à répéter', 'No previous bet to repeat')
    : lastCost > balance
      ? L(lang, 'Solde insuffisant pour répéter la mise précédente', 'Not enough balance to repeat the previous bet')
      : L(
          lang,
          `Répéter exactement la mise précédente · ${formatChips(lastCost)} RC (${formatChips(lastSpinBet.betPerLine)} RC × ${lastSpinBet.activeLines} ligne${lastSpinBet.activeLines > 1 ? 's' : ''})`,
          `Repeat the exact previous bet · ${formatChips(lastCost)} RC (${formatChips(lastSpinBet.betPerLine)} RC × ${lastSpinBet.activeLines} line${lastSpinBet.activeLines > 1 ? 's' : ''})`,
        );

  return (
    <div className="slot-controls">
      <div className="slot-controls__bets">
        <Stepper
          label={betLabel}
          value={`${formatChips(currentBet)} RC`}
          onMinus={() => setBetPerLine(steps[betIndex - 1] ?? currentBet)}
          onPlus={() => setBetPerLine(steps[betIndex + 1] ?? currentBet)}
          canMinus={betIndex > 0}
          canPlus={betIndex < steps.length - 1}
          disabled={spinning}
          ariaLabel={betLabel}
        />
        <div className="slot-controls__lines">
          <Stepper
            label={L(lang, 'Lignes', 'Lines')}
            value={`${activeLines} / ${maxLines}`}
            onMinus={() => setActiveLines(activeLines - 1)}
            onPlus={() => setActiveLines(activeLines + 1)}
            canMinus={activeLines > 1}
            canPlus={activeLines < maxLines}
            disabled={spinning}
            ariaLabel={L(lang, 'Nombre de lignes actives', 'Number of active lines')}
          />
          <PaylineDiagram
            lines={config.paylines}
            activeCount={activeLines}
            className="slot-controls__diagram"
          />
        </div>
      </div>

      <div className="slot-controls__spin">
        <button
          type="button"
          className={`spin-btn${spinning ? ' is-spinning' : ''}`}
          onClick={() => spin()}
          disabled={spinning || !canAfford}
          aria-label={L(lang, 'Lancer les rouleaux', 'Spin the reels')}
        >
          <span className="spin-btn__ring" aria-hidden="true" />
          <span className="spin-btn__label">{spinning ? L(lang, 'Rotation…', 'Spinning…') : L(lang, 'Tourner', 'Spin')}</span>
          <span className="spin-btn__cost">{formatChips(cost)} RC</span>
        </button>
        <p className="slot-controls__total">
          {canAfford ? (
            <>
              {L(lang, 'Mise totale :', 'Total bet:')} <strong>{formatChips(cost)} Royal Chips</strong>
            </>
          ) : (
            <span className="slot-controls__warn">{L(lang, 'Solde insuffisant pour cette mise', 'Not enough balance for this bet')}</span>
          )}
        </p>
      </div>

      <div className="slot-controls__side">
        <button
          type="button"
          className="slot-chip-btn slot-repeat-btn lot33-repeat"
          data-testid="repeat-slot"
          disabled={repeatDisabled}
          title={repeatTitle}
          onClick={() => repeatLastSpin()}
        >
          {lastCost > 0
            ? L(lang, `Répéter · ${formatChips(lastCost)} RC`, `Repeat · ${formatChips(lastCost)} RC`)
            : L(lang, 'Répéter', 'Repeat')}
        </button>
        <button type="button" className="slot-chip-btn" onClick={() => openOverlay('paytable')}>
          {L(lang, 'Table de paiement', 'Paytable')}
        </button>
        <button type="button" className="slot-chip-btn" onClick={() => openOverlay('history')}>
          {L(lang, 'Historique', 'History')}
        </button>
      </div>
    </div>
  );
}
