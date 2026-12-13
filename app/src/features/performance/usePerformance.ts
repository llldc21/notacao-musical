import { useCallback, useEffect, useState } from 'react';
import type { Key, NotationSource, Section, Song } from '../../domain/model/types';
import { shapeKey as computeShapeKey } from '../../domain/music/capo';
import { transposeKey } from '../../domain/music/key';
import { validateCapo } from '../../domain/music/capo';
import { pitchClass, signedSemitoneDistance } from '../../domain/music/notes';
import { listSetlists } from '../../domain/storage/setlists';
import { useSong } from '../../hooks/useSong';
import { findSetlistNav, type SetlistNav } from './setlistNav';

export interface UsePerformanceResult {
  song: Song | null;
  /** Tom de execução (o que soa). */
  soundingKey: Key | null;
  /** Forma do capo (tom real - capo). */
  shapeKey: Key | null;
  capo: number;
  primaryDisplay: NotationSource;
  /** Vizinhos do setlist quando o palco veio de um item dele. */
  setlistNav: SetlistNav | null;
  locked: boolean;
  favorite: boolean;
  loading: boolean;
  error: Error | null;
  transpose: (semitones: number) => void;
  setKey: (key: Key) => void;
  /**
   * Regra do keyOverride no palco: o tom da seção é absoluto (o que soa) e a
   * transposição feita no palco é aplicada por cima dele. O capo continua
   * sendo calculado à parte sobre o tom resultante.
   */
  keyForSection: (section: Section) => Key;
  setCapo: (n: number) => void;
  togglePrimary: () => void;
  toggleLock: () => void;
  /** Persiste na música, não só na execução. */
  toggleFavorite: () => void;
}

/**
 * Estado do modo palco. Transpor e mudar capo aqui vale só para a execução;
 * a música salva não muda (RN11, RN13, Q2 pendente).
 */
export function usePerformance(
  songId: string | null,
  setlistItemId?: string,
): UsePerformanceResult {
  const { song, loading, error, update } = useSong(songId);
  const [soundingKey, setSoundingKey] = useState<Key | null>(null);
  const [capo, setCapoState] = useState(0);
  const [primaryDisplay, setPrimaryDisplay] = useState<NotationSource>('nashville');
  const [setlistNav, setSetlistNav] = useState<SetlistNav | null>(null);
  const [locked, setLocked] = useState(false);

  const songIdValue = song?.id;

  useEffect(() => {
    let alive = true;
    if (!song) {
      setSoundingKey(null);
      setSetlistNav(null);
      return;
    }

    void (async () => {
      let key = song.key;
      let nextCapo = song.capo;

      let nav: SetlistNav | null = null;
      if (setlistItemId) {
        try {
          const setlists = await listSetlists();
          nav = findSetlistNav(setlists, setlistItemId);
          const item = setlists
            .flatMap((setlist) => setlist.items)
            .find((candidate) => candidate.id === setlistItemId);
          if (item) {
            key = item.keyOverride ?? key;
            nextCapo = item.capoOverride ?? nextCapo;
          }
        } catch {
          // Override é opcional; sem ele a música original continua válida.
        }
      }

      if (!alive) return;
      setSoundingKey(key);
      setCapoState(nextCapo);
      setSetlistNav(nav);
      setPrimaryDisplay(song.primaryDisplay);
    })();

    return () => {
      alive = false;
    };
  }, [songIdValue, setlistItemId]);

  const transpose = useCallback((semitones: number) => {
    setSoundingKey((current) =>
      current ? transposeKey(current, semitones) : current,
    );
  }, []);

  const setKey = useCallback((key: Key) => setSoundingKey(key), []);

  const keyForSection = useCallback(
    (section: Section): Key => {
      const base = soundingKey ?? song?.key ?? section.keyOverride;
      if (!section.keyOverride || !song || !base) {
        return base ?? section.keyOverride ?? { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' };
      }
      const offset = signedSemitoneDistance(
        pitchClass(song.key.tonic),
        pitchClass(base.tonic),
      );
      return transposeKey(section.keyOverride, offset);
    },
    [song, soundingKey],
  );

  const setCapo = useCallback((n: number) => {
    if (validateCapo(n).ok) setCapoState(n);
  }, []);

  const togglePrimary = useCallback(
    () =>
      setPrimaryDisplay((current) =>
        current === 'nashville' ? 'chord' : 'nashville',
      ),
    [],
  );

  const toggleLock = useCallback(() => setLocked((value) => !value), []);

  const favorite = song?.favorite ?? false;

  const toggleFavorite = useCallback(() => {
    if (song) update({ favorite: !song.favorite });
  }, [song, update]);

  return {
    song,
    soundingKey,
    shapeKey: soundingKey ? computeShapeKey(soundingKey, capo) : null,
    capo,
    primaryDisplay,
    setlistNav,
    locked,
    favorite,
    loading,
    error,
    transpose,
    setKey,
    keyForSection,
    setCapo,
    togglePrimary,
    toggleLock,
    toggleFavorite,
  };
}
