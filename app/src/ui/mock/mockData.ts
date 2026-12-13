/**
 * Dados mock para a UI enquanto os hooks reais (A6) nao existem.
 * Tipos locais e propositalmente simples: nao importam domain/**.
 */

export interface MockChord {
  primary: string;
  secondary: string;
  valid?: boolean;
  warning?: string | null;
}

export interface MockSection {
  id: string;
  name: string;
  repeat?: number | null;
  keyOverride?: string | null;
  lines: MockChord[][];
}

export interface MockSong {
  id: string;
  title: string;
  artist: string;
  key: string;
  capo: number;
  favorite: boolean;
  tags: string[];
  sections: MockSection[];
}

export const mockSongs: MockSong[] = [
  {
    id: 'bondade-de-deus',
    title: 'Bondade de Deus',
    artist: 'Isaías Saad',
    key: 'C',
    capo: 2,
    favorite: true,
    tags: ['Culto', 'Adoração'],
    sections: [
      {
        id: 'intro',
        name: 'INTRO',
        repeat: null,
        lines: [[{ primary: '1', secondary: 'C' }, { primary: '5', secondary: 'G' }]],
      },
      {
        id: 'parte-1',
        name: 'PARTE',
        repeat: null,
        lines: [
          [
            { primary: '1', secondary: 'C' },
            { primary: '2(m)', secondary: 'Dm' },
            { primary: '5/7', secondary: 'G/B' },
            { primary: '6(m7)', secondary: 'Am7' },
          ],
          [
            { primary: '4', secondary: 'F' },
            { primary: '1', secondary: 'C' },
            { primary: '5', secondary: 'G' },
            { primary: '1', secondary: 'C' },
          ],
        ],
      },
      {
        id: 'refrao',
        name: 'REFRÃO',
        repeat: 2,
        lines: [
          [
            { primary: '4', secondary: 'F' },
            { primary: '1', secondary: 'C' },
            { primary: '6(m)', secondary: 'Am' },
            { primary: '5', secondary: 'G' },
          ],
          [
            { primary: '4', secondary: 'F' },
            { primary: '1', secondary: 'C' },
            { primary: '5', secondary: 'G' },
            { primary: '1', secondary: 'C' },
          ],
        ],
      },
      {
        id: 'ponte',
        name: 'PONTE',
        repeat: null,
        keyOverride: 'D',
        lines: [
          [
            { primary: '6(m)', secondary: 'Bm', warning: 'Tom da seção: D' },
            { primary: '4', secondary: 'G' },
            { primary: '1', secondary: 'D' },
            { primary: '5', secondary: 'A' },
          ],
        ],
      },
    ],
  },
  {
    id: 'teu-sangue',
    title: 'Teu Sangue',
    artist: 'Nós Worship',
    key: 'G',
    capo: 0,
    favorite: false,
    tags: ['Culto'],
    sections: [
      {
        id: 'intro',
        name: 'INTRO',
        lines: [[{ primary: '1', secondary: 'G' }, { primary: '4', secondary: 'C' }]],
      },
      {
        id: 'verso',
        name: 'VERSO',
        lines: [
          [
            { primary: '1', secondary: 'G' },
            { primary: '5', secondary: 'D' },
            { primary: '6(m)', secondary: 'Em' },
            { primary: '4', secondary: 'C' },
          ],
        ],
      },
    ],
  },
  {
    id: 'rascunho',
    title: 'Rascunho sem nome',
    artist: '',
    key: 'A',
    capo: 0,
    favorite: false,
    tags: [],
    sections: [
      {
        id: 'vazio',
        name: 'NOVA SEÇÃO',
        lines: [[{ primary: '1', secondary: 'A', valid: false }]],
      },
    ],
  },
];

export function findMockSong(id: string | undefined): MockSong | undefined {
  return mockSongs.find((song) => song.id === id);
}

export const CHROMATIC_KEYS = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

/** Muda o tom em semitons para o mock; enarmonia simples por tabela. */
export function shiftKey(key: string, semitones: number): string {
  const index = CHROMATIC_KEYS.indexOf(key as (typeof CHROMATIC_KEYS)[number]);
  if (index < 0) return key;
  const next = (((index + semitones) % 12) + 12) % 12;
  return CHROMATIC_KEYS[next];
}

/** Forma com capo no mock: tom real menos capo. */
export function shapeKeyOf(key: string, capo: number): string {
  return shiftKey(key, -capo);
}

