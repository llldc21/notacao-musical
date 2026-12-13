# Aceite final: renomear seção

Data: 2026-12-13
Escopo: revalidar "renomear seção" depois da correção do Forge, nos 5 viewports (360x640, 390x844, 430x932, 844x390, 932x430).
Nada do produto foi alterado nesta revalidação.

## Resultado

| Verificação | Resultado |
|---|---|
| Typecheck | passou |
| Unitários | 16 arquivos, **98/98** |
| Harness completo (palco + P1 + renomear) | **190/190** nos 5 viewports |
| Harness de renomear | **40/40** |
| Sonda manual fora da suíte | retorno de foco OK nos 5 viewports; axe sem violação; console limpo |

## Achados anteriores: corrigidos

### 1. Foco volta ao gatilho (Médio, 5 viewports) - CORRIGIDO

Sonda manual com uma seção (`Refrão`) em cada viewport:

| Ação | `document.activeElement` |
|---|---|
| Enter salva | `BUTTON` `Renomear seção Refrão A` |
| Esc cancela | `BUTTON` `Renomear seção Refrão A` |
| Blur por toque em `Som real` | `Som real`, sem puxar o foco de volta |

Com duas seções, o Enter e o Esc na segunda devolvem o foco ao gatilho dela (`Renomear seção Ponte 2`), não ao da primeira. O nome salvo no blur foi confirmado no título.

### 2. Sobreposição em 844x390 (Baixo) - CORRIGIDO

Ao abrir o campo, o cartão da seção para abaixo do cabeçalho fixo:

- Cabeçalho termina em `y=57`; campo começa em `y=149`, visível.
- `Som real` e `Forma com capo` saem inteiros da tela (sem faixa parcialmente coberta).
- `axe` (WCAG 2.0/2.1/2.2 AA, incluindo `target-size`): **zero violação nos 5 viewports**.
- Sem overflow horizontal em nenhum viewport.
- Console sem erro.

## PASS

| Critério | Evidência |
|---|---|
| Enter salva | título, `aria-label` e IndexedDB atualizados |
| Blur salva | nome gravado; foco fica no controle tocado |
| Esc cancela | nome antigo mantido, nada gravado |
| Nome vazio mantém o antigo | `"   "` + Enter mantém o nome |
| Nomes repetidos | duas seções com o mesmo nome, sem bloqueio |
| Persistência após reload | nome novo continua no editor |
| Refletido no palco | `PerformanceView` mostra o nome novo |
| Alvos ≥ 44px | gatilho, campo e botões do setlist |
| Rótulos acessíveis | `aria-label` com o nome atual, `aria-expanded` |
| Console limpo | zero erro |

## Não verificado

- Leitor de tela real (VoiceOver/TalkBack). Rótulos e papéis foram checados via árvore de acessibilidade e axe.
- Aparelho real, iOS/WebKit, PWA standalone, notch e offline. O e2e é Chromium headless.

## Veredito

**ACEITE.** Os 2 achados foram corrigidos, o harness de renomear passou 40/40 e o completo 190/190, sem regressão no palco ou no P1.
