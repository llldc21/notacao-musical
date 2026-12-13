import type { ChordToken, Key } from '../../domain/model/types';
import { parseToken } from '../../domain/parser/line';
import { tokenizeLine } from '../../domain/parser/tokenize';

export interface LineDraft {
  songId: string;
  sectionId: string;
  lineId: string;
  text: string;
  /** Último texto aplicado com sucesso ao Song. */
  committedText: string;
}

export function isDraftDirty(draft: LineDraft): boolean {
  return draft.text !== draft.committedText;
}

/** Usa o mesmo parser do editor; não existe parser paralelo de rascunho. */
export function parseDraft(
  text: string,
  key: Key,
): {
  valid: ChordToken[];
  invalid: ChordToken[];
  repeat: number | null;
} {
  const { tokens, repeat } = tokenizeLine(text);
  const parsed = tokens.map((raw) => parseToken(raw, key));
  return {
    valid: parsed.filter((token) => token.valid),
    invalid: parsed.filter((token) => !token.valid),
    repeat,
  };
}

const JOURNAL_PREFIX = 'music-notation:draft:';

export interface DraftJournalEntry {
  text: string;
  updatedAt: number;
}

function journalKey(songId: string, lineId: string): string {
  return `${JOURNAL_PREFIX}${songId}:${lineId}`;
}

function hasStorage(): boolean {
  return typeof localStorage !== 'undefined';
}

/** Diário local por linha; nenhum dado sai do aparelho. */
export function readDraftJournal(
  songId: string,
): Record<string, DraftJournalEntry> {
  if (!hasStorage()) return {};
  const entries: Record<string, DraftJournalEntry> = {};
  const prefix = `${JOURNAL_PREFIX}${songId}:`;

  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (!key || !key.startsWith(prefix)) continue;
    const lineId = key.slice(prefix.length);
    try {
      const parsed = JSON.parse(localStorage.getItem(key) ?? '');
      if (
        parsed &&
        typeof parsed.text === 'string' &&
        typeof parsed.updatedAt === 'number'
      ) {
        entries[lineId] = { text: parsed.text, updatedAt: parsed.updatedAt };
      }
    } catch {
      // Entrada corrompida é ignorada, nunca inventada.
    }
  }

  return entries;
}

export function writeDraftJournal(
  songId: string,
  lineId: string,
  text: string,
): void {
  if (!hasStorage()) return;
  const entry: DraftJournalEntry = { text, updatedAt: Date.now() };
  localStorage.setItem(journalKey(songId, lineId), JSON.stringify(entry));
}

export function removeDraftJournal(songId: string, lineId: string): void {
  if (!hasStorage()) return;
  localStorage.removeItem(journalKey(songId, lineId));
}
