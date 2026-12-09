# Revisão da folha task 12 (parte pura: holerite JSON e PDF)

**Data:** 2026-12-09. **Quem executou:** dev (haiku) no worktree `praxis-folha-task12`, branch `feat/folha-holerite-pdf`, base `develop` e11fd74. **Conferência independente:** pendente, a cargo do agente principal.

## Escopo

Só o tipo `HoleriteJson`, a validação, o escritor de PDF e o layout. Sem rota, serviço, Prisma, e2e ou Postgres: a rota e o serviço dependem das linhas da task 10, que outra sessão faz.

## Verificação (números verdes)

Suítes novas, 9 arquivos, rodadas um por vez em `--runInBand`, nos fusos UTC, America/Sao_Paulo e Asia/Tokyo. Resultado idêntico nos três fusos:

| Arquivo | Testes |
|---|---|
| holerite-validacao.spec.ts | 29 |
| formatar-dinheiro.spec.ts | 9 |
| competencia-por-extenso.spec.ts | 3 |
| texto-pdf.spec.ts | 11 |
| pdf-escritor.spec.ts | 7 |
| holerite-espaco.spec.ts | 2 |
| holerite-pdf.spec.ts | 20 |
| holerite-pdf-determinismo.spec.ts | 2 |
| holerite-pdf-golden.spec.ts | 3 |
| **Total por fuso** | **86** |

- eslint (`src/folha/pdf/`): limpo. prettier: limpo. `nest build`: ok.
- Determinismo entre processos: SHA-256 igual em dois processos `node` (via `ts-node/register/transpile-only`) e no processo de teste.
- Hashes golden (SHA-256 do PDF): simples `ddc0c72f…`, só proventos `afc0c7fe…`, líquido negativo com 40 verbas em 2 páginas `c0b69186…`.
- pypdf 7.3.1 (verificação, fora do repositório) abriu os 3 PDFs de golden: 1, 1 e 2 páginas, texto extraído bate com os valores (`R$ 1.000,00`, `-R$ 500,00`, `página 2 de 2`). A venv não existia no caminho citado no brief; foi criada no scratchpad com `pip install pypdf`.

## Mutantes (20 no total, um por vez, arquivo restaurado a cada rodada)

| # | Mutante | Arquivo | Resultado |
|---|---|---|---|
| M1 | offset do xref +1 | pdf-escritor.ts | morto (pdf-escritor.spec) |
| M2 | sem escape de `(` `)` | texto-pdf.ts | morto (texto-pdf.spec) |
| M3 | `%` do cabeçalho trocado por `//` | pdf-escritor.ts | morto (pdf-escritor.spec) |
| M4 | quebra de página com `<=` (no limite exato) | holerite-pdf.ts | **sobreviveu**; teste novo de limite exato em holerite-espaco.spec, após extrair a regra para `cabeNoEspaco`. Mutante `>` no novo arquivo: morto |
| M5 | centavos sem zero-pad | formatar-dinheiro.ts | morto (formatar-dinheiro.spec) |
| M6 | `new Date()` no trailer | pdf-escritor.ts | morto (pdf-escritor.spec) |
| M7 | sem validação do resumo | holerite-validacao.ts | morto |
| M8 | sem validação de inteiros | holerite-validacao.ts | morto |
| M9 | mês 13 aceito | holerite-validacao.ts | morto |
| M10 | guarda de CPF com limite 99 | holerite-validacao.ts | morto |
| M11 | sem total de resumo | holerite-pdf.ts | morto (holerite-pdf.spec); rodado de novo após a extração |
| M12 | sem título "Código" | holerite-cabecalho.ts | morto (holerite-pdf.spec) |
| M13 | reticências fora do limite (-1) | texto-pdf.ts | morto (texto-pdf.spec) |
| M14 | negrito sem fator 1,25 | metricas-helvetica.ts | morto (texto-pdf.spec) |
| M15 | caractere fora do WinAnsi passa | texto-pdf.ts | morto (texto-pdf.spec) |
| M16 | sem separador de milhar | formatar-dinheiro.ts | morto (formatar-dinheiro.spec) |
| M17 | sinal de -0,01 perdido | formatar-dinheiro.ts | morto (formatar-dinheiro.spec) |
| M18 | sem aviso de líquido negativo | holerite-resumo.ts | morto (holerite-pdf.spec) |
| M19 | líquido não conferido | holerite-validacao.ts | morto |
| M20 | quebra de linha perde linha | metricas-helvetica.ts | morto (texto-pdf.spec) |

