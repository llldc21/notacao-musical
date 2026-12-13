import { useCallback, useEffect, useState } from 'react';
import type { Settings } from '../domain/model/types';
import { getSettings, saveSettings } from '../domain/storage/settings';

export interface UseSettingsResult {
  settings: Settings | null;
  loading: boolean;
  error: Error | null;
  update: (patch: Partial<Settings>) => Promise<Settings>;
}

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

export function useSettings(): UseSettingsResult {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const loaded = await getSettings();
        if (alive) setSettings(loaded);
      } catch (value) {
        if (alive) setError(toError(value));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const update = useCallback(async (patch: Partial<Settings>) => {
    const saved = await saveSettings(patch);
    setSettings(saved);
    return saved;
  }, []);

  return { settings, loading, error, update };
}
