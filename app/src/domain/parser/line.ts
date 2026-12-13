import { createId } from '../model/ids';
import type { ChordToken, Key, Line, NotationSource, ParseErrorCode } from '../model/types';
import { chordToDegree } from '../music/chord';
import { parseChordToken } from './chord';
import { parseNashvilleToken } from './nashville';
import { tokenizeLine } from './tokenize';

export type InputMode = NotationSource;

/**
 * Detecção de modo por token (resolve `B` em C):
 * - começa com A-G maiúscula: acorde;
 * - começa com dígito, `#` ou `b` minúsculo: Nashville.
 */
export function detectTokenMode(raw: string): InputMode | null {
  const text = raw.trim();
  if (!text) return null;
  if (/^[A-G]/.test(text)) return 'chord';
  if (/^[#b]?[1-7]/.test(text)) return 'nashville';
  return null;
}

function invalidToken(
  raw: string,
  source: InputMode,
  error: ParseErrorCode,
): ChordToken {
  return {
    id: createId('token'),
    raw,
    source,
    nashville: null,
    valid: false,
    error,
  };
}

/**
 * Converte um token em forma canônica. Nunca lança exceção: entrada inválida
 * volta `valid:false` com o `raw` intacto (RN12).
 */
export function parseToken(
  raw: string,
  key: Key,
  fallbackMode: InputMode = 'nashville',
): ChordToken {
  const text = raw.trim();
  if (!text) return invalidToken(raw, fallbackMode, 'TOKEN_EMPTY');

  const mode = detectTokenMode(text) ?? fallbackMode;

  if (mode === 'chord') {
    if (!parseChordToken(text)) {
      const slash = text.indexOf('/');
      const bassBroken =
        slash > 0 &&
        parseChordToken(text.slice(0, slash)) !== null &&
        parseChordToken(text.slice(slash + 1)) === null;
      return invalidToken(raw, 'chord', bassBroken ? 'BASS_MALFORMED' : 'CHORD_MALFORMED');
    }
    const ref = chordToDegree(text, key);
    if (!ref) return invalidToken(raw, 'chord', 'CHORD_MALFORMED');
    return {
      id: createId('token'),
      raw,
      source: 'chord',
      nashville: ref,
      valid: true,
      error: null,
    };
  }

  const ref = parseNashvilleToken(text);
  if (!ref) {
    const slash = text.indexOf('/');
    const bassBroken =
      slash > 0 &&
      parseNashvilleToken(text.slice(0, slash)) !== null &&
      parseNashvilleToken(text.slice(slash + 1)) === null;
    return invalidToken(raw, 'nashville', bassBroken ? 'BASS_MALFORMED' : 'NASHVILLE_MALFORMED');
  }

  return {
    id: createId('token'),
    raw,
    source: 'nashville',
    nashville: ref,
    valid: true,
    error: null,
  };
}

export interface ParsedLine {
  line: Line;
  /** Repetição escrita na linha (`| 2x`). Tratada como repetição de seção (Q3). */
  repeat: number | null;
}

/** Versão que preserva o marcador de repetição para a seção. */
export function parseLineDetailed(
  raw: string,
  key: Key,
  inputMode: InputMode = 'nashville',
): ParsedLine {
  const { tokens, repeat } = tokenizeLine(raw);
  // Token sem cara de acorde nem de Nashville cai no modo do editor.
  const parsed = tokens.map((token) => parseToken(token, key, inputMode));

  return { line: { id: createId('line'), tokens: parsed }, repeat };
}

export function parseLine(
  raw: string,
  key: Key,
  inputMode: InputMode = 'nashville',
): Line {
  return parseLineDetailed(raw, key, inputMode).line;
}
