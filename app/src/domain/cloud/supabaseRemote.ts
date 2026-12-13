import type { SupabaseClient } from '@supabase/supabase-js';
import { toRemoteId } from './remoteId';
import type {
  RemoteSettingsStore,
  RemoteTable,
  SettingsSnapshot,
  SyncItem,
} from './syncCore';

export type SyncTableName = 'songs' | 'setlists';

interface RemoteRow {
  id: string;
  data: Record<string, unknown> | null;
  updated_at: string;
  deleted_at: string | null;
}

function toItem(row: RemoteRow): SyncItem {
  const data = row.data ?? null;
  const localId = typeof data?.id === 'string' ? data.id : row.id;
  const dataUpdatedAt =
    typeof data?.updatedAt === 'number' ? data.updatedAt : 0;
  const deletedAt = row.deleted_at ? Date.parse(row.deleted_at) : null;
  const updatedAt = Math.max(
    dataUpdatedAt,
    Date.parse(row.updated_at) || 0,
    deletedAt ?? 0,
  );
  return { id: localId, updatedAt, deletedAt, data };
}

/**
 * Tabela remota com RLS: toda query filtra pelo próprio user_id (além da
 * política no banco) e todo upsert grava esse user_id.
 */
export function supabaseTable(
  client: SupabaseClient,
  table: SyncTableName,
  userId: string,
): RemoteTable {
  return {
    async list() {
      const { data, error } = await client
        .from(table)
        .select('id,data,updated_at,deleted_at')
        .eq('user_id', userId);
      if (error) throw new Error(`${table}: ${error.message}`);
      return ((data ?? []) as RemoteRow[]).map(toItem);
    },
    async upsert(item) {
      const { error } = await client.from(table).upsert(
        {
          id: toRemoteId(item.id),
          user_id: userId,
          data: item.data ?? { id: item.id },
          updated_at: new Date(item.updatedAt).toISOString(),
          deleted_at: item.deletedAt
            ? new Date(item.deletedAt).toISOString()
            : null,
        },
        { onConflict: 'id' },
      );
      if (error) throw new Error(`${table}: ${error.message}`);
    },
  };
}

export function remoteSettingsStore(
  client: SupabaseClient,
  userId: string,
): RemoteSettingsStore {
  return {
    async read(): Promise<SettingsSnapshot | null> {
      const { data, error } = await client
        .from('user_settings')
        .select('data,updated_at')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw new Error(`user_settings: ${error.message}`);
      if (!data) return null;
      return {
        data: data.data,
        updatedAt: Date.parse(data.updated_at) || 0,
      };
    },
    async write(snapshot) {
      const { error } = await client.from('user_settings').upsert(
        {
          user_id: userId,
          data: snapshot.data,
          updated_at: new Date(snapshot.updatedAt).toISOString(),
        },
        { onConflict: 'user_id' },
      );
      if (error) throw new Error(`user_settings: ${error.message}`);
    },
  };
}
