# Tech Spec v3 - Persistência dos tokens das linhas

Fonte: PRD de correção (tokens não persistem no autosave) + briefing do EM + código atual do app.
Autor: Tech Lead. Status: pronto para desenvolvimento e verificação.

## 0. Leitura do estado atual

O checkout já contém parte da correção:

- `Line.updatedAt` opcional em `src/domain/model/types.ts`.
- Merge por seção e por linha em `src/domain/storage/song-merge.ts`.
- Diário local de rascunho por linha em `src/features/editor/lineDraft.ts`.
- Commit do rascunho no blur/Enter em `src/ui/components/TokenInput.tsx`.
- Estado de "Salvo" derivado de `saveState` + rascunhos pendentes em `src/features/editor/useEditor.ts`.
- Teste de regressão de UI em `src/test/token-persistence.test.tsx`.

Os testes de persistência, merge e storage passam no checkout atual. Esta spec fixa o contrato completo e lista as lacunas que ainda precisam ser fechadas e provadas. Não há mudança de schema.

## 1. Visão geral da arquitetura e stack

Stack mantida, sem dependência nova:

| Camada | Tecnologia |
|---|---|
| UI | React 19 + TypeScript + CSS Modules |
| Build/PWA | Vite 8 + `vite-plugin-pwa` |
| Dados | IndexedDB via `idb` 8 |
| Diário de rascunho | `localStorage` |
| Testes | Vitest 5 + Testing Library + `fake-indexeddb` |

Fluxo de dependência:

```
UI (TokenInput/EditorPage)
  -> feature hook (useEditor)
    -> hook de dados (useSong)
      -> storage (autosave, songs, song-merge, db)
        -> domain model/parser
```

Regras de arquitetura:

- `domain` não importa React.
- `storage` só depende de `domain`.
- `features` e `ui` não acessam IndexedDB diretamente.
- Nenhum backend, nenhuma conta, nenhuma nuvem (RN07).

## 2. Estrutura de diretórios afetada

```
app/src/
  domain/
    model/
      types.ts                 # Line.updatedAt?: number
    parser/
      line.ts                  # parseToken: raw + validade, nunca descarta
      tokenize.ts              # separa a linha em tokens
    storage/
      db.ts                    # schema v1, StoredSong, sem migração
      migrations.ts            # SCHEMA_VERSION = 1, inalterado
      songs.ts                 # normalizeSong, saveSongChecked
      song-merge.ts            # merge por seção/linha
      autosave.ts              # debounce e serialização de saves
  features/
    editor/
      lineDraft.ts             # rascunho + diário local
      useEditor.ts             # commit/save/recuperação
      EditorPage.tsx           # status honesto + banners
  ui/
    components/
      TokenInput.tsx           # input -> commit
  test/
    token-persistence.test.tsx # regressão ponta a ponta na UI
    song-merge.test.ts
    storage.test.ts
    autosave.test.ts
```

Nenhum diretório novo é necessário. A correção fica no caminho já existente.

## 3. Modelo de dados

### 3.1 Entidades persistidas

```ts
interface ChordToken {
  id: string;
  raw: string;                 // texto exato do usuário, nunca reescrito
  source: 'nashville' | 'chord';
  nashville: DegreeRef | null;  // forma canônica; null se inválido
  valid: boolean;
  error: ParseErrorCode | null;
}

interface Line {
  id: string;
  tokens: ChordToken[];
  updatedAt?: number;          // ausente em registros antigos = 0
}

interface Section {
  id: string;
  name: string;
  keyOverride: Key | null;
  repeat: number | null;
  lines: Line[];
}

interface Song {
  id: string;
  schemaVersion: 1;
  title: string;
  artist: string;
  key: Key;
  capo: number;
  inputMode: 'nashville' | 'chord';
  chordInputMode: 'somReal' | 'forma';
  primaryDisplay: 'nashville' | 'chord';
  sections: Section[];
  favorite: boolean;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}
```

`StoredSong` é `Song` + `favoriteFlag: 0 | 1`. O object store `songs` continua com `keyPath: 'id'` e os índices `by-updatedAt`, `by-title`, `by-favorite`.

### 3.2 Diário local (não é o banco principal)

```ts
interface DraftJournalEntry {
  text: string;
  updatedAt: number;
}
// chave: music-notation:draft:<songId>:<lineId>
```

É a única fonte de recuperação automática já disponível para texto que ainda não foi confirmado. Não substitui IndexedDB e nunca é gravado sozinho na música.

### 3.3 Invariantes

1. `line.tokens` é sempre array. Leitura antiga normaliza `undefined` para `[]`.
2. `line.updatedAt` é monotônico por linha: `max(Date.now(), anterior + 1)`.
3. Linha ausente de `updatedAt` vale 0 na leitura e no merge.
4. `token.raw` é preservado exatamente. Token inválido não é descartado.
5. Linha intencionalmente vazia é representada por `tokens: []` com `updatedAt` maior que o da versão anterior. Não é o mesmo que linha antiga sem o campo.
6. Um save grava todas as linhas da seção. Editar uma linha não pode zerar outra.
7. "Salvo" só é mostrado depois de `tx.done` concluir.
8. Nenhuma migração ou normalização remove tokens.
9. Rascunho só vira token depois de parse válido e commit.
10. Recuperação só usa texto existente e confirmado pelo usuário.

