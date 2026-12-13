# Tech Spec - App de Notação Musical (MVP)

Fonte: PRD v2 (Product Manager) + respostas do usuário.
Autor: Tech Lead. Status: pronto para desenvolvimento.

Escopo: núcleo funcional e teoria musical, UI mobile-first, offline e armazenamento local. Sem backend, sem conta, sem compartilhamento.

---

## 1. Visão Geral da Arquitetura e Stack

**Stack escolhida:** React 18 + TypeScript + Vite, empacotado como PWA (service worker via `vite-plugin-pwa`), com IndexedDB (`idb`) para dados e `localStorage` para preferências. Estilo com CSS Modules + design tokens. Testes com Vitest.

Justificativa (3 linhas):
1. Uma base de código só, instalável no celular e no tablet, roda offline depois do primeiro carregamento: atende ao palco sem loja de apps.
2. Dois devs, um deles focado em UI/CSS: a stack web aproveita CSS direto e um deles pode cuidar do design sem trocar de linguagem.
3. IndexedDB guarda repertório e setlists com autosave confiável; o service worker mantém o app abrindo sem rede.

Arquitetura: camadas com dependência em uma direção.

```
UI (features + ui)  ->  hooks  ->  domain (parser, teoria, modelo)  ->  storage (IndexedDB)
```

- `domain` não importa React nem storage.
- `storage` depende de `domain` (tipos).
- `features` e `ui` dependem de `hooks` e `domain`.

Sem over-engineering: sem estado global externo (Context + `useReducer` basta), sem backend, sem router pesado (React Router em modo hash), sem biblioteca de teoria musical externa (regras são poucas e precisam ser previsíveis).

---

## 2. Estrutura de Diretórios

Diretório do projeto para todo o time:

`/Users/lucasli/OpenBot/Shared/fluxo/notacao-musical/app`

```
app/
  index.html
  package.json
  tsconfig.json
  vite.config.ts
  public/
    icons/                       # ícones PWA (Dev B)
  src/
    main.tsx                     # Dev B
    App.tsx                      # Dev B
    routes.tsx                   # Dev B
    styles/                      # Dev B
      tokens.css                 # variáveis de design
      global.css
      performance.css
    domain/                      # Dev A
      model/
        types.ts                 # entidades e tipos canônicos
        ids.ts                   # geração de id
      music/
        notes.ts                 # notas, pitch class, enarmonia
        key.ts                   # tom, transposição de tom
        scale.ts                 # graus da escala maior
        degree.ts                # grau <-> nota
        chord.ts                 # acorde <-> grau
        capo.ts                  # tom de forma <-> tom real
        render.ts                # renderização dupla + avisos
      parser/
        types.ts                 # ParseResult
        tokenize.ts              # separa linha em tokens
        nashville.ts             # parser Nashville
        chord.ts                 # parser de acorde
        line.ts                  # parser de linha (detecta modo)
        section.ts               # [NOME] e | 2x
      storage/                   # Dev A
        db.ts                    # abre IndexedDB, versão
        migrations.ts
        songs.ts
        setlists.ts
        settings.ts
        autosave.ts
    hooks/                       # Dev A
      useSongs.ts
      useSong.ts
      useSetlists.ts
      useSettings.ts
      usePerformance.ts
    features/
      library/
        LibraryPage.tsx          # Dev B
        LibraryPage.module.css   # Dev B
        useLibrary.ts            # Dev A
      editor/
        EditorPage.tsx           # Dev B
        SectionEditor.tsx        # Dev B
        TokenInput.tsx           # Dev B
        useEditor.ts             # Dev A
      performance/
        PerformancePage.tsx      # Dev B
        PerformanceView.tsx      # Dev B
        useFitScreen.ts          # Dev B (mede e ajusta fonte)
        usePerformance.ts        # Dev A
      setlist/
        SetlistPage.tsx          # Dev B
        useSetlist.ts            # Dev A
    ui/                          # Dev B
      components/
        Button.tsx
        ChordChip.tsx
        KeyPicker.tsx
        CapoStepper.tsx
        SectionCard.tsx
        EmptyState.tsx
      layout/
        AppShell.tsx
    test/                        # Dev A
      fixtures/
      setup.ts
```

