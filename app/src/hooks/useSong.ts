import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Song } from '../domain/model/types';
import { createAutosave, type Autosave } from '../domain/storage/autosave';
import { getSong, saveSongChecked } from '../domain/storage/songs';
import type {
  SaveConflict,
  SaveResult,
} from '../domain/storage/song-merge';

export type SaveState = 'clean' | 'dirty' | 'saving' | 'error';

export interface UseSongOptions {
  /** false desliga o agendamento automático; flush() continua gravando. */
  autoSave?: boolean;
}

export interface UseSongResult {
  song: Song | null;
  loading: boolean;
  saving: boolean;
  /** true quando há edição ainda não gravada. */
  dirty: boolean;
  /** Estado honesto: "clean" só depois da transação concluída. */
  saveState: SaveState;
  /** Conflitos encontrados no último merge gravado. */
  conflicts: SaveConflict[];
  error: Error | null;
  update: (patch: Partial<Song>) => void;
  flush: () => Promise<void>;
  /** Commita o pendente e só resolve depois de saveSongChecked concluir. */
  save: () => Promise<SaveResult>;
  reload: () => Promise<void>;
  clearConflicts: () => void;
}

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

/**
 * Carrega uma música por id. `update` altera o estado na hora e, com
 * autoSave (padrão), agenda a gravação com debounce; `flush` grava
 * imediatamente (ex.: botão Salvar ou ao sair da tela).
 */
export function useSong(
  id: string | null,
  options: UseSongOptions = {},
): UseSongResult {
  const autoSave = options.autoSave ?? true;
  const [song, setSong] = useState<Song | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('clean');
  const [conflicts, setConflicts] = useState<SaveConflict[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const songRef = useRef<Song | null>(null);
  const pendingRef = useRef<Song | null>(null);

  const savePending = useCallback(async (): Promise<SaveResult | null> => {
    const pending = pendingRef.current;
    if (!pending) return null;

    setSaving(true);
    setSaveState('saving');
    try {
      const result = await saveSongChecked(pending);
      // Uma gravação antiga que termina depois não pode sobrescrever uma
      // edição mais nova feita enquanto ela estava em voo.
      const isLatest = pendingRef.current === pending;
      if (isLatest) {
        pendingRef.current = null;
        // Só limpa se nenhuma edição mais nova chegou durante a gravação.
        setDirty(false);
        setSaveState('clean');
      } else if (
        pendingRef.current &&
        pendingRef.current.updatedAt <= result.song.updatedAt
      ) {
        // A gravação antiga recebeu updatedAt do relógio na hora de concluir,
        // que pode ser maior que o da edição mais nova. Avança a pendente para
        // ela vencer o merge por linha na próxima gravação.
        const bumped: Song = {
          ...pendingRef.current,
          updatedAt: result.song.updatedAt + 1,
        };
        pendingRef.current = bumped;
        songRef.current = bumped;
        setSong(bumped);
        setDirty(true);
        setSaveState('dirty');
      }
      if (
        isLatest &&
        songRef.current?.id === result.song.id &&
        result.song.updatedAt >= songRef.current.updatedAt
      ) {
        songRef.current = result.song;
        setSong(result.song);
      }
      setConflicts(result.conflicts);
      setError(null);
      return result;
    } catch (value) {
      setError(toError(value));
      setSaveState('error');
      throw value;
    } finally {
      setSaving(false);
    }
  }, []);

  const autosave = useMemo<Autosave>(
    () =>
      createAutosave(async () => {
        await savePending();
      }, 300),
    [savePending],
  );

  const reload = useCallback(async () => {
    await autosave.flush().catch(() => undefined);

    if (!id) {
      songRef.current = null;
      pendingRef.current = null;
      setSong(null);
      setDirty(false);
      setSaveState('clean');
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const loaded = await getSong(id);
      songRef.current = loaded;
      setSong(loaded);
      setDirty(false);
      setSaveState('clean');
      setError(null);
    } catch (value) {
      setError(toError(value));
      setSaveState('error');
    } finally {
      setLoading(false);
    }
  }, [id, autosave]);

  useEffect(() => {
    void reload();
    return () => {
      void autosave.flush().catch(() => undefined);
    };
  }, [reload, autosave]);

  const update = useCallback(
    (patch: Partial<Song>) => {
      const current = songRef.current;
      if (!current) return;

      const next: Song = { ...current, ...patch, updatedAt: Date.now() };
      songRef.current = next;
      pendingRef.current = next;
      setSong(next);
      setDirty(true);
      setSaveState('dirty');
      if (autoSave) autosave.schedule();
    },
    [autosave, autoSave],
  );

  const flush = useCallback(async () => {
    if (!autoSave && pendingRef.current) {
      await savePending();
      return;
    }
    await autosave.flush();
  }, [autoSave, autosave, savePending]);

  const save = useCallback(async (): Promise<SaveResult> => {
    const result = await savePending();
    if (result) return result;
    await autosave.flush();
    const current = songRef.current;
    if (!current) throw new Error('Nenhuma música carregada para salvar.');
    return { song: current, conflicts: [] };
  }, [autosave, savePending]);

  const clearConflicts = useCallback(() => setConflicts([]), []);

  return {
    song,
    loading,
    saving,
    dirty,
    saveState,
    conflicts,
    error,
    update,
    flush,
    save,
    reload,
    clearConflicts,
  };
}
