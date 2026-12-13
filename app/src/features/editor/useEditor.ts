import { useCallback, useEffect, useRef, useState } from 'react';
import { createId } from '../../domain/model/ids';
import type {
  ChordToken,
  Key,
  Line,
  Section,
  Song,
} from '../../domain/model/types';
import { soundingKey, validateCapo } from '../../domain/music/capo';
import { chordToDegree } from '../../domain/music/chord';
import { formatSpelledPitch } from '../../domain/music/notes';
import { parseChordToken } from '../../domain/parser/chord';
import { parseToken } from '../../domain/parser/line';
import type {
  SaveConflict,
  SaveResult,
} from '../../domain/storage/song-merge';
import {
  isDraftDirty,
  parseDraft,
  readDraftJournal,
  removeDraftJournal,
  writeDraftJournal,
  type DraftJournalEntry,
  type LineDraft,
} from './lineDraft';
import { useSong, type SaveState } from '../../hooks/useSong';

export interface UseEditorResult {
  song: ReturnType<typeof useSong>['song'];
  loading: boolean;
  saving: boolean;
  /** true quando há edição ainda não gravada no Song. */
  dirty: boolean;
  /** true quando há rascunho de linha pendente (inclusive inválido). */
  hasPendingDrafts: boolean;
  saveState: SaveState;
  conflicts: SaveConflict[];
  error: Error | null;
  flush: () => Promise<void>;
  update: (patch: Partial<Song>) => void;
  setKey: (key: Key) => void;
  /** Ignora valores fora de 0..12. */
  setCapo: (n: number) => void;
  updateSection: (sectionId: string, patch: Partial<Section>) => void;
  setSectionKey: (sectionId: string, key: Key | null) => void;
  addSection: (name?: string) => void;
  removeSection: (sectionId: string) => void;
  addLine: (sectionId: string) => void;
  removeLine: (sectionId: string, lineId: string) => void;
  /** Acrescenta vários tokens na mesma linha, na ordem, com um único update. */
  addTokens: (sectionId: string, lineId: string, raws: string[]) => void;
  addToken: (sectionId: string, lineId: string, raw: string) => void;
  removeToken: (sectionId: string, lineId: string, tokenId: string) => void;
  /** Rascunho central por linha: fonte de edição do TokenInput. */
  drafts: Record<string, LineDraft>;
  setLineText: (lineId: string, text: string) => void;
  /** Aplica os tokens válidos do rascunho ao Song. true quando concluiu. */
  commitLine: (lineId: string) => Promise<boolean>;
  commitAllDrafts: () => Promise<void>;
  /** Commita todos os rascunhos e só resolve após a transação concluir. */
  save: () => Promise<SaveResult>;
  clearConflicts: () => void;
  /** Rascunhos encontrados no diário local ao abrir a música. */
  recovery: Record<string, DraftJournalEntry>;
  acceptRecovery: (lineId: string) => void;
  discardRecovery: (lineId: string) => void;
}

function mapSection(
  sections: Section[],
  sectionId: string,
  map: (section: Section) => Section,
): Section[] {
  return sections.map((section) =>
    section.id === sectionId ? map(section) : section,
  );
}

function mapLine(section: Section, lineId: string, map: (line: Line) => Line): Section {
  return {
    ...section,
    lines: section.lines.map((line) => (line.id === lineId ? map(line) : line)),
  };
}

/**
 * Converte o texto digitado em token usando o tom da seção e o modo de entrada
 * da música. Texto inválido vira token inválido (valid:false), preservando o raw.
 */
function buildToken(raw: string, song: Song, sectionKey: Key): ChordToken {
  // RN21: em "forma", o acorde digitado é o desenho com capo. Converte para
  // o acorde real antes de achar o grau; o raw digitado continua intacto.
  let token: ChordToken = parseToken(raw, sectionKey);
  if (song.chordInputMode === 'forma' && song.capo > 0) {
    const chord = parseChordToken(raw);
    if (chord) {
      const realRoot = soundingKey(
        { tonic: chord.root, prefer: sectionKey.prefer },
        song.capo,
      ).tonic;
      const realBass = chord.bass
        ? soundingKey(
            { tonic: chord.bass.pitch, prefer: sectionKey.prefer },
            song.capo,
          ).tonic
        : null;
      const realChord = `${formatSpelledPitch(realRoot)}${chord.suffix ?? ''}${
        realBass
          ? `/${formatSpelledPitch(realBass)}${chord.bass?.suffix ?? ''}`
          : ''
      }`;
      const ref = chordToDegree(realChord, sectionKey);
      if (ref) {
        token = {
          id: createId('token'),
          raw,
          source: 'chord',
          nashville: ref,
          valid: true,
          error: null,
        };
      }
    }
  }
  return token;
}

function touch(line: Line): number {
  return Math.max(Date.now(), (line.updatedAt ?? 0) + 1);
}

