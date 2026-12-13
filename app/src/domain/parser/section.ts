export interface ParsedSectionHeader {
  name: string;
  /** `| 2x` -> 2. A seção não é duplicada nos dados (RN06). */
  repeat: number | null;
}

const SECTION_HEADER_RE = /^\[\s*([^\]]*?)\s*\](?:\s*\|?\s*(\d+)\s*x)?$/i;

/**
 * Lê `[INTRO]`, `[REFRÃO] | 2x`, `[PONTE] 2x`.
 * Retorna null quando não é cabeçalho ou quando o nome está vazio.
 */
export function parseSectionHeader(raw: string): ParsedSectionHeader | null {
  const match = raw.trim().match(SECTION_HEADER_RE);
  if (!match) return null;

  const name = match[1].trim();
  if (!name) return null;

  return {
    name,
    repeat: match[2] ? Number(match[2]) : null,
  };
}