- **Mortos:** 20 de 20 (M4 morto só após o teste novo).
- **Sobreviventes com teste novo:** M4 (holerite-espaco.spec, limite exato).
- **Equivalentes:** nenhum identificado.

## Desvios e decisões

- Validação mais estrita que o brief em dois pontos: CPF mascarado com 11 dígitos somados (inclusive com pontuação, como `123.456.789-09`) é recusado; verba com `valor` negativo é recusada (negativo vira DEDUCAO).
- Métrica Helvetica: larguras AFM para ASCII; acento usa a letra base; caractere fora do conjunto usa largura padrão 556. Negrito usa fator 1,25 (conservador: o maior quociente real entre negrito e regular é próximo de 1,25 em l, i, f, t). Aproximação documentada, não métrica exata.
- Paginação: bloco de totais é um elemento inteiro (não quebra no meio). Cabeçalho de colunas repetido em toda página. Com 1 linha por verba, a 33ª verba já leva a totais para a página 2.
- `pdfHolerite` valida antes de montar; erro `holerite invalido` sem eco de dado.

## Incidente registrado

Uma rodada de mutante restaurou `holerite-pdf.ts` com `git checkout --` e apagou a edição ainda não commitada (extração de `cabeNoEspaco`). Corrigido e reaplicado antes do commit `dd9c196`; testes rodados de novo depois. O restauro dos mutantes passou a salvar o conteúdo original e regravá-lo.

## NÃO verificado

- Repetição 15x e 30x: os testes são determinísticos (sem tempo, sem aleatoriedade); não há teste intermitente conhecido.
- Abertura em visualizador real (Acrobat, navegador, Poppler): só pypdf. Acentos e layout fino visual não foram vistos em imagem.
- Suíte completa do backend e e2e: não rodados (regra de execução leve e escopo).
- Rota, serviço, auditoria LEU, `?formato=pdf` e `Cache-Control: no-store`: fora desta parte.
- `graphify update .` rodou (AST, sem LLM). Saída `graphify-out/` ficou sem commit por ser gerada.


## Rodada 2 (revisão sonnet: 6 médios e itens de baixo)

**Data:** 2026-12-09. **Executou:** dev (haiku) no mesmo worktree e branch. Conferência independente pendente do agente principal.

### Commits da rodada 2 (em ordem)

- `9800755` feat(folha): limites de entrada e CPF mascarado no holerite
- `77f517f` refactor(folha): escritor de PDF monta por partes e recusa fora de latin1
- `2b19a5e` fix(folha): mapeia typografia Unicode para WinAnsi no PDF
- `c945e8f` fix(folha): metrica real da Helvetica-Bold no alinhamento e na quebra
- `ce28b07` feat(folha): cabecalho cabe na largura e verba nunca sai da folha
- `445da7a` test(folha): injecao, determinismo com TZ e LANG, meses e texto dentro da folha
- `9c607dc` fix(folha): formatarReais recusa valor nao inteiro
- `e49f2c0` test(folha): fontes e MediaBox do escritor com valor literal
- `10f58ea` test(folha): mutantes de evento, total estourado e Kids
- docs desta rodada: contrato 10-D e este bloco (hash no log após o commit)

### Itens da revisão e como foram cobertos

