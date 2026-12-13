import type { NotationSource } from '../model/types';

export interface TokenizedLine {
  /** Tokens na ordem, sem separadores. */
  tokens: string[];
  /** Marcador `| 2x` do fim da linha, se houver. */
  repeat: number | null;
}

export interface ModeGuess {
  mode: NotationSource | null;
}

/** `| 2x`, `2x` ou `x2` no fim da linha viram repetição, não token. */
const REPEAT_RE = /(?:\|\s*)?(\d+)\s*x\s*$/i;

/**
 * Hífen é separador só entre tokens Nashville (`1-4-5`). Em acorde ele faz
 * parte do sufixo (`C7-5`, `C-`), e dentro de parênteses nunca separa.
 */
function splitTokenPart(part: string): string[] {
  if (!part.includes('-')) return [part];
  if (/^[A-G]/.test(part)) return [part];

  const result: string[] = [];
  let buffer = '';
  let depth = 0;
  for (const char of part) {
    if (char === '(') depth += 1;
    else if (char === ')') depth = Math.max(0, depth - 1);

    if (char === '-' && depth === 0) {
      if (buffer) result.push(buffer);
      buffer = '';
      continue;
    }
    buffer += char;
  }
  if (buffer) result.push(buffer);
  return result;
}

/**
 * Separa uma linha em tokens. Aceita ` - `, `-`, `|` e espaços múltiplos.
 * Mantém `5/7`, `6(m7)` e sufixos de acorde com hífen inteiros.
 */
export function tokenizeLine(raw: string): TokenizedLine {
  let text = raw;
  let repeat: number | null = null;

  const repeatMatch = text.match(REPEAT_RE);
  if (repeatMatch && repeatMatch.index !== undefined) {
    repeat = Number(repeatMatch[1]);
    text = text.slice(0, repeatMatch.index);
  }

  const tokens = text
    .replace(/\|/g, ' ')
    .split(/\s+/)
    .flatMap(splitTokenPart)
    .map((token) => token.trim())
    .filter((token) => token.length > 0);

  return { tokens, repeat };
}
