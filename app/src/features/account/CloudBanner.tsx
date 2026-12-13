import { Button } from '../../ui/components/Button';
import { useCloudSync } from './CloudSyncContext';
import styles from './CloudBanner.module.css';

/**
 * Aviso curto e não bloqueante: só a decisão do primeiro envio ou um erro de
 * sync. O palco fica fora do AppShell, então nunca é coberto por este banner.
 */
export function CloudBanner() {
  const {
    user,
    uploadChoice,
    acceptUpload,
    declineUpload,
    sync,
    online,
    syncNow,
  } = useCloudSync();

  if (!user) return null;

  if (uploadChoice === 'pending') {
    return (
      <div className={styles.banner} role="status">
        <span>Enviar a biblioteca deste aparelho para a nuvem?</span>
        <div className={styles.actions}>
          <Button size="sm" onClick={acceptUpload}>
            Enviar
          </Button>
          <Button size="sm" variant="secondary" onClick={declineUpload}>
            Só local
          </Button>
        </div>
      </div>
    );
  }

  if (uploadChoice === 'accepted' && sync.phase === 'error' && online) {
    return (
      <div
        className={[styles.banner, styles.error].join(' ')}
        role="alert"
      >
        <span>Falha ao sincronizar: {sync.error}</span>
        <Button size="sm" variant="secondary" onClick={() => void syncNow()}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  return null;
}
