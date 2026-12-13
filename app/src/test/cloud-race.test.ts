import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { songLocalTable } from '../domain/cloud/localTables';
import {
  SyncCancelledError,
  syncTable,
  type RemoteTable,
  type SyncItem,
} from '../domain/cloud/syncCore';
import { currentSyncEpoch, invalidateSync } from '../domain/cloud/syncEpoch';
import type { Song } from '../domain/model/types';
import {
  databaseNameFor,
  getDB,
  openDatabase,
  setDatabaseScope,
} from '../domain/storage/db';

const C = { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' } as const;
const SONG_ID = 'song_race-1';

function makeSong(updatedAt: number): Song {
  return {
    id: SONG_ID,
    schemaVersion: 1,
    title: 'Local em edição',
    artist: 'Teste',
    key: C,
    capo: 0,
    inputMode: 'nashville',
    chordInputMode: 'somReal',
    primaryDisplay: 'nashville',
    sections: [],
    favorite: false,
    tags: [],
    createdAt: updatedAt,
    updatedAt,
  };
}

function gate() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

const remoteRow: SyncItem = {
  id: SONG_ID,
  updatedAt: 9_000,
  deletedAt: null,
  data: { ...makeSong(9_000), title: 'Resposta atrasada da nuvem' },
};

afterEach(() => {
  setDatabaseScope(null);
});

describe('corrida entre apagar-aparelho e sync em voo', () => {
  it('resposta atrasada de um ciclo invalidado não grava em banco nenhum', async () => {
    setDatabaseScope(null);
    const pinned = await getDB();
    await pinned.put('songs', { ...makeSong(100), favoriteFlag: 0 });

    const delayed = gate();
    const remote: RemoteTable = {
      async list() {
        await delayed.promise;
        return [remoteRow];
      },
      async upsert() {},
    };

    // Época presa ao início do ciclo, como em syncNow.
    const epoch = currentSyncEpoch();
    const running = syncTable(songLocalTable(pinned), remote, {
      isStale: () => currentSyncEpoch() !== epoch,
    });
    const settled = running.then(
      () => null,
      (error: unknown) => error,
    );

    // Limpeza do aparelho enquanto o GET remoto está em voo.
    invalidateSync();
    await pinned.clear('songs');
    setDatabaseScope('user-race-a');

    delayed.release();

    expect(await settled).toBeInstanceOf(SyncCancelledError);

    const anonymous = await openDatabase('music-notation');
    const account = await openDatabase(databaseNameFor('user-race-a'));
    expect(await anonymous.getAll('songs')).toEqual([]);
    expect(await account.getAll('songs')).toEqual([]);
    anonymous.close();
    account.close();
  });

  it('o banco de destino é o do início do ciclo, mesmo se o escopo trocar', async () => {
    setDatabaseScope('user-race-pinned');
    const pinned = await getDB();
    await pinned.clear('songs');

    const delayed = gate();
    const remote: RemoteTable = {
      async list() {
        await delayed.promise;
        return [remoteRow];
      },
      async upsert() {},
    };

    // Guard sempre fresco: prova só o pinning do banco.
    const running = syncTable(songLocalTable(pinned), remote, {
      isStale: () => false,
    });

    setDatabaseScope(null);
    delayed.release();
    await running;

    const pinnedAfter = await openDatabase(databaseNameFor('user-race-pinned'));
    const anonymous = await openDatabase('music-notation');
    expect((await pinnedAfter.getAll('songs')).map((song) => song.id)).toEqual([
      SONG_ID,
    ]);
    expect(await anonymous.getAll('songs')).toEqual([]);
    pinnedAfter.close();
    anonymous.close();
  });
});
