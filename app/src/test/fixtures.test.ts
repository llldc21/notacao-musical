import { describe, expect, it } from 'vitest';
import { chordToDegree, degreeToChord } from '../domain/music/chord';
import { shapeKey } from '../domain/music/capo';
import { transposeKey } from '../domain/music/key';
import { formatSpelledPitch } from '../domain/music/notes';
import { renderToken } from '../domain/music/render';
import { parseLine, parseLineDetailed } from '../domain/parser/line';
import { BONDADE_DE_DEUS, SONGS } from './fixtures/songs';

describe('fixtures do PRD', () => {
  it('parseia todas as músicas sem token inválido', () => {
    for (const song of SONGS) {
      for (const section of song.sections) {
        for (const raw of section.lines) {
          const line = parseLine(raw, song.key);
          expect(line.tokens.length).toBeGreaterThan(0);
          for (const token of line.tokens) {
            expect(token.valid, `${song.title}: ${token.raw}`).toBe(true);
          }
        }
      }
    }
  });

  it('renderiza Bondade de Deus em C nas duas formas', () => {
    const line = parseLine('1 - 5/7 - 6(m7)', BONDADE_DE_DEUS.key);
    const rendered = line.tokens.map((token) =>
      renderToken(token, {
        key: BONDADE_DE_DEUS.key,
        primaryDisplay: 'nashville',
      }),
    );

    expect(rendered.map((item) => item.primary)).toEqual(['1', '5/7', '6(m7)']);
    expect(rendered.map((item) => item.secondary)).toEqual(['C', 'G/B', 'Am7']);
    expect(rendered.every((item) => item.warning === null)).toBe(true);
  });

  it('transpõe o tom de execução sem mudar o Nashville', () => {
    const line = parseLine('1 - 5/7', BONDADE_DE_DEUS.key);
    const dKey = transposeKey(BONDADE_DE_DEUS.key, 2);
    expect(formatSpelledPitch(dKey.tonic)).toBe('D');

    const rendered = renderToken(line.tokens[1], {
      key: dKey,
      primaryDisplay: 'nashville',
    });
    expect(rendered.primary).toBe('5/7');
    expect(rendered.secondary).toBe('A/C#');
  });

  it('calcula a forma com capo: C com capo 2 vira Bb', () => {
    expect(formatSpelledPitch(shapeKey(BONDADE_DE_DEUS.key, 2).tonic)).toBe('Bb');
  });

  it('faz ida e volta grau -> acorde -> grau em todas as fixtures', () => {
    for (const song of SONGS) {
      for (const section of song.sections) {
        for (const raw of section.lines) {
          for (const token of parseLine(raw, song.key).tokens) {
            if (!token.nashville) continue;
            const chord = degreeToChord(token.nashville, song.key);
            const back = chordToDegree(chord, song.key);
            expect(back?.degree, `${song.title}: ${token.raw} -> ${chord}`).toBe(
              token.nashville.degree,
            );
            expect(back?.accidental).toBe(token.nashville.accidental);
            expect(back?.bass?.degree ?? null).toBe(
              token.nashville.bass?.degree ?? null,
            );
          }
        }
      }
    }
  });

  it('mantém | 2x como repetição sem virar token', () => {
    const parsed = parseLineDetailed('1 - 4 - 5 | 2x', BONDADE_DE_DEUS.key);
    expect(parsed.line.tokens).toHaveLength(3);
    expect(parsed.repeat).toBe(2);
  });
});
