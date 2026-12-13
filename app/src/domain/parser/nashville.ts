import type { DegreeRef } from '../model/types';

const NASHVILLE_RE =
  /^([#b]?)([1-7])(?:\(([^()]*)\))?(?:\/([#b]?)([1-7])(?:\(([^()]*)\))?)?$/;

function toDegree(degree: string): DegreeRef['degree'] {
  return Number(degree) as DegreeRef['degree'];
}

function toAccidental(accidental: string | undefined): DegreeRef['accidental'] {
  if (accidental === '#') return 1;
  if (accidental === 'b') return -1;
  return 0;
}

/**
 * Parser Nashville: acidente? grau ( "(" sufixo ")" )? ( "/" ... )?
 * Exemplos: `1`, `b7`, `#4`, `2(m)`, `7(º)`, `5/7`, `6(m7)`.
 * Retorna null quando o token não segue a gramática.
 */
export function parseNashvilleToken(raw: string): DegreeRef | null {
  const match = raw.trim().match(NASHVILLE_RE);
  if (!match) return null;

  const [, accidental, degree, suffix, bassAccidental, bassDegree, bassSuffix] =
    match;

  const bass: DegreeRef | null = bassDegree
    ? {
        degree: toDegree(bassDegree),
        accidental: toAccidental(bassAccidental),
        suffix: bassSuffix === undefined ? null : bassSuffix,
        bass: null,
      }
    : null;

  return {
    degree: toDegree(degree),
    accidental: toAccidental(accidental),
    suffix: suffix === undefined ? null : suffix,
    bass,
  };
}
