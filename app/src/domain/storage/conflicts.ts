import type { IDBPDatabase } from 'idb';
import type { ConflictCopy } from '../model/types';
import { getDB, type MusicDB } from './db';

/**
 * Cópias de conflito ficam na store `meta` (chave "conflict:<id>") para não
 * exigir upgrade de schema do IndexedDB.
 */
const PREFIX = 'conflict:';

/**
 * Guarda a versão local que perdeu o merge, sem tocar na versão vencedora.
 * O id é determinístico: sincronizar de novo não duplica a cópia.
 */
export async function saveConflictCopy(
  input: Omit<ConflictCopy, 'id' | 'savedAt'>,
  database?: IDBPDatabase<MusicDB>,
): Promise<ConflictCopy> {
  const db = database ?? (await getDB());
  const copy: ConflictCopy = {
    ...input,
    id: `conflict_${input.kind}_${input.itemId}_${input.localUpdatedAt}`,
    savedAt: Date.now(),
  };
  await db.put('meta', { key: `${PREFIX}${copy.id}`, value: copy });
  return copy;
}

export async function listConflictCopies(): Promise<ConflictCopy[]> {
  const db = await getDB();
  const rows = await db.getAll('meta');
  return rows
    .filter((row) => row.key.startsWith(PREFIX))
    .map((row) => row.value as ConflictCopy)
    .sort((a, b) => b.savedAt - a.savedAt);
}

export async function clearConflictCopies(): Promise<void> {
  const db = await getDB();
  const rows = await db.getAll('meta');
  await Promise.all(
    rows
      .filter((row) => row.key.startsWith(PREFIX))
      .map((row) => db.delete('meta', row.key)),
  );
}