Regra de conflito: em cada pasta de feature, **Dev A dona os `use*.ts` e `domain/**`, Dev B dona os `*.tsx` e `*.module.css`**. Ninguém edita arquivo do outro sem aviso no canal.

---

## 3. Modelo de Dados

### 3.1 Tipos canônicos

A notação canônica é única. Nashville e acorde são duas renderizações dela (PRD seção 2).

```ts
type PitchClass = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
type Letter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';
type Accidental = -1 | 0 | 1;          // b, natural, #

interface SpelledPitch {               // ex.: Bb = { letter:'B', accidental:-1 }
  letter: Letter;
  accidental: Accidental;
}

interface Key {
  tonic: SpelledPitch;                 // tom de execução (o que soa)
  prefer: 'sharp' | 'flat';             // enarmonia (RN08)
}

interface DegreeRef {
  degree: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  accidental: Accidental;
  suffix: string | null;               // conteúdo dos parênteses, verbatim: 'm7', 'º', '7M'
  bass: DegreeRef | null;               // baixo do slash, sem recursão de baixo
}

interface ChordToken {
  id: string;
  raw: string;                         // texto exato digitado pelo usuário
  source: 'nashville' | 'chord';        // como foi digitado
  nashville: DegreeRef | null;          // forma canônica; null se inválido
  valid: boolean;
  error: ParseErrorCode | null;
}

interface Line {
  id: string;
  tokens: ChordToken[];
}

interface Section {
  id: string;
  name: string;                        // 'INTRO', 'REFRÃO'
  keyOverride: Key | null;              // RN05: tom próprio da seção
  repeat: number | null;               // '| 2x' -> 2; não duplica conteúdo
  lines: Line[];
}

interface Song {
  id: string;
  schemaVersion: 1;
  title: string;
  artist: string;
  key: Key;                            // tom de execução
  capo: number;                        // 0..12, por música (RN22)
  inputMode: 'nashville' | 'chord';     // modo padrão do editor
  chordInputMode: 'somReal' | 'forma';  // como ler acorde digitado (RN21)
  primaryDisplay: 'nashville' | 'chord';// qual forma aparece grande (RN18)
  sections: Section[];
  favorite: boolean;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

interface SetlistItem {
  id: string;
  songId: string;
  order: number;
  keyOverride: Key | null;             // tom só desta execução (RN13)
  capoOverride: number | null;
}

interface Setlist {
  id: string;
  name: string;
  items: SetlistItem[];
  createdAt: number;
  updatedAt: number;
}

interface Settings {
  prefer: 'sharp' | 'flat';
  primaryDisplay: 'nashville' | 'chord';
  minFontPx: number;                   // mínimo legível do modo palco
  locked: boolean;
}
```

Regras do modelo:
- `raw` é sempre preservado, mesmo inválido (RN12).
- `suffix` é verbatim. Qualidade e extensão não são separadas no MVP; `suffix` já as carrega (RN04). Derivar exibição dela, não reescrever.
- `Key.tonic` guarda a grafia escolhida; `prefer` decide a enarmonia ao transpor.
- Seção com `repeat` existe uma vez só nos dados (RN06, US07).
- Setlist guarda `keyOverride`/`capoOverride`; não altera a biblioteca (RN13).

### 3.2 IndexedDB (schema v1)

Banco: `music-notation`.

| Store | Chave | Índices |
|---|---|---|
| `songs` | `id` | `updatedAt`, `title`, `favorite` |
| `setlists` | `id` | `updatedAt` |
| `settings` | chave fixa `'app'` | - |
| `meta` | chave | `schemaVersion` |

Migração: `meta.schemaVersion`; cada versão nova roda uma função idempotente em `migrations.ts`. Nunca apagar dados do usuário sem cópia (RN12, caso 9).

### 3.3 Parser

Gramática Nashville (PRD seção 9):

```
nashville := acidente? grau ( "(" sufixo ")" )? ( "/" acidente? grau ( "(" sufixo ")" )? )?
acidente  := "#" | "b"
grau      := 1..7
sufixo    := qualquer texto sem ")"   # m, º, +, sus, 7, 7M, 9 ...
```

