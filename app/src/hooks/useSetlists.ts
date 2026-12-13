import { useCallback, useEffect, useState } from 'react';
import { DATA_CHANGED_EVENT } from '../domain/cloud/events';
import type { Setlist } from '../domain/model/types';
import {
  deleteSetlist,
  listSetlists,
  renameSetlist,
  reorderItems,
  saveSetlist,
} from '../domain/storage/setlists';

export interface UseSetlistsResult {
  setlists: Setlist[];
  loading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
  save: (setlist: Setlist) => Promise<Setlist>;
  reorder: (setlistId: string, orderedIds: string[]) => Promise<Setlist>;
  renameSetlist: (id: string, name: string) => Promise<Setlist>;
  deleteSetlist: (id: string) => Promise<void>;
}

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

export function useSetlists(): UseSetlistsResult {
  const [setlists, setSetlists] = useState<Setlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setSetlists(await listSetlists());
      setError(null);
    } catch (value) {
      setError(toError(value));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // A sincronização grava direto no IndexedDB; a lista se atualiza sozinha.
  useEffect(() => {
    const onDataChanged = () => void refresh();
    window.addEventListener(DATA_CHANGED_EVENT, onDataChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onDataChanged);
  }, [refresh]);

  const save = useCallback(async (setlist: Setlist) => {
    const saved = await saveSetlist(setlist);
    setSetlists(await listSetlists());
    return saved;
  }, []);

  const reorder = useCallback(
    async (setlistId: string, orderedIds: string[]) => {
      const saved = await reorderItems(setlistId, orderedIds);
      setSetlists(await listSetlists());
      return saved;
    },
    [],
  );

  const rename = useCallback(async (id: string, name: string) => {
    const saved = await renameSetlist(id, name);
    setSetlists(await listSetlists());
    return saved;
  }, []);

  const remove = useCallback(async (id: string) => {
    await deleteSetlist(id);
    setSetlists(await listSetlists());
  }, []);

  return {
    setlists,
    loading,
    error,
    refresh,
    save,
    reorder,
    renameSetlist: rename,
    deleteSetlist: remove,
  };
}
