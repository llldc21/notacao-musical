# Veredito final de aceite: palco mobile

Data: 2026-12-11
Escopo: última rodada do Forge, após as 3 pendências da revalidação anterior.
Nenhum comportamento do produto foi alterado por esta revalidação.

## Resultado

| Verificação | Comando | Resultado |
|---|---|---|
| Typecheck | `npm run typecheck` | passou |
| Unitários | `npm test` | 14 arquivos, **90/90** |
| Harness completo | `npm run test:e2e` | **100/100** nos 5 viewports (60 de aceite + 40 de regressão) |

Viewports: 360x640, 390x844, 430x932, 844x390, 932x430.

## Os 3 achados: confirmados corrigidos

1. **Forma no cabeçalho: P.** `PerformancePage.tsx:99` renderiza `Tom`, `Capo` e `Forma` na mesma linha. Teste e2e novo confere o texto e que nenhum item passa da borda da tela. Alturas: 7.7% / 5.8% / 5.3% / 12.6% / 11.4% (limite 35%).
2. **Capo com decremento: P.** O botão de capo (56px) abre um mini stepper com `Diminuir capo` e `Aumentar capo` de 48px, limites 0..12, ambos desabilitados quando travado (`PerformancePage.tsx:234-262`). Teste cobre ida e volta e confere que o tom não muda.
3. **Teste sem vacuidade: P.** O critério de 56px mede `nav[aria-label="Controles do palco"]` com guarda `controls.length >= 5` (`e2e/mobile.spec.ts`). O critério de controles visíveis também mede a barra, não o header. Verificado no código, não só no resultado.

## Matriz de critérios

| Critério | 5 viewports |
|---|---|
| Alvos de toque >= 44px | P |
| Controles do palco >= 56px (barra, com guarda) | P |
| Cabeçalho <= 35% | P |
| Controles visíveis sem rolagem lateral | P |
| Fonte do palco (acorde 37.5px, secundária 20px) | P |
| Contraste WCAG AA (palco e biblioteca) | P |
| Zero ação destrutiva no palco | P |
| Sem scroll horizontal da página | P |
| Sem erro de console | P |
| Área do palco >= 40% | P |
| Cabeçalho com Tom, Capo e Forma sem corte | P |

## Regressões procuradas

| Área | Sonda | Resultado |
|---|---|---|
| Toque | capo muda só o capo; travar bloqueia transpor/capo; controles sem sobreposição | P |
| Layout | 6/6 seções, última alcançável, rolagem única, paisagem sem sobreposição do trilho | P |
| Contraste | axe-core no palco e na biblioteca | P |
| Setlist | anterior/próxima preservam o item na URL | P |
| Console | zero erro durante as interações | P |

Nenhuma regressão medida.

## Ressalvas

- Os botões do mini stepper de capo têm 48px. Atendem ao mínimo de 44px pedido para o stepper, mas ficam abaixo dos 56px da barra principal.
- O rodapé do relatório do Forge diz "55 de aceite + 45 de regressão". A contagem real é **60 de aceite + 40 de regressão** (12 e 8 testes x 5 viewports). O total de 100 está correto.
- Não verificado: aparelho real, iOS/WebKit, PWA standalone, notch e offline. O e2e é Chromium headless.

## Veredito

**ACEITE.** Os 3 achados estão fechados, o harness mede a barra de verdade, e não há regressão medida nas áreas de toque, layout, contraste, setlist ou console. O aceite vale para o escopo automatizado em Chromium; aparelho real e iOS seguem como validação separada.
