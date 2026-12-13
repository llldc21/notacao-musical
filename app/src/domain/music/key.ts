import type { Key, SpelledPitch } from '../model/types';
import { formatSpelledPitch, mod12, pitchClass } from './notes';
import { spell } from './spell';

export function makeKey(
  tonic: SpelledPitch,
  prefer: 'sharp' | 'flat' = 'sharp',
): Key {
  return { tonic: { letter: tonic.letter, accidental: tonic.accidental }, prefer };
}

export function keyName(key: Key): string {
  return formatSpelledPitch(key.tonic);
}

/** Transpõe o tom mantendo a preferência de enarmonia. */
export function transposeKey(key: Key, semitones: number): Key {
  const tonic = spell(mod12(pitchClass(key.tonic) + semitones), key.prefer, key);
  return { tonic, prefer: key.prefer };
}
