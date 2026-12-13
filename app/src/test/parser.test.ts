import { describe, expect, it } from 'vitest';
import type { Key } from '../domain/model/types';
import { parseLine, parseLineDetailed, parseToken } from '../domain/parser/line';
import { parseSectionHeader } from '../domain/parser/section';
import { tokenizeLine } from '../domain/parser/tokenize';

const C: Key = { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' };

describe('tokenize', () => {
  it('separa por hífen, barra e espaços, mantendo tokens compostos', () => {
    const result = tokenizeLine('1 - 4 | 5/7  6(m7) | 2x');
    expect(result.tokens).toEqual(['1', '4', '5/7', '6(m7)']);
    expect(result.repeat).toBe(2);
  });

  it('não quebra sufixo de acorde com hífen', () => {
    expect(tokenizeLine('C7-5 C- 1-4-5').tokens).toEqual([
      'C7-5',
      'C-',
      '1',
      '4',
      '5',
    ]);
  });
});

describe('parseToken', () => {
  it('lê Nashville', () => {
    const token = parseToken('5/7', C);
    expect(token.valid).toBe(true);
    expect(token.source).toBe('nashville');
    expect(token.nashville?.degree).toBe(5);
    expect(token.nashville?.bass?.degree).toBe(7);
  });

  it('resolve B maiúsculo como acorde, não como grau 7', () => {
    const token = parseToken('B', C);
    expect(token.source).toBe('chord');
    expect(token.nashville?.degree).toBe(7);
  });

  it('lê b minúsculo seguido de dígito como Nashville', () => {
    const token = parseToken('b7', C);
    expect(token.source).toBe('nashville');
    expect(token.nashville?.accidental).toBe(-1);
  });

  it('converte acorde fora da escala em grau com acidente', () => {
    const token = parseToken('C#', C);
    expect(token.valid).toBe(true);
    expect(token.nashville?.degree).toBe(1);
    expect(token.nashville?.accidental).toBe(1);
  });

  it('mantém raw e marca token inválido sem lançar exceção', () => {
    const token = parseToken('9(x)', C);
    expect(token.valid).toBe(false);
    expect(token.raw).toBe('9(x)');
    expect(token.error).toBe('NASHVILLE_MALFORMED');
    expect(token.nashville).toBeNull();
  });
});

describe('parseLine e seções', () => {
  it('detecta acorde por token', () => {
    const line = parseLine('C - F - G/B', C, 'chord');
    expect(line.tokens.map((t) => t.source)).toEqual(['chord', 'chord', 'chord']);
    expect(line.tokens.every((t) => t.valid)).toBe(true);
  });

  it('expõe o marcador de repetição da linha', () => {
    const parsed = parseLineDetailed('1 - 4 - 5 | 2x', C);
    expect(parsed.line.tokens).toHaveLength(3);
    expect(parsed.repeat).toBe(2);
  });

  it('lê cabeçalho de seção com repetição', () => {
    expect(parseSectionHeader('[INTRO]')).toEqual({ name: 'INTRO', repeat: null });
    expect(parseSectionHeader('[REFRÃO] | 2x')).toEqual({ name: 'REFRÃO', repeat: 2 });
    expect(parseSectionHeader('C - F')).toBeNull();
    expect(parseSectionHeader('[]')).toBeNull();
  });
});
