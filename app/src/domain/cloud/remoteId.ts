/**
 * O banco remoto usa uuid como chave; os ids locais são "prefixo_uuid" (ou um
 * formato antigo sem uuid). A conversão é determinística: o mesmo id local
 * sempre gera a mesma linha remota, então o push é idempotente.
 */

const UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

export function toRemoteId(localId: string): string {
  const found = localId.match(UUID_RE);
  if (found) return found[0].toLowerCase();
  return hashToUuid(localId);
}

/** Hash estável de 128 bits só para ids legados sem uuid. */
function hashToUuid(value: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  let h3 = 0x9e3779b9;
  let h4 = 0x85ebca6b;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ code, 0x5bd1e995) >>> 0;
    h2 ^= h2 >>> 13;
    h3 = Math.imul(h3 ^ code, 0x27d4eb2f) >>> 0;
    h3 ^= h3 >>> 15;
    h4 = Math.imul(h4 ^ code, 0x165667b1) >>> 0;
    h4 ^= h4 >>> 16;
  }
  const hex = [h1, h2, h3, h4]
    .map((part) => part.toString(16).padStart(8, '0'))
    .join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `a${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
}
