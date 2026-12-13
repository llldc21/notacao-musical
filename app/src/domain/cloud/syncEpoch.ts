/**
 * Época da sincronização: um número que só cresce quando o estado local é
 * invalidado (limpeza do aparelho ou troca de conta). Um ciclo em voo guarda a
 * época em que começou e descarta qualquer resposta de uma época antiga.
 */
let epoch = 0;

export function currentSyncEpoch(): number {
  return epoch;
}

export function invalidateSync(): number {
  epoch += 1;
  return epoch;
}
