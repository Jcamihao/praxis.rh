# Contrato de Ponto e Banco de horas (backend)

Fatia pedida pelo dono em 2026-12-05; em 2026-12-05 o dono confirmou: **o Ponto tem banco de horas** e deve seguir o design aprovado (`frontend/design/ref-dashboard/HANDOFF-DESIGN.md`, telas Ponto e Início). Só backend. **Depende de Pessoas** (`Vinculo`) e de **Férias** (`Ausencia`): começa só com as duas mergeadas na `develop`.

## 1. Módulo

Chave `PONTO` em `MODULOS`, com migration que amplie o CHECK; exige `PESSOAS` ligado (409 ao ligar sem ele e ao desligar `PESSOAS` com `PONTO` ligado), no mesmo desenho de `FERIAS`. Toda rota com `@RequerModulo('PONTO')`. `criar-escritorio` não liga `PONTO`.

## 2. Escopo e limite legal

Registro **interno e manual** de jornada, lançado pelo analista a partir do que o escritório recebe. **Não é REP nem ponto homologado** (Portaria MTP 671/2021): sem geolocalização, biometria nem relógio do colaborador. Banco de horas é saldo **gerencial**: não calcula adicional noturno, hora extra com percentual, DSR nem reflexos (isso é Folha, depois), e não substitui acordo ou convenção coletiva. O dono decide depois se isso vira marcação própria (exige análise jurídica).

## 3. Modelo

- **`JornadaVinculo`**: `vinculoId` (chave, FK composta), `escritorioId` (RLS ENABLE+FORCE), `entradaPrevistaMin` (minutos desde 00:00, padrão 540 = 09:00), `jornadaDiariaMin` (padrão 480, de 60 a 720), `diasUteis` (máscara de 7 bits, domingo=bit 0; padrão segunda a sexta), `atualizadoEm`. Sem linha = padrão (não precisa criar para todos).
- **`MarcacaoPonto`**: `id`, `escritorioId` (RLS), `vinculoId` (FK composta), `dia` (@db.Date, dia civil de São Paulo), `entrada`, `saidaIntervalo`, `retornoIntervalo`, `saida` (cada uma `smallint` de minutos desde 00:00, **nulos permitidos** exceto `entrada`; ordem crescente: entrada < saidaIntervalo < retornoIntervalo < saida; intervalo exige as duas pontas ou nenhuma; `saida` nula = dia em aberto), `observacao` (opcional, até 300, **cifrada**, AAD `MarcacaoPonto|observacao|<id>|<escritorioId>`), `origem` (`MANUAL | AJUSTADA`), `criadoPorId`, `criadoEm`, `atualizadoEm`. Único `(escritorioId, vinculoId, dia)`. Sem turno que vira a meia-noite nesta fatia (400).
- **`AjusteBancoHoras`**: `id`, `escritorioId` (RLS), `vinculoId`, `dia` (@db.Date), `minutos` (inteiro, diferente de zero, de -720 a 720; positivo credita, negativo debita/compensa), `motivo` (1 a 200, **cifrado**, AAD `AjusteBancoHoras|motivo|<id>|<escritorioId>`), `criadoPorId`, `criadoEm`. Só INSERT e DELETE (sem UPDATE: corrige-se apagando e lançando de novo, com auditoria).
- **`DiaNaoUtil`** (feriados e pontes do escritório): `id`, `escritorioId` (RLS), `dia` (@db.Date), `nome` (1 a 80, texto simples), único `(escritorioId, dia)`.
- **`LembretePonto`**: `escritorioId` (RLS), `vinculoId`, `dia`, `lembradoEm`, `lembradoPorId`; único `(escritorioId, vinculoId, dia)`.
- Grants mínimos ao `praxis_rh_app` (UPDATE só nas colunas editáveis de cada tabela); testes de catálogo de RLS e grants nos moldes de `test/lembretes-rls.e2e-spec.ts` e `test/grants.e2e-spec.ts`.

## 4. Regras de cálculo (funções puras, testadas)

