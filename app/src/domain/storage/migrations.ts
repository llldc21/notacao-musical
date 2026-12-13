import type { IDBPDatabase } from 'idb';
import type { MusicDB } from './db';

export const SCHEMA_VERSION = 1;

/**
 * Migrações aditivas e idempotentes. O upgrade do IndexedDB cria as stores;
 * aqui só avançamos o meta.schemaVersion depois que a versão está aplicada.
 */
export async function runMigrations(db: IDBPDatabase<MusicDB>): Promise<number> {
  const record = await db.get('meta', 'schemaVersion');
  const current = typeof record?.value === 'number' ? record.value : 0;

  if (current >= SCHEMA_VERSION) return current;

  // v1: estrutura inicial criada no upgrade; sem transformação de dados.

  await db.put('meta', { key: 'schemaVersion', value: SCHEMA_VERSION });
  return SCHEMA_VERSION;
}
