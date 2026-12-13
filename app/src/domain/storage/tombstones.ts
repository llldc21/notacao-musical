import type { IDBPDatabase } from 'idb';
import { getDB, type MusicDB } from './db';

export type SyncKind = 'songs' | 'setlists';

const TOMBSTONE_KEY = 'sync.tombstones';

export type Tombstones = Record<SyncKind, Record<string, number>>;

const EMPTY: Tombstones = { songs: {}, setlists: {} };

/**
 * Lápides locais de exclusão (id -> instante). Sem elas, uma música apagada
 * neste aparelho voltaria da nuvem no próximo pull.
 */
export async function getTombstones(
  database?: IDBPDatabase<MusicDB>,
): Promise<Tombstones> {
  const db = database ?? (await getDB());
  const record = await db.get('meta', TOMBSTONE_KEY);
  const value = record?.value as Partial<Tombstones> | undefined;
  return {
    songs: { ...(value?.songs ?? {}) },
    setlists: { ...(value?.setlists ?? {}) },
  };
}

export async function recordTombstone(
  kind: SyncKind,
  id: string,
  at = Date.now(),
): Promise<void> {
  const db = await getDB();
  const current = await getTombstones();
  current[kind][id] = Math.max(current[kind][id] ?? 0, at);
  await db.put('meta', { key: TOMBSTONE_KEY, value: current });
}

export async function clearTombstones(): Promise<void> {
  const db = await getDB();
  await db.put('meta', { key: TOMBSTONE_KEY, value: { ...EMPTY } });
}
