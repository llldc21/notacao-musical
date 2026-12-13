import type { ReactNode } from 'react';
import styles from './SectionCard.module.css';

export interface SectionCardProps {
  title: string;
  /** Marcador de repeticao, ex.: "2x". Nao expande o conteudo (RN06). */
  repeat?: number | null;
  /** Tom proprio da secao, ex.: "D". */
  keyLabel?: string | null;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function SectionCard({
  title,
  repeat,
  keyLabel,
  actions,
  children,
  className,
}: SectionCardProps) {
  return (
    <section className={[styles.card, className ?? ''].filter(Boolean).join(' ')}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <h3 className={styles.title}>{title}</h3>
          {repeat && repeat > 1 ? (
            <span className={styles.badge}>{repeat}x</span>
          ) : null}
          {keyLabel ? <span className={styles.keyBadge}>Tom {keyLabel}</span> : null}
        </div>
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </header>
      <div className={styles.body}>{children}</div>
    </section>
  );
}
