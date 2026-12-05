# Contrato de Férias e Ausências (backend)

Fatia pedida pelo dono em 2026-12-05. Só backend. **Depende de Pessoas** (tabela `Vinculo`, ver `docs/CONTRATO-PESSOAS.md`): esta fatia só começa depois que Pessoas estiver mergeada na `develop`.

## 1. Módulo

Nova chave de módulo `FERIAS` em `MODULOS` (`src/modulos/modulos.service.ts`), com migration que amplie o CHECK da tabela de módulos. Regra de dependência no ligar/desligar: `FERIAS` exige `PESSOAS` ligado; desligar `PESSOAS` com `FERIAS` ligado dá 409 (mesmo desenho de `ADMISSAO`). `criar-escritorio` não liga `FERIAS` por padrão (ligação pelo `ModulosService`). Toda rota usa `@RequerModulo('FERIAS')`.

## 2. Modelo (tabela `Ausencia`)

- `id`, `escritorioId` (RLS ENABLE+FORCE), `vinculoId` (FK composta), `tipo`: `FERIAS | ATESTADO | LICENCA | FALTA | OUTRO` (CHECK), `inicio` e `fim` (@db.Date, dias civis, fim >= inicio, as duas pontas contam), `situacao`: `PREVISTA | REGISTRADA | CANCELADA` (CHECK; só férias e licença nascem PREVISTA, as demais nascem REGISTRADA), `observacao` (opcional, até 500, **cifrada** com AAD `Ausencia|observacao|<id>|<escritorioId>`: pode ter dado de saúde), `criadoPorId`, `criadoEm`, `canceladoEm`.
- **Nunca guardar CID nem diagnóstico**: o texto da validação do DTO e a documentação dizem isso; `observacao` é livre mas o contrato proíbe campo de CID.
- Sem sobreposição: dois períodos não cancelados do mesmo vínculo não podem se cruzar (exclusion constraint no banco com `daterange`, ou lock mais checagem; escolher o que o Postgres 16 suporta sem extensão extra e provar com teste de corrida).
- Grants mínimos; UPDATE só em `inicio, fim, situacao, observacao, canceladoEm`.

## 3. Regras de férias (CLT, art. 134, a confirmar com o dono)

- Direito após 12 meses de vínculo (período aquisitivo contado da `dataAdmissao`); saldo de 30 dias por período aquisitivo.
- Fracionamento: até 3 períodos por período aquisitivo, um com 14 dias ou mais e os demais com 5 dias ou mais. Início de férias não pode cair nos 2 dias que antecedem feriado ou DSR (**não implementar**: fica como decisão aberta).
- A API só **valida e informa** o que for objetivo (limite de 30 dias, fracionamento, sobreposição). Não calcula pagamento nem 1/3 (isso é Folha).
- Férias só para vínculo ATIVO no início do período; ausência de outro tipo vale também para vínculo desligado (retroativa) se dentro do vínculo.

## 4. Rotas (ADMIN e ANALISTA; `no-store`)

| Rota | Corpo / query | Resposta |
|---|---|---|
| `POST /ausencias` | `{ vinculoId, tipo, inicio, fim, observacao? }` | 201 DTO |
| `GET /ausencias` | `vinculoId?`, `tipo?`, `situacao?`, `de?`, `ate?` (período que cruza a janela) | 200 `{ itens }` até 200, ordem por `inicio` |
| `GET /ausencias/calendario` | `mes=AAAA-MM`, `empresaClienteId?` | 200 `{ dias: [{ data, ausentes: number }], itens: DTO[] }` do mês (sem nome de pessoa: só ids) |
| `GET /vinculos/:id/saldo-ferias` | — | 200 `{ periodos: [{ aquisitivoInicio, aquisitivoFim, direito: 30, usado, previsto, saldo, fracoes }] }` |
| `PATCH /ausencias/:id` | `{ inicio?, fim?, observacao? }` (só PREVISTA ou REGISTRADA) | 200 DTO |
| `POST /ausencias/:id/registrar` | — | 200 DTO (PREVISTA vira REGISTRADA; idempotente) |
| `POST /ausencias/:id/cancelar` | — | 200 DTO (idempotente; não apaga) |

