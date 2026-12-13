let counter = 0;

/**
 * Id estável o suficiente para dados locais. Usa randomUUID quando existe e
 * cai para um contador com timestamp em ambientes restritos.
 */
export function createId(prefix = 'id'): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `${prefix}_${uuid}`;
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}_${counter.toString(36)}`;
}
