import type { Key } from '../../domain/model/types';

export interface FixtureSection {
  name: string;
  /** Marcador de repetição da seção, como `| 2x`. */
  repeat: number | null;
  lines: string[];
}

export interface SongFixture {
  id: string;
  title: string;
  artist: string;
  key: Key;
  capo: number;
  sections: FixtureSection[];
}

const C: Key = { tonic: { letter: 'C', accidental: 0 }, prefer: 'flat' };
const G: Key = { tonic: { letter: 'G', accidental: 0 }, prefer: 'sharp' };
const D: Key = { tonic: { letter: 'D', accidental: 0 }, prefer: 'sharp' };

/** Exemplo do usuário: tom C, capo 2, seções e `| 2x`. */
export const BONDADE_DE_DEUS: SongFixture = {
  id: 'fixture-bondade-de-deus',
  title: 'Bondade de Deus',
  artist: 'Exemplo do PRD',
  key: C,
  capo: 2,
  sections: [
    { name: 'INTRO', repeat: null, lines: ['1 - 4 - 5/7'] },
    { name: 'PARTE', repeat: null, lines: ['1 - 5/7 - 6(m7) - 4'] },
    { name: 'REFRÃO', repeat: 2, lines: ['1 - 5 - 6(m7) - 4 - 1'] },
  ],
};

export const SANTO_SANTO_SANTO: SongFixture = {
  id: 'fixture-santo',
  title: 'Santo, Santo, Santo',
  artist: 'Exemplo do PRD',
  key: G,
  capo: 0,
  sections: [
    { name: 'INTRO', repeat: null, lines: ['1 - 4 - 1 - 5'] },
    { name: 'PARTE', repeat: null, lines: ['1 - 4 - 1 - 5 - 1'] },
    { name: 'REFRÃO', repeat: 2, lines: ['4 - 1 - 5 - 1'] },
  ],
};

export const GRANDE_E_O_SENHOR: SongFixture = {
  id: 'fixture-grande',
  title: 'Grande é o Senhor',
  artist: 'Exemplo do PRD',
  key: D,
  capo: 0,
  sections: [
    { name: 'INTRO', repeat: null, lines: ['1 - 5 - 6(m) - 4'] },
    { name: 'PONTE', repeat: null, lines: ['4 - 5 - 6(m7) - 5/7'] },
    { name: 'REFRÃO', repeat: 2, lines: ['1 - 5 - 6(m7) - 4 - 1'] },
  ],
};

export const SONGS: SongFixture[] = [
  BONDADE_DE_DEUS,
  SANTO_SANTO_SANTO,
  GRANDE_E_O_SENHOR,
];