### 3.4 Migração

Não há migração de schema. `SCHEMA_VERSION` e `DB_VERSION` continuam 1. `normalizeSong` é compatibilidade de leitura, aditiva e idempotente:

```ts
tokens: line.tokens ?? []
updatedAt: line.updatedAt ?? 0
```

Músicas legadas com `schemaVersion: 1` e sem `Line.updatedAt` continuam válidas (RN05, US05).

## 4. Contratos de interface

Não há API HTTP no MVP. Os contratos são funções TypeScript.

### 4.1 Entrada da linha

```ts
interface TokenInputProps {
  value: string;
  onChange: (value: string) => void;
  onCommit?: (raws: string[]) => Promise<boolean>;
  keyContext: Key;
  disabled?: boolean;
}
```

Garantias:

- `onChange` atualiza o rascunho central e o diário local.
- `onCommit` recebe somente raws válidos.
- Só limpa o input depois de `onCommit` resolver `true`.
- Se `false` ou exceção, o texto permanece e o erro aparece.
- `onBlur` e submit do form chamam o mesmo `commit`.
- Token inválido permanece no input para correção (RN12).

### 4.2 Editor

```ts
interface UseEditorResult {
  song: Song | null;
  saveState: 'clean' | 'dirty' | 'saving' | 'error';
  hasPendingDrafts: boolean;
  setLineText(lineId: string, text: string): void;
  commitLine(lineId: string): Promise<boolean>;
  commitAllDrafts(): Promise<void>;
  save(): Promise<SaveResult>;
  recovery: Record<string, DraftJournalEntry>;
  acceptRecovery(lineId: string): void;
  discardRecovery(lineId: string): void;
}

interface SaveResult {
  song: Song;
  conflicts: SaveConflict[];
}
```

Garantias:

- `commitLine` faz merge do rascunho na linha atual, acrescentando tokens válidos e preservando os existentes.
- `commitAllDrafts` percorre todos os rascunhos sujos e termina antes do save.
- `save` = `commitAllDrafts()` e depois `saveSong()`.
- `save` só resolve depois da transação concluir.
- Commits são serializados. Duas chamadas concorrentes não podem partir do mesmo `song` antigo nem duplicar tokens.

### 4.3 Storage

```ts
normalizeSong(record: StoredSong): Song;
saveSong(song: Song): Promise<Song>;
saveSongChecked(song: Song): Promise<SaveResult>;
mergeSongForSave(input: { incoming: Song; stored: Song }): SaveResult;
```

`saveSongChecked` executa read-modify-write em uma única transação:

```
tx = db.transaction('songs', 'readwrite')
existing = tx.store.get(song.id)
stored = existing ? normalizeSong(existing) : null
incoming = normalizeSong(toStored(song))
merged = stored ? mergeSongForSave({incoming, stored}) : {song: incoming, conflicts: []}
saved.updatedAt = max(Date.now(), incoming.updatedAt + 1, stored.updatedAt + 1)
tx.store.put(toStored(saved))
await tx.done
return {song: saved, conflicts: merged.conflicts}
```

### 4.4 Regra de merge por linha

```
a = incoming.updatedAt ?? 0
b = stored.updatedAt ?? 0

se a > b: vence incoming
se b > a: vence stored
se tokens iguais: fica incoming
se incoming vazio e stored não vazio: fica stored + conflito stale-empty-line
se stored vazio e incoming não vazio: fica incoming
senão: fica stored + conflito divergent-tokens
```

Seções só existentes em `stored` são preservadas e geram conflito `section-recreated`. O merge nunca apaga tokens não vazios por causa de uma cópia antiga e vazia.

## 5. Tratamento de erros

| Situação | Comportamento |
|---|---|
| Token inválido ou parcial | `valid: false`, `raw` mantido, borda vermelha, resto da música funciona |
| Falha ao gravar no IndexedDB | `saveState = 'error'`, banner com mensagem, pendência mantida, nunca "Salvo" |
| Transação abortada ou quota cheia | erro propagado, sem limpar rascunho nem diário |
| Conflito de merge | versão gravada preservada, banner com motivo e contagem |
| Rascunho no diário corrompido | entrada ignorada, nunca inventada |
| `localStorage` indisponível ou quota | diário é best-effort: não pode impedir a edição; erro não derruba a linha |
| Música afetada sem fonte textual | aviso claro: tokens não podem ser recuperados; nenhum valor é inventado |
| Duas abas | merge por linha; save mais novo não zera tokens da outra aba sem aviso |
| Linha intencionalmente vazia | `updatedAt` maior vence; não gera conflito falso |

## 6. Variáveis de ambiente

Nenhuma variável nova.

