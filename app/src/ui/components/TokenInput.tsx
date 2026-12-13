import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Key } from '../../domain/model/types';
import { parseToken } from '../../domain/parser/line';
import { tokenizeLine } from '../../domain/parser/tokenize';
import { renderToken } from '../../domain/music/render';
import { ChordChip } from './ChordChip';
import styles from './TokenInput.module.css';

export interface TokenInputProps {
  value: string;
  onChange: (value: string) => void;
  /**
   * Recebe os raws válidos. Só devolver true limpa o que foi commitado;
   * false mantém o texto e o erro visível.
   */
  onCommit?: (raws: string[]) => Promise<boolean>;
  /** Tom usado pelo parser para calcular a forma secundária. */
  keyContext: Key;
  label?: string;
  /** Nome acessível quando não há label visível. */
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
}

export function TokenInput({
  value,
  onChange,
  onCommit,
  keyContext,
  label,
  ariaLabel,
  placeholder = 'Ex.: 1, 4, 5/7 ou C, F, G/B',
  disabled = false,
}: TokenInputProps) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [commitError, setCommitError] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const lastAttemptRef = useRef<string | null>(null);

  const hasValue = value.trim().length > 0;

  // A linha inteira: `1 - 4 - 5` vira tres tokens. O preview usa o primeiro.
  const parsedTokens = useMemo(
    () =>
      hasValue
        ? tokenizeLine(value).tokens.map((raw) => parseToken(raw, keyContext))
        : [],
    [hasValue, value, keyContext],
  );

  const first = parsedTokens[0] ?? null;
  const invalidTokens = parsedTokens.filter((token) => !token.valid);

  const rendered = useMemo(
    () =>
      first
        ? renderToken(first, {
            key: keyContext,
            primaryDisplay: first.source,
          })
        : null,
    [first, keyContext],
  );

  const showError = invalidTokens.length > 0;

  const commit = async (): Promise<void> => {
    const trimmed = value.trim();
    if (!trimmed || committing) return;
    if (lastAttemptRef.current === trimmed) return;

    const valid = parsedTokens.filter((token) => token.valid);
    const invalid = parsedTokens.filter((token) => !token.valid);
    // Nada válido: mantém tudo no campo para correção.
    if (valid.length === 0) return;

    lastAttemptRef.current = trimmed;
    setCommitting(true);
    setCommitError(null);
    try {
      const accepted = onCommit
        ? await onCommit(valid.map((token) => token.raw))
        : true;
      if (accepted) {
        // Só limpa depois do ack; inválidos continuam no campo (RN12).
        onChange(invalid.map((token) => token.raw).join(' '));
      } else {
        lastAttemptRef.current = null;
        setCommitError('Não foi possível salvar os acordes. O texto foi mantido.');
      }
    } catch (value) {
      lastAttemptRef.current = null;
      setCommitError(
        value instanceof Error
          ? value.message
          : 'Não foi possível salvar os acordes. O texto foi mantido.',
      );
    } finally {
      setCommitting(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void commit();
  };

  const handleChange = (next: string) => {
    if (next !== lastAttemptRef.current) lastAttemptRef.current = null;
    onChange(next);
  };

  return (
    <form className={styles.wrap} onSubmit={submit}>
      {label ? (
        <label className={styles.label} htmlFor={inputId}>
          {label}
        </label>
      ) : null}

      <div className={styles.row}>
        <input
          id={inputId}
          className={[styles.input, showError ? styles.inputInvalid : '']
            .filter(Boolean)
            .join(' ')}
          value={value}
          onChange={(event) => handleChange(event.target.value)}
          onBlur={() => void commit()}
          placeholder={placeholder}
          disabled={disabled || committing}
          aria-label={label ? undefined : ariaLabel}
          aria-invalid={showError}
          aria-describedby={showError || commitError ? errorId : undefined}
          inputMode="text"
          enterKeyHint="done"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />

        {rendered ? (
          <ChordChip
            primary={rendered.primary}
            secondary={rendered.secondary}
            valid={first?.valid ?? true}
            size="sm"
          />
        ) : null}
      </div>

      {showError ? (
        <p id={errorId} className={styles.error} role="alert">
          Token inválido:{' '}
          {invalidTokens
            .map((token) => `${token.raw}${token.error ? ` (${token.error})` : ''}`)
            .join(', ')}
          . O texto digitado foi mantido.
        </p>
      ) : null}

      {commitError ? (
        <p className={styles.error} role="alert">
          {commitError}
        </p>
      ) : null}
    </form>
  );
}
