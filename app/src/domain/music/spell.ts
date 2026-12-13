import type { Key, PitchClass, SpelledPitch } from '../model/types';
import { pitchClass } from './notes';

/**
 * Preferência de grafia pela armadura do tom. Tons de bemóis (e C, por
 * convenção: C com capo 2 deve virar Bb, não A#) grafam com bemóis.
 */
function signaturePrefer(tonic: Key['tonic']): 'sharp' | 'flat' {
  const pc = pitchClass(tonic);
  return [0, 1, 3, 5, 6, 8, 10].includes(pc) ? 'flat' : 'sharp';
}

const SHARP_SPELLINGS: readonly SpelledPitch[] = [
  { letter: 'C', accidental: 0 },
  { letter: 'C', accidental: 1 },
  { letter: 'D', accidental: 0 },
  { letter: 'D', accidental: 1 },
  { letter: 'E', accidental: 0 },
  { letter: 'F', accidental: 0 },
  { letter: 'F', accidental: 1 },
  { letter: 'G', accidental: 0 },
  { letter: 'G', accidental: 1 },
  { letter: 'A', accidental: 0 },
  { letter: 'A', accidental: 1 },
  { letter: 'B', accidental: 0 },
];

const FLAT_SPELLINGS: readonly SpelledPitch[] = [
  { letter: 'C', accidental: 0 },
  { letter: 'D', accidental: -1 },
  { letter: 'D', accidental: 0 },
  { letter: 'E', accidental: -1 },
  { letter: 'E', accidental: 0 },
  { letter: 'F', accidental: 0 },
  { letter: 'G', accidental: -1 },
  { letter: 'G', accidental: 0 },
  { letter: 'A', accidental: -1 },
  { letter: 'A', accidental: 0 },
  { letter: 'B', accidental: -1 },
  { letter: 'B', accidental: 0 },
];

/**
 * Escolhe a grafia de uma pitch class. O contexto (tom) manda na preferência
 * de enarmonia; sem contexto vale o argumento `prefer`.
 */
export function spell(
  pc: PitchClass,
  prefer: 'sharp' | 'flat',
  context?: Key,
): SpelledPitch {
  const effective = context
    ? signaturePrefer(context.tonic) === 'flat'
      ? 'flat'
      : context.prefer
    : prefer;
  const table = effective === 'flat' ? FLAT_SPELLINGS : SHARP_SPELLINGS;
  const pitch = table[pc];
  return { letter: pitch.letter, accidental: pitch.accidental };
}

/** Transpõe uma nota grafada e reescreve a enarmonia com `prefer`. */
export function transposeSpelledPitch(
  pitch: SpelledPitch,
  semitones: number,
  prefer: 'sharp' | 'flat',
): SpelledPitch {
  return spell((((pitchClass(pitch) + semitones) % 12) + 12) % 12 as PitchClass, prefer);
}
