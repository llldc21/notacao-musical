import type { Line, Section, Song } from '../model/types';

export type SaveConflictReason =
  | 'stale-empty-line'
  | 'divergent-tokens'
  | 'section-recreated';

export interface SaveConflict {
  sectionId: string;
  lineId: string | null;
  reason: SaveConflictReason;
  kept: 'stored' | 'incoming' | 'merged';
  storedTokenCount: number;
  incomingTokenCount: number;
}

export interface SaveResult {
  song: Song;
  conflicts: SaveConflict[];
}

export interface MergeInput {
  incoming: Song;
  stored: Song;
}

function lineUpdatedAt(line: Line): number {
  return line.updatedAt ?? 0;
}

function sameTokens(a: Line, b: Line): boolean {
  if (a.tokens.length !== b.tokens.length) return false;
  return a.tokens.every(
    (token, index) =>
      token.raw === b.tokens[index].raw &&
      token.valid === b.tokens[index].valid,
  );
}

function mergeLine(
  incoming: Line,
  stored: Line,
  sectionId: string,
  conflicts: SaveConflict[],
): Line {
  const a = lineUpdatedAt(incoming);
  const b = lineUpdatedAt(stored);

  if (a > b) return incoming;
  if (b > a) return stored;
  if (sameTokens(incoming, stored)) return incoming;

  if (incoming.tokens.length === 0 && stored.tokens.length > 0) {
    conflicts.push({
      sectionId,
      lineId: stored.id,
      reason: 'stale-empty-line',
      kept: 'stored',
      storedTokenCount: stored.tokens.length,
      incomingTokenCount: incoming.tokens.length,
    });
    return stored;
  }

  if (stored.tokens.length === 0 && incoming.tokens.length > 0) {
    return incoming;
  }

  conflicts.push({
    sectionId,
    lineId: stored.id,
    reason: 'divergent-tokens',
    kept: 'stored',
    storedTokenCount: stored.tokens.length,
    incomingTokenCount: incoming.tokens.length,
  });
  return stored;
}

function mergeLines(
  incoming: Line[],
  stored: Line[],
  sectionId: string,
  conflicts: SaveConflict[],
): Line[] {
  const storedById = new Map(stored.map((line) => [line.id, line]));
  const result: Line[] = [];
  const used = new Set<string>();

  for (const line of incoming) {
    const other = storedById.get(line.id);
    result.push(other ? mergeLine(line, other, sectionId, conflicts) : line);
    used.add(line.id);
  }

  for (const line of stored) {
    if (!used.has(line.id)) result.push(line);
  }

  return result;
}

function mergeSection(
  incoming: Section,
  stored: Section,
  incomingWins: boolean,
  conflicts: SaveConflict[],
): Section {
  const metadata = incomingWins ? incoming : stored;
  return {
    ...metadata,
    lines: mergeLines(
      incoming.lines,
      stored.lines,
      incoming.id,
      conflicts,
    ),
  };
}

/**
 * Merge puro de gravação: preserva o que a outra aba/gravação tem e só troca
 * uma linha quando a versão recebida é mais nova. Nunca apaga tokens não
 * vazios por uma cópia antiga e vazia.
 */
export function mergeSongForSave({ incoming, stored }: MergeInput): SaveResult {
  const conflicts: SaveConflict[] = [];
  const incomingWins = incoming.updatedAt >= stored.updatedAt;
  const metadata = incomingWins ? incoming : stored;

  const storedSections = new Map(
    stored.sections.map((section) => [section.id, section]),
  );
  const sections: Section[] = [];
  const used = new Set<string>();

  for (const section of incoming.sections) {
    const other = storedSections.get(section.id);
    sections.push(
      other
        ? mergeSection(section, other, incomingWins, conflicts)
        : section,
    );
    used.add(section.id);
  }

  for (const section of stored.sections) {
    if (used.has(section.id)) continue;
    sections.push(section);
    conflicts.push({
      sectionId: section.id,
      lineId: null,
      reason: 'section-recreated',
      kept: 'stored',
      storedTokenCount: section.lines.reduce(
        (total, line) => total + line.tokens.length,
        0,
      ),
      incomingTokenCount: 0,
    });
  }

  return {
    song: { ...metadata, sections },
    conflicts,
  };
}
