import { Button } from '../../ui/components/Button';
import type { SyncState } from './CloudSyncContext';
import { describeSync, formatSyncTime } from './syncStatus';
import styles from './AccountPage.module.css';

export interface SyncStatusCardProps {
  state: SyncState;
  online: boolean;
  signedIn: boolean;
  onSyncNow: () => void;
}

/** Estado da sincronização: offline, sincronizando, sincronizado, erro. */
export function SyncStatusCard({
  state,
  online,
  signedIn,
  onSyncNow,
}: SyncStatusCardProps) {
  const description = describeSync(state, online, signedIn);
  const time = formatSyncTime(state.lastSyncedAt);
  const busy = state.phase === 'syncing';

  return (
    <div className={styles.card}>
      <div className={styles.statusRow}>
        <span
          className={[
            styles.statusDot,
            state.phase === 'error' ? styles.statusError : '',
            !online ? styles.statusOffline : '',
          ]
            .filter(Boolean)
            .join(' ')}
          aria-hidden="true"
        />
        <div>
          <p className={styles.cardTitle} role="status" aria-live="polite">
            {description.title}
          </p>
          <p className={styles.cardText}>{description.detail}</p>
          {signedIn && time ? (
            <p className={styles.hint}>Última sincronização: {time}</p>
          ) : null}
          {state.conflicts > 0 ? (
            <p className={styles.warning}>
              {state.conflicts} cópia(s) de conflito guardada(s): a versão local
              mais antiga foi mantida no aparelho.
            </p>
          ) : null}
        </div>
      </div>
      <Button
        variant="secondary"
        onClick={onSyncNow}
        disabled={!signedIn || !online || busy}
      >
        {busy ? 'Sincronizando…' : 'Sincronizar agora'}
      </Button>
    </div>
  );
}
