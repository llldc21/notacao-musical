# Aceite: renomear seção

Data: 2026-12-13
Escopo: validar "renomear seção" no editor, nos 5 viewports (360x640, 390x844, 430x932, 844x390, 932x430).
Nada do produto foi alterado. Foi adicionado só `app/e2e/section-rename.spec.ts`.

## Resultado

| Verificação | Resultado |
|---|---|
| Typecheck | passou |
| Unitários | 16 arquivos, **98/98** |
| Harness existente (palco + P1) | **150/150** (nenhuma regressão) |
| Novo harness de renomear (`section-rename.spec`) | **34/40** (6 falhas) |

## PASS

| Critério | Evidência |
|---|---|
| Enter salva | título e `aria-label` atualizados; campo fecha |
| Blur salva | `Ponte` gravado no IndexedDB |
| Esc cancela | nome antigo mantido, nada gravado |
| Nome vazio mantém o antigo | `"   "` + Enter mantém `Refrão` |
| Nomes repetidos | duas seções `Parte A`, sem bloqueio |
| Persistência após reload | nome novo continua no editor |
| Refletido no palco | `PerformanceView` mostra `Refrão 2` |
| Alvos >= 44px | gatilho e campo medidos |
| Rótulos acessíveis | `aria-label` com o nome atual, `aria-expanded`, `axe` sem violação em 4 dos 5 viewports |
| Console limpo | zero erro |

Setlist: a página não exibe nome de seção, só título da música. A propagação foi verificada no palco, que é o destino do setlist.

## FAIL

### 1. Foco não volta ao gatilho depois de salvar ou cancelar (Médio, 5 viewports)

Depois do Enter e do Esc, `document.activeElement` é `BODY`, não o botão `Renomear seção`. O campo desmonta e o foco se perde. Para leitor de tela, o usuário perde a posição na página.

### 2. Cabeçalho fixo cobre botões em paisagem 844x390 (Baixo, 1 viewport)

Ao abrir o renomear, o `autoFocus` rola a página (`scrollY 264`). O cabeçalho fixo cobre parte dos botões `Som real` e `Forma com capo`: sobram 19.1px de altura visível e o `axe` acusa `target-size` com 23.2px de espaço seguro (mínimo 24px). Só acontece em 844x390; recuperável rolando.

## Não verificado

- Leitor de tela real (VoiceOver/TalkBack). Os rótulos e papéis foram checados via árvore de acessibilidade e axe.
- Aparelho real, iOS/WebKit, PWA standalone, notch e offline.

## Veredito

**Funcional: PASS.** Persistência e propagação comprovadas, sem regressão no palco ou no P1.
**Acessibilidade: FAIL.** Dois achados acima.
**Veredito final: NÃO ACEITE ainda.** Corrigir o retorno de foco é o item obrigatório; a sobreposição em paisagem é de baixa severidade.
