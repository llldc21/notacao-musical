import type { Key, Result } from '../model/types';
import { transposeKey } from './key';

/** Normaliza qualquer inteiro para 0..11. Nunca devolve índice negativo. */
export function normalizeCapo(capo: number): number {
  return ((Math.trunc(capo) % 12) + 12) % 12;
}

/** Forma (desenho) = tom real - capo. Ex.: C com capo 2 -> Bb. */
export function shapeKey(sounding: Key, capo: number): Key {
  return transposeKey(sounding, -normalizeCapo(capo));
}

/** Tom real = forma + capo. */
export function soundingKey(shape: Key, capo: number): Key {
  return transposeKey(shape, normalizeCapo(capo));
}

/**
 * Capo é inteiro de 0 a 12 (RN09). Fora disso é erro de entrada, não exceção.
 * Capo acima do tom não bloqueia: a aritmética é módulo 12 (Q1 pendente).
 */
export function validateCapo(n: number): Result<number> {
  if (!Number.isInteger(n) || n < 0 || n > 12) {
    return {
      ok: false,
      error: {
        code: 'CAPO_OUT_OF_RANGE',
        message: 'Capo deve ser um inteiro de 0 a 12.',
        raw: String(n),
      },
    };
  }
  return { ok: true, value: n };
}