- **M1** codigo com 12 caracteres (recusado acima); verba que não cabe em página vazia lança `holerite invalido` (`Paginacao`, classe própria em `holerite-paginacao.ts`).
- **M2** limites: nome 120, cargo 80, matrícula 20, CNPJ 18. Cabeçalho corta com `...` para caber em 515 pt (`ajustarAoLargura`). Contrato 10-D diz o que é recusado e o que é cortado.
- **M3** Helvetica-Bold por tabela AFM (95 ASCII). Fator 1,25 removido: não é mais usado nem na quebra. Testes com largura somada à mão e x final de Líquido, Total de proventos e Total de descontos dentro de 0,5 pt de 555.
- **M4** CPF: regex `^\*{3}\.\d{3}\.\d{3}-\*{2}`. O projeto não tem máscara de CPF; o único padrão de máscara existente é o de e-mail (`mensageria/mascara.ts`, `j***@g***.com`). Escolhi a forma do pedido e registro que não há padrão de CPF no projeto para copiar.
- **M5** no máximo 300 verbas (teste 300 ok, 301 recusado). Escritor monta por partes com `Buffer.concat`.
- **M6** WinAnsi: € 0x80, … 0x85, ‘ 0x91, ’ 0x92, “ 0x93, ” 0x94, • 0x95, – 0x96, — 0x97. Teste antigo que cravava € como `?` foi atualizado.
- **Baixo:** `null`/campo faltando/tipo errado → `holerite invalido`; `formatarReais` recusa não inteiro, NaN e Infinity; `escreverPdf` recusa caractere acima de 0xFF; bases negativas recusadas; teste de injeção (`) Tj`, `endstream`, `endobj`, `%%EOF`) com xref e contagem de objetos iguais ao caso limpo.
- **Testes faltantes:** Length com acento (byteLength), Kids e Count em 1, 2 e 3 páginas (e Kids apontando para objetos /Type /Page), 12 meses, evento inválido, bases fracionárias, \r \t \0 e 0x7F-0x9F, nenhum Td fora de 0..595 x 0..842 nos goldens e em 300 verbas, determinismo com TZ e LANG diferentes entre processos.

### Hashes golden: o que mudou e por quê

| Golden | Rodada 1 | Após c1 (limites/CPF) | Após c4 (Helvetica-Bold) | Final |
|---|---|---|---|---|
| simples | ddc0c72f… | 5fb6cf08… | 8da909a3… | 8da909a3… |
| só proventos | afc0c7fe… | 22e6f4b9… | 89df5cfc… | 89df5cfc… |
| líquido negativo, 40 verbas | c0b69186… | 9b2c15bb… | b45d432e… | b45d432e… |

- **c1 (CPF e fixture):** a fixture passa a usar o CPF no formato do projeto (`***.123.456-**`) e base IRRF sem negativo (`Math.max(0, …)`). Mudança de dado de entrada, não de código. Simples e só proventos mudam por causa do CPF; negativo-40 muda pelo CPF e pela base IRRF.
- **c2 (escritor por partes):** hashes idênticos. Refatoração sem mudar bytes.
- **c3 (WinAnsi):** hashes idênticos (nenhum caractere mapeado nos goldens).
- **c4 (Helvetica-Bold):** muda o x dos textos em negrito alinhados à direita (Líquido, título Proventos e Descontos) porque a largura do AFM difere do fator 1,25 antigo. Nenhum outro operador foi comparado byte a byte com a versão anterior; a frase "demais bytes iguais" do corpo do commit de c4 é mais forte do que o que foi verificado.
- **c5 (cabeçalho):** hashes idênticos (nenhum cabeçalho dos goldens passa de 515 pt).
- **formatarReais:** hashes idênticos.

### Mutantes, rodada 2

Um por vez. Arquivo restaurado a cada rodada pelo conteúdo salvo (`write`), não por `git checkout`. **Incidente:** uma rodada que estourou o tempo de script deixou o mutante A (Kids) aplicado em `pdf-escritor.ts`. Conferido pelo `git status` e `git diff`, o único diff era esse mutante; restaurado com `git checkout` porque o arquivo estava commitado e sem edição pendente. Nenhum outro arquivo foi afetado.

