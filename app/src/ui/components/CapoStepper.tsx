import styles from './CapoStepper.module.css';

export interface CapoStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label?: string;
  disabled?: boolean;
}

export function CapoStepper({
  value,
  onChange,
  min = 0,
  max = 12,
  label = 'Capo',
  disabled = false,
}: CapoStepperProps) {
  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  const canDecrease = !disabled && value > min;
  const canIncrease = !disabled && value < max;

  return (
    <div className={styles.stepper}>
      <span className={styles.label}>{label}</span>
      <div className={styles.controls}>
        <button
          type="button"
          className={styles.stepButton}
          onClick={() => onChange(clamp(value - 1))}
          disabled={!canDecrease}
          aria-label={`Diminuir ${label.toLowerCase()}`}
        >
          −
        </button>
        <span className={styles.value} aria-live="polite">
          {value === 0 ? 'Sem capo' : `${value}ª casa`}
        </span>
        <button
          type="button"
          className={styles.stepButton}
          onClick={() => onChange(clamp(value + 1))}
          disabled={!canIncrease}
          aria-label={`Aumentar ${label.toLowerCase()}`}
        >
          +
        </button>
      </div>
    </div>
  );
}
