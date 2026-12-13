import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Setlist, Settings, Song } from '../model/types';
import { runMigrations } from './migrations';

export const DB_NAME = 'music-notation';
export const DB_VERSION = 1;

/** Song no banco ganha um índice numérico; IndexedDB não aceita boolean como chave. */
export interface StoredSong extends Song {
  favoriteFlag: 0 | 1;
}

export interface MetaRecord {
  key: string;
  value: unknown;
}

export interface MusicDB extends DBSchema {
  songs: {
    key: string;
    value: StoredSong;
    indexes: {
      'by-updatedAt': number;
      'by-title': string;
      'by-favorite': number;
    };
  };
  setlists: {
    key: string;
    value: Setlist;
    indexes: { 'by-updatedAt': number };
  };
  settings: {
    key: string;
    value: Settings;
  };
  meta: {
    key: string;
    value: MetaRecord;
  };
}

let dbPromise: Promise<IDBPDatabase<MusicDB>> | null = null;
let currentDbName = DB_NAME;

/** Banco anônimo é o padrão; cada conta tem o seu, com sufixo do user id. */
export function databaseNameFor(userId: string | null): string {
  return userId ? `${DB_NAME}:${userId}` : DB_NAME;
}

/**
 * Troca o banco local em uso. Chamadas já em voo terminam no banco antigo;
 * as próximas leituras usam o banco da conta nova.
 */
export function setDatabaseScope(userId: string | null): void {
  const name = databaseNameFor(userId);
  if (name === currentDbName) return;
  currentDbName = name;
  dbPromise = null;
}

function upgrade(db: IDBPDatabase<MusicDB>): void {
  if (!db.objectStoreNames.contains('songs')) {
    const songs = db.createObjectStore('songs', { keyPath: 'id' });
    songs.createIndex('by-updatedAt', 'updatedAt');
    songs.createIndex('by-title', 'title');
    songs.createIndex('by-favorite', 'favoriteFlag');
  }

  if (!db.objectStoreNames.contains('setlists')) {
    const setlists = db.createObjectStore('setlists', { keyPath: 'id' });
    setlists.createIndex('by-updatedAt', 'updatedAt');
  }

  if (!db.objectStoreNames.contains('settings')) {
    // Chave fixa 'app' (out-of-line key).
    db.createObjectStore('settings');
  }

  if (!db.objectStoreNames.contains('meta')) {
    db.createObjectStore('meta', { keyPath: 'key' });
  }
}

/** Abre um banco pelo nome e garante o schemaVersion. */
export async function openDatabase(
  name: string,
): Promise<IDBPDatabase<MusicDB>> {
  const db = await openDB<MusicDB>(name, DB_VERSION, { upgrade });
  await runMigrations(db);
  return db;
}

/** Abre o banco do escopo atual uma vez por processo. */
export function getDB(): Promise<IDBPDatabase<MusicDB>> {
  if (!dbPromise) {
    const name = currentDbName;
    dbPromise = openDatabase(name).then((db) => {
      // Escopo mudou enquanto o banco abria: entrega o banco do escopo novo.
      if (name !== currentDbName) return getDB();
      return db;
    });
  }
  return dbPromise;
}

/** Fecha a referência em memória; usado pelos testes. */
export function resetDatabaseConnection(): void {
  dbPromise = null;
}
