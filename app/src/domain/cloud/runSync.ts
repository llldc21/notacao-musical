import type { SupabaseClient } from '@supabase/supabase-js';
import { notifyDataChanged } from './events';
import {
  localSettingsStore,
  setlistLocalTable,
  songLocalTable,
} from './localTables';
import { syncSettings, syncTable, type SyncGuard } from './syncCore';
import { remoteSettingsStore, supabaseTable } from './supabaseRemote';
import { getDB } from '../storage/db';

export interface SyncSummary {
  pushed: number;
  pulled: number;
  conflicts: number;
  at: number;
}

/**
 * Um ciclo completo: músicas, setlists e ajustes. Push e pull são decididos
 * por item (o mais novo vence), então a ordem das tabelas não importa.
 */
export async function runSync(
  client: SupabaseClient,
  userId: string,
  guard?: SyncGuard,
): Promise<SyncSummary> {
  // Banco fixo do início do ciclo: mesmo que a sessão troque no meio, as
  // respostas atrasadas só podem gravar aqui (e o guard as descarta).
  const db = await getDB();
  const songs = await syncTable(
    songLocalTable(db),
    supabaseTable(client, 'songs', userId),
    guard,
  );
  const setlists = await syncTable(
    setlistLocalTable(db),
    supabaseTable(client, 'setlists', userId),
    guard,
  );
  const settings = await syncSettings(
    localSettingsStore(db),
    remoteSettingsStore(client, userId),
    guard,
  );

  const summary: SyncSummary = {
    pushed: songs.pushed + setlists.pushed + settings.pushed,
    pulled: songs.pulled + setlists.pulled + settings.pulled,
    conflicts: songs.conflicts + setlists.conflicts + settings.conflicts,
    at: Date.now(),
  };

  if (summary.pulled > 0) notifyDataChanged();
  return summary;
}
