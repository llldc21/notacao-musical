import styles from './ChordChip.module.css';

export type ChordChipSize = 'sm' | 'md' | 'lg' | 'xl';

export interface ChordChipProps {
  /** Forma principal, exibida grande. Ex.: "1" ou "C". */
  primary: string;
  /** Forma secundaria, exibida menor. Ex.: "C" ou "1". */
  secondary?: string | null;
  /** Token invalido: borda vermelha, texto original preservado (RN12). */
  valid?: boolean;
  /** Aviso curto, ex.: capo acima do tom. */
  warning?: string | null;
  size?: ChordChipSize;
  onClick?: () => void;
  className?: string;
}

export function ChordChip({
  primary,
  secondary,
  valid = true,
  warning,
  size = 'md',
  onClick,
  className,
}: ChordChipProps) {
  const classes = [
    styles.chip,
    styles[size],
    valid ? '' : styles.invalid,
    warning ? styles.warning : '',
    onClick ? styles.interactive : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      <span className={styles.primary}>{primary}</span>
      {secondary ? <span className={styles.secondary}>{secondary}</span> : null}
      {warning ? <span className={styles.warningText}>{warning}</span> : null}
    </>
  );

  // RN12: invalido continua visivel, com o texto original preservado.
  const invalidProps = valid
    ? {}
    : { 'aria-invalid': true as const, title: 'Token inválido: texto original mantido' };

  if (onClick) {
    return (
      <button
        type="button"
        className={classes}
        onClick={onClick}
        aria-label={`${primary}${secondary ? `, ${secondary}` : ''}`}
        {...invalidProps}
      >
        {content}
      </button>
    );
  }

  return (
    <span className={classes} {...invalidProps}>
      {content}
    </span>
  );
}
