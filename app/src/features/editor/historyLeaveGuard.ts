type PopInterceptor = (event: PopStateEvent) => boolean;

let interceptor: PopInterceptor | null = null;
let installed = false;

/**
 * Instala o listener de popstate antes do router.
 *
 * O router escuta popstate no momento em que e criado e navega na mesma hora,
 * desmontando a tela atual. So um listener registrado antes dele consegue
 * interceptar voltar/avancar do historico. Deve ser chamado antes de
 * createHashRouter.
 */
export function installHistoryInterceptor() {
  if (installed) return;
  installed = true;
  window.addEventListener('popstate', (event) => {
    if (interceptor?.(event)) event.stopImmediatePropagation();
  });
}

/** Registra (ou remove, com null) quem intercepta o popstate. */
export function setHistoryInterceptor(fn: PopInterceptor | null) {
  interceptor = fn;
}
