import type { SpelledPitch } from '../model/types';

export interface ParsedChordToken {
  root: SpelledPitch;
  suffix: string | null;
  bass: { pitch: SpelledPitch; suffix: string | null } | null;
}

const CHORD_TOKEN_RE = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?)([^/]*))?$/;

function pitch(letter: string, accidental: string | undefined): SpelledPitch {
  return {
    letter: letter as SpelledPitch['letter'],
    accidental: accidental === '#' ? 1 : accidental === 'b' ? -1 : 0,
  };
}

/**
 * Parser de acorde: letra acidente? sufixo? ( "/" letra acidente? sufixo? )?
 * Exemplos: `C`, `C#m`, `G/B`, `F7M`, `Am7`.
 */
export function parseChordToken(raw: string): ParsedChordToken | null {
  const match = raw.trim().match(CHORD_TOKEN_RE);
  if (!match) return null;

  const [, rootLetter, rootAccidental, rootSuffix, bassLetter, bassAccidental, bassSuffix] =
    match;

  return {
    root: pitch(rootLetter, rootAccidental),
    suffix: rootSuffix ? rootSuffix : null,
    bass: bassLetter
      ? {
          pitch: pitch(bassLetter, bassAccidental),
          suffix: bassSuffix ? bassSuffix : null,
        }
      : null,
  };
}
