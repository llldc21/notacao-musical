# Veredito final P1

Data: 2026-12-13
Escopo: revalidar as 2 falhas do P1 após a correção do Forge.
Nada do produto foi alterado nesta revalidação.

## Resultado

| Verificação | Resultado |
|---|---|
| Typecheck | passou |
| Unitários | 15 arquivos, **94/94** |
| Harness completo (`npm run test:e2e`) | **150/150** nos 5 viewports (palco + P1) |
| Palco aceito (`mobile` + `regressao`) | **100/100**, sem regressão |

## Achado 1: voltar/avançar do histórico (Alto) - CORRIGIDO

Sonda manual independente, fora da suíte, em 360x640:

- Com `Alterações não salvas`, `history.back()` abre o diálogo e a URL volta para `/#/editor/p1-song`.
- `Ficar` mantém a URL e o texto digitado (`xyz`).
- Segundo voltar abre o diálogo de novo.
- `Sair sem salvar` leva para `/#/`.
- `history.forward()` reabre o editor e o rascunho é recuperável pelo diário.

O guarda de `popstate` é instalado em `routes.tsx` antes de `createHashRouter` e restaura a URL com `pushState`. O `useBlocker` continua cobrindo links internos. Nenhum rascunho perdido nos três caminhos (link, voltar, avançar).

## Achado 2: alvos < 44px (Médio) - CORRIGIDO

- `Button.sm` agora tem `min-width: 44px`, cobrindo `Remover linha`, `Subir`, `Descer` e `Remover`.
- O link da marca tem 44x44.
- Sonda manual no setlist: nenhum botão visível abaixo de 44x44.
- Sem overflow horizontal em editor, setlist ou biblioteca em 360x640.

## Regressões

Nenhuma medida. O harness do palco continua 100/100: seções, rolagem única, trava, gaveta, capo, setlist e console.

## Não verificado

Aparelho real, iOS/WebKit, PWA standalone, notch e offline. O gesto de voltar do Safari e a saída do PWA standalone podem diferir; o e2e é Chromium headless.

## Veredito

**ACEITE.** Os 2 achados estão corrigidos com evidência, o harness P1 e o do palco estão verdes, e não há regressão no palco, setlist, biblioteca ou editor.