Acorde:

```
acorde := letra acidente? sufixo? ( "/" letra acidente? sufixo? )?
letra  := A..G
```

Detecção de modo por token (resolve o caso ambíguo `B` em C):
1. Se o token começa com `A`-`G` **maiúscula**: é acorde (`B`, `C#m`, `G/B`).
2. Se começa com dígito, `#` ou `b` minúsculo: é Nashville (`1`, `b7`, `#4`).
3. `b` minúsculo seguido de dígito é acidente Nashville; `B` maiúsculo é acorde. Nunca interpretar `B` como grau 7 em tom C (caso 4 do PRD).

Tokenizador da linha: separa por ` - `, `-`, `|`, múltiplos espaços, mantendo `5/7` e `6(m7)` inteiros. `| 2x` no fim é marcador de repetição, não token.

---

## 4. Contratos Internos

Tipos comuns:

```ts
type ParseErrorCode =
  | 'TOKEN_EMPTY'
  | 'NASHVILLE_MALFORMED'
  | 'CHORD_MALFORMED'
  | 'BASS_MALFORMED'
  | 'CAPO_OUT_OF_RANGE'
  | 'KEY_INVALID'
  | 'SECTION_NAME_EMPTY';

type Result<T> =
  | { ok: true; value: T }
  | { ok: false; error: { code: ParseErrorCode; message: string; raw: string } };
```

### 4.1 Parser (`domain/parser`)

```ts
parseToken(raw: string, key: Key): ChordToken;
parseLine(raw: string, key: Key, inputMode: 'nashville' | 'chord'): Line;
parseSectionHeader(raw: string): { name: string; repeat: number | null } | null;
```

Nunca lança exceção para entrada do usuário. Token inválido volta `valid:false`, `raw` intacto.

### 4.2 Teoria (`domain/music`)

```ts
pitchClass(p: SpelledPitch): PitchClass;
spell(pc: PitchClass, prefer: 'sharp' | 'flat', context?: Key): SpelledPitch;
transposeKey(key: Key, semitones: number): Key;          // mantém prefer
scaleDegree(key: Key, degree: number, accidental: number): SpelledPitch;
degreeToChord(ref: DegreeRef, key: Key): string;         // '5/7' -> 'A/C#'
chordToDegree(chord: string, key: Key): DegreeRef | null; // 'G/B' -> 5/7
renderToken(token, opts): { primary: string; secondary: string; warning: string | null };
```

### 4.3 Capo (`domain/music/capo.ts`)

```ts
shapeKey(sounding: Key, capo: number): Key;   // forma = tom real - capo (RN01, RN21)
soundingKey(shape: Key, capo: number): Key;   // tom real = forma + capo
validateCapo(n: number): Result<number>;      // inteiro 0..12 (RN09)
```

`shapeKey` usa aritmética módulo 12. Nunca retorna índice negativo.

### 4.4 Persistência (`domain/storage`)

```ts
// songs.ts
listSongs(filter?: { q?: string; favorite?: boolean }): Promise<Song[]>;
getSong(id: string): Promise<Song | null>;
saveSong(song: Song): Promise<Song>;          // atualiza updatedAt
deleteSong(id: string): Promise<void>;
duplicateSection(songId: string, sectionId: string): Promise<Song>;

// setlists.ts
listSetlists(): Promise<Setlist[]>;
saveSetlist(s: Setlist): Promise<Setlist>;
reorderItems(setlistId: string, orderedIds: string[]): Promise<Setlist>;

// settings.ts
getSettings(): Promise<Settings>;
saveSettings(patch: Partial<Settings>): Promise<Settings>;

// autosave.ts
createAutosave(save: () => Promise<void>, delayMs?: number): { schedule(): void; flush(): Promise<void> };
```

Regras de persistência:
- Autosave com debounce de 300 ms e flush ao sair da tela (RN10).
- Conflito no mesmo aparelho: quem tem `updatedAt` maior vence, por seção, sem apagar seção inteira (caso 9). Merge por `Section.id`.
- Nada de rede em nenhuma operação.

### 4.5 Hooks (`hooks`)

