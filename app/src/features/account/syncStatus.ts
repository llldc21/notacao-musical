import type { SyncState } from './CloudSyncContext';

export function formatSyncTime(at: number | null): string | null {
  if (!at) return null;
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(at);
}

export interface SyncDescription {
  title: string;
  detail: string;
}

/** Texto da UI de estado, independente do componente (testável). */
export function describeSync(
  state: SyncState,
  online: boolean,
  signedIn: boolean,
): SyncDescription {
  if (!signedIn) {
    return {
      title: 'Só neste aparelho',
      detail:
        'Entre com seu email para sincronizar. Tudo continua funcionando offline.',
    };
  }
  if (!online) {
    return {
      title: 'Offline',
      detail:
        'Sem rede. As mudanças ficam neste aparelho e sobem quando a conexão voltar.',
    };
  }
  switch (state.phase) {
    case 'syncing':
      return {
        title: 'Sincronizando…',
        detail: 'Enviando e buscando mudanças na nuvem.',
      };
    case 'synced':
      return {
        title: 'Sincronizado',
        detail: `Última sincronização às ${formatSyncTime(state.lastSyncedAt) ?? '--:--'}.`,
      };
    case 'error':
      return {
        title: 'Erro ao sincronizar',
        detail: state.error ?? 'Tente de novo.',
      };
    case 'offline':
      return {
        title: 'Offline',
        detail: 'Sem rede. As mudanças sobem quando a conexão voltar.',
      };
    default:
      return {
        title: 'Aguardando sincronização',
        detail: 'Toque em “Sincronizar agora”.',
      };
  }
}
