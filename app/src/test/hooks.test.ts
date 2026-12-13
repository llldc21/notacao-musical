import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Key, Song } from '../domain/model/types';
import { getDB } from '../domain/storage/db';
import { runMigrations } from '../domain/storage/migrations';
import { getSong, saveSong } from '../domain/storage/songs';
import { useSongs } from '../hooks/useSongs';
import { useSong } from '../hooks/useSong';
import { useSettings } from '../hooks/useSettings';
import { useLibrary } from '../features/library/useLibrary';

const slowSave = vi.hoisted(() => ({ delayMs: 0 }));

// Atrasa a gravação para exercitar edição durante um save em voo.
vi.mock('../domain/storage/songs', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../domain/storage/songs')>();
  return {
    ...actual,
    saveSong: async (song: Song) => {
      if (slowSave.delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, slowSave.delayMs));
      }
      return actual.saveSong(song);
    },
  };
});

const C: Key = { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' };

function makeSong(overrides: Partial<Song> = {}): Song {
  return {
    id: 'song_1',
    schemaVersion: 1,
    title: 'Bondade de Deus',
    artist: 'Teste',
    key: C,
    capo: 0,
    inputMode: 'nashville',
    chordInputMode: 'somReal',
    primaryDisplay: 'nashville',
    sections: [],
    favorite: false,
    tags: ['culto'],
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

beforeEach(async () => {
  slowSave.delayMs = 0;
  const db = await getDB();
  await Promise.all([
    db.clear('songs'),
    db.clear('setlists'),
    db.clear('settings'),
    db.clear('meta'),
  ]);
  await runMigrations(db);
});

describe('useSongs', () => {
  it('carrega e filtra por busca e favorito', async () => {
    await saveSong(makeSong({ id: 'a', favorite: true }));
    await saveSong(makeSong({ id: 'b', title: 'Outra', artist: 'Banda X' }));

    const initialProps: { q: string; favorite?: boolean } = { q: '' };
    const { result, rerender } = renderHook(
      (props: typeof initialProps) => useSongs(props),
      { initialProps },
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.songs).toHaveLength(2);

    rerender({ q: 'bondade' });
    await waitFor(() => expect(result.current.songs).toHaveLength(1));
    expect(result.current.songs[0].id).toBe('a');

    rerender({ q: '', favorite: true });
    await waitFor(() => expect(result.current.songs.map((s) => s.id)).toEqual(['a']));
  });
});

describe('useSong', () => {
  it('carrega, atualiza e grava no flush', async () => {
    await saveSong(makeSong());

    const { result } = renderHook(() => useSong('song_1'));
    await waitFor(() => expect(result.current.song?.id).toBe('song_1'));

    act(() => result.current.update({ title: 'Título novo', capo: 3 }));
    expect(result.current.song?.title).toBe('Título novo');

    await act(async () => {
      await result.current.flush();
    });

    const saved = await getSong('song_1');
    expect(saved?.title).toBe('Título novo');
    expect(saved?.capo).toBe(3);
  });

  it('com autoSave false só grava no flush', async () => {
    await saveSong(makeSong());

    const { result } = renderHook(() =>
      useSong('song_1', { autoSave: false }),
    );
    await waitFor(() => expect(result.current.song?.id).toBe('song_1'));

    act(() => result.current.update({ title: 'Manual' }));
    expect(result.current.song?.title).toBe('Manual');
    expect(result.current.dirty).toBe(true);

    // Passa do debounce de 300 ms: nada pode ter sido gravado sozinho.
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect((await getSong('song_1'))?.title).toBe('Bondade de Deus');
    expect(result.current.dirty).toBe(true);

    await act(async () => {
      await result.current.flush();
    });
    expect((await getSong('song_1'))?.title).toBe('Manual');
    expect(result.current.dirty).toBe(false);
  });

  it('edição durante gravação lenta mantém dirty até gravar a mais nova', async () => {
    await saveSong(makeSong());

    const { result } = renderHook(() =>
      useSong('song_1', { autoSave: false }),
    );
    await waitFor(() => expect(result.current.song?.id).toBe('song_1'));
    expect(result.current.dirty).toBe(false);

    act(() => result.current.update({ title: 'Primeira' }));
    expect(result.current.dirty).toBe(true);

    slowSave.delayMs = 150;
    await act(async () => {
      const inFlight = result.current.flush();
      // Edita enquanto a gravação da primeira versão ainda está em voo.
      result.current.update({ title: 'Segunda' });
      await inFlight;
    });

    // A gravação antiga terminou, mas há edição mais nova pendente.
    expect(result.current.dirty).toBe(true);

    slowSave.delayMs = 0;
    await act(async () => {
      await result.current.flush();
    });

    expect(result.current.dirty).toBe(false);
    expect((await getSong('song_1'))?.title).toBe('Segunda');
  });
});

describe('useSettings', () => {
  it('carrega padrões e persiste update', async () => {
    const { result } = renderHook(() => useSettings());
    await waitFor(() => expect(result.current.settings).not.toBeNull());
    expect(result.current.settings?.prefer).toBe('flat');

    await act(async () => {
      await result.current.update({ prefer: 'sharp', minFontPx: 16 });
    });

    expect(result.current.settings?.prefer).toBe('sharp');
    expect(result.current.settings?.minFontPx).toBe(16);
  });
});

describe('useLibrary', () => {
  it('cria música e alterna favorito', async () => {
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.totalCount).toBe(0);

    await act(async () => {
      await result.current.createSong({ title: 'Nova', key: C, capo: 2 });
    });
    await waitFor(() => expect(result.current.songs).toHaveLength(1));
    expect(result.current.totalCount).toBe(1);

    const created = result.current.songs[0];
    expect(created.title).toBe('Nova');
    expect(created.capo).toBe(2);

    await act(async () => {
      await result.current.toggleFavorite(created);
    });
    await waitFor(() => expect(result.current.songs[0].favorite).toBe(true));
  });
});
