import type { IDBPDatabase } from 'idb';
import type { Setlist, Settings } from '../model/types';
import {
  databaseNameFor,
  DB_NAME,
  openDatabase,
  setDatabaseScope,
  type MetaRecord,
  type MusicDB,
  type StoredSong,
} from './db';
import { SETTINGS_UPDATED_AT_KEY } from './settings';

/**
 * Isolamento local por conta: cada usuário tem o seu próprio IndexedDB
 * (`music-notation:<user id>`). Ao entrar, o conteúdo anônimo deste aparelho é
 * movido para o espaço da conta; ao sair, nada fica visível no espaço anônimo.
 */

interface AnonymousSnapshot {
  songs: StoredSong[];
  setlists: Setlist[];
  settings: Settings[];
  meta: MetaRecord[];
}

function meaningfulMeta(meta: MetaRecord[]): MetaRecord[] {
  return meta.filter((row) => row.key !== 'schemaVersion');
}

async function readAll(db: IDBPDatabase<MusicDB>): Promise<AnonymousSnapshot> {
  const [songs, setlists, settings, meta] = await Promise.all([
    db.getAll('songs'),
    db.getAll('setlists'),
    db.getAll('settings'),
    db.getAll('meta'),
  ]);
  return { songs, setlists, settings, meta };
}

async function mergeSongs(
  target: IDBPDatabase<MusicDB>,
  songs: StoredSong[],
): Promise<void> {
  for (const song of songs) {
    const existing = await target.get('songs', song.id);
    if (!existing || existing.updatedAt <= song.updatedAt) {
      await target.put('songs', song);
    }
  }
}

async function mergeSetlists(
  target: IDBPDatabase<MusicDB>,
  setlists: Setlist[],
): Promise<void> {
  for (const setlist of setlists) {
    const existing = await target.get('setlists', setlist.id);
    if (!existing || existing.updatedAt <= setlist.updatedAt) {
      await target.put('setlists', setlist);
    }
  }
}

async function mergeSettings(
  target: IDBPDatabase<MusicDB>,
  snapshot: AnonymousSnapshot,
): Promise<void> {
  const settings = snapshot.settings[0];
  if (!settings) return;
  const anonStamp = snapshot.meta.find(
    (row) => row.key === SETTINGS_UPDATED_AT_KEY,
  )?.value;
  if (typeof anonStamp !== 'number') return;

  const stored = await target.get('settings', 'app');
  const storedStamp = await target.get('meta', SETTINGS_UPDATED_AT_KEY);
  const storedAt =
    typeof storedStamp?.value === 'number' ? storedStamp.value : 0;
  if (stored && storedAt >= anonStamp) return;

  await target.put('settings', settings, 'app');
  await target.put('meta', { key: SETTINGS_UPDATED_AT_KEY, value: anonStamp });
}

async function mergeMeta(
  target: IDBPDatabase<MusicDB>,
  meta: MetaRecord[],
): Promise<void> {
  for (const row of meta) {
    if (row.key === 'schemaVersion' || row.key === SETTINGS_UPDATED_AT_KEY) {
      continue;
    }

    if (row.key === 'sync.tombstones') {
      const incoming = row.value as {
        songs?: Record<string, number>;
        setlists?: Record<string, number>;
      };
      const stored = await target.get('meta', row.key);
      const current = stored?.value as typeof incoming | undefined;
      const union = (a?: Record<string, number>, b?: Record<string, number>) => {
        const merged = { ...(a ?? {}) };
        for (const [id, at] of Object.entries(b ?? {})) {
          merged[id] = Math.max(merged[id] ?? 0, at);
        }
        return merged;
      };
      await target.put('meta', {
        key: row.key,
        value: {
          songs: union(current?.songs, incoming.songs),
          setlists: union(current?.setlists, incoming.setlists),
        },
      });
      continue;
    }

    // Cópias de conflito e outras chaves: não sobrescreve o que já existe.
    if (!(await target.get('meta', row.key))) {
      await target.put('meta', row);
    }
  }
}

/** Move os dados anônimos para o banco da conta, sem apagar nada da conta. */
async function migrateAnonymousData(userId: string): Promise<void> {
  const anonymous = await openDatabase(DB_NAME);
  try {
    const snapshot = await readAll(anonymous);
    const hasData =
      snapshot.songs.length > 0 ||
      snapshot.setlists.length > 0 ||
      snapshot.settings.length > 0 ||
      meaningfulMeta(snapshot.meta).length > 0;
    if (!hasData) return;

    const target = await openDatabase(databaseNameFor(userId));
    try {
      await mergeSongs(target, snapshot.songs);
      await mergeSetlists(target, snapshot.setlists);
      await mergeSettings(target, snapshot);
      await mergeMeta(target, snapshot.meta);
    } finally {
      target.close();
    }

    // Só limpa depois que a cópia terminou: nada se perde no caminho.
    await Promise.all([
      anonymous.clear('songs'),
      anonymous.clear('setlists'),
      anonymous.clear('settings'),
      anonymous.clear('meta'),
    ]);
  } finally {
    anonymous.close();
  }
}

let queue: Promise<void> = Promise.resolve();

/**
 * Aplica o escopo local da sessão. Serializado para duas trocas seguidas
 * (sair e entrar com outra conta) não competirem pela migração.
 */
export function applyAccountScope(userId: string | null): Promise<void> {
  const next = queue.then(async () => {
    if (userId) await migrateAnonymousData(userId);
    setDatabaseScope(userId);
  });
  queue = next.catch(() => undefined);
  return next;
}
