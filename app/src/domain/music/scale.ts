import type { Key, SpelledPitch } from '../model/types';
import {
  LETTERS,
  letterPitchClass,
  mod12,
  pitchClass,
  signedSemitoneDistance,
} from './notes';
import { spell } from './spell';

/** Semitons da escala maior a partir da tônica. */
export const MAJOR_SCALE_STEPS = [0, 2, 4, 5, 7, 9, 11] as const;

/**
 * Nota de um grau da escala maior do tom, com acidente opcional.
 * Ex.: scaleDegree(C, 5, 0) = G; scaleDegree(D, 7, 0) = C#.
 */
export function scaleDegree(
  key: Key,
  degree: number,
  accidental = 0,
): SpelledPitch {
  const index = ((degree - 1) % 7 + 7) % 7;
  const tonicIndex = LETTERS.indexOf(key.tonic.letter);
  const letter = LETTERS[(tonicIndex + index) % 7];
  const targetPc = mod12(
    pitchClass(key.tonic) + MAJOR_SCALE_STEPS[index] + accidental,
  );
  const naturalPc = letterPitchClass(letter);
  const diff = signedSemitoneDistance(naturalPc, targetPc);

  // Acidente duplo não cabe em Accidental (-1|0|1). Em vez de colapsar para o
  // semitom errado, grafa a pitch class com a enarmonia mais simples: #7 em D
  // vira D (não C#).
  if (diff < -1 || diff > 1) {
    return spell(targetPc, key.prefer, key);
  }

  return { letter, accidental: diff as SpelledPitch['accidental'] };
}