Constantes existentes:

- `DB_NAME = 'music-notation'`
- `DB_VERSION = 1`
- `SCHEMA_VERSION = 1`
- prefixo `music-notation:draft:`

Não adicionar flag, endpoint, chave ou serviço externo (RN07).

## 7. Etapas atômicas de construção

Cada etapa termina com teste ou verificação executável.

### Etapa 1 - Regressão vermelha

1. Manter `src/test/token-persistence.test.tsx` cobrindo: digitar `1 4 5/7`, sair da linha, clicar em Salvar, reler do IndexedDB e remontar o editor.
2. Adicionar caso de múltiplas linhas: editar uma e provar que as outras continuam.
3. Adicionar caso de linha intencionalmente vazia: `tokens: []` com `updatedAt` maior continua vazia.
4. Rodar `npm test` e registrar a falha antes da correção quando o caso ainda falhar.

Critério de aceite: o teste reproduz a perda de tokens ou passa pela correção existente.

### Etapa 2 - Parser e entrada

1. Garantir que `parseDraft` usa `tokenizeLine` + `parseToken` (mesmo parser do editor).
2. Garantir que `TokenInput` commita no blur e no Enter.
3. Garantir que `onCommit` falso ou com erro mantém o texto.
4. Cobrir token parcial e inválido sem apagar tokens válidos já salvos.

Critério de aceite: `src/test/parser.test.ts` e teste de UI de TokenInput passam.

### Etapa 3 - Merge da linha

1. Fixar `Line.updatedAt` monotônico em toda alteração de tokens.
2. Normalizar ausente para 0 na leitura.
3. Aplicar a regra de merge da seção 4.4.
4. Manter a ordem das linhas e preservar linhas só existentes no stored.

Critério de aceite: `src/test/song-merge.test.ts` cobre vazio antigo, vazio explícito, divergência, empate igual e seção recriada.

### Etapa 4 - Commit serializado

1. Guardar o `song` mais recente em ref estável dentro de `useEditor`.
2. Enfileirar `commitDrafts` (uma promessa por vez).
3. Fazer `commitDrafts` partir do estado mais recente, não de closure antiga.
4. Impedir duplo append do mesmo rascunho usando `committedText` + fila.

Critério de aceite: teste de blur seguido de clique em Salvar não duplica tokens.

### Etapa 5 - Save honesto

1. `save()` aguarda `commitAllDrafts()`.
2. `saveSong()` aguarda `tx.done`.
3. Só transicionar para `clean` se não houver rascunho pendente.
4. Em erro, manter `error`, pendência e banner.

Critério de aceite: `EditorPage` mostra "Salvo" só depois da leitura do IndexedDB devolver os tokens (US01, US04).

### Etapa 6 - Recuperação conservadora

1. Ler o diário local ao abrir a música.
2. Mostrar prévia por linha afetada.
3. Botões Recuperar e Descartar; nada grava sem confirmação.
4. Se não houver fonte confiável, mostrar aviso claro de impossibilidade.
5. Nunca derivar tokens de contagem, nome de seção ou aproximação.

Critério de aceite: US06 coberto; diário corrompido é ignorado.

### Etapa 7 - Compatibilidade

1. Abrir música legada sem `Line.updatedAt`.
2. Confirmar tokens intactos após normalização.
3. Confirmar que nenhuma migração apaga tokens.
4. Confirmar título, tom, capo e `updatedAt` da música (RN08).

Critério de aceite: `storage.test.ts` cobre leitura antiga e `schemaVersion` inalterado.

### Etapa 8 - Aceite final

Rodar:

```
npm run typecheck
npm test
npm run build
```

Checklist:

- US01: salvar e recarregar uma linha.
- US02: editar uma linha sem apagar outras.
- US03: reabrir app e ver todas as linhas.
- US04: falha de gravação não mostra "Salvo".
- US05: dado antigo preservado.
- US06: recuperação com prévia e confirmação, ou aviso claro.

## 8. Riscos técnicos

| Risco | Impacto | Mitigação |
|---|---|---|
| Commit concorrente usando estado antigo | tokens duplicados ou perdidos | fila de commits + ref do estado mais recente |
| `localStorage` cheio/indisponível | diário falha | best-effort com try/catch; IndexedDB continua fonte principal |
| Duas abas | sobrescrita silenciosa | merge por linha + conflito visível |
| Música já perdida sem texto | recuperação impossível | aviso claro; não inventar tokens |
| `updatedAt` com relógio para trás | versão antiga vencer | carimbo monotônico |
| Teste de UI flaky por blur/async | falso verde/vermelho | `waitFor` no botão "Salvo" e na leitura do banco |

## 9. Divergências e decisões

- O PRD cita Dexie genericamente; o app real usa `idb`. Mantida a stack atual, sem troca.
- Não há backup automático das músicas. A recuperação disponível hoje é o diário de rascunho; sem fonte textual, a resposta é "não é possível recuperar".
- Não haverá redesenho de UI, backend ou novos formatos de acorde.
