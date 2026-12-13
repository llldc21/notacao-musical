import { useId } from 'react';
import styles from './KeyPicker.module.css';

export const CHROMATIC_KEYS = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

export type KeyName = (typeof CHROMATIC_KEYS)[number];

export interface KeyPickerProps {
  value: string;
  onChange: (key: string) => void;
  label?: string;
  options?: readonly string[];
  disabled?: boolean;
  id?: string;
}

export function KeyPicker({
  value,
  onChange,
  label = 'Tom',
  options = CHROMATIC_KEYS,
  disabled = false,
  id,
}: KeyPickerProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={selectId}>
        {label}
      </label>
      <div className={styles.control}>
        <select
          id={selectId}
          className={styles.select}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        >
          {options.map((key) => (
            <option key={key} value={key}>
              {key}
            </option>
          ))}
        </select>
        <span className={styles.chevron} aria-hidden="true">
          ▾
        </span>
      </div>
    </div>
  );
}