/** Edição estrutural da música, com a gravação em debounce do useSong. */
export function useEditor(songId: string | null): UseEditorResult {
  // Editor grava só quando o usuário toca em Salvar (flush/save).
  const {
    song,
    loading,
    saving,
    dirty,
    saveState: songSaveState,
    conflicts,
    error,
    update,
    flush: flushSong,
    save: saveSong,
    clearConflicts,
  } = useSong(songId, { autoSave: false });

  const [drafts, setDrafts] = useState<Record<string, LineDraft>>({});
  const draftsRef = useRef<Record<string, LineDraft>>({});
  // Estado mais recente da música para commits: nunca parte de closure antiga.
  const songRef = useRef<Song | null>(song);
  useEffect(() => {
    songRef.current = song;
  }, [song]);
  // Fila de commits: uma promessa por vez, sem duplo append do mesmo rascunho.
  const commitQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const [recovery, setRecovery] = useState<
    Record<string, DraftJournalEntry>
  >({});
  const recoveryLoadedRef = useRef<string | null>(null);

  const applyDrafts = useCallback(
    (next: Record<string, LineDraft>) => {
      draftsRef.current = next;
      setDrafts(next);
    },
    [],
  );

  // Ao abrir a música, mostra prévia do diário. Nunca grava sozinho.
  useEffect(() => {
    const currentSong = song;
    if (!currentSong || recoveryLoadedRef.current === currentSong.id) return;
    recoveryLoadedRef.current = currentSong.id;

    const lineIds = new Set(
      currentSong.sections.flatMap((section) =>
        section.lines.map((line) => line.id),
      ),
    );
    const entries = readDraftJournal(currentSong.id);
    const preview: Record<string, DraftJournalEntry> = {};
    for (const [lineId, entry] of Object.entries(entries)) {
      if (lineIds.has(lineId) && entry.text.trim()) preview[lineId] = entry;
    }
    setRecovery(preview);
  }, [song]);

  const setKey = useCallback((key: Key) => update({ key }), [update]);

  const setCapo = useCallback(
    (n: number) => {
      if (validateCapo(n).ok) update({ capo: n });
    },
    [update],
  );

  const updateSection = useCallback(
    (sectionId: string, patch: Partial<Section>) => {
      if (!song) return;
      update({
        sections: mapSection(song.sections, sectionId, (section) => ({
          ...section,
          ...patch,
        })),
      });
    },
    [song, update],
  );

  const setSectionKey = useCallback(
    (sectionId: string, key: Key | null) =>
      updateSection(sectionId, { keyOverride: key }),
    [updateSection],
  );

  const addSection = useCallback(
    (name = 'NOVA SEÇÃO') => {
      if (!song) return;
      const section: Section = {
        id: createId('section'),
        name,
        keyOverride: null,
        repeat: null,
        lines: [{ id: createId('line'), tokens: [], updatedAt: Date.now() }],
      };
      update({ sections: [...song.sections, section] });
    },
    [song, update],
  );

  const removeSection = useCallback(
    (sectionId: string) => {
      if (!song) return;
      update({
        sections: song.sections.filter((section) => section.id !== sectionId),
      });
    },
    [song, update],
  );

  const addLine = useCallback(
    (sectionId: string) => {
      if (!song) return;
      update({
        sections: mapSection(song.sections, sectionId, (section) => ({
          ...section,
          lines: [
            ...section.lines,
            { id: createId('line'), tokens: [], updatedAt: Date.now() },
          ],
        })),
      });
    },
    [song, update],
  );

  const removeLine = useCallback(
    (sectionId: string, lineId: string) => {
      if (!song) return;
      update({
        sections: mapSection(song.sections, sectionId, (section) => ({
          ...section,
          lines: section.lines.filter((line) => line.id !== lineId),
        })),
      });
    },
    [song, update],
  );

  const addTokens = useCallback(
    (sectionId: string, lineId: string, raws: string[]) => {
      if (!song) return;
      const texts = raws.filter((raw) => raw.trim());
      if (texts.length === 0) return;

      const section = song.sections.find((item) => item.id === sectionId);
      const sectionKey = section?.keyOverride ?? song.key;
      const tokens = texts.map((raw) => buildToken(raw, song, sectionKey));

      update({
        sections: mapSection(song.sections, sectionId, (section) =>
          mapLine(section, lineId, (line) => ({
            ...line,
            tokens: [...line.tokens, ...tokens],
            updatedAt: touch(line),
          })),
        ),
      });
    },
    [song, update],
  );

  const addToken = useCallback(
    (sectionId: string, lineId: string, raw: string) =>
      addTokens(sectionId, lineId, [raw]),
    [addTokens],
  );

  const removeToken = useCallback(
    (sectionId: string, lineId: string, tokenId: string) => {
      if (!song) return;
      update({
        sections: mapSection(song.sections, sectionId, (section) =>
          mapLine(section, lineId, (line) => ({
            ...line,
            tokens: line.tokens.filter((token) => token.id !== tokenId),
            updatedAt: touch(line),
          })),
        ),
      });
    },
    [song, update],
  );

  const setLineText = useCallback(
    (lineId: string, text: string) => {
      if (!song) return;
      const section = song.sections.find((item) =>
        item.lines.some((line) => line.id === lineId),
      );
      if (!section) return;

      const current = draftsRef.current[lineId];
      const draft: LineDraft = current
        ? { ...current, text }
        : {
            songId: song.id,
            sectionId: section.id,
            lineId,
            text,
            committedText: '',
          };

      applyDrafts({ ...draftsRef.current, [lineId]: draft });

      if (text.trim()) {
        writeDraftJournal(song.id, lineId, text);
      } else {
        removeDraftJournal(song.id, lineId);
      }
    },
    [song, applyDrafts],
  );

  const commitDrafts = useCallback(
    (lineIds: string[] | null): Promise<boolean> => {
      const run = async (): Promise<boolean> => {
        const currentSong = songRef.current;
        if (!currentSong) return false;

        let nextSong = currentSong;
        const nextDrafts = { ...draftsRef.current };
        let changed = false;
        let ok = true;

        for (const lineId of lineIds ?? Object.keys(nextDrafts)) {
          const draft = nextDrafts[lineId];
          if (!draft || !isDraftDirty(draft)) continue;

          const section = nextSong.sections.find(
            (item) => item.id === draft.sectionId,
          );
          const line = section?.lines.find((item) => item.id === lineId);
          if (!section || !line) {
            ok = false;
            continue;
          }

          const key = section.keyOverride ?? nextSong.key;
          const { valid, invalid } = parseDraft(draft.text, key);

          if (valid.length > 0) {
            const updatedAt = touch(line);
            nextSong = {
              ...nextSong,
              sections: mapSection(
                nextSong.sections,
                draft.sectionId,
                (item) =>
                  mapLine(item, lineId, (target) => ({
                    ...target,
                    tokens: [...target.tokens, ...valid],
                    updatedAt,
                  })),
              ),
            };
            changed = true;
          }

          // Inválidos ficam no rascunho, com raw intacto (RN12).
          const remaining = invalid.map((token) => token.raw).join(' ');
          nextDrafts[lineId] = {
            ...draft,
            text: remaining,
            committedText: remaining,
          };
        }

        applyDrafts(nextDrafts);
        if (changed) {
          songRef.current = nextSong;
          update({ sections: nextSong.sections });
        }
        return ok;
      };

      const result = commitQueueRef.current.then(run, run);
      commitQueueRef.current = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    },
    [update, applyDrafts],
  );

  const commitLine = useCallback(
    (lineId: string) => commitDrafts([lineId]),
    [commitDrafts],
  );

  const commitAllDrafts = useCallback(async () => {
    await commitDrafts(null);
  }, [commitDrafts]);

  const flush = useCallback(async () => {
    await commitAllDrafts();
    await flushSong();
  }, [commitAllDrafts, flushSong]);

  const save = useCallback(async (): Promise<SaveResult> => {
    await commitAllDrafts();
    const result = await saveSong();
    // Só remove o diário depois da transação: texto restante (inválido) fica.
    for (const draft of Object.values(draftsRef.current)) {
      if (!draft.text.trim()) {
        removeDraftJournal(draft.songId, draft.lineId);
      }
    }
    return result;
  }, [commitAllDrafts, saveSong]);

  // Autosave: grava sozinho depois de uma pausa. Texto inválido fica no
  // rascunho e não fica tentando salvar em loop.
  const hasDirtyDrafts = Object.values(drafts).some(isDraftDirty);
  const needsAutosave = dirty || hasDirtyDrafts;
  useEffect(() => {
    if (!needsAutosave || songSaveState === 'error') return;
    const timer = window.setTimeout(() => {
      void save().catch(() => undefined);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [needsAutosave, save, songSaveState]);

  const acceptRecovery = useCallback(
    (lineId: string) => {
      const entry = recovery[lineId];
      if (!entry) return;
      setLineText(lineId, entry.text);
      setRecovery((current) => {
        const next = { ...current };
        delete next[lineId];
        return next;
      });
    },
    [recovery, setLineText],
  );

  const discardRecovery = useCallback(
    (lineId: string) => {
      if (song) removeDraftJournal(song.id, lineId);
      setRecovery((current) => {
        const next = { ...current };
        delete next[lineId];
        return next;
      });
    },
    [song],
  );

  const hasPendingDrafts = Object.values(drafts).some(
    (draft) => isDraftDirty(draft) || draft.text.trim().length > 0,
  );

  // Erro e gravação em curso mandam; rascunho pendente nunca parece "Salvo".
  const saveState: SaveState =
    songSaveState === 'error'
      ? 'error'
      : songSaveState === 'saving'
        ? 'saving'
        : hasPendingDrafts
          ? 'dirty'
          : songSaveState;

  return {
    song,
    loading,
    saving,
    dirty,
    hasPendingDrafts,
    saveState,
    conflicts,
    error,
    flush,
    update,
    setKey,
    setCapo,
    updateSection,
    setSectionKey,
    addSection,
    removeSection,
    addLine,
    removeLine,
    addTokens,
    addToken,
    removeToken,
    drafts,
    setLineText,
    commitLine,
    commitAllDrafts,
    save,
    clearConflicts,
    recovery,
    acceptRecovery,
    discardRecovery,
  };
}
