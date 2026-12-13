import { useCallback, useEffect, useRef, useState } from 'react';
import { createId } from '../../domain/model/ids';
import type { Key, Setlist, SetlistItem } from '../../domain/model/types';
import { validateCapo } from '../../domain/music/capo';
import { getDB } from '../../domain/storage/db';
import { saveSetlist } from '../../domain/storage/setlists';

export interface UseSetlistResult {
  setlist: Setlist | null;
  loading: boolean;
  saving: boolean;
  error: Error | null;
  reload: () => Promise<void>;
  addSong: (songId: string) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
  setItemKey: (itemId: string, key: Key | null) => Promise<void>;
  setItemCapo: (itemId: string, capo: number | null) => Promise<void>;
  moveItem: (itemId: string, direction: -1 | 1) => Promise<void>;
}

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

function normalizeOrder(items: SetlistItem[]): SetlistItem[] {
  return items.map((item, order) => ({ ...item, order }));
}

/** Setlist aberto: adiciona/remove músicas e guarda overrides só da execução. */
export function useSetlist(setlistId: string | null): UseSetlistResult {
  const [setlist, setSetlist] = useState<Setlist | null>(null);
  const [loading, setLoading] = useState(Boolean(setlistId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const setlistRef = useRef<Setlist | null>(null);

  const reload = useCallback(async () => {
    if (!setlistId) {
      setlistRef.current = null;
      setSetlist(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const db = await getDB();
      const loaded = (await db.get('setlists', setlistId)) ?? null;
      setlistRef.current = loaded;
      setSetlist(loaded);
      setError(null);
    } catch (value) {
      setError(toError(value));
    } finally {
      setLoading(false);
    }
  }, [setlistId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const persist = useCallback(async (next: Setlist) => {
    setSaving(true);
    setSetlist(next);
    setlistRef.current = next;
    try {
      const saved = await saveSetlist(next);
      setSetlist(saved);
      setlistRef.current = saved;
      setError(null);
    } catch (value) {
      setError(toError(value));
      throw value;
    } finally {
      setSaving(false);
    }
  }, []);

  const addSong = useCallback(
    async (songId: string) => {
      const current = setlistRef.current;
      if (!current) return;
      const item: SetlistItem = {
        id: createId('item'),
        songId,
        order: current.items.length,
        keyOverride: null,
        capoOverride: null,
      };
      await persist({ ...current, items: [...current.items, item] });
    },
    [persist],
  );

  const removeItem = useCallback(
    async (itemId: string) => {
      const current = setlistRef.current;
      if (!current) return;
      const items = normalizeOrder(
        current.items.filter((item) => item.id !== itemId),
      );
      await persist({ ...current, items });
    },
    [persist],
  );

  const updateItem = useCallback(
    async (itemId: string, patch: Partial<SetlistItem>) => {
      const current = setlistRef.current;
      if (!current) return;
      const items = current.items.map((item) =>
        item.id === itemId ? { ...item, ...patch } : item,
      );
      await persist({ ...current, items });
    },
    [persist],
  );

  const setItemKey = useCallback(
    (itemId: string, key: Key | null) => updateItem(itemId, { keyOverride: key }),
    [updateItem],
  );

  const setItemCapo = useCallback(
    (itemId: string, capo: number | null) => {
      if (capo !== null && !validateCapo(capo).ok) return Promise.resolve();
      return updateItem(itemId, { capoOverride: capo });
    },
    [updateItem],
  );

  const moveItem = useCallback(
    async (itemId: string, direction: -1 | 1) => {
      const current = setlistRef.current;
      if (!current) return;
      const index = current.items.findIndex((item) => item.id === itemId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.items.length) return;

      const items = [...current.items];
      [items[index], items[target]] = [items[target], items[index]];
      await persist({ ...current, items: normalizeOrder(items) });
    },
    [persist],
  );

  return {
    setlist,
    loading,
    saving,
    error,
    reload,
    addSong,
    removeItem,
    setItemKey,
    setItemCapo,
    moveItem,
  };
}
