import { useCallback, useEffect, useRef, useState } from 'react';
import { DATA_CHANGED_EVENT } from '../domain/cloud/events';
import type { Song } from '../domain/model/types';
import { listSongs, type SongFilter } from '../domain/storage/songs';

export interface UseSongsResult {
  songs: Song[];
  loading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
}

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

/** Lista músicas do IndexedDB reagindo a busca e filtro de favorito. */
export function useSongs(filter: SongFilter = {}): UseSongsResult {
  const { q, favorite } = filter;
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const requestRef = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++requestRef.current;
    setLoading(true);
    try {
      const rows = await listSongs({ q, favorite });
      if (request !== requestRef.current) return;
      setSongs(rows);
      setError(null);
    } catch (value) {
      if (request === requestRef.current) setError(toError(value));
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [q, favorite]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // A sincronização grava direto no IndexedDB; a lista se atualiza sozinha.
  useEffect(() => {
    const onDataChanged = () => void refresh();
    window.addEventListener(DATA_CHANGED_EVENT, onDataChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onDataChanged);
  }, [refresh]);

  return { songs, loading, error, refresh };
}