```ts
useSongs(filter): { songs; loading; error };
useSong(id): { song; update(patch); saving; error };
useSetlists(): { setlists; reorder; };
useSettings(): { settings; update };
usePerformance(songId, setlistItemId?): {
  song; soundingKey; shapeKey; capo;
  transpose(semitones: number): void;
  setKey(key: Key): void;
  setCapo(n: number): void;
  togglePrimary(): void;
  toggleLock(): void;
};
```

`transpose` no modo performance muda só a execução; gravar na música exige ação explícita (RN11, RN13, caso 7).

---

## 5. Renderização Dupla

Contrato de exibição (RN16-RN19):

```
entrada Nashville:  1      ->  1 (C)
                    5/7    ->  5/7 (G/B)
entrada acorde:      C      ->  C (1)
                    G/B    ->  G/B (5/7)
```

- `primaryDisplay` decide qual forma fica grande; a outra fica pequena ao lado (RN18, US09).
- Edição bidirecional: o campo editado por último vence. Ao editar Nashville, recalcular acorde; ao editar acorde, recalcular Nashville (RN19). Nunca sobrescrever texto sem confirmação (US02).
- Enarmonia: usar `prefer` + contexto do tom para escolher a grafia mais simples (RN08). `5/7` em D com preferência sustenidos vira `A/C#`, não `A/Db` (caso 2).
- Acorde fora da escala: `C#` em C vira `#1` (RN20, caso 3).
- Slash: fundamental e baixo transpostos separadamente (RN03, caso 3 do PRD v2).

---

## 6. Tratamento de Erros e Casos de Borda

Princípio: entrada do usuário nunca quebra a tela nem é descartada (RN12).

| Caso (PRD) | Comportamento | Onde |
|---|---|---|
| Token inválido (`9(x)`) | `valid:false`, borda vermelha, texto original mantido, resto da música funciona | `parser`, `TokenInput`, `ChordChip` |
| Capo fora de 0..12 | Rejeitar com mensagem; não salvar | `validateCapo`, `CapoStepper` |
| Capo > tom (RN09) | Ver pergunta aberta Q1. Enquanto não decidido: calcular com mod 12, nunca bloquear, exibir forma e tom real lado a lado | `capo.ts`, cabeçalho do palco |
| Entrada ambígua (`B` em C) | Maiúscula A-G = acorde | `parser/line.ts` |
| Baixo invertido | Transpor fundamental e baixo separadamente | `chord.ts` |
| Acorde não diatônico | Grau com acidente (`#1`) | `degree.ts` |
| Seção vazia | Permitida no editor, oculta no palco | `PerformanceView` |
| Nome de seção repetido | Permitido; sugerir `[REFRÃO 2]` | `section.ts`, editor |
| Repetição aninhada | Mostrar `2x`, não expandir | `SectionCard` |
| Música longa | Reduzir fonte até `minFontPx`, depois rolar | `useFitScreen` |
| Mudança de tom por seção | Nashville relativo à seção; recalcular acordes seguintes | `render.ts` |
| Capo alterado no palco | Perguntar: só execução ou salvar na música (caso 7) | `usePerformance` |
| Música duplicada no setlist | Permitida | `setlists.ts` |
| Autosave concorrente | Merge por seção, maior `updatedAt` vence | `autosave.ts` |

`useFitScreen`: mede a altura do conteúdo, reduz a fonte em passos até caber ou atingir `minFontPx` (RN23, US05).

---

## 7. Ambiente e Comandos

Sem backend e sem variáveis de ambiente obrigatórias. Nenhum segredo. Se algum dia precisar, usar `VITE_*` e nunca commitar `.env`.

Pré-requisitos: Node.js >= 20, npm >= 10.

```bash
cd /Users/lucasli/OpenBot/Shared/fluxo/notacao-musical/app
npm install
npm run dev        # desenvolvimento
npm test           # Vitest
npm run build      # build de produção (PWA)
npm run preview    # servir o build localmente
```

Dependências previstas: `react`, `react-dom`, `react-router-dom`, `idb`. Dev: `typescript`, `vite`, `@vitejs/plugin-react`, `vite-plugin-pwa`, `vitest`, `@testing-library/react`, `jsdom`.

