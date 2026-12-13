# Aceite final: login + sincronização em nuvem (corrida de limpeza)

Data: 2026-12-13
Escopo: revalidar a corrida entre "Apagar dados deste aparelho" e um sync em andamento, nos 5 viewports.
Nada do produto foi alterado nesta revalidação. A sonda da corrida voltou ao harness sem `fixme`.

## Resultado

| Verificação | Resultado |
|---|---|
| Typecheck | passou |
| Unitários | **137/137** |
| Harness completo | **250/250** nos 5 viewports |
| Sondas da Vera (7 × 5) | **35/35** |
| Build | passou |

## Achado da corrida: CORRIGIDO

Antes: confirmar "Apagar dados deste aparelho" durante "Sincronizando…" deixava a resposta atrasada gravar a música de volta no banco anônimo ou da conta.

Agora:
- `syncEpoch` invalida o ciclo em andamento antes da limpeza.
- O banco de destino fica fixo no início do ciclo (`runSync` abre uma conexão e a passa para músicas, setlists, ajustes, lápides e conflitos).
- O `SyncGuard` é checado antes de cada gravação local e antes de cada upsert remoto.
- A limpeza bloqueia novo sync até uma ativação explícita, e a confirmação avisa que o sync em andamento será cancelado.

Evidência:
- Sonda `PROBE: apagar dados durante uma sincronização em andamento`, com GET remoto atrasado em 1,5 s e clique em apagar durante o status "Sincronizando…". Nos 5 viewports, depois que a resposta atrasada termina: **0 linhas no banco da conta e 0 no banco anônimo**.
- `cloud-race.test.ts`: um teste invalida a época durante o GET, limpa o banco e troca o escopo; o ciclo termina em `SyncCancelledError` e não grava em nenhum banco. Outro troca o escopo sem invalidar e prova que a gravação cai no banco fixo do início, nunca no anônimo.

## Os 3 achados anteriores seguem corrigidos

| Achado | Evidência |
|---|---|
| Pull-delete guardava a versão local | 1 `conflict:*` com a edição local; linha viva substituída pela lápide |
| Apagar aparelho era durável | bancos zerados, sessão encerrada, sem GET automático ao reentrar |
| Isolamento por conta | B não vê biblioteca, conflitos ou lápides de A; A mantém os dados depois de sair |

## Regressões

Nenhuma medida no palco, P1, renomear, login ou sync. O harness completo cobre todos esses fluxos nos 5 viewports.

## Não verificado

- Magic link real e RLS com dois usuários reais: exigem email e escrita no projeto remoto, o que precisa de aprovação.
- Aparelho real, iOS/WebKit, PWA standalone, notch, offline no cold start e leitor de tela real. O e2e é Chromium headless.

## Veredito

**ACEITE.** A corrida foi eliminada com época de sync, banco fixo por ciclo e bloqueio de novo sync; a sonda antes falha agora passa nos 5 viewports, e não há regressão.
