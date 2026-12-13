import type { DegreeRef, Key, SpelledPitch } from '../model/types';
import { degreeToPitch, pitchToDegree } from './degree';
import { accidentalSymbol, formatSpelledPitch } from './notes';

export type DiatonicQuality = '' | 'm' | 'dim';

const DIATONIC_QUALITIES: readonly DiatonicQuality[] = [
  '',
  'm',
  'm',
  '',
  '',
  'm',
  'dim',
];

/**
 * Qualidade do campo harmônico maior para um grau 1..7.
 * Depende só do grau: a fundamental é transposta pelo tom.
 * Função total: índice fora da faixa retorna vazio.
 */
export function diatonicQuality(
  degree: DegreeRef['degree'],
): DiatonicQuality {
  return DIATONIC_QUALITIES[degree - 1] ?? '';
}

function qualityOf(ref: DegreeRef, diatonicDefault: boolean): string {
  if (ref.suffix !== null) return ref.suffix;
  if (!diatonicDefault) return '';
  if (ref.accidental !== 0) return '';
  return diatonicQuality(ref.degree);
}

function formatDegree(
  ref: DegreeRef,
  key: Key,
  diatonicDefault: boolean,
): string {
  const root = `${formatSpelledPitch(degreeToPitch(ref, key))}${qualityOf(ref, diatonicDefault)}`;
  if (!ref.bass) return root;
  // O baixo é nota, não acorde: nunca recebe qualidade diatônica.
  const bass = `${formatSpelledPitch(degreeToPitch(ref.bass, key))}${ref.bass.suffix ?? ''}`;
  return `${root}/${bass}`;
}

export interface DegreeToChordOptions {
  /** Aplica a qualidade do campo harmônico quando o sufixo está ausente. */
  diatonicDefault?: boolean;
}

/** Forma canônica -> acorde tradicional. Ex.: 5/7 em D vira A/C#. */
export function degreeToChord(
  ref: DegreeRef,
  key: Key,
  options?: DegreeToChordOptions,
): string {
  return formatDegree(ref, key, options?.diatonicDefault ?? false);
}

function parseSpelledPitch(letter: string, accidental: string): SpelledPitch {
  return {
    letter: letter as SpelledPitch['letter'],
    accidental: accidental === '#' ? 1 : accidental === 'b' ? -1 : 0,
  };
}

const CHORD_RE = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?)([^/]*))?$/;

/**
 * Acorde tradicional -> grau canônico. Ex.: G/B em C vira 5/7.
 * Retorna null só quando o texto não é um acorde reconhecível.
 */
export function chordToDegree(chord: string, key: Key): DegreeRef | null {
  const match = chord.trim().match(CHORD_RE);
  if (!match) return null;

  const [, rootLetter, rootAccidental, rootSuffix, bassLetter, bassAccidental, bassSuffix] =
    match;

  const root = pitchToDegree(
    parseSpelledPitch(rootLetter, rootAccidental),
    key,
  );
  root.suffix = rootSuffix ? rootSuffix : null;

  if (bassLetter) {
    const bass = pitchToDegree(
      parseSpelledPitch(bassLetter, bassAccidental ?? ''),
      key,
    );
    bass.suffix = bassSuffix ? bassSuffix : null;
    root.bass = bass;
  }

  return root;
}

/** Acorde válido? Usado pelo parser antes de converter. */
export function isValidChord(chord: string): boolean {
  return CHORD_RE.test(chord.trim());
}

export { accidentalSymbol };