- **Atraso do dia** = `entrada - entradaPrevistaMin`, só se positivo (sem tolerância). Situação do dia: `ATRASADO` se atraso > 0; `PRESENTE` se tem entrada sem atraso; `EM_FERIAS` se há `Ausencia` FERIAS não cancelada cobrindo o dia; `AUSENTE` se dia útil de hoje sem entrada e sem ausência de férias (inclui atestado, licença e falta).
- **Atraso só em dia de trabalho** (2026-12-28): folga, `DiaNaoUtil`, ausência efetiva (inclusive `FALTA`) e dia fora do vínculo não contam atraso, mesmo com batida.
- **Aviso prévio trabalhado** (decisões 16 e 21, `docs/DECISOES-DO-DONO.md`): com `DUAS_HORAS_POR_DIA`, a jornada do dia de trabalho cai 120 min e o atraso só conta o que passar de 2 h; com `SETE_DIAS_CORRIDOS`, os 7 últimos dias corridos são abonados (sem pendência, débito ou atraso). Vale para saldo do banco, saldo do mês, pendências, painel e atraso.
- **Trabalhado** (marcação completa) = `(saida - entrada) - (retornoIntervalo - saidaIntervalo)`, intervalo zero se não houver. Dia em aberto, só para **hoje**: usa `agora` (relógio injetável nos testes) em vez de `saida`.
- **Dia útil do vínculo** = bit do dia da semana ligado em `diasUteis`, não é `DiaNaoUtil` e não está coberto por `Ausencia` não cancelada (FERIAS, LICENCA, ATESTADO e FALTA justificada contam como coberto; FALTA vira pendência? **não**: FALTA registrada é ausência e não gera pendência nem débito).
- **Saldo do banco** (vínculo) = soma, sobre marcações **completas** (com `saida`), de `trabalhado - jornadaDiariaMin` quando o dia é útil, ou de `trabalhado` inteiro quando não é útil (fim de semana ou feriado trabalhado vira crédito), mais a soma dos `AjusteBancoHoras`. Contagem começa na `dataAdmissao` do vínculo. **Dia útil sem marcação NÃO entra no saldo: vira pendência** até alguém lançar a marcação ou uma ausência.
- **Pendência de ponto** = dia útil, anterior a hoje, dentro dos últimos 30 dias e depois da `dataAdmissao` (e até a `dataDesligamento`), sem marcação completa, sem ausência cobrindo e sem `DiaNaoUtil`. Dia em aberto (entrada sem saída) de dia passado também é pendência.
- Todos os dias civis no fuso America/Sao_Paulo; minutos como inteiros; nada de float.

## 5. Rotas (ADMIN e ANALISTA; `no-store`; rotas fixas antes das dinâmicas)

| Rota | Corpo / query | Resposta |
|---|---|---|
| `GET /ponto/hoje` | `empresaClienteId?` | 200 `{ data, entradas, atrasos, ausentes, emFerias, pendencias, bancoEquipeMin, itens: [{ vinculoId, situacao, entrada, saidaIntervalo, retornoIntervalo, saida, atrasoMin, trabalhadoHojeMin }] }` só vínculos ATIVOS, só ids (nomes vêm de Pessoas) |
| `GET /ponto/pendencias` | `empresaClienteId?` | 200 `{ itens: [{ vinculoId, dia, lembrado: boolean }] }` até 200, mais recente primeiro |
| `POST /ponto/pendencias/:vinculoId/:dia/lembrar` | vazio | 200 `{ lembrado: true }` (idempotente; registra `LembretePonto`; **não envia nada**: sem infraestrutura de aviso; o front mostra "Lembrado") |
| `GET /ponto/banco-horas` | `empresaClienteId?` | 200 `{ equipeMin, itens: [{ vinculoId, saldoMin }] }` ordenado por saldo desc |
| `GET /ponto/feriados` / `POST /ponto/feriados` / `DELETE /ponto/feriados/:id` | `ano?` / `{ dia, nome }` / — | 200 lista / 201 / 204 |
| `GET /ponto/:vinculoId/jornada` / `PUT /ponto/:vinculoId/jornada` | — / `{ entradaPrevista: "HH:MM", jornadaDiariaMin, diasUteis: number[] }` (0 a 6) | 200 jornada (padrão se não houver linha) |
| `GET /ponto/:vinculoId` | `mes=AAAA-MM` | 200 `{ dias: DTO[], trabalhadoMin, saldoMesMin, saldoBancoMin, pendencias: string[] }` |
| `PUT /ponto/:vinculoId/:dia` | `{ entrada, saidaIntervalo?, retornoIntervalo?, saida?, observacao?, ajustada?: boolean }` (cria ou substitui o dia, idempotente; `ajustada: true` grava origem AJUSTADA) | 200 DTO |
| `DELETE /ponto/:vinculoId/:dia` | — | 204 (idempotente; é o "Desfazer") |
| `GET /ponto/:vinculoId/banco-horas/ajustes` / `POST ...` / `DELETE /ponto/:vinculoId/banco-horas/ajustes/:id` | — / `{ dia, minutos, motivo }` / — | 200 lista / 201 / 204 |

DTO de marcação: `{ vinculoId, dia, entrada: "HH:MM", saidaIntervalo, retornoIntervalo, saida (HH:MM|null), atrasoMin, trabalhadoMin|null, origem, observacao: string|null, atualizadoEm }`.

## 6. Regras de erro

- Dia no futuro: 400. Dia fora do vínculo (antes da admissão ou depois do desligamento): 400. Dia coberto por ausência não cancelada (FERIAS, LICENCA, ATESTADO): 409 texto fixo (se `FERIAS` estiver desligado, sem checagem). Marcação em dia não útil é permitida (vira crédito).
- 400 com texto fixo em português, sem ecoar o valor: hora fora de 00:00 a 23:59, ordem inválida, intervalo incompleto, mês inválido, jornada fora da faixa, `minutos` zero ou fora da faixa, `diasUteis` vazio ou fora de 0 a 6.
- 404 genérico para vínculo, marcação, ajuste ou feriado de outro escritório; 409 para feriado repetido.
- Auditoria na mesma transação em toda escrita, **sem horários, observação nem motivo na linha**; reaproveitar ações existentes (CRIOU, ALTEROU, EXCLUIU); registrar a escolha.
- Sem hora extra com percentual, adicional noturno, DSR nem compensação automática: o banco é só soma de minutos.

