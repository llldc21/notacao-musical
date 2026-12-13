# Cifras

App de cifras e notação musical ao vivo (React + TypeScript + Vite, IndexedDB, PWA).
Funciona offline: o IndexedDB é a fonte local. A nuvem (Supabase) é opcional.

## Desenvolvimento

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck
npm test           # unitários (vitest)
npm run test:e2e   # harness mobile (Playwright, 5 viewports)
```

## Sincronização com Supabase

### Variáveis de ambiente

Copie `.env.example` para `.env.local` e preencha:

```
VITE_SUPABASE_URL=https://<projeto>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

A publishable key é pública por desenho e pode ir para o cliente.
**Nunca** coloque a `service_role` key no app: ela ignora o RLS.

### Configuração no dashboard do Supabase

Em **Authentication → URL Configuration**:

- **Site URL**: a URL onde o app roda (produção).
- **Redirect URLs**: inclua todas as origens usadas, com barra no final:
  - `http://localhost:5199/` (harness e2e)
  - `http://localhost:5173/` (dev)
  - a URL de produção (ex.: `https://cifras.exemplo.com/`)

O login é por **magic link** (`signInWithOtp`, sem senha). O app usa o fluxo
**PKCE** para não conflitar com o HashRouter: o link traz `?code=...` e deve ser
aberto **no mesmo aparelho e navegador** que pediu o link (o verificador fica no
armazenamento local).

Em **Authentication → Email Templates** o template padrão já serve. O SMTP
padrão tem limite baixo de emails por hora; para uso real configure um SMTP.

### Tabelas e RLS

Projeto já criado. Tabelas com RLS ativa, políticas exigindo
`auth.uid() = user_id`:

| Tabela | Chave | Conteúdo |
|---|---|---|
| `public.songs` | `id uuid` | `user_id`, `data jsonb`, `updated_at`, `deleted_at` |
| `public.setlists` | `id uuid` | idem |
| `public.user_settings` | `user_id uuid` | `data jsonb`, `updated_at` |

O cliente sempre filtra pelo próprio `user_id` e sempre grava esse campo. O RLS
no banco é a segunda barreira.

Ids locais têm formato `song_<uuid>`; o banco remoto usa o uuid extraído do id
local (`src/domain/cloud/remoteId.ts`). O `data` guarda o item completo, com o
id local.

### Como a sincronização funciona

- IndexedDB continua sendo a fonte local; o app abre e edita offline.
- Sync roda ao entrar, ao voltar a rede e no botão **Sincronizar agora**.
- Merge por id: o maior `updatedAt` vence. Empate não move nada.
- Exclusões viram lápides (`deleted_at` / lápide local), para não ressuscitar.
- Quando a versão da nuvem vence, a versão local perdedora é guardada como
  **cópia de conflito** no IndexedDB (store `meta`, chave `conflict:*`) e
  contada na tela Conta. Isso vale também quando vence uma **lápide** remota:
  a edição local é guardada antes de ser apagada. Se a linha local já é
  lápide, não há conflito.
- No primeiro login, o app pergunta antes de enviar a biblioteca local.
  Recusar mantém tudo só neste aparelho; dá para ativar depois.
- **Cada conta tem o seu banco local** (`music-notation:<user id>`); o
  anônimo é `music-notation`. Ao entrar, o conteúdo anônimo é movido para a
  conta (nada é sobrescrito pelo mais antigo). Ao sair, os dados ficam no
  espaço daquela conta e outra conta no mesmo aparelho não os vê.
- Um ciclo de sync fica preso ao banco e à época em que começou. Se o
  aparelho é limpo (ou a conta troca) no meio, a resposta atrasada é
  descartada e não restaura nada em banco nenhum.
- **Sair** só encerra a sessão. **Apagar dados deste aparelho** limpa o banco
  local e os metadados de sync (lápides, conflitos), desliga a sincronização
  automática e **encerra a sessão**. A cópia na nuvem permanece na conta; para
  baixá-la de novo é preciso entrar e ativar a sincronização de propósito.

### Risco do plano grátis

- O projeto **pausa após ~7 dias sem atividade**; para um app de palco isso
  não é confiável como produção.
- **Sem backup automático** no plano grátis.
- Limites de banco, tráfego e emails.

Para uso real, considere o plano Pro ou exporte/guarde uma cópia dos dados.
Testar com o projeto grátis é adequado; depender dele em show não é.

### Publicação no GitHub Pages

O app usa `base: './'` no Vite, então funciona na raiz ou na subpasta do
repositório. O workflow `.github/workflows/deploy.yml` faz build e publica
`app/dist` a cada push na `main`.

No GitHub, em **Settings**:

- **Pages → Build and deployment → Source**: `GitHub Actions`.
- **Secrets and variables → Actions → Variables**: crie
  `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` com os valores do
  `.env.local`. São chaves públicas; nunca coloque a `service_role`.
- **Supabase → Authentication → URL Configuration**: inclua a URL publicada
  (ex.: `https://<usuário>.github.io/<repo>/`) em **Site URL** e
  **Redirect URLs**, senão o magic link não volta para o app.

A URL final aparece na aba **Actions** (job `deploy`) e em **Settings → Pages**.
HTTPS do Pages é obrigatório para instalar o PWA e usar o service worker.

### Testes

`e2e/cloud.spec.ts` usa um Supabase falso de rede (Playwright `page.route`) e um
JWT sintético: nenhuma chamada real sai do teste. Os testes unitários de merge,
tombstone, push/pull e conflito usam um cliente falso
(`src/test/cloud-merge.test.ts`, `src/test/cloud-sync.test.ts`).
