import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Key, Section, Song } from '../domain/model/types';
import { getDB } from '../domain/storage/db';
import { runMigrations, SCHEMA_VERSION } from '../domain/storage/migrations';
import {
  deleteSong,
  duplicateSection,
  getSong,
  listSongs,
  saveSong,
  saveSongChecked,
} from '../domain/storage/songs';
import { parseToken } from '../domain/parser/line';

const C: Key = { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' };

function makeSong(overrides: Partial<Song> = {}): Song {
  const section: Section = {
    id: 'section_1',
    name: 'PARTE',
    keyOverride: null,
    repeat: 2,
    lines: [
      {
        id: 'line_1',
        tokens: [parseToken('5/7', C), parseToken('1', C)],
      },
    ],
  };

  return {
    id: 'song_1',
    schemaVersion: 1,
    title: 'Bondade de Deus',
    artist: 'Teste',
    key: C,
    capo: 2,
    inputMode: 'nashville',
    chordInputMode: 'somReal',
    primaryDisplay: 'nashville',
    sections: [section],
    favorite: false,
    tags: ['culto'],
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

beforeEach(async () => {
  const db = await getDB();
  await Promise.all([
    db.clear('songs'),
    db.clear('setlists'),
    db.clear('settings'),
    db.clear('meta'),
  ]);
  await runMigrations(db);
});

describe('db e migrações', () => {
  it('cria as stores e índices da Tech Spec', async () => {
    const db = await getDB();
    expect(Array.from(db.objectStoreNames)).toEqual(
      expect.arrayContaining(['songs', 'setlists', 'settings', 'meta']),
    );
    const tx = db.transaction('songs');
    expect(Array.from(tx.store.indexNames)).toEqual(
      expect.arrayContaining(['by-updatedAt', 'by-title', 'by-favorite']),
    );
    await tx.done;
  });

  it('grava meta.schemaVersion de forma idempotente', async () => {
    const db = await getDB();
    const meta = await db.get('meta', 'schemaVersion');
    expect(meta?.value).toBe(SCHEMA_VERSION);
    expect(await runMigrations(db)).toBe(SCHEMA_VERSION);
  });
});

describe('songs', () => {
  it('salva, lê e atualiza updatedAt', async () => {
    const song = makeSong();
    const saved = await saveSong(song);
    expect(saved.updatedAt).toBeGreaterThanOrEqual(song.updatedAt);

    const loaded = await getSong(song.id);
    expect(loaded?.title).toBe('Bondade de Deus');
    expect(loaded?.sections[0].repeat).toBe(2);
    expect(loaded?.favorite).toBe(false);
  });

  it('lista por busca e por favorito', async () => {
    await saveSong(makeSong({ id: 'a', title: 'Bondade de Deus', favorite: true }));
    await saveSong(makeSong({ id: 'b', title: 'Outra Canção', artist: 'Banda X' }));

    expect((await listSongs()).map((s) => s.id).sort()).toEqual(['a', 'b']);
    expect((await listSongs({ q: 'bondade' })).map((s) => s.id)).toEqual(['a']);
    expect((await listSongs({ q: 'banda x' })).map((s) => s.id)).toEqual(['b']);
    expect((await listSongs({ favorite: true })).map((s) => s.id)).toEqual(['a']);
  });

  it('remove música', async () => {
    await saveSong(makeSong());
    await deleteSong('song_1');
    expect(await getSong('song_1')).toBeNull();
  });

  it('saveSongChecked faz round-trip de tokens e carimbo monotônico', async () => {
    const first = await saveSongChecked(makeSong());
    const loaded = await getSong('song_1');
    expect(loaded?.sections[0].lines[0].tokens.map((token) => token.raw)).toEqual([
      '5/7',
      '1',
    ]);
    expect(loaded?.sections[0].lines[0].updatedAt).toBe(0);

    const second = await saveSongChecked(first.song);
    expect(second.song.updatedAt).toBeGreaterThan(first.song.updatedAt);
    expect(second.conflicts).toHaveLength(0);
  });

  it('merge não troca linha com tokens por cópia antiga vazia', async () => {
    const stored = makeSong();
    await saveSongChecked(stored);

    const stale = makeSong({
      sections: [
        {
          ...stored.sections[0],
          lines: [{ id: 'line_1', tokens: [] }],
        },
      ],
    });
    const result = await saveSongChecked(stale);

    expect(result.conflicts.map((item) => item.reason)).toContain(
      'stale-empty-line',
    );
    const reloaded = await getSong('song_1');
    expect(reloaded?.sections[0].lines[0].tokens).toHaveLength(2);
  });

  it('leitura antiga sem Line.updatedAt é normalizada para 0', async () => {
    const db = await getDB();
    const record = makeSong();
    await db.put('songs', {
      ...record,
      favoriteFlag: 0,
      sections: [
        {
          ...record.sections[0],
          lines: [{ id: 'line_1', tokens: record.sections[0].lines[0].tokens }],
        },
      ],
    });

    const loaded = await getSong('song_1');
    expect(loaded?.sections[0].lines[0].updatedAt).toBe(0);
    expect(loaded?.sections[0].lines[0].tokens).toHaveLength(2);
  });

  it('duplica seção como bloco independente', async () => {
    await saveSong(makeSong());
    const song = await duplicateSection('song_1', 'section_1');

    expect(song.sections).toHaveLength(2);
    const copy = song.sections[1];
    expect(copy.name).toBe('PARTE 2');
    expect(copy.id).not.toBe('section_1');
    expect(copy.lines[0].id).not.toBe('line_1');
    expect(copy.lines[0].tokens[0].id).not.toBe(song.sections[0].lines[0].tokens[0].id);

    copy.lines[0].tokens[0].nashville!.bass!.degree = 1;

    const reloaded = await getSong('song_1');
    expect(reloaded?.sections[0].lines[0].tokens[0].nashville?.bass?.degree).toBe(7);
  });
});
