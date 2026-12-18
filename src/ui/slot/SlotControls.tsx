import { formatChips, useWallet } from '../../economy/walletStore';
import { useSlotStore } from '../../slots/slotStore';
import type { SlotMachineConfig } from '../../slots/types';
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
  const balance = useWallet((s) => s.balance);
  const betPerLine = useWallet((s) => s.betPerLine);
  const activeLines = useWallet((s) => s.activeLines);
  const phase = useSlotStore((s) => s.phase);
  const spin = useSlotStore((s) => s.spin);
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

  return (
    <div className="slot-controls">
      <div className="slot-controls__bets">
        <Stepper
          label="Mise par ligne"
          value={`${formatChips(currentBet)} RC`}
          onMinus={() => setBetPerLine(steps[betIndex - 1] ?? currentBet)}
          onPlus={() => setBetPerLine(steps[betIndex + 1] ?? currentBet)}
          canMinus={betIndex > 0}
          canPlus={betIndex < steps.length - 1}
          disabled={spinning}
          ariaLabel="Mise par ligne"
        />
        <div className="slot-controls__lines">
          <Stepper
            label="Lignes"
            value={`${activeLines} / ${maxLines}`}
            onMinus={() => setActiveLines(activeLines - 1)}
            onPlus={() => setActiveLines(activeLines + 1)}
            canMinus={activeLines > 1}
            canPlus={activeLines < maxLines}
            disabled={spinning}
            ariaLabel="Nombre de lignes actives"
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
          aria-label="Lancer les rouleaux"
        >
          <span className="spin-btn__ring" aria-hidden="true" />
          <span className="spin-btn__label">{spinning ? 'Rotation…' : 'Tourner'}</span>
          <span className="spin-btn__cost">{formatChips(cost)} RC</span>
        </button>
        <p className="slot-controls__total">
          {canAfford ? (
            <>
              Mise totale : <strong>{formatChips(cost)} Royal Chips</strong>
            </>
          ) : (
            <span className="slot-controls__warn">Solde insuffisant pour cette mise</span>
          )}
        </p>
      </div>

      <div className="slot-controls__side">
        <button type="button" className="slot-chip-btn" onClick={() => openOverlay('paytable')}>
          Table de paiement
        </button>
        <button type="button" className="slot-chip-btn" onClick={() => openOverlay('history')}>
          Historique
        </button>
      </div>
    </div>
  );
}
