import { Button } from '../../ui/components/Button';
import { useCloudSync } from './CloudSyncContext';
import { LoginForm } from './LoginForm';
import { SyncStatusCard } from './SyncStatusCard';
import styles from './AccountPage.module.css';

export function AccountPage() {
  const cloud = useCloudSync();
  const { user } = cloud;

  const handleWipe = async () => {
    const syncing = cloud.sync.phase === 'syncing';
    const ok = window.confirm(
      `${syncing ? 'A sincronização em andamento será cancelada. ' : ''}Apagar músicas, setlists e ajustes deste aparelho? A cópia na nuvem continua na sua conta. Você será desconectado e o app não baixa tudo de volta sozinho. Esta ação não pode ser desfeita neste aparelho.`,
    );
    if (ok) await cloud.wipeLocalData();
  };

  const handleClearConflicts = async () => {
    const ok = window.confirm('Descartar as cópias de conflito guardadas?');
    if (ok) await cloud.clearConflicts();
  };

  return (
    <div className={styles.page}>
      <header>
        <h1 className={styles.title}>Conta</h1>
        <p className={styles.subtitle}>
          Sincronização opcional. O app funciona offline sem ela.
        </p>
      </header>

      {!cloud.configured ? (
        <div className={styles.card}>
          <p className={styles.cardTitle}>Nuvem não configurada</p>
          <p className={styles.cardText}>
            Este build não tem as variáveis do Supabase. Tudo fica neste
            aparelho.
          </p>
        </div>
      ) : null}

      {!cloud.authReady ? (
        <p className={styles.hint} role="status">
          Carregando conta…
        </p>
      ) : null}

      {cloud.authReady && !user ? (
        <>
          <LoginForm onSubmit={cloud.signIn} />
          <SyncStatusCard
            state={cloud.sync}
            online={cloud.online}
            signedIn={false}
            onSyncNow={() => void cloud.syncNow()}
          />
        </>
      ) : null}

      {user ? (
        <>
          <div className={styles.card}>
            <p className={styles.cardTitle}>Conectado como</p>
            <p className={styles.cardText}>{user.email ?? user.id}</p>
            <div className={styles.actions}>
              <Button variant="secondary" onClick={() => void cloud.signOut()}>
                Sair
              </Button>
              <Button variant="danger" onClick={() => void handleWipe()}>
                Apagar dados deste aparelho
              </Button>
            </div>
            <p className={styles.hint}>
              Sair só encerra a sessão: músicas e setlists continuam no
              aparelho, no espaço desta conta. “Apagar dados” limpa este
              aparelho, desconecta e não baixa a nuvem de volta sozinho; a cópia
              na nuvem continua na sua conta.
            </p>
          </div>

          {cloud.uploadChoice === 'pending' ? (
            <div className={styles.card}>
              <p className={styles.cardTitle}>
                Enviar sua biblioteca local para a nuvem?
              </p>
              <p className={styles.cardText}>
                Há músicas neste aparelho. Enviar junta este conteúdo com o que
                já existe na sua conta; nada é apagado.
              </p>
              <div className={styles.actions}>
                <Button onClick={cloud.acceptUpload}>Enviar</Button>
                <Button variant="secondary" onClick={cloud.declineUpload}>
                  Continuar só local
                </Button>
              </div>
            </div>
          ) : null}

          {cloud.uploadChoice === 'declined' ? (
            <div className={styles.card}>
              <p className={styles.cardTitle}>Sincronização desligada</p>
              <p className={styles.cardText}>
                Você escolheu manter tudo neste aparelho. Pode ativar depois.
              </p>
              <Button variant="secondary" onClick={cloud.acceptUpload}>
                Ativar sincronização
              </Button>
            </div>
          ) : null}

          <SyncStatusCard
            state={cloud.sync}
            online={cloud.online}
            signedIn={Boolean(user)}
            onSyncNow={() => void cloud.syncNow()}
          />

          {cloud.conflicts.length > 0 ? (
            <div className={styles.card}>
              <p className={styles.cardTitle}>Cópias de conflito</p>
              <p className={styles.cardText}>
                A nuvem tinha uma versão mais nova. A versão local mais antiga
                ficou guardada aqui em vez de sumir.
              </p>
              <ul className={styles.conflictList}>
                {cloud.conflicts.map((conflict) => (
                  <li key={conflict.id}>
                    {conflict.kind === 'song'
                      ? 'Música'
                      : conflict.kind === 'setlist'
                        ? 'Setlist'
                        : 'Ajustes'}{' '}
                    <code>{conflict.itemId}</code> · versão local de{' '}
                    {new Date(conflict.localUpdatedAt).toLocaleString('pt-BR')}
                  </li>
                ))}
              </ul>
              <Button
                variant="secondary"
                onClick={() => void handleClearConflicts()}
              >
                Descartar cópias
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