---

## 8. Plano de Implementação

### M0 - Fundação (Dev A, bloqueia os dois)
1. Criar `app/` com Vite + React + TS, `vitest`, `vite-plugin-pwa`.
2. Criar a árvore de diretórios e `domain/model/types.ts`.
3. `package.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore`.
4. Commit inicial. Depois disso, trabalho paralelo.

### Dev A - núcleo funcional e teoria

| Etapa | Entrega | Depende de | Arquivos |
|---|---|---|---|
| A1 | Notas, pitch class, enarmonia, escala, tom | M0 | `domain/music/notes.ts`, `key.ts`, `scale.ts`, `spell.ts` |
| A2 | Grau <-> nota, acorde <-> grau, capo | A1 | `domain/music/degree.ts`, `chord.ts`, `capo.ts` |
| A3 | Parser: tokenizador, Nashville, acorde, linha, seção | A2 | `domain/parser/*` |
| A4 | Renderização dupla + avisos | A2, A3 | `domain/music/render.ts` |
| A5 | Storage: IndexedDB, migrações, repositórios, autosave | M0 | `domain/storage/*` |
| A6 | Hooks de biblioteca, música, setlist, settings, performance | A3, A4, A5 | `hooks/*`, `features/*/use*.ts` |
| A7 | Testes de teoria e parser com fixtures do PRD | A1-A4 | `test/**` |

### Dev B - UI, design e CSS

| Etapa | Entrega | Depende de | Arquivos |
|---|---|---|---|
| B1 | Tokens de design, CSS global, tema escuro de palco | M0 | `styles/tokens.css`, `global.css` |
| B2 | AppShell, rotas, componentes base (Button, ChordChip, KeyPicker, CapoStepper, SectionCard, EmptyState) | B1 | `ui/**`, `App.tsx`, `routes.tsx`, `main.tsx` |
| B3 | Biblioteca: lista, busca, favoritos, tags, criar música | B2 (dados mock até A6) | `features/library/*.tsx`, `*.module.css` |
| B4 | Editor: seções, linhas, entrada de token, erro vermelho, edição bidirecional | B2 (contrato A3) | `features/editor/*.tsx` |
| B5 | Modo palco: tela única, fonte automática, transpor, capo, travar, alternar forma | B2 (contrato A4) | `features/performance/*.tsx`, `performance.css` |
| B6 | Setlist: criar, adicionar, reordenar, tom/capo por item | B3 | `features/setlist/*.tsx` |
| B7 | PWA: ícones, manifest, teste offline | B1-B6 | `public/icons/**`, `vite.config.ts` (manifest) |

### Integração e aceite (ambos)
1. Ligar UI aos hooks reais (A6 + B3-B6).
2. Rodar os 9 critérios de aceite do PRD e os 11 casos de borda.
3. Testar em celular e tablet, retrato e paisagem.
4. Conferir offline: instalar, desligar rede, abrir música e setlist, editar, reabrir.

Caminho crítico: M0 -> A1 -> A2 -> A3 -> A4 -> A6 -> integração.
Dev B nunca fica bloqueado: usa contratos e dados mock até A6 existir.

---

## 9. Perguntas Abertas (não inventar)

- **Q1 - RN09 "capo acima do tom":** o PRD pede aviso, mas o US01 mostra `C` com capo 2 normalmente. Qual é a regra real: aviso só quando o capo passa do tom em semitons, ou só quando a forma fica "abaixo" de C? Exemplo que decide: tom C, capo 2 -> forma Bb (normal) x tom C, capo 5 -> forma G.
- **Q2 - Troca de tom no palco:** gravar na música ou valer só para a execução? O caso 7 diz "perguntar", e o RN13 diz que o setlist não altera a biblioteca. Decisão padrão sugerida: só execução, com botão "salvar na música".
- **Q3 - Repetição `| 2x`:** vale para a seção inteira ou para a linha onde está escrita? O PRD diz seção (RN06); o exemplo do usuário coloca no fim de uma linha.

Enquanto não decididas: Q1 calcula com mod 12 e não bloqueia; Q2 usa só execução; Q3 trata como repetição de seção.
