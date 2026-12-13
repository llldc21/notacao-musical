import { createId } from '../model/ids';
import type { DegreeRef, Section, Song } from '../model/types';
import { getDB, type StoredSong } from './db';
import { mergeSongForSave, type SaveResult } from './song-merge';
import { recordTombstone } from './tombstones';

export interface SongFilter {
  q?: string;
  favorite?: boolean;
}

function toStored(song: Song): StoredSong {
  return { ...song, favoriteFlag: song.favorite ? 1 : 0 };
}

/**
 * Normaliza leitura antiga: tokens sempre array e Line.updatedAt ausente = 0.
 * Não inventa tokens, não repara texto e não altera raw.
 */
export function normalizeSong(record: StoredSong): Song {
  const { favoriteFlag, ...song } = record;
  void favoriteFlag;
  return {
    ...song,
    sections: (song.sections ?? []).map((section) => ({
      ...section,
      lines: (section.lines ?? []).map((line) => ({
        ...line,
        tokens: line.tokens ?? [],
        updatedAt: line.updatedAt ?? 0,
      })),
    })),
  };
}

function fromStored(stored: StoredSong): Song {
  return normalizeSong(stored);
}

function cloneDegreeRef(ref: DegreeRef): DegreeRef {
  return {
    ...ref,
    bass: ref.bass ? cloneDegreeRef(ref.bass) : null,
  };
}

function nextSectionName(base: string, sections: Section[]): string {
  const stem = base.replace(/\s+\d+$/, '');
  const used = new Set(sections.map((section) => section.name));
  let n = 2;
  while (used.has(`${stem} ${n}`)) n += 1;
  return `${stem} ${n}`;
}

export async function listSongs(filter: SongFilter = {}): Promise<Song[]> {
  const db = await getDB();

  const rows =
    filter.favorite === undefined
      ? await db.getAll('songs')
      : await db.getAllFromIndex(
          'songs',
          'by-favorite',
          filter.favorite ? 1 : 0,
        );

  const query = filter.q?.trim().toLowerCase();
  const songs = rows.map(fromStored).filter((song) => {
    if (!query) return true;
    return (
      song.title.toLowerCase().includes(query) ||
      song.artist.toLowerCase().includes(query) ||
      song.tags.some((tag) => tag.toLowerCase().includes(query))
    );
  });

  return songs.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getSong(id: string): Promise<Song | null> {
  const db = await getDB();
  const stored = await db.get('songs', id);
  return stored ? fromStored(stored) : null;
}

/**
 * Compatibilidade: grava com merge e devolve a música resultante.
 * O editor usa saveSongChecked para ver conflitos e só exibir "Salvo"
 * depois da transação concluída.
 */
export async function saveSong(song: Song): Promise<Song> {
  return (await saveSongChecked(song)).song;
}

/**
 * Grava com read-modify-write na mesma transação (Tech Spec 6.3).
 * O merge é por seção e por linha; a resolução só acontece depois de tx.done.
 */
export async function saveSongChecked(song: Song): Promise<SaveResult> {
  const db = await getDB();
  const tx = db.transaction('songs', 'readwrite');
  const store = tx.store;

  const existing = await store.get(song.id);
  const stored = existing ? normalizeSong(existing) : null;
  const incoming = normalizeSong(toStored(song));

  const merged: SaveResult = stored
    ? mergeSongForSave({ incoming, stored })
    : { song: incoming, conflicts: [] };

  // Carimbo monotônico: nunca regride, mesmo com relógio para trás.
  const updatedAt = Math.max(
    Date.now(),
    incoming.updatedAt + 1,
    (stored?.updatedAt ?? 0) + 1,
  );
  const saved: Song = { ...merged.song, updatedAt };

  await store.put(toStored(saved));
  // put não é confirmação: a conclusão da transação é.
  await tx.done;

  return { song: saved, conflicts: merged.conflicts };
}

export async function deleteSong(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('songs', id);
  // Lápide: a nuvem precisa saber da exclusão para não trazer a música de volta.
  await recordTombstone('songs', id);
}

/**
 * Copia uma seção como bloco independente (RN14): ids novos em seção, linhas e
 * tokens, e nome livre. A cópia entra logo depois da original.
 */
export async function duplicateSection(
  songId: string,
  sectionId: string,
): Promise<Song> {
  const song = await getSong(songId);
  if (!song) throw new Error(`Música não encontrada: ${songId}`);

  const index = song.sections.findIndex((section) => section.id === sectionId);
  if (index === -1) throw new Error(`Seção não encontrada: ${sectionId}`);

  const original = song.sections[index];
  const copy: Section = {
    ...original,
    id: createId('section'),
    name: nextSectionName(original.name, song.sections),
    lines: original.lines.map((line) => ({
      ...line,
      id: createId('line'),
      tokens: line.tokens.map((token) => ({
        ...token,
        id: createId('token'),
        nashville: token.nashville ? cloneDegreeRef(token.nashville) : null,
      })),
    })),
  };

  const sections = [...song.sections];
  sections.splice(index + 1, 0, copy);

  return saveSong({ ...song, sections });
}
