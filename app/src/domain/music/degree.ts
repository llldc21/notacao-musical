import type { DegreeRef, Key, SpelledPitch } from '../model/types';
import {
  letterStep,
  pitchClass,
  signedSemitoneDistance,
} from './notes';
import { scaleDegree } from './scale';

function clampAccidental(n: number): DegreeRef['accidental'] {
  if (n > 0) return 1;
  if (n < 0) return -1;
  return 0;
}

/** Grau canônico -> nota grafada no tom. */
export function degreeToPitch(ref: DegreeRef, key: Key): SpelledPitch {
  return scaleDegree(key, ref.degree, ref.accidental);
}

/**
 * Nota grafada -> grau canônico no tom. Fundamental não diatônica ganha
 * acidente (RN20): C# em C vira #1. Sempre devolve um grau 1..7.
 */
export function pitchToDegree(pitch: SpelledPitch, key: Key): DegreeRef {
  const degree = letterStep(key.tonic.letter, pitch.letter) as DegreeRef['degree'];
  const natural = scaleDegree(key, degree, 0);
  const diff = signedSemitoneDistance(pitchClass(natural), pitchClass(pitch));
  return {
    degree,
    accidental: clampAccidental(diff),
    suffix: null,
    bass: null,
  };
}
