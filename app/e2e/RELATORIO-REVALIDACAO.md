# Revalidação da rodada estrutural do palco

Data: 2026-12-11
Escopo: revalidar a rodada do Forge (V1: barra inferior) contra o relatório anterior.
Nada do produto foi alterado por esta revalidação. Só test code foi adicionado.

## Comandos e resultado

| Verificação | Comando | Resultado |
|---|---|---|
| Typecheck | `npm run typecheck` | passou |
| Unitários | `npm test` | 14 arquivos, 89 testes, todos passando |
| Harness de aceite | `npm run test:e2e` | **55/55 passaram** (36.3s) |
| Sondas de regressão | `npx playwright test e2e/regressao.spec.ts` | **40/40 passaram** (29.5s) |

## Os 15 itens que falhavam

| Item anterior | Viewports | Antes | Agora |
|---|---|---|---|
| Controles do palco >= 56px | 5 | 48px | P (barra com 56x56) |
| Contraste WCAG AA | 5 | biblioteca 3.9:1 / 4.31:1 | P (axe sem violação) |
| Cabeçalho <= 35% | 844x390, 932x430 | 57.9% / 52.6% | P (12.6% / 11.4%) |
| Controles visíveis sem rolagem lateral | 360, 390, 430 | fora da tela | P (barra fixa) |

**15/15 confirmados corrigidos.**

Cabeçalho medido nos 5 viewports: 7.7% (360x640), 5.8% (390x844), 5.3% (430x932), 12.6% (844x390), 11.4% (932x430). Fonte mínima: acorde 37.5px, secundária 20px.

## Sondas de regressão (novas)

Arquivo `app/e2e/regressao.spec.ts`, 8 testes x 5 viewports:

| Sonda | Resultado |
|---|---|
| Nenhuma seção perdida (6 de 6) e última alcançável acima da barra/trilho | P |
| Rolagem única: janela parada, só a área do palco rola, sem scroll horizontal | P |
| Toque no capo muda só o capo (tom e trava intactos) | P |
| Travar bloqueia transpor e capo | P |
| Gaveta abre, sem ação destrutiva, favoritar não muda tom/capo | P |
| 5 controles sem sobreposição, >= 56px, dentro do viewport | P |
| Setlist: próxima/anterior preservam o item na URL | P |
| Interações sem erro de console | P |

## Regressões encontradas (revisão de código)

1. **Alto: a "Forma" sumiu do cabeçalho.** `PerformancePage.tsx:96-97` mostra só Tom e Capo. A forma (tom menos capo) aparece apenas na gaveta (`:189-190`). O PRD RN21 e a seção 4 exigem Tom, Capo e Forma sempre visíveis. Com capo > 0 o músico perde a referência do desenho no palco.
2. **Médio: o capo não desce.** `PerformancePage.tsx:218` faz `setCapo((capo + 1) % 13)`. O stepper anterior tinha − e +. Para ir de 5 para 4 são 12 toques. No palco, isso é lento e sujeito a erro.
3. **Médio (processo): o harness de aceite tem um ponto cego.** O teste "controles do palco >= 56px" mede só botões dentro de `header`; agora não há nenhum, então passa por vacuidade. A barra de 56px está coberta pela sonda de regressão, mas o critério de aceite deveria medir a barra.

## Não verificado

- Aparelho real, iOS/WebKit, PWA standalone, notch/safe area.
- Offline.
- Leitor de tela e navegação por teclado no palco.

## Veredito

- **Os 15 itens anteriores: PASS.** Nenhum continua falhando.
- **Regressões nas áreas sondadas: nenhuma medida.** Toque acidental, perda de seção, rolagem dupla, contraste e console passaram.
- **Aceite final do palco: PASS condicional.** Dois achados de produto (Forma no cabeçalho, capo sem decremento) devem ser decididos antes de fechar a rodada. Nenhum bloqueia a leitura, mas o primeiro fere requisito do PRD.