/** Transpoe um acorde mock ("G/B", "Am7") mantendo sufixo e baixo. */
export function mockTransposeChord(chord: string, semitones: number): string {
  if (!semitones || !chord) return chord;

  const match = chord.match(/^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?)(.*))?$/);
  if (!match) return chord;

  const [, root, suffix = '', bass, bassSuffix = ''] = match;
  const nextRoot = shiftKey(root, semitones);
  const nextBass = bass ? shiftKey(bass, semitones) : null;

  return `${nextRoot}${suffix}${nextBass ? `/${nextBass}${bassSuffix}` : ''}`;
}

/* ------------------------------------------------------------------ *
 * Parser mock (UI). Substitui o parser real (A3) so para demonstracao.
 * Aceita Nashville ou acorde e devolve a forma secundaria.
 * Nunca apaga o texto original: `raw` fica intacto.
 * ------------------------------------------------------------------ */

export interface MockParsedToken {
  raw: string;
  /** Forma principal exibida: sempre o texto digitado. */
  primary: string;
  /** Forma secundaria calculada (acorde ou Nashville). */
  secondary: string | null;
  valid: boolean;
  error: string | null;
}

const SHARP_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

const FLAT_NAMES = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

const NOTE_PC: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11] as const;

function accidentalOffset(accidental: string): number {
  if (accidental === '#') return 1;
  if (accidental === 'b') return -1;
  return 0;
}

function noteAt(key: string, semitone: number): string {
  const base = NOTE_PC[key] ?? 0;
  const pc = (((base + semitone) % 12) + 12) % 12;
  const names = key.includes('b') ? FLAT_NAMES : SHARP_NAMES;
  return names[pc];
}

function degreeForPc(pc: number, key: string): string {
  const keyPc = NOTE_PC[key] ?? 0;
  const diff = (((pc - keyPc) % 12) + 12) % 12;

  const exact = MAJOR_STEPS.findIndex((step) => step === diff);
  if (exact >= 0) return `${exact + 1}`;

  const sharp = MAJOR_STEPS.findIndex((step) => (step + 1) % 12 === diff);
  if (sharp >= 0) return `#${sharp + 1}`;

  const flat = MAJOR_STEPS.findIndex((step) => (step - 1 + 12) % 12 === diff);
  if (flat >= 0) return `b${flat + 1}`;

  return '?';
}

export function mockParseToken(raw: string, key = 'C'): MockParsedToken {
  const text = raw.trim();

  if (!text) {
    return {
      raw,
      primary: raw,
      secondary: null,
      valid: false,
      error: 'Token vazio',
    };
  }

  const nashville = text.match(
    /^([#b]?)([1-7])(?:\(([^)]*)\))?(?:\/([#b]?)([1-7])(?:\(([^)]*)\))?)?$/,
  );

  if (nashville) {
    const [, acc = '', degree, suffix, bassAcc = '', bassDegree, bassSuffix] =
      nashville;
    const root = noteAt(
      key,
      MAJOR_STEPS[Number(degree) - 1] + accidentalOffset(acc),
    );
    const bass = bassDegree
      ? noteAt(
          key,
          MAJOR_STEPS[Number(bassDegree) - 1] + accidentalOffset(bassAcc),
        )
      : null;

    const secondary = `${root}${suffix ?? ''}${
      bass ? `/${bass}${bassSuffix ?? ''}` : ''
    }`;

    return { raw, primary: text, secondary, valid: true, error: null };
  }

  const chord = text.match(
    /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?)([^/]*))?$/,
  );

  if (chord) {
    const [, letter, acc = '', suffix = '', bassLetter, bassAcc = ''] = chord;
    const rootPc = NOTE_PC[`${letter}${acc}`];

    if (rootPc !== undefined) {
      const degree = degreeForPc(rootPc, key);
      const bass =
        bassLetter && NOTE_PC[`${bassLetter}${bassAcc}`] !== undefined
          ? degreeForPc(NOTE_PC[`${bassLetter}${bassAcc}`], key)
          : null;

      const secondary = `${degree}${suffix ? `(${suffix})` : ''}${
        bass ? `/${bass}` : ''
      }`;

      return { raw, primary: text, secondary, valid: true, error: null };
    }
  }

  return {
    raw,
    primary: text,
    secondary: null,
    valid: false,
    error: 'Formato não reconhecido',
  };
}
