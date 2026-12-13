export interface Autosave {
  /** Agenda uma gravação; chamadas seguidas reiniciam o debounce. */
  schedule(): void;
  /** Cancela o timer e grava agora se houver algo pendente. */
  flush(): Promise<void>;
}

/**
 * Debounce de 300 ms por padrão (RN10). As gravações são serializadas: uma
 * falha não impede a próxima tentativa, e flush espera a última terminar.
 */
export function createAutosave(
  save: () => Promise<void>,
  delayMs = 300,
): Autosave {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let dirty = false;
  let last: Promise<void> = Promise.resolve();

  const execute = (): Promise<void> => {
    dirty = false;
    last = last.then(
      () => save(),
      () => save(),
    );
    return last;
  };

  const clearTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return {
    schedule(): void {
      dirty = true;
      clearTimer();
      timer = setTimeout(() => {
        timer = null;
        // O erro é exposto no próximo flush, mas não vira unhandled rejection.
        void execute().catch(() => undefined);
      }, delayMs);
    },

    async flush(): Promise<void> {
      clearTimer();
      if (dirty) {
        await execute();
        return;
      }
      await last;
    },
  };
}
