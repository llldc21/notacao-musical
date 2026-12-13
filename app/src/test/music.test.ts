import { describe, expect, it } from 'vitest';
import type { Key } from '../domain/model/types';
import { validateCapo, shapeKey, soundingKey } from '../domain/music/capo';
import {
  chordToDegree,
  degreeToChord,
  diatonicQuality,
} from '../domain/music/chord';
import { pitchToDegree } from '../domain/music/degree';
import { transposeKey } from '../domain/music/key';
import { formatSpelledPitch, pitchClass } from '../domain/music/notes';
import { scaleDegree } from '../domain/music/scale';
import { spell } from '../domain/music/spell';

const C: Key = { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' };
const D: Key = { tonic: { letter: 'D', accidental: 0 }, prefer: 'sharp' };
const BB: Key = { tonic: { letter: 'B', accidental: -1 }, prefer: 'flat' };

describe('notes e spell', () => {
  it('calcula pitch class com acidente', () => {
    expect(pitchClass({ letter: 'B', accidental: -1 })).toBe(10);
    expect(pitchClass({ letter: 'C', accidental: 1 })).toBe(1);
  });

  it('grafa enarmonia conforme a preferência', () => {
    expect(formatSpelledPitch(spell(10, 'flat'))).toBe('Bb');
    expect(formatSpelledPitch(spell(10, 'sharp'))).toBe('A#');
  });
});

describe('key e escala', () => {
  it('transpõe o tom mantendo a preferência', () => {
    const result = transposeKey(C, 2);
    expect(formatSpelledPitch(result.tonic)).toBe('D');
    expect(result.prefer).toBe('flat');
  });

  it('gera graus da escala maior', () => {
    expect(formatSpelledPitch(scaleDegree(C, 5))).toBe('G');
    expect(formatSpelledPitch(scaleDegree(D, 7))).toBe('C#');
    expect(formatSpelledPitch(scaleDegree(BB, 4))).toBe('Eb');
  });

  it('não colapsa acidente duplo para o semitom errado', () => {
    // #7 em D é D (C##), não C#.
    expect(formatSpelledPitch(scaleDegree(D, 7, 1))).toBe('D');
  });
});

describe('grau e acorde', () => {
  it('converte grau para acorde, inclusive baixo', () => {
    expect(degreeToChord({ degree: 5, accidental: 0, suffix: null, bass: { degree: 7, accidental: 0, suffix: null, bass: null } }, D)).toBe('A/C#');
  });

  it('converte acorde para grau, inclusive baixo', () => {
    const ref = chordToDegree('G/B', C);
    expect(ref?.degree).toBe(5);
    expect(ref?.bass?.degree).toBe(7);
  });

  it('marca acorde fora da escala com acidente', () => {
    const ref = pitchToDegree({ letter: 'C', accidental: 1 }, C);
    expect(ref.degree).toBe(1);
    expect(ref.accidental).toBe(1);
  });
});

describe('capo', () => {
  it('calcula forma e tom real em módulo 12', () => {
    expect(formatSpelledPitch(shapeKey(C, 2).tonic)).toBe('Bb');
    expect(formatSpelledPitch(soundingKey(C, 2).tonic)).toBe('D');
    expect(formatSpelledPitch(shapeKey(C, 14).tonic)).toBe('Bb');
  });

  it('prefere bemol na forma do capo mesmo com preferência sustenido', () => {
    const cSharpPrefer: Key = {
      tonic: { letter: 'C', accidental: 0 },
      prefer: 'sharp',
    };
    expect(formatSpelledPitch(shapeKey(cSharpPrefer, 2).tonic)).toBe('Bb');
  });

  it('valida 0..12 sem bloquear capo acima do tom', () => {
    expect(validateCapo(2).ok).toBe(true);
    expect(validateCapo(12).ok).toBe(true);
    expect(validateCapo(13).ok).toBe(false);
    expect(validateCapo(-1).ok).toBe(false);
    expect(validateCapo(1.5).ok).toBe(false);
  });
});

describe('qualidade diatônica', () => {
  const G: Key = { tonic: { letter: 'G', accidental: 0 }, prefer: 'sharp' };
  const ref = (degree: 1 | 2 | 3 | 4 | 5 | 6 | 7, suffix: string | null = null, accidental: -1 | 0 | 1 = 0) => ({
    degree,
    accidental,
    suffix,
    bass: null,
  });
  const chord = (degree: 1 | 2 | 3 | 4 | 5 | 6 | 7, key: Key, suffix: string | null = null) =>
    degreeToChord(ref(degree, suffix), key, { diatonicDefault: true });

  it('mapeia graus 1..7 para vazio, m, m, vazio, vazio, m, dim', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((d) => diatonicQuality(d as 1 | 2 | 3 | 4 | 5 | 6 | 7))).toEqual([
      '', 'm', 'm', '', '', 'm', 'dim',
    ]);
  });

  it('não lança e retorna vazio fora da faixa', () => {
    expect(diatonicQuality(0 as 1)).toBe('');
    expect(diatonicQuality(8 as 1)).toBe('');
  });

  it('mantém o comportamento atual sem diatonicDefault', () => {
    expect(degreeToChord(ref(6), C)).toBe('A');
    expect(degreeToChord(ref(6), C, { diatonicDefault: false })).toBe('A');
  });

  it('gera o campo harmônico em C, G e D', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((d) => chord(d as 1, C))).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);
    expect([1, 2, 3, 4, 5, 6, 7].map((d) => chord(d as 1, G))).toEqual(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim']);
    expect([1, 2, 3, 4, 5, 6, 7].map((d) => chord(d as 1, D))).toEqual(['D', 'Em', 'F#m', 'G', 'A', 'Bm', 'C#dim']);
  });

  it('sufixo explícito vence o padrão', () => {
    expect(chord(6, C, 'm')).toBe('Am');
    expect(chord(6, C, 'm7')).toBe('Am7');
    expect(chord(2, C, '7')).toBe('D7');
    expect(chord(7, C, 'º')).toBe('Bº');
  });

  it('acidente não recebe padrão diatônico', () => {
    expect(degreeToChord({ ...ref(6, null, -1) }, C, { diatonicDefault: true })).toBe('Ab');
  });

  it('baixo do slash não recebe qualidade padrão', () => {
    expect(
      degreeToChord(
        { degree: 6, accidental: 0, suffix: null, bass: { degree: 5, accidental: 0, suffix: null, bass: null } },
        C,
        { diatonicDefault: true },
      ),
    ).toBe('Am/G');
  });
});
