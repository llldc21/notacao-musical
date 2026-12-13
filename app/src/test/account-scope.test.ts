import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Song } from '../domain/model/types';
import { applyAccountScope } from '../domain/storage/accountScope';
import { getDB, setDatabaseScope } from '../domain/storage/db';
import { listSongs, saveSong } from '../domain/storage/songs';

const C = { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' } as const;

function makeSong(id: string, title: string, updatedAt = 1): Song {
  return {
    id,
    schemaVersion: 1,
    title,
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

async function clearAnonymous(): Promise<void> {
  setDatabaseScope(null);
  const db = await getDB();
  await Promise.all([
    db.clear('songs'),
    db.clear('setlists'),
    db.clear('settings'),
    db.clear('meta'),
  ]);
}

describe('isolamento local por conta', () => {
  beforeEach(async () => {
    await clearAnonymous();
  });

  it('cada conta lê só o próprio banco; o anônimo fica separado', async () => {
    await saveSong(makeSong('song_anon', 'Anônima'));

    await applyAccountScope('user-iso-a');
    // O conteúdo anônimo migra para a primeira conta que entra.
    expect((await listSongs()).map((song) => song.id)).toEqual(['song_anon']);
    await saveSong(makeSong('song_a', 'Da conta A'));

    await applyAccountScope(null);
    expect(await listSongs()).toEqual([]);

    await applyAccountScope('user-iso-b');
    expect(await listSongs()).toEqual([]);

    await applyAccountScope('user-iso-a');
    expect((await listSongs()).map((song) => song.id).sort()).toEqual([
      'song_a',
      'song_anon',
    ]);

    await applyAccountScope(null);
  });

  it('ao entrar, move os dados anônimos para a conta e limpa o anônimo', async () => {
    await saveSong(makeSong('song_move', 'Migrar'));

    await applyAccountScope('user-migrate-a');
    expect((await listSongs()).map((song) => song.id)).toEqual(['song_move']);

    await applyAccountScope(null);
    expect(await listSongs()).toEqual([]);

    await applyAccountScope('user-migrate-a');
    expect((await listSongs()).map((song) => song.id)).toEqual(['song_move']);

    await applyAccountScope(null);
  });

  it('migração não sobrescreve uma versão mais nova da conta', async () => {
    await applyAccountScope('user-newer-a');
    const accountDb = await getDB();
    await accountDb.put('songs', {
      ...makeSong('song_same', 'Da conta', 500),
      favoriteFlag: 0,
    });

    await applyAccountScope(null);
    const anonymousDb = await getDB();
    await anonymousDb.put('songs', {
      ...makeSong('song_same', 'Anônima antiga', 100),
      favoriteFlag: 0,
    });

    await applyAccountScope('user-newer-a');
    const [song] = await listSongs();
    expect(song.title).toBe('Da conta');

    await applyAccountScope(null);
  });
});
