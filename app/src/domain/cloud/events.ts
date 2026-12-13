/** Evento local avisando que a sincronização mudou dados no IndexedDB. */
export const DATA_CHANGED_EVENT = 'cifras:data-changed';

export function notifyDataChanged(): void {
  window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
}
