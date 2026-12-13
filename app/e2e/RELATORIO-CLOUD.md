# Aceite: login + sincronização em nuvem (Supabase)

Data: 2026-12-13
Escopo: validar a entrega do Forge para login por magic link e sync offline-first, nos 5 viewports.
Nada do produto foi alterado nesta validação. Foi adicionado só o harness de sondagem `e2e/vera-cloud-probe.spec.ts`.

## Resultado

| Verificação | Resultado |
|---|---|
| Typecheck | passou |
| Unitários | 19 arquivos, **130/130** |
| Harness oficial (palco + P1 + renomear + nuvem) | **215/215** nos 5 viewports |
| Sondas de risco da Vera | **25/25** (5 sondas × 5 viewports) |
| Build | passou |

## PASS

| Critério | Evidência |
|---|---|
| Nenhum dado local perdido ao sair | `e2e/cloud.spec.ts`: depois de Sair, a música continua no IndexedDB. Sonda confirma que a conta A mantém a biblioteca após sair. |
| Biblioteca só sobe após confirmação | `e2e/cloud.spec.ts`: com a escolha pendente, zero POST; "Continuar só local" mantém; "Ativar sincronização" envia. |
| Merge mais novo vence | `cloud-merge.test.ts` e `cloud-sync.test.ts`; e2e puxa a versão remota mais nova. |
| Versão perdedora vira conflito | Para atualização: cópia `conflict:*` guardada e contada na tela Conta. |
| Exclusão não ressuscita | Unitários: lápide remota apaga o local e não volta no ciclo seguinte; lápide local é empurrada; empate com exclusão vence. Código local grava lápide em `deleteSong`/`deleteSetlist`. |
| Offline continua funcionando | Sonda: com `setOffline(true)`, status "Offline", botão desabilitado, biblioteca e edição local seguem acessíveis; ao voltar a rede, sincroniza de novo. |
| Sem acesso a dados de outro usuário na nuvem | RLS revisado no projeto real: 3 políticas `ALL` para `authenticated` com `auth.uid() = user_id` (USING e WITH CHECK), RLS ativa nas 3 tabelas. GET anônimo no REST real devolveu HTTP 200 com `[]` em `songs`, `setlists` e `user_settings`. |
| Nenhuma chave secreta no bundle | `npm run build`; varredura de `dist`: nenhuma `service_role`, nenhum segredo `sb_secret_*`, nenhum JWT embutido. Só a URL e a publishable key (públicas por desenho) aparecem. A única ocorrência de `sb_secret` é o teste de prefixo dentro do `supabase-js`, não uma chave. |
| Estados de sync corretos | Testes de componente para offline, sincronizando, sincronizado com hora, erro e conflitos; sonda confirmou "Sincronizado", "Offline", erro com banner e nova sincronização. |
| Palco e P1 sem regressão | Os 215 e2e incluem palco, P1 e renomear; tudo verde. |

## FAIL

### 1. Alto: exclusão remota mais nova apaga a edição local sem guardar cópia de conflito

Se o item local é mais antigo que uma lápide remota, o merge apaga a linha local (`pull-delete`) sem chamar `saveConflict`. A edição local que perdeu o merge desaparece, contra o requisito "antes de sobrescrever uma versão local mais antiga, guarde a versão perdedora como cópia de conflito" e contra o próprio README.

Evidência (sonda nos 5 viewports): música local `song_550e...` com título "Edição local não enviada" (`updatedAt` 5 s antes) contra lápide remota; depois do sync a música some do IndexedDB e há **0** chaves `conflict:*` em `meta`.

Correção sugerida em `src/domain/cloud/syncCore.ts`: no ramo `pull-delete`, se existir `localItem` vivo, chamar `local.saveConflict(localItem, remoteUpdatedAt)` antes de `local.remove(id)` e somar em `stats.conflicts`.

### 2. Médio: "Apagar dados deste aparelho" é desfeito pela sincronização seguinte

Com sessão ativa e sync aceito, a limpeza local não é durável: o próximo sync baixa a nuvem de novo. O texto confirma "Esta ação não pode ser desfeita", mas ela é desfeita.

Evidência (sonda nos 5 viewports): após a limpeza, `songs = 0`; ao tocar "Sincronizar agora", volta a `1` música vinda da nuvem.

Sugestão: depois da limpeza, encerrar a sessão ou marcar a sincronização como recusada para aquele usuário, ou trocar o texto para "Limpar cache local (será baixado de novo ao sincronizar)".

### 3. Médio: dados locais de uma conta ficam visíveis para outra conta no mesmo aparelho

Sair mantém os dados locais (requisito), mas a biblioteca, as lápides e as cópias de conflito não são separadas por usuário. Ao entrar com outra conta no mesmo aparelho, ela vê a biblioteca e os conflitos da anterior. Não é falha de RLS na nuvem, é vazamento local entre contas.

Evidência (sonda nos 5 viewports): conta A sincroniza e gera conflito; após Sair e entrar como conta B, a biblioteca mostra "Versão sincronizada da conta A" e a tela Conta mostra "Cópias de conflito" de A.

Risco adicional: uma exclusão feita por B grava lápide global e pode apagar o item de A quando A voltar a sincronizar. Sugestão: separar o IndexedDB por usuário, avisar na troca de conta, ou limpar dados locais no logout com confirmação.

## Observações

- **Baixo, endurecimento:** o papel `anon` tem grants amplos nas 3 tabelas (inclusive `TRUNCATE`). O RLS sem política para `anon` bloqueia as consultas, e o PostgREST não expõe `TRUNCATE`, mas o mínimo seria revogar os grants de `anon`. `authenticated` também tem mais privilégios que o necessário.
- **Baixo:** `npm audit` acusa vulnerabilidades moderadas pré-existentes em `glob`/`minimatch` via `vite-plugin-pwa`/`workbox`.
- O README documenta as variáveis, o Site URL/Redirect URLs do magic link, as tabelas/RLS, o merge e o risco do plano grátis. A linha "quando a versão da nuvem vence, a versão local perdedora é guardada como cópia de conflito" precisa ficar verdadeira para exclusões (achado 1).

## Não verificado

- **Magic link real e RLS com dois usuários reais:** exige email e criar usuários/linhas no projeto remoto, o que é escrita e precisa de aprovação. O banco remoto está vazio (0 linhas nas 3 tabelas), então o isolamento foi provado por revisão das políticas + GET anônimo, não por dois logins reais.
- Aparelho real, iOS/WebKit, PWA standalone, notch e offline de verdade no cold start (o e2e é Chromium headless contra o servidor de desenvolvimento).
- Leitor de tela real.

## Veredito

**NÃO ACEITE ainda.** O login, o sync, o RLS e os estados funcionam, sem regressão, mas o achado 1 é perda silenciosa de dados contra um requisito explícito. Os achados 2 e 3 são riscos médios de semântica e privacidade local.
