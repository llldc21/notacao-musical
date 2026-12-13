# Harness mobile (Playwright)

Aceite de usabilidade mobile do modo palco. Mede criterios objetivos nos 5 viewports
de `playwright.config.ts`: 360x640, 390x844, 430x932, 844x390 e 932x430.

## Rodar

```bash
npm run test:e2e
```

Relatorios: `playwright-report/` (HTML) e anexos em `test-results/`.
Evidencias de palco: `test-results/evidence/stage-<viewport>.png`.

## O que cada teste mede

| Teste | Criterio |
|---|---|
| alvos de toque | todo interativo visivel >= 44x44 CSS px |
| controles do palco | todo botao do cabecalho do palco >= 56x56 |
| contraste WCAG AA | axe-core no palco (tema escuro) e na biblioteca |
| fonte do palco | acorde principal >= 28px, forma secundaria >= 18px |
| cabecalho | <= 35% da altura do viewport |
| acao destrutiva | zero botao destrutivo no modo performance |
| scroll horizontal | largura do documento <= viewport |
| erro de console | zero `console.error` e zero `pageerror` |
| area do palco | >= 40% da altura do viewport |
| controles visiveis | nenhum controle do palco fora da tela (rolagem lateral conta como falha) |

## Dados

Cada teste cria um contexto novo e grava uma musica longa de fixture direto no
IndexedDB (`seed-song`), antes de abrir `/#/performance/seed-song`. O app usa hash
router, por isso o `#` na URL. Nada do produto e alterado.
