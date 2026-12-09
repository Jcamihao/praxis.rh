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
