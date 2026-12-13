export interface Token {
  id: string;
  /** Grau 1..7 (Nashville). */
  degree: number;
  quality?: string;
  /** Baixo invertido, também em grau. */
  bass?: number;
}

export interface Section {
  id: string;
  name: string;
  repeat?: number;
  lines: Token[][];
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  key: string;
  capo: number;
  sections: Section[];
}

const CHROMATIC = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function transposeKey(key: string, semitones: number): string {
  const index = CHROMATIC.indexOf(key);
  if (index < 0) return key;
  return CHROMATIC[(index + semitones + 120) % 12];
}

export function shapeKey(soundingKey: string, capo: number): string {
  return transposeKey(soundingKey, -capo);
}

export function nashvilleOf(token: Token): string {
  const bass = token.bass ? `/${token.bass}` : '';
  return `${token.degree}${token.quality ?? ''}${bass}`;
}

export function chordOf(token: Token, key: string): string {
  const root = transposeKey(key, token.degree - 1);
  const bass = token.bass ? `/${transposeKey(key, token.bass - 1)}` : '';
  return `${root}${token.quality ?? ''}${bass}`;
}

const line = (id: string, tokens: Array<[number, string?, number?]>): Token[] =>
  tokens.map(([degree, quality, bass], index) => ({
    id: `${id}-${index}`,
    degree,
    quality,
    bass,
  }));

export const SONGS: Song[] = [
  {
    id: 's1',
    title: 'Noite de Culto',
    artist: 'Banda local',
    key: 'G',
    capo: 2,
    sections: [
      {
        id: 'intro',
        name: 'Intro',
        lines: [line('i1', [[1], [5], [6, 'm'], [4]])],
      },
      {
        id: 'verso',
        name: 'Verso',
        lines: [
          line('v1', [[1], [5, undefined, 7], [6, 'm'], [4]]),
          line('v2', [[1], [5], [6, 'm'], [4]]),
        ],
      },
      {
        id: 'refrao',
        name: 'Refrão',
        repeat: 2,
        lines: [
          line('r1', [[4], [1, undefined, 3], [2, 'm7'], [5]]),
          line('r2', [[1], [5], [6, 'm'], [4]]),
        ],
      },
      {
        id: 'ponte',
        name: 'Ponte',
        lines: [line('p1', [[4], [5], [3, 'm'], [6, 'm']])],
      },
    ],
  },
  {
    id: 's2',
    title: 'Rio Fundo',
    artist: 'Banda local',
    key: 'D',
    capo: 0,
    sections: [
      {
        id: 'a',
        name: 'Parte A',
        lines: [
          line('a1', [[1], [4], [5], [6, 'm']]),
          line('a2', [[2, 'm'], [5], [1]]),
        ],
      },
    ],
  },
  {
    id: 's3',
    title: 'Sol da Manhã',
    artist: 'Banda local',
    key: 'A',
    capo: 4,
    sections: [
      {
        id: 'b',
        name: 'Tema',
        lines: [line('b1', [[1], [5], [4], [1, undefined, 3]])],
      },
    ],
  },
];

/** Versão longa da música para forçar overflow e testar a fonte mínima. */
export function withLongVersion(song: Song): Song {
  const extra = Array.from({ length: 7 }, (_, index) => {
    const base = song.sections[index % song.sections.length];
    return {
      ...base,
      id: `${base.id}-long-${index}`,
      name: `${base.name} ${index + 2}`,
      lines: base.lines.map((tokens, lineIndex) =>
        tokens.map((token, tokenIndex) => ({
          ...token,
          id: `${base.id}-long-${index}-${lineIndex}-${tokenIndex}`,
        })),
      ),
    };
  });
  return { ...song, sections: [...song.sections, ...extra] };
}
