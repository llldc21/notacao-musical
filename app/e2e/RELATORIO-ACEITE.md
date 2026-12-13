# Relatório de aceite mobile do palco

Data: 2026-12-11
Comando: `npm run test:e2e` (Playwright 1.66, Chromium headless, Vite dev em `localhost:5199`)
Resultado: **40 passaram, 15 falharam** em 55 testes (11 critérios x 5 viewports).

Viewports: 360x640, 390x844, 430x932 (retrato); 844x390, 932x430 (paisagem).

Legenda: P = passou, F = falhou.

| Critério | 360x640 | 390x844 | 430x932 | 844x390 | 932x430 |
|---|---|---|---|---|---|
| Alvos de toque >= 44px | P | P | P | P | P |
| Controles do palco >= 56px | F | F | F | F | F |
| Contraste AA no palco | P | P | P | P | P |
| Contraste AA na biblioteca | F | F | F | F | F |
| Fonte do palco (acorde >= 28, secundária >= 18) | P | P | P | P | P |
| Cabeçalho <= 35% da altura | P | P | P | F | F |
| Zero ação destrutiva no palco | P | P | P | P | P |
| Área do palco >= 40% da altura | P | P | P | P | P |
| Controles visíveis sem rolagem lateral | F | F | F | P | P |
| Sem scroll horizontal da página | P | P | P | P | P |
| Sem erro de console | P | P | P | P | P |

## Evidências medidas

### Cabeçalho (% da altura)

- 360x640: 33.7%
- 390x844: 25.5%
- 430x932: 23.1%
- 844x390: **57.9%**
- 932x430: **52.6%**

### Fonte do palco (música longa, piso do auto-ajuste)

- Acorde principal: 37.5px (mínimo exigido 28px).
- Forma secundária: 20px (mínimo exigido 18px).
- Igual nos 5 viewports.

### Controles do palco (390x844)

Todos 48px de altura, abaixo dos 56px aceitos:

- Favoritar: 100.1x48px
- Travar: 65.8x48px
- Transpor −: 46.1x48px
- Transpor +: 46.1x48px
- Capo −: 48x48px
- Capo +: 48x48px
- Alternar forma: 151.8x48px

### Controles fora da tela em retrato (390x844)

- "Aumentar capo": borda direita em 405px (viewport 390px).
- "Alternar qual forma fica grande": borda direita em 568px.

A faixa de controles tem rolagem horizontal; os controles ficam escondidos.

### Contraste na biblioteca (axe-core, WCAG AA)

- Link "Setlists": 3.9:1 (`#6c6c70` sobre `#dedee4`, 14px). Mínimo 4.5:1.
- Metadados da música (2 nós): 4.31:1 (`#6c6c70` sobre `#e9e9eb`, 12px). Mínimo 4.5:1.

O palco escuro não teve violação de contraste.

## Falhas priorizadas

1. **Alto: cabeçalho domina o palco em paisagem.** 57.9% em 844x390 e 52.6% em 932x430. Sobra pouco espaço para os acordes. Correção: layout de paisagem próprio, com cabeçalho compacto e controles laterais ou barra inferior.
2. **Alto: controles do palco com 48px, não 56px.** Critério aceito para uso no palco. Todos os botões do cabeçalho falham; transpor tem 46.1px de largura.
3. **Alto: controles escondidos em retrato.** Capo + e alternar forma ficam fora da tela em 360, 390 e 430. Sem indicação de rolagem. Correção: barra inferior com os 4 controles principais sempre visíveis.
4. **Médio: contraste AA na biblioteca.** Link de navegação 3.9:1 e metadados 4.31:1. O palco está correto. Correção: escurecer `--text-secondary` no tema claro ou clarear os fundos.

## Cobertura do harness

- Arquivos: `playwright.config.ts`, `e2e/mobile.spec.ts`, `e2e/README.md`.
- Script: `npm run test:e2e`.
- Dependências de desenvolvimento: `@playwright/test`, `@axe-core/playwright`.
- Fixture: música longa gravada no IndexedDB; URL `/#/performance/seed-song`.
- Evidência visual: `test-results/evidence/stage-<viewport>.png`.
- Relatório HTML: `playwright-report/`.

## Não verificado

- Aparelho real e iOS Safari/WebKit (só Chromium headless).
- PWA standalone com service worker e safe areas com notch.
- Offline (fora deste escopo de critérios).
- O harness roda no servidor de desenvolvimento do Vite, não no build de produção.

## Estado do app

- `npm run typecheck`: passou.
- `npm test`: 12 arquivos, 84 testes, todos passando.
- Nenhum comportamento do produto foi alterado por este trabalho.