DTO: `{ id, vinculoId, tipo, inicio, fim, dias, situacao, observacao: string|null, criadoEm }`. `dias` = dias corridos do período. Rotas fixas (`calendario`) antes de `:id`.

## 5. Erros e segurança

- 400 texto fixo em português sem ecoar valor: datas inválidas, fim antes do início, tipo inválido, observação grande, férias que quebram a regra do fracionamento ou excedem 30 dias do período, férias antes de 12 meses.
- 404 genérico para id de outro escritório; 409 para sobreposição; 422 não usado.
- Auditoria na mesma transação em toda escrita, sem `observacao` na linha. Leitura da observação (GET) audita `LEU` quando a ação existir.
- Observação nunca em log nem em erro.

## 6. Decisões minhas para o dono revisar

1. Módulo `FERIAS` separado de `PESSOAS`, dependente dele.
2. Validação CLT só dos limites objetivos acima; sem cálculo de pagamento.
3. Férias antes de 12 meses são recusadas (pode haver acordo ou férias proporcionais: dono decide).
4. Sem fluxo de aprovação (solicitar e aprovar); só registrar e cancelar.
5. Sem feriados nem calendário de dias úteis (dias corridos).
6. Sem anexo de atestado (arquivo): entra com o armazenamento depois, se o dono quiser.

## Decisoes do dev

Desvios e escolhas de implementacao. Revisar com o dono junto com a secao 6.

1. **Sobreposicao sem extensao**: o banco nao tem exclusion constraint (seria `btree_gist`). O service faz `SELECT ... FOR UPDATE` na linha do Vinculo, checa a agenda do vinculo e so depois grava. Duas ausencias simultaneas do mesmo vinculo rodam em serie; o teste `ferias-corrida` prova (e um mutante sem o lock falha).
2. **Periodo aquisitivo das ferias**: ferias que comecam no periodo p contam no periodo p-1 (ja completo). Antes de 12 meses de vinculo: 400.
3. **Fracionamento**: maximo 3 fracoes, cada uma com 5 dias ou mais, total ate 30 por periodo, e uma com 14 dias ou mais quando ha mais de uma. Limite conhecido: uma fracao isolada de 5 a 13 dias e aceita (a regra de 14 so vale com mais de uma fracao).
4. **Vinculo ativo**: ferias exigem vinculo ATIVO hoje (mesma regra de Pessoas). Qualquer ausencia fica dentro de [dataAdmissao, dataDesligamento].
5. **Estado**: alterar ausencia CANCELADA = 409; registrar CANCELADA = 409; cancelar e registrar ja feitos = 200 sem efeito (idempotentes). Ferias e licenca so nascem PREVISTA (tambem garantido por CHECK).
6. **Leitura da observacao**: cada resposta de lista ou calendario que traz observacao grava uma linha LEU (alvo `Ausencia`, sem id). Nao ha LEU por item.
7. **Calendario**: contagem de ausentes por dia sem limite; `itens` limitado a 200.
8. **Criacao do escritorio**: `criar-escritorio` liga so PESSOAS e ADMISSAO (`MODULOS_NA_CRIACAO`). FERIAS liga pelo `ModulosService`.
9. **Desligar PESSOAS**: a checagem agora cobre todos os dependentes (ADMISSAO e FERIAS), nao so o primeiro.
10. **Auditoria**: novos valores `REGISTROU` (acao) e `Ausencia` (recurso).
11. **Saldo**: lista periodos do 0 ao ultimo completo ou com ferias marcadas. `usado` = REGISTRADA; `previsto` = PREVISTA; `saldo` = 30 - usado - previsto.
12. **Dias**: sempre corridos, as duas pontas contam.
