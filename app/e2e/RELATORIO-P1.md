# Relatório P1: editor, setlist e biblioteca no mobile

Data: 2026-12-13
Escopo: validar a fatia P1 do Forge nos 5 viewports (360x640, 390x844, 430x932, 844x390, 932x430).
Nada do produto foi alterado. Só foi adicionado o arquivo de teste `app/e2e/p1-mobile.spec.ts`.

## Resultado geral

| Verificação | Resultado |
|---|---|
| Typecheck | passou |
| Unitários | 15 arquivos, **94/94** |
| Harness do palco aceito (`mobile.spec` + `regressao.spec`) | **100/100** (sem regressão) |
| Novo harness P1 (`p1-mobile.spec`) | **40/50** (10 falhas, 2 por viewport) |

## PASS

| Critério | Evidência |
|---|---|
| Autosave visível e correto | status `Salvo`; 3 acordes no IndexedDB; após reload, 3 chips na tela |
| Saída por link sem perda | diálogo aparece; `Ficar` mantém o texto; `Sair sem salvar`; ao reabrir, banner de rascunho e `Recuperar` devolve `xyz` |
| Rascunho sobrevive ao voltar/histórico | `history.back()` sai; `history.forward()` reabre com o rascunho recuperável |
| Setlist: override visível colapsado | resumo `Tom D · Capo 2ª` e badge `Ajuste ativo: Tom Capo`; campos ocultos; expandir mostra; `Usar original` limpa o badge |
| Setlist: sem override, sem badge | resumo `Tom C`, nenhum badge |
| Biblioteca: um destino principal | 2 músicas, 2 links de palco, hrefs únicos; título não é link; menu `⋯` com Editar/Favoritar |
| Contraste WCAG AA | axe sem violação em biblioteca, editor e setlist |
| Console limpo | zero erro nas três telas e nas interações |

## FAIL

### 1. Voltar do navegador não é bloqueado (Alto)

- Com texto não salvo e o status `Alterações não salvas` visível, `history.back()` navega direto para `/#/` e o `alertdialog` não aparece. Repetiu nos 5 viewports.
- O `useBlocker` bloqueia link interno, mas não a navegação POP do histórico neste app (hash router, Chromium).
- Não há perda de dados: o diário local preserva o texto e a recuperação funciona. O impacto é sair sem aviso, contra o requisito explícito de cobrir voltar do navegador/histórico.

### 2. Alvos de toque abaixo de 44px (Médio)

Medido em todos os viewports:

| Tela | Controle | Tamanho |
|---|---|---|
| global | link da marca "Cifras, início" | 30x30 |
| editor | `Remover linha` | 32.9x44 |
| setlist | `Subir ...` | 35x44 |
| setlist | `Descer ...` | 35x44 |
| setlist | `Remover ...` | 32.9x44 |

A altura passa (44), a largura não. O link da marca é pré-existente; os quatro botões são das telas P1. Pelo WCAG 2.5.8 (24x24) passariam, mas o critério do produto é 44x44.

## Não verificado

- Aparelho real, iOS/WebKit, PWA standalone, notch e offline.
- Comportamento do bloqueio de saída no Safari/iOS, onde o gesto de voltar pode se comportar diferente.

## Veredito

**NÃO ACEITE ainda.** O núcleo funcional da P1 está correto: autosave, nenhuma perda de rascunho (link, voltar e histórico), setlist com override visível, biblioteca com destino único, contraste e console limpos. O palco aceito continua 100/100.

Duas pendências impedem o aceite:
1. bloquear o voltar do navegador com alterações não salvas;
2. subir a largura dos 4 botões de ícone para >= 44px (e, se entrar no escopo, o link da marca).
