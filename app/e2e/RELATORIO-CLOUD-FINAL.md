# Revalidação final: login + sincronização em nuvem

Data: 2026-12-13
Escopo: revalidar os 3 achados da rodada anterior nos 5 viewports, sem confiar no relato do Forge.
Nada do produto foi alterado nesta revalidação. Foram reforçadas as sondas de `e2e/vera-cloud-probe.spec.ts`.

## Resultado

| Verificação | Resultado |
|---|---|
| Typecheck | passou |
| Unitários | **135/135** |
| Harness completo | **245 passaram, 5 puladas** (a sonda de concorrência abaixo, marcada `fixme`) |
| Sondas da Vera | **30 passaram, 5 puladas** (6 sondas × 5 viewports) |
| Build | passou |

## Os 3 achados

### 1. Pull-delete guarda a versão local - CORRIGIDO

`syncCore.ts` agora chama `saveConflict` antes de `remove` quando a lápide remota vence uma linha local viva, e não cria conflito quando a local já é lápide.

Evidência: teste unitário de pull-delete e sonda em 5 viewports. A música local some do banco da conta e existe **1** `conflict:*` em `meta`, com o título "Edição local não enviada". Empate com lápide também guarda o conflito.

### 2. Apagar dados deste aparelho é durável - CORRIGIDO no caminho normal

A limpeza zera `songs`, `setlists`, `settings` e `meta`, desliga o auto-sync da conta e encerra a sessão. O texto novo diz que a nuvem permanece e que o app não baixa tudo de volta sozinho.

Evidência em 5 viewports: banco da conta com 0 músicas, banco anônimo com 0, tela de login visível, "Sincronizar agora" desabilitado. Ao entrar de novo na mesma conta, **nenhum GET automático** ao REST. Só "Ativar sincronização" explícito baixa a cópia da nuvem de volta.

### 3. Isolamento local por conta - CORRIGIDO

Cada conta usa `music-notation:<user id>`. Ao entrar, o conteúdo anônimo é movido para a conta e o anônimo é limpo.

Evidência em 5 viewports:
- Depois de sair da conta A, o banco de A continua com a música, e o anônimo fica vazio.
- A conta B vê a biblioteca vazia, sem "Cópias de conflito", e o `meta` de B não contém nenhuma lápide nem conflito de A.
- Entrar sem conta migra a música anônima para a conta, limpa o anônimo e não perde nada. Sair de novo preserva a música em A.

## Achado novo (Médio): apagar durante sync em andamento não é durável

Se a pessoa confirma "Apagar dados deste aparelho" enquanto o status é "Sincronizando…", a resposta atrasada do sync continua e grava a música de volta. O botão de apagar fica habilitado durante o sync.

Reprodução em 390x844 com GET atrasado em 1,5 s: depois da limpeza e do sync em voo terminar, a música reapareceu no banco anônimo (1 linha) numa execução e no banco da conta (1 linha) na outra. No caso anônimo, ela migra de volta na próxima entrada, e outra conta pode receber esses dados.

Sonda `PROBE: apagar dados durante uma sincronização em andamento`, marcada `test.fixme` até a correção.

Sugestão: no `wipeLocalData`, cancelar ou aguardar o sync em voo (e impedir um novo) antes de limpar e sair; ou fixar o banco de destino no início do ciclo para uma resposta atrasada não escrever no escopo novo.

## Observações

- RLS na nuvem segue correto: políticas `auth.uid() = user_id` para `authenticated`, RLS ativa nas 3 tabelas, e GET anônimo no REST real devolve `[]`.
- Bundle sem segredo: nenhuma `service_role`, nenhum `sb_secret_*` real, nenhum JWT. Só URL e publishable key (públicas).
- Migração local: quando a conta já tem a versão mais nova, a versão anônima mais antiga é descartada sem cópia de conflito. É LWW, mas vale saber.
- `npm audit` segue com vulnerabilidades moderadas pré-existentes em `glob`/`minimatch` via `vite-plugin-pwa`/`workbox`.

## Não verificado

- Magic link real e RLS com dois usuários reais: exigem email e escrita no projeto remoto (vazio), o que precisa de aprovação.
- Aparelho real, iOS/WebKit, PWA standalone, notch e offline no cold start. O e2e é Chromium headless.
- Leitor de tela real.

## Veredito

**Os 3 achados pedidos foram corrigidos** e as sondas correspondentes passam nos 5 viewports, sem regressão no palco, P1, renomear ou sync.

**Veredito final: NÃO ACEITE ainda**, por 1 achado novo Médio: apagar o aparelho durante um sync em andamento pode trazer os dados de volta. Fora dessa concorrência, o fluxo está correto.
