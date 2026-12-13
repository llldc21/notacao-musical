export type PitchClass = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export type Letter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';

/** -1 = bemol, 0 = natural, 1 = sustenido. */
export type Accidental = -1 | 0 | 1;

export interface SpelledPitch {
  letter: Letter;
  accidental: Accidental;
}

export interface Key {
  /** Tom de execução: o que soa. */
  tonic: SpelledPitch;
  /** Enarmonia preferida ao grafar notas. */
  prefer: 'sharp' | 'flat';
}

export interface DegreeRef {
  degree: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  accidental: Accidental;
  /** Conteúdo dos parênteses, verbatim: 'm7', 'º', '7M'. */
  suffix: string | null;
  /** Baixo do slash. Um baixo nunca tem baixo próprio. */
  bass: DegreeRef | null;
}

export type ParseErrorCode =
  | 'TOKEN_EMPTY'
  | 'NASHVILLE_MALFORMED'
  | 'CHORD_MALFORMED'
  | 'BASS_MALFORMED'
  | 'CAPO_OUT_OF_RANGE'
  | 'KEY_INVALID'
  | 'SECTION_NAME_EMPTY';

export interface ParseError {
  code: ParseErrorCode;
  message: string;
  raw: string;
}

export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; error: ParseError };

export type NotationSource = 'nashville' | 'chord';

export interface ChordToken {
  id: string;
  /** Texto exato digitado pelo usuário. Nunca é reescrito. */
  raw: string;
  source: NotationSource;
  /** Forma canônica. null quando o token é inválido. */
  nashville: DegreeRef | null;
  valid: boolean;
  error: ParseErrorCode | null;
}

export interface Line {
  id: string;
  tokens: ChordToken[];
  /**
   * Carimbo da última edição explícita da linha. Opcional para registros
   * antigos; ausente é lido como 0. Não exige migração do object store.
   */
  updatedAt?: number;
}

export interface Section {
  id: string;
  name: string;
  /** Tom próprio da seção (RN05). */
  keyOverride: Key | null;
  /** '| 2x' -> 2. A seção continua existindo uma vez só (RN06). */
  repeat: number | null;
  lines: Line[];
}

export interface Song {
  id: string;
  schemaVersion: 1;
  title: string;
  artist: string;
  /** Tom de execução (o que soa). */
  key: Key;
  /** 0..12, por música (RN22). */
  capo: number;
  inputMode: NotationSource;
  /** Como ler acorde digitado quando há capo (RN21). */
  chordInputMode: 'somReal' | 'forma';
  /** Qual forma aparece grande (RN18). */
  primaryDisplay: NotationSource;
  sections: Section[];
  favorite: boolean;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

export interface SetlistItem {
  id: string;
  songId: string;
  order: number;
  /** Tom só desta execução (RN13). */
  keyOverride: Key | null;
  capoOverride: number | null;
}

export interface Setlist {
  id: string;
  name: string;
  items: SetlistItem[];
  createdAt: number;
  updatedAt: number;
}

export interface Settings {
  prefer: 'sharp' | 'flat';
  primaryDisplay: NotationSource;
  /** Mínimo legível do modo palco, em px. */
  minFontPx: number;
  locked: boolean;
}

/**
 * Versão perdedora guardada quando a sincronização escolhe a versão da nuvem.
 * Fica no IndexedDB local; nada é apagado em silêncio.
 */
export interface ConflictCopy {
  id: string;
  kind: 'song' | 'setlist' | 'settings';
  itemId: string;
  /** updatedAt da versão local que perdeu. */
  localUpdatedAt: number;
  /** updatedAt da versão remota que venceu. */
  remoteUpdatedAt: number;
  savedAt: number;
  data: unknown;
}
