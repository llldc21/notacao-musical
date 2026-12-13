# PRD v2 - App de Notação Musical para Performance ao Vivo

Fonte: Product Manager (canal Notação Musical), incorporando as respostas do usuário.

## 1. Decisões Fechadas

| Ponto | Decisão |
|---|---|
| Entrada da notação | Nashville **ou** acorde. As duas são válidas. |
| Exibição | Sempre as duas formas: Nashville e acorde. |
| Capo | Informado por música. |
| Rolagem | Sem pedal e sem rolagem automática no MVP. |
| Layout | Tudo visível em uma única tela sempre que possível. |
| Compartilhar com a banda | Fora do MVP. Uso local. |

## 2. Modelo de Dados Revisado

Cada música guarda:
- `tom`: tom de execução.
- `capo`: 0 a 12, por música.
- `entrada`: `nashville` ou `acorde`.
- `entradaComCapo`: `somReal` ou `forma`. Define como ler o acorde digitado.
- `secoes`: lista ordenada de seções.
- Cada token guarda a forma canônica: grau, acidente, qualidade, extensão, baixo e o texto original.

O app não guarda duas músicas. Guarda uma notação canônica e renderiza as duas formas.

## 3. Regras de Negócio

- RN01 - Tom e capo: o tom informado é o tom de execução. Forma = tom - capo. Exibir os dois quando capo > 0.
- RN02 - Transposição: a notação Nashville é relativa. Na performance, converter cada grau para acorde do tom escolhido.
- RN03 - Acorde com baixo (slash): o baixo também é transposto e exibido separado. Ex.: `5/7` em D vira `A/C#`.
- RN04 - Qualidade e extensão: `m`, `º`, `7M`, `9`, `sus` e similares preservados exatamente.
- RN05 - Mudança de tom por seção: uma seção pode ter tom próprio.
- RN06 - Repetição: `2x` é marca de repetição; não duplicar a seção no armazenamento.
- RN07 - Nomes de seção: livres, com sugestões padrão. Não usar a letra para dividir.
- RN08 - Enarmonia: preferência por sustenidos ou bemóis; mostrar a forma mais simples.
- RN09 - Capo: inteiro 0 a 12. Capo acima do tom gera aviso, não bloqueia.
- RN10 - Offline e autosave: toda edição salva localmente. Nada depende de internet no palco.
- RN11 - Modo performance: somente leitura. Troca de tom e rolagem permitidas. Edição exige sair do modo.
- RN12 - Token inválido: marcar em vermelho e manter o texto original. Nunca descartar.
- RN13 - Setlist: cada música guarda sua escolha de tom e capo. Alterar no show não muda a biblioteca, salvo ação explícita.
- RN14 - Duplicidade: copiar uma seção cria cópia independente, com nome livre.
- RN15 - Tela do palco: fonte mínima grande, contraste alto, sem botões destrutivos ao alcance do toque.
- RN16 - Entrada em Nashville: usuário digita `1 - 4 - 5/7`; app mostra `1 (C) - 4 (F) - 5/7 (G/B)` no tom atual.
- RN17 - Entrada em acorde: usuário digita `C - F - G/B`; app converte para `1 - 4 - 5/7`.
- RN18 - Exibição dupla: toda cifra mostra a forma principal grande e a secundária pequena. Usuário escolhe qual fica grande. Ex.: `1 (C)` ou `C (1)`.
- RN19 - Edição bidirecional: editar Nashville recalcula o acorde; editar o acorde recalcula o Nashville. O último campo editado vence, sem sobrescrita silenciosa.
- RN20 - Acorde fora da escala: fundamental não diatônica recebe acidente. Ex.: `C#` em C vira `#1`.
- RN21 - Capo na entrada por acorde (capo 2):
  - entrada `somReal`: acorde digitado é o que soa. Forma = som real - capo.
  - entrada `forma`: acorde digitado é o desenho. Som real = forma + capo.
  - Exibir sempre os dois: `Tom: D · Capo: 2 · Forma: C`.
- RN22 - Capo por música: mudar o capo em uma música não altera as outras. Setlist mantém o capo da música.
- RN23 - Tela única: tentar caber a música inteira. Se não couber, reduzir a fonte até um mínimo legível e só então permitir rolagem.
- RN24 - Sem compartilhamento: MVP não envia nem recebe músicas.

## 4. Requisitos de Layout do Modo Palco

