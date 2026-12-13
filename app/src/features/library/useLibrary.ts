import { useCallback, useEffect, useState } from 'react';
import { createId } from '../../domain/model/ids';
import type { Key, Song } from '../../domain/model/types';
import { validateCapo } from '../../domain/music/capo';
import { listSongs, saveSong } from '../../domain/storage/songs';
import { useSongs } from '../../hooks/useSongs';

export interface NewSongInput {
  title: string;
  artist?: string;
  key: Key;
  capo?: number;
  tags?: string[];
}

export interface UseLibraryResult {
  songs: Song[];
  /** Total absoluto da biblioteca, independente de busca/filtro. */
  totalCount: number;
  loading: boolean;
  error: Error | null;
  query: string;
  setQuery: (value: string) => void;
  favoriteOnly: boolean;
  setFavoriteOnly: (value: boolean) => void;
  toggleFavoriteOnly: () => void;
  createSong: (input: NewSongInput) => Promise<Song>;
  toggleFavorite: (song: Song) => Promise<Song>;
  refresh: () => Promise<void>;
}

/** Estado da LibraryPage: busca, favoritos, criação e favoritar/desfavoritar. */
export function useLibrary(): UseLibraryResult {
  const [query, setQuery] = useState('');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [totalCount, setTotalCount] = useState(0);

  const { songs, loading, error, refresh } = useSongs({
    q: query,
    favorite: favoriteOnly ? true : undefined,
  });

  const refreshTotal = useCallback(async () => {
    setTotalCount((await listSongs()).length);
  }, []);

  useEffect(() => {
    void refreshTotal();
  }, [refreshTotal]);

  const createSong = useCallback(
    async (input: NewSongInput) => {
      const capo = input.capo ?? 0;
      if (!validateCapo(capo).ok) {
        throw new Error('Capo deve ser um inteiro de 0 a 12.');
      }

      const now = Date.now();
      const song: Song = {
        id: createId('song'),
        schemaVersion: 1,
        title: input.title.trim() || 'Sem título',
        artist: input.artist?.trim() ?? '',
        key: input.key,
        capo,
        inputMode: 'nashville',
        chordInputMode: 'somReal',
        primaryDisplay: 'nashville',
        sections: [],
        favorite: false,
        tags: input.tags ?? [],
        createdAt: now,
        updatedAt: now,
      };
      const saved = await saveSong(song);
      await Promise.all([refresh(), refreshTotal()]);
      return saved;
    },
    [refresh, refreshTotal],
  );

  const toggleFavorite = useCallback(
    async (song: Song) => {
      const saved = await saveSong({ ...song, favorite: !song.favorite });
      await refresh();
      return saved;
    },
    [refresh],
  );

  const toggleFavoriteOnly = useCallback(
    () => setFavoriteOnly((value) => !value),
    [],
  );

  return {
    songs,
    totalCount,
    loading,
    error,
    query,
    setQuery,
    favoriteOnly,
    setFavoriteOnly,
    toggleFavoriteOnly,
    createSong,
    toggleFavorite,
    refresh,
  };
}
