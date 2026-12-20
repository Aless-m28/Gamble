import { memo } from 'react';
import { L } from '../../polish/polish';
import { usePolish } from '../../polish/polishStore';

interface StepperProps {
  label: string;
  value: string;
  onMinus: () => void;
  onPlus: () => void;
  canMinus: boolean;
  canPlus: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}

/** Sélecteur numérique à deux boutons (− / +), réutilisable (mise, lignes…). */
const Stepper = memo(function Stepper({ label, value, onMinus, onPlus, canMinus, canPlus, disabled, ariaLabel }: StepperProps) {
  const lang = usePolish((s) => s.lang);
  return (
    <div className="stepper" role="group" aria-label={ariaLabel ?? label}>
      <span className="stepper__label">{label}</span>
      <div className="stepper__row">
        <button
          type="button"
          className="stepper__btn"
          onClick={onMinus}
          disabled={disabled || !canMinus}
          aria-label={L(lang, `Diminuer ${label}`, `Decrease ${label}`)}
        >
          −
        </button>
        <span className="stepper__value">{value}</span>
        <button
          type="button"
          className="stepper__btn"
          onClick={onPlus}
          disabled={disabled || !canPlus}
          aria-label={L(lang, `Augmenter ${label}`, `Increase ${label}`)}
        >
          +
        </button>
      </div>
    </div>
  );
});

export default Stepper;