## 7. Decisões minhas para o dono revisar

1. Registro manual interno, não ponto homologado.
2. Quatro batidas por dia (entrada, saída e retorno do intervalo, saída), como no design; sem várias batidas por dia.
3. Dia útil sem marcação vira **pendência** e não débito no banco, até alguém lançar. Evita punir falta de registro.
4. Dia não útil trabalhado (fim de semana, feriado) vira crédito integral.
5. Sem tolerância de atraso; entrada prevista padrão 09:00 e jornada de 8 h, por vínculo.
6. Feriados cadastrados à mão por escritório (sem tabela oficial).
7. "Lembrar" só registra que foi lembrado; não existe envio (sem e-mail nem push).
8. Ajuste de banco só insere ou apaga (rastro completo), sem editar.
9. Sem turno noturno que cruza meia-noite.

## Decisoes do dev

Registro do que o dev (backend) decidiu onde o contrato deixou margem ou pediu comportamento que nao estava escrito. Cada item pode ser revisto pelo dono.

1. **Situacao NAO_UTIL.** O contrato lista quatro situacoes. Um dia que nao e de trabalho (fim de semana ou feriado) sem marcacao, hoje, recebe NAO_UTIL. Sem isso, o painel marcaria AUSENTE num domingo.
2. **AUSENTE cobre licenca e atestado.** Dia de trabalho sem entrada e sem FERIAS vira AUSENTE mesmo com LICENCA ou ATESTADO cobrindo, como o contrato pede. Dia util para saldo e pendencia continua excluindo qualquer ausencia.
3. **Quem entra no painel e na equipe.** Hoje, banco e pendencias consideram vinculos ATIVOS com admissao ate hoje. Admitido depois de hoje nao aparece (senao viraria AUSENTE antes de comecar). Pendencias olham vinculos com algum dia dentro da janela de 30 dias.
4. **Teto de vinculos.** Uma leitura carrega no maximo 2000 vinculos (`LIMITE_VINCULOS`, dividido com o painel e o inicio). Acima disso a resposta e 422 com "muitos vinculos: filtre por empresa". Nao devolve parcial, porque total silencioso errado e pior.
5. **Leitura em lote.** Vinculos, jornadas, marcacoes (historico completo ate hoje), ajustes (soma por vinculo), feriados e, so com FERIAS ligado, ausencias: consultas fixas, independentes do numero de vinculos. Teste de contagem em `src/ponto/ponto-leitura.spec.ts`. Custo cresce com o historico de marcacoes; medir quando houver escritorio grande.
6. **FERIAS desligado.** Nao ha checagem de ausencia (nem 409 na marcacao, nem EM_FERIAS no painel). A leitura so consulta Ausencia com o modulo ligado.
7. **Ausencia e cobertura.** Bloqueiam marcacao (409) apenas FERIAS, LICENCA e ATESTADO. FALTA e OUTRO nao bloqueiam, mas contam como dia nao util para saldo e pendencia.
8. **Auditoria.** Cinco recursos novos em RECURSOS: JornadaVinculo, MarcacaoPonto, AjusteBancoHoras, DiaNaoUtil, LembretePonto. Alvo e so o id, ou vinculoId:dia no lembrete. Nunca horario, observacao ou motivo. Acoes reaproveitadas: CRIOU, ALTEROU, EXCLUIU.
9. **Idempotencia.** Marcacao: PUT e DELETE idempotentes (DELETE sem linha = 204, sem auditoria). Lembrar: idempotente. Ajuste de banco: DELETE de id inexistente = 404 (nao e idempotente, e apagar algo que nao existe). Feriado repetido = 409.
10. **Ajuste de banco sem validacao de dia.** O contrato nao fixa limite de data para o ajuste. Aceito qualquer dia civil valido, sem checar vinculo nem futuro. Se o dono quiser, e uma regra a acrescentar.
11. **Jornada sem id proprio.** A chave e (vinculoId, escritorioId), como o contrato pede em "vinculoId (chave)". Nao existe id gerado.
12. **Mes sem parametro.** GET /ponto/:vinculoId sem mes usa o mes atual de Sao Paulo.
13. **Migrations em dois arquivos.** `20261207100000_modulo_ponto` (CHECK do modulo) e `20261207110000_ponto` (tabelas, FKs, RLS, grants), no mesmo desenho de FERIAS.
14. **Mensagens de erro.** Texto fixo em portugues, sem ecoar valor. Erro de DTO sai como o class-validator devolve (array ou string, conforme a regra).
15. **Relogio do dia em aberto.** Trabalhado de hoje com saida vazia usa o minuto do dia em Sao Paulo, injetado pelo relogio do modulo nos testes.
