import type { IDBPDatabase } from 'idb';
import type { Setlist, Settings, Song } from '../model/types';
import { saveConflictCopy } from '../storage/conflicts';
import { getDB, type MusicDB, type StoredSong } from '../storage/db';
import { SETTINGS_UPDATED_AT_KEY } from '../storage/settings';
import { normalizeSong } from '../storage/songs';
import { getTombstones } from '../storage/tombstones';
import type {
  LocalSettingsStore,
  LocalTable,
  SettingsSnapshot,
} from './syncCore';

/**
 * Adaptadores entre o IndexedDB local e o núcleo de sincronização.
 * O banco vem fixo do início do ciclo: uma resposta atrasada nunca grava no
 * banco anônimo ou na conta errada depois de uma troca de escopo.
 */

export function songLocalTable(database: IDBPDatabase<MusicDB>): LocalTable {
  return {
    async list() {
      const db = database;
      const rows = await db.getAll('songs');
      return rows.map((row) => ({
        id: row.id,
        updatedAt: row.updatedAt,
        deletedAt: null,
        data: normalizeSong(row),
      }));
    },
    async tombstones() {
      return (await getTombstones(database)).songs;
    },
    async put(item) {
      const db = database;
      const song = item.data as Song;
      const stored: StoredSong = {
        ...song,
        favoriteFlag: song.favorite ? 1 : 0,
      };
      await db.put('songs', stored);
    },
    async remove(id) {
      await database.delete('songs', id);
    },
    async saveConflict(item, remoteUpdatedAt) {
      await saveConflictCopy(
        {
          kind: 'song',
          itemId: item.id,
          localUpdatedAt: item.updatedAt,
          remoteUpdatedAt,
          data: item.data,
        },
        database,
      );
    },
  };
}

export function setlistLocalTable(database: IDBPDatabase<MusicDB>): LocalTable {
  return {
    async list() {
      const db = database;
      const rows = await db.getAll('setlists');
      return rows.map((row) => ({
        id: row.id,
        updatedAt: row.updatedAt,
        deletedAt: null,
        data: row,
      }));
    },
    async tombstones() {
      return (await getTombstones(database)).setlists;
    },
    async put(item) {
      await database.put('setlists', item.data as Setlist);
    },
    async remove(id) {
      await database.delete('setlists', id);
    },
    async saveConflict(item, remoteUpdatedAt) {
      await saveConflictCopy(
        {
          kind: 'setlist',
          itemId: item.id,
          localUpdatedAt: item.updatedAt,
          remoteUpdatedAt,
          data: item.data,
        },
        database,
      );
    },
  };
}

export function localSettingsStore(
  database: IDBPDatabase<MusicDB>,
): LocalSettingsStore {
  return {
    async read(): Promise<SettingsSnapshot | null> {
      const saved = await database.get('settings', 'app');
      if (!saved) return null;
      const meta = await database.get('meta', SETTINGS_UPDATED_AT_KEY);
      return {
        data: saved,
        updatedAt: typeof meta?.value === 'number' ? meta.value : 0,
      };
    },
    async write(snapshot) {
      await database.put('settings', snapshot.data as Settings, 'app');
      await database.put('meta', {
        key: SETTINGS_UPDATED_AT_KEY,
        value: snapshot.updatedAt,
      });
    },
    async saveConflict(local, remoteUpdatedAt) {
      await saveConflictCopy(
        {
          kind: 'settings',
          itemId: 'app',
          localUpdatedAt: local.updatedAt,
          remoteUpdatedAt,
          data: local.data,
        },
        database,
      );
    },
  };
}

/** true quando há algo local que valha a pena enviar para a nuvem. */
export async function hasLocalLibraryData(): Promise<boolean> {
  const db = await getDB();
  const [songs, setlists] = await Promise.all([
    db.count('songs'),
    db.count('setlists'),
  ]);
  return songs + setlists > 0;
}

/** Ajustes padrão existem mesmo sem gravação; só conta se houver carimbo. */
export async function hasLocalSettingsData(): Promise<boolean> {
  const db = await getDB();
  const snapshot = await localSettingsStore(db).read();
  return Boolean(snapshot && snapshot.updatedAt > 0);
}
