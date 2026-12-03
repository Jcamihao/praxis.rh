# Mutantes do R2 (exportação CSV)

Data: 2026-12-03. Registro dos defeitos injetados e do que os testes fizeram. Cada mutante foi aplicado um por vez, só com o arquivo de teste afetado, e o arquivo foi restaurado com `git checkout -- <arquivo>`. Quem rodou: dev haiku 5.5 (os seus), revisores sonnet 5.5 (rodadas 2 e 3). O agente principal conferiu o resultado de forma independente (ver "Números verdes").

## Rodada 1: gerador CSV (`csv-admissao.ts`), dev haiku
12 mutantes, **12 mortos, 0 sobreviventes**: sem BOM; sem neutralização de fórmula; ordem invertida (escapar antes de neutralizar); aspas não dobradas; sem CRLF; sem prefixo `-`, `@`, tab, CR; aspas ausentes para CR, LF e vírgula. O revisor sonnet fez mais um (tirar tab de `PREFIXOS_DE_FORMULA`): morto.

## Rodada 2: serviço, limite e rota (Task 3), revisor sonnet
18 mutantes: **14 mortos e 4 sobreviventes**, nenhum equivalente.

| Mutante | Resultado |
|---|---|
| sem `'COMPLETA'` no where do `updateMany` | morto |
| `count !== 1` para `count < 0` | morto |
| sem auditoria | morto |
| sem `escritorioId` no where de `lerAdmissao` | **sobrevivente**, depois morto |
| limite 30 para 31 | morto |
| chave do limite sem usuário | morto |
| sem EXPORTADA em `STATUS_EXPORTAVEIS` | morto |
| marca também quando já EXPORTADA | morto |
| auditoria antes do update | morto |
| limite depois do banco (2 variações) | morto |
| sem `escritorioId` no where do `updateMany` | morto |
| sem `nosniff` | morto |
| sem `no-store` | morto |
| sem `@UseFilters(LimiteExcedidoFilter)` | **sobrevivente**, depois morto |
| `attachment` para `inline` | morto |
| sem `@HttpCode(200)` | **sobrevivente**, depois morto |
| sem `ParseUUIDPipe` | **sobrevivente**, depois morto |
| `diaCivil` com data local | morto |

Os 4 sobreviventes ganharam testes (commit `ef01b7a`) e foram mortos pelo dev em seguida (5 mutantes: filtro, código 201, pipe, `findFirst` e `updateMany` sem `escritorioId`).

## Rodada 3: revisão final com e2e, revisor sonnet
Mutantes sobre CSV, serviço e e2e. Todos mortos por teste unitário; no e2e três ficaram vivos e foram tratados:

| Mutante | Unitário | e2e | Tratamento |
|---|---|---|---|
| sem escape de aspas | morto | vivo | e2e ganhou célula com aspas e vírgula |
| `updateMany` sem `status: 'COMPLETA'` | morto | vivo (a trava mascara) | aceito: só o unitário prova |
| `FOR NO KEY UPDATE` removido | vivo | **vivo (3 de 3)** | novo e2e serial `exportacao-trava` (segura o lock e prova que a exportação espera); mutante morto |
| `linksGerados` só com links ativos | vivo (o mock fixa `_count`) | morto | aceito |

Os demais (sem BOM, sem CRLF, sem prefixo de fórmula, limite 31, sem auditoria, EXPORTADA fora dos finais, trava removida, `exportadoEm` sobrescrito) morreram em unitário e e2e. Equivalentes: nenhum.

## Defeito achado pelo agente principal (não por mutante)
Conferência independente (2026-12-03): o unitário `conferencia.service.spec.ts` quebrou com 10 falhas porque o mock do detalhe não tinha `_count` nem `exportadoEm`. Os agentes tinham rodado só o e2e e outro spec. Corrigido (`68d201f`). **Lição:** rodar todos os unitários da pasta tocada, não só o arquivo.

## Números verdes (2026-12-03, conferidos pelo agente principal em lotes, um arquivo por vez, Postgres descartável)
- Build, lint, `format:check` e `scan:segredos` ok.
- e2e `exportacao` 25/25 em America/Sao_Paulo, UTC e Asia/Tokyo; `exportacao-falha` 2/2 (São Paulo e Tóquio); `exportacao-trava` 1/1 repetido 20 vezes (5 em UTC, 15 em São Paulo em lotes de 5); `fluxo-r1` 12, `conferencia` 20 (Tóquio), `publico` 36, `admissoes` 18, `grants` 27.
- Unitários: `src/exportacao` 48, `src/comum` 18, `src/publico` 12, `src/auditoria` 6, `src/pessoas` 27; `src/admissoes` 73 (dev, após o conserto); demais pastas do dev (links 7, modulos 21, auth 90, empresas 4, modelos 6, armazenamento 13, criptografia 93, prisma 23).
- Porta 5437 sem listener ao fim de cada lote.

## NÃO verificado
- Os mutantes não rodaram com a suíte inteira, só com o arquivo afetado (regra de máquina leve).
- Excel real: a proteção contra fórmula foi provada por teste de string, não abrindo o CSV no Excel ou no LibreOffice. O apóstrofo aparece literalmente na célula (custo aceito).
- Limite de 30 por hora é em memória: vale para uma instância; 404, 409 e 500 também gastam cota (documentado em `docs/CONTRATO-R2.md`).
- Queda no meio do commit foi provada só pelo REVOKE de INSERT na auditoria (500, status continua COMPLETA, sem arquivo), não por queda de processo.
- Todos os unitários de `src/` fora das pastas listadas, e os e2e fora dos listados, não foram re-executados nesta rodada.
- Candidato com campo opcional vazio exportado: só COMPLETA exporta e o telefone normaliza para dígitos; a célula vazia foi provada por unitário.
