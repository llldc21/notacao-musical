import { describe, expect, it } from 'vitest';
import type { ChordToken, Line, Section, Song } from '../domain/model/types';
import { mergeSongForSave } from '../domain/storage/song-merge';

function token(raw: string): ChordToken {
  return {
    id: `token_${raw}`,
    raw,
    source: 'nashville',
    nashville: null,
    valid: true,
    error: null,
  };
}

function line(id: string, raws: string[], updatedAt?: number): Line {
  return { id, tokens: raws.map(token), ...(updatedAt === undefined ? {} : { updatedAt }) };
}

function section(id: string, lines: Line[], name = id): Section {
  return { id, name, keyOverride: null, repeat: null, lines };
}

function song(overrides: Partial<Song> = {}): Song {
  return {
    id: 'song_1',
    schemaVersion: 1,
    title: 'Teste',
    artist: '',
    key: { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' },
    capo: 0,
    inputMode: 'nashville',
    chordInputMode: 'somReal',
    primaryDisplay: 'nashville',
    sections: [],
    favorite: false,
    tags: [],
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

describe('mergeSongForSave', () => {
  it('preserva linha não editada da outra gravação e a ordem', () => {
    const stored = song({
      updatedAt: 10,
      sections: [section('s1', [line('l1', ['1']), line('l2', ['4'])])],
    });
    const incoming = song({
      updatedAt: 20,
      sections: [section('s1', [line('l1', ['1', '5'], 20)])],
    });

    const { song: merged, conflicts } = mergeSongForSave({ incoming, stored });

    expect(merged.sections[0].lines.map((item) => item.id)).toEqual([
      'l1',
      'l2',
    ]);
    expect(merged.sections[0].lines[1].tokens[0].raw).toBe('4');
    expect(conflicts).toHaveLength(0);
  });

  it('incoming vazio e antigo não zera stored e registra stale-empty-line', () => {
    const stored = song({
      sections: [section('s1', [line('l1', ['1', '4'], 10)])],
    });
    const incoming = song({
      sections: [section('s1', [line('l1', [], 10)])],
    });

    const { song: merged, conflicts } = mergeSongForSave({ incoming, stored });

    expect(merged.sections[0].lines[0].tokens.map((item) => item.raw)).toEqual([
      '1',
      '4',
    ]);
    expect(conflicts[0].reason).toBe('stale-empty-line');
    expect(conflicts[0].kept).toBe('stored');
  });

  it('vazio explícito com updatedAt maior vence', () => {
    const stored = song({
      sections: [section('s1', [line('l1', ['1', '4'], 10)])],
    });
    const incoming = song({
      sections: [section('s1', [line('l1', [], 11)])],
    });

    const { song: merged } = mergeSongForSave({ incoming, stored });

    expect(merged.sections[0].lines[0].tokens).toHaveLength(0);
  });

  it('versões divergentes no empate mantêm stored e avisam', () => {
    const stored = song({
      sections: [section('s1', [line('l1', ['1'], 10)])],
    });
    const incoming = song({
      sections: [section('s1', [line('l1', ['5'], 10)])],
    });

    const { song: merged, conflicts } = mergeSongForSave({ incoming, stored });

    expect(merged.sections[0].lines[0].tokens[0].raw).toBe('1');
    expect(conflicts[0].reason).toBe('divergent-tokens');
    expect(conflicts[0].incomingTokenCount).toBe(1);
    expect(conflicts[0].storedTokenCount).toBe(1);
  });

  it('empate com tokens iguais fica com incoming', () => {
    const stored = song({
      sections: [section('s1', [line('l1', ['1'], 10)])],
    });
    const incoming = song({
      sections: [section('s1', [line('l1', ['1'], 10)])],
    });

    const { song: merged, conflicts } = mergeSongForSave({ incoming, stored });

    expect(merged.sections[0].lines[0]).toBe(incoming.sections[0].lines[0]);
    expect(conflicts).toHaveLength(0);
  });

  it('preserva seção que só existe no stored e seção nova do incoming', () => {
    const stored = song({
      updatedAt: 10,
      sections: [section('s1', [line('l1', ['1'])]), section('s2', [line('l2', ['4'])])],
    });
    const incoming = song({
      updatedAt: 20,
      sections: [section('s1', [line('l1', ['1', '5'], 20)]), section('s3', [line('l3', ['6'])])],
    });

    const { song: merged, conflicts } = mergeSongForSave({ incoming, stored });

    expect(merged.sections.map((item) => item.id)).toEqual(['s1', 's3', 's2']);
    expect(conflicts.map((item) => item.reason)).toContain('section-recreated');
  });
});
