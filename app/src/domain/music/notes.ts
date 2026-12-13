import type {
  Accidental,
  Letter,
  PitchClass,
  SpelledPitch,
} from '../model/types';

/** Ordem alfabética das letras; a posição é usada para passos diatônicos. */
export const LETTERS: readonly Letter[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];

/** Pitch class de cada letra natural. */
const NATURAL_PITCH_CLASS: Record<Letter, PitchClass> = {
  A: 9,
  B: 11,
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
};

export function mod12(n: number): PitchClass {
  return (((n % 12) + 12) % 12) as PitchClass;
}

export function letterPitchClass(letter: Letter): PitchClass {
  return NATURAL_PITCH_CLASS[letter];
}

export function pitchClass(pitch: SpelledPitch): PitchClass {
  return mod12(letterPitchClass(pitch.letter) + pitch.accidental);
}

export function accidentalSymbol(accidental: Accidental): string {
  if (accidental === 1) return '#';
  if (accidental === -1) return 'b';
  return '';
}

export function formatSpelledPitch(pitch: SpelledPitch): string {
  return `${pitch.letter}${accidentalSymbol(pitch.accidental)}`;
}

export function samePitch(a: SpelledPitch, b: SpelledPitch): boolean {
  return pitchClass(a) === pitchClass(b);
}

/** Passo de letra (diatônico) de `from` até `to`, de 1 a 7. */
export function letterStep(from: Letter, to: Letter): number {
  return ((LETTERS.indexOf(to) - LETTERS.indexOf(from) + 7) % 7) + 1;
}

/** Distância em semitons de `from` até `to`, no intervalo -6..6. */
export function signedSemitoneDistance(
  from: PitchClass,
  to: PitchClass,
): number {
  const raw = (to - from + 12) % 12;
  return raw > 6 ? raw - 12 : raw;
}
