import type {
  ChordToken,
  DegreeRef,
  Key,
  NotationSource,
} from '../model/types';
import { degreeToChord } from './chord';

export interface RenderOptions {
  /** Tom de execução; define acordes e enarmonia. */
  key: Key;
  /** Qual forma fica grande. Padrão: a forma em que o token foi digitado. */
  primaryDisplay?: NotationSource;
}

export interface RenderedToken {
  /** Forma grande. */
  primary: string;
  /** Forma pequena ao lado. */
  secondary: string;
  /** Aviso legível para token inválido ou caso de borda; null quando está tudo certo. */
  warning: string | null;
}

/** Grau canônico -> texto Nashville verbatim. Ex.: 5/7, 6(m7), b7. */
export function formatNashville(ref: DegreeRef): string {
  const accidental =
    ref.accidental === 1 ? '#' : ref.accidental === -1 ? 'b' : '';
  const suffix = ref.suffix === null ? '' : `(${ref.suffix})`;
  const bass = ref.bass ? `/${formatNashville(ref.bass)}` : '';
  return `${accidental}${ref.degree}${suffix}${bass}`;
}

/**
 * Renderização dupla (RN16-RN20): mostra Nashville e acorde juntos.
 * O token inválido nunca é descartado: o raw volta como primary e um aviso.
 */
export function renderToken(
  token: ChordToken,
  opts: RenderOptions,
): RenderedToken {
  if (!token.valid || !token.nashville) {
    return {
      primary: token.raw,
      secondary: '',
      warning: `Token inválido: ${token.error ?? 'desconhecido'}.`,
    };
  }

  const nashville = formatNashville(token.nashville);
  const chord = degreeToChord(token.nashville, opts.key, {
    diatonicDefault: token.source === 'nashville',
  });
  const primaryDisplay = opts.primaryDisplay ?? token.source;

  if (primaryDisplay === 'nashville') {
    return { primary: nashville, secondary: chord, warning: null };
  }
  return { primary: chord, secondary: nashville, warning: null };
}