| # | Mutante | Arquivo | Resultado |
|---|---|---|---|
| A | Kids: `indice * 2` → `indice` | pdf-escritor.ts | sobreviveu (contagem de refs batia); morto após teste de Kids → /Type /Page |
| B | Count n+1 | pdf-escritor.ts | morto |
| C | F1 ↔ F2 | pdf-escritor.ts | morto |
| D | MediaBox 841 | pdf-escritor.ts | morto (teste de MediaBox literal) |
| E | bases.irrf fora da validação | holerite-validacao.ts | morto |
| F | evento sem verificação | holerite-validacao.ts | sobreviveu (resumo pegava o caso); morto após teste de evento com valor zero |
| G | CPF com 2 dígitos no meio (11→10) | holerite-validacao.ts | morto |
| H | março → marco | competencia-por-extenso.ts | morto |
| I | negrito sem tabela própria (usa regular) | metricas-helvetica.ts | morto |
| J | codigo sem limite | holerite-validacao.ts | morto |
| M1 | xref offset +1 | pdf-escritor.ts | morto |
| M2 | sem escape de `(` `)` | texto-pdf.ts | morto |
| M3 | `%` → `//` no cabeçalho | pdf-escritor.ts | morto |
| M4 | quebra de página com `>` no limite | holerite-espaco.ts | morto |
| M5 | centavos sem zero-pad | formatar-dinheiro.ts | morto |
| M6 | `new Date()` no trailer | pdf-escritor.ts | morto |
| M7 | sem validação do resumo | holerite-validacao.ts | morto |
| M8 | sem inteiro seguro no proventos do resumo | holerite-validacao.ts | sobreviveu (bases pegavam o caso); morto após teste de total estourado com líquido seguro |
| M9 | mês 13 aceito | holerite-validacao.ts | morto |
| M10 | guarda de CPF (limite 99 de dígitos) | — | reformulado: a regra de CPF agora é a regex (mutante G) |
| M11 | sem total de resumo | holerite-pdf.ts | morto |
| M12 | sem título "Código" | holerite-cabecalho.ts | morto |
| M13 | reticências com limite -1 | texto-pdf.ts | morto |
| M14 | negrito com fator | — | substituído por I |
| M15 | caractere acima de 0xFF passa | texto-pdf.ts | morto |
| M16 | sem separador de milhar | formatar-dinheiro.ts | morto |
| M17 | sinal de -0,01 perdido | formatar-dinheiro.ts | morto |
| M18 | sem aviso de líquido negativo | holerite-resumo.ts | morto |
| M19 | líquido não conferido | holerite-validacao.ts | morto |
| M20 | quebra de linha perde linha | metricas-helvetica.ts | morto |

- **Mortos:** 28 de 28 mutantes aplicáveis (10 da rodada 2 + 18 da rodada 1; M10 e M14 foram reformulados e não contam).
- **Sobreviventes com teste novo:** A, F, M8 (3 casos, cada um com teste novo).
- **Equivalentes:** nenhum identificado. M8 seria equivalente se o total de proventos fosse sempre seguro, mas o teste mostrou que não é.

### NÃO verificado (rodada 2)

- Abertura em visualizador real: só pypdf (texto e contagem de páginas dos 3 goldens).
- Layout visual de valores alinhados: testado por coordenadas, não por imagem.
- Overflow de valores muito grandes: um valor de 13 caracteres à direita da coluna de descrição pode invadir a coluna quando o texto é longo; não coberto por teste.
- Repetição 15x/30x: testes determinísticos, sem repetição.
- Suíte completa do backend e e2e: fora do escopo desta parte.
- Os testes de injeção, determinismo entre processos com TZ/LANG, Kids/Count e alinhamento passaram na primeira execução (não foram vistos vermelhos antes); a checagem vem dos mutantes que eles matam.