- Cabeçalho compacto: título, tom, capo e forma do capo.
- Corpo: seções na ordem, com os acordes.
- Cada acorde: forma principal grande, forma secundária menor ao lado.
- Controles mínimos: transpor +/-, capo, favoritar e travar.
- Sem menus de edição durante a performance. Sem letra no MVP.
- Orientação: retrato e paisagem.
- Prioridade: mostrar tudo antes de mostrar bonito. Fonte mínima legível e contraste alto.

## 5. Histórias de Usuário

### US01 - Cadastrar música
- Dado que estou na biblioteca, quando toco em "Nova música", então informo título, artista, tom e capo e ela aparece na lista.
- Dado capo 2 e tom C, então vejo "Tom: C · Capo: 2ª casa · Forma: Bb".

### US02 - Escrever notação por seções
- Dado que estou no editor em C, quando digito `1 - 4 - 5`, então vejo `1 (C) - 4 (F) - 5 (G)`.
- Dado que digito `C - F - G/B`, então vejo `1 (C) - 4 (F) - 5/7 (G/B)`.
- Dado que corrijo `G/B` para `Am`, então o Nashville é recalculado e o texto original não é apagado sem confirmação.

### US03 - Transpor ao vivo
- Dado C com capo 2, quando mudo para D, então acordes passam para D, forma passa a C, Nashville não muda.

### US04 - Capo por música
- Dado música A com capo 2 e B com capo 0, então cada uma mantém seu capo.

### US05 - Modo performance / tela única
- Dado que a música cabe na tela, então o modo palco mostra todas as seções sem rolagem.
- Dado que não cabe, então reduz a fonte até o mínimo legível e permite rolagem manual.
- Dado modo performance ativo, então esconde edição e menus; toque duplo em acorde não edita nada.

### US06 - Montar setlist
- Dado setlist "Culto domingo" com três músicas, então consigo reordenar e cada música mantém tom e capo.

### US07 - Repetir seções
- Dado seção com `| 2x`, então a tela mostra a repetição e a seção existe uma única vez nos dados.

### US08 - Usar offline
- Dado que já abri o app, quando fico sem rede, então abro músicas e setlists e as edições ficam salvas.

### US09 - Alternar a forma principal
- Dado modo palco, quando alterno a exibição, então a outra forma continua visível, menor.

## 6. Casos de Borda

1. Capo maior que o tom: aviso e forma enarmônica mais simples.
2. Acorde digitado não existe no tom: converter para grau com acidente, sem erro.
3. Acorde com baixo invertido: transpor fundamental e baixo separadamente.
4. Entrada ambígua, como `B` em tom C: interpretar como acorde, não como número.
5. Música longa: reduzir fonte; se ainda não couber, rolar sem esconder seções.
6. Mudança de tom por seção: Nashville relativo à nova seção e acordes recalculados.
7. Capo alterado no show: perguntar se vale só para a execução ou para a música salva.
8. Token inválido: marcar aviso, preservar texto, não quebrar a tela.
9. Repetição aninhada: `2x` dentro de bloco repetido; mostrar a marca, sem expandir infinito.
10. Música duplicada no setlist: permitida.
11. Nome de seção repetido: permitido, sugerir numeração `[REFRÃO 2]`.

## 7. Premissas

- O tom informado é o tom real que soa.
- Entrada por acorde assume o acorde real (som) por padrão. Usuário pode marcar "digitei a forma com capo".
- Tela única é prioridade de leitura, não promessa para músicas muito longas.
- MVP local, sem conta e sem compartilhamento.
- Mobile-first (celular/tablet no palco).

## 8. Fora do MVP

Pedal de virada, rolagem automática, compartilhar com a banda, sincronização em nuvem, exportação/impressão, detecção por áudio, sincronização com letra, colaboração em tempo real, marketplace, metrônomo/backing track, geração por IA.

## 9. Gramática Mínima do Token

```
grau      = 1..7
acidente  = # | b        (opcional)
qualidade = m | º | + | sus | ... (opcional, entre parênteses)
extensão  = 7 | 7M | 9 | 11 | 13 ... (opcional, dentro dos parênteses)
baixo     = /grau       (opcional; aceita acidente e qualidade)
```
Exemplos aceitos: `1`, `2(m)`, `4(#)`, `b7`, `5/7`, `6(m7)`, `7(º)`, `1(7M)`.
