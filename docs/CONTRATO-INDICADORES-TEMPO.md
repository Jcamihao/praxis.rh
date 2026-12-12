# Contrato: tempo da admissão e links sem abertura

Fatia pedida pelo dono em 2026-12-09, a partir de duas ideias do relatório de tendências de RH de 2027 (Pandapé). O dono escolheu a opção B: gravar a data em que a admissão ficou completa. Acrescenta dois campos ao `GET /admissoes/inicio` (docs/CONTRATO-PAINEL-INICIO.md). Nenhuma rota nova.

## 1. Coluna nova

- `Admissao.completaEm` (`TIMESTAMP(3)`, opcional, igual a `exportadoEm`). Gravada **uma vez**, na transição para `COMPLETA`. Nunca é apagada nem reescrita.
- Único ponto de gravação: `recalcularEstado` (`backend/src/admissoes/recalcular-estado.ts`), o único caminho que leva uma admissão a `COMPLETA`. A gravação acontece na mesma instrução que muda o status, dentro da transação que já trava a admissão.
- Admissões que já estavam `COMPLETA` ou `EXPORTADA` antes da migration ficam com `completaEm` vazio. O banco não guarda quando elas ficaram completas, e inventar um valor (por exemplo `exportadoEm`) falsearia o indicador. Elas ficam fora da mediana.
- Sem retrocesso: um estado final não volta, então `completaEm` não precisa ser limpo.

## 2. Resposta: dois campos novos em `indicadores`

```json
{ "indicadores": { "abertas": 4, "comecamEm7Dias": 2, "comDocumentoParaConferir": 1, "atrasadas": 0,
                   "tempoMedianoDias": 6, "semAbrirLink": 2 } }
```

- `tempoMedianoDias`: mediana, em dias, de `completaEm - criadoEm` das admissões com `completaEm` nos últimos 30 dias (janela móvel de 30 × 24 h que termina agora, medida em instantes, não em dias civis). Vale 1 casa decimal. `null` quando nenhuma admissão se encaixa. Mediana, e não média, porque uma admissão esquecida por semanas distorce a média.
- `semAbrirLink`: número de admissões em `AGUARDANDO_CANDIDATO` cujo link nunca foi aberto e que passaram de 3 dias sem novo link.

Nenhum nome, CPF ou dado pessoal sai nesses campos.

## 3. Definições

- **Tempo da admissão** conta do cadastro até ficar completa. Inclui o tempo do candidato e o do analista. O campo não separa os dois.
- **Janela:** `completaEm` entre `agora - 30 dias` e `agora`. Constante `JANELA_TEMPO_DIAS = 30`.
- **Cálculo da mediana:** em código (função pura `medianaDeDias`), sobre as duas datas das admissões da janela, no máximo 2000 linhas, as mais recentes. Passou disso, vale a amostra mais recente. Prisma não tem percentil, e uma função pura é testável sem banco.
- **Link nunca aberto:** nenhum `LinkCandidato` da admissão tem `usadoEm`. O campo é preenchido na primeira leitura da admissão pública (`admissao-publica.service.ts`, método `ler`).
- **Sem novo link há mais de 3 dias:** nenhum link da admissão foi criado depois de `agora - 3 dias`, e a própria admissão foi criada antes disso. Se o analista reenviou o link ontem, a admissão não conta. Constante `DIAS_SEM_ABRIR_LINK = 3`.

## 4. Decisões que o dono pode reverter

1. 3 dias e 30 dias são constantes no código, sem tela de configuração. Virar configuração fica para quando alguém pedir.
2. Não entra na fila "Precisa de você" nem muda nenhuma tela de lista nesta fatia. Só o Início recebe os dois números.
3. `semAbrirLink` não mede "abriu e desistiu". `usadoEm` marca só a primeira abertura.
4. Admissões completas antes da migration não entram na mediana (seção 1).
5. Decisão do dono em 2026-12-09: link revogado e nunca aberto não protege a admissão, e admissão sem nenhum link também conta em `semAbrirLink`. Ambos precisam de ação do analista (gerar link novo).

## 5. Erros e segurança

- Sem rota nova, sem erro novo. Mesmos guardas do Início (cookie, módulo `ADMISSAO`, ADMIN e ANALISTA).
- Consultas sempre com `escritorioId` e dentro de `tenant.run` (RLS). A coluna nova herda a policy da tabela `Admissao`. O `GRANT UPDATE` é por coluna: a migration concede `UPDATE ("completaEm")` ao `praxis_rh_app`.

## 6. Plano de testes

1. Unitário: `medianaDeDias` (vazio, 1 item, par, ímpar, dias fracionados, arredondamento) e `corteSemAbrir` (fronteiras).
2. Unitário: `recalcularEstado` grava `completaEm` ao completar e não grava quando o estado não muda.
3. E2E com Postgres descartável: completar uma admissão preenche `completaEm`; o Início devolve a mediana; outro escritório não vê nem altera; link aberto, link novo e link velho decidem `semAbrirLink`.
4. Mutantes nas fronteiras (30 dias, 3 dias, `<` contra `<=`, mediana par e ímpar, gravação repetida).
5. Fusos UTC, America/Sao_Paulo e Asia/Tokyo nos testes de data.

## 7. NÃO verificado

Suíte completa do backend, repetições de 15 ou 30 vezes, e2e de MinIO e armazenamento, fusos nos e2e (só nos unitários) e a suíte RLS de cada tabela.
