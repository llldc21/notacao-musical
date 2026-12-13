import { describe, expect, it } from 'vitest';
import type { Key } from '../domain/model/types';
import { renderToken } from '../domain/music/render';
import { parseToken } from '../domain/parser/line';

const C: Key = { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' };
const C_SHARP: Key = { tonic: { letter: 'C', accidental: 0 }, prefer: 'sharp' };
const D: Key = { tonic: { letter: 'D', accidental: 0 }, prefer: 'sharp' };

describe('renderToken', () => {
  it('renderiza Bondade de Deus em C nas duas formas', () => {
    const line = ['1', '5/7', '6(m7)', '4', '1'].map((raw) => parseToken(raw, C));

    expect(line.map((token) => renderToken(token, { key: C, primaryDisplay: 'nashville' }).primary)).toEqual([
      '1',
      '5/7',
      '6(m7)',
      '4',
      '1',
    ]);
    expect(line.map((token) => renderToken(token, { key: C, primaryDisplay: 'nashville' }).secondary)).toEqual([
      'C',
      'G/B',
      'Am7',
      'F',
      'C',
    ]);

    const chordFirst = renderToken(line[1], { key: C, primaryDisplay: 'chord' });
    expect(chordFirst.primary).toBe('G/B');
    expect(chordFirst.secondary).toBe('5/7');
    expect(chordFirst.warning).toBeNull();
  });

  it('mantém C# em C como #1 e não como grau natural', () => {
    const token = parseToken('C#', C_SHARP);
    const nashvilleFirst = renderToken(token, { key: C_SHARP, primaryDisplay: 'nashville' });
    expect(nashvilleFirst.primary).toBe('#1');
    expect(nashvilleFirst.secondary).toBe('C#');

    const chordFirst = renderToken(token, { key: C_SHARP, primaryDisplay: 'chord' });
    expect(chordFirst.primary).toBe('C#');
    expect(chordFirst.secondary).toBe('#1');
  });

  it('transpõe 5/7 em D para A/C# com fundamental e baixo separados', () => {
    const token = parseToken('5/7', D);
    const rendered = renderToken(token, { key: D, primaryDisplay: 'chord' });
    expect(rendered.primary).toBe('A/C#');
    expect(rendered.secondary).toBe('5/7');
  });

  it('renderiza #7 em D como #7 (D), não como acorde errado', () => {
    const token = parseToken('#7', D);
    expect(token.valid).toBe(true);
    const rendered = renderToken(token, {
      key: D,
      primaryDisplay: 'nashville',
    });
    expect(rendered.primary).toBe('#7');
    expect(rendered.secondary).toBe('D');
  });

  it('preserva o raw e avisa quando o token é inválido', () => {
    const token = parseToken('9(x)', C);
    const rendered = renderToken(token, { key: C });
    expect(rendered.primary).toBe('9(x)');
    expect(rendered.secondary).toBe('');
    expect(rendered.warning).toContain('Token inválido');
  });
});

describe('renderToken com qualidade diatônica', () => {
  it('aplica o padrão apenas em token de origem Nashville', () => {
    const degree = parseToken('6', C);
    expect(renderToken(degree, { key: C, primaryDisplay: 'chord' }).primary).toBe('Am');

    const chord = parseToken('A', C);
    expect(renderToken(chord, { key: C, primaryDisplay: 'chord' }).primary).toBe('A');
  });

  it('mostra o grau 6 diatônico em C, G e D', () => {
    const G: Key = { tonic: { letter: 'G', accidental: 0 }, prefer: 'sharp' };
    const token = parseToken('6', C);
    expect(renderToken(token, { key: C, primaryDisplay: 'chord' }).primary).toBe('Am');
    expect(renderToken(token, { key: G, primaryDisplay: 'chord' }).primary).toBe('Em');
    expect(renderToken(token, { key: D, primaryDisplay: 'chord' }).primary).toBe('Bm');
  });
});
