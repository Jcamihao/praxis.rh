# Revisão da task 12 da folha: holerite (rota, JSON e PDF)

Data: 2026-12-10. Feita pelo agente dev (haiku) na branch `feat/folha-holerite-rota`. Conferência independente pelo agente principal: **pendente**.

## Números verdes

- Unit novos, nos três fusos (UTC, America/Sao_Paulo, Asia/Tokyo): `holerite-formato` 9, `holerite-documentos` 10, `holerite-mapa` 9, `holerite.service` 11. `pessoas.service` 37 (4 novos).
- Unit de `src/folha/pdf` (20 arquivos) nos três fusos: verdes.
- Unit de todo `src/folha` (43 arquivos), em UTC: verde.
- e2e novo `test/folha-holerite.e2e-spec.ts`: 18/18. Repetido 15 vezes (lotes de 5, pausa de 5 s): 15/15 verdes.
- e2e existentes: `folha-calculo` 7, `folha-consolidacao` 5, `folha-fechamento` 12, `folha-mestres` 17, `folha-modulo` 5, `folha-rescisao` 14, `grants` 53, `pessoas.e2e` 10. Todos verdes.
- `nest build` ok. ESLint e Prettier nos arquivos tocados: limpos. `tsc --noEmit`: nenhum erro novo nos arquivos tocados (há dívida antiga no projeto, fora do escopo).

## Mutantes

Um por vez, só o spec afetado. Após cada um, `git checkout` do arquivo (já commitado). Árvore limpa entre mutantes.

| Id | Mutante | Quem matou | Resultado |
|---|---|---|---|
| M01 | informativo (evento fora de PROVENTO/DEDUCAO) entra em verbas | mapa spec | morto |
| M02 | resumo.liquido recalculado das verbas (não lido da linha) | mapa spec | morto |
| M03 | mensagens FECHADA e PRÉVIA trocadas | mapa spec | morto |
| M04 | ordem por código removida | mapa spec | morto |
| M05 | máscara de CPF com dígito a mais | documentos spec | morto |
| M06 | CPF ausente vira máscara fixa em vez de null | documentos spec | morto |
| M07 | formato inválido aceito como JSON | formato spec | morto |
| M09 | sem LEU na abertura | service spec | morto |
| M10 | LEU só no JSON (PDF sem auditoria) | service spec | morto |
| M11 | fail-open: erro da LEU engolido | service spec | morto (ver nota) |
| M12 | data errada no cargo na data (9999-12-31) | service spec e e2e | morto |
| M13 | 409 vira 200 | service spec | morto |
| M14 | busca da linha sem filtro de escritório | service spec | morto |
| M15 | CPF sem máscara | service spec | morto |
| M16 | sem Cache-Control no holerite | e2e | morto |
| M17 | sem Pragma no holerite | e2e | morto |
| M18 | nome do arquivo com o nome da pessoa | service spec e e2e | morto |
| M20 | select amplo na porta do holerite (inclui rg) | pessoas spec | morto |
| M22 | LEU gravada com valor de campo (nome) | service spec | morto |

**Mortos:** 19. **Sobreviventes:** 0. **Equivalentes:** nenhum identificado.

Nota M11: o e2e continua vendo 5xx, porque a transação aborta e o commit também falha. Quem prova o fail-closed é o spec unitário, que simula a falha da LEU.

Nota M16/M17: o controller não tem spec unitário. Cache e Pragma só são cobertos pelo e2e.

## NÃO verificado

- Fusos no e2e: o e2e não rodou nos três fusos. Só o unit novo rodou nos três.
- Limite de 300 verbas: coberto pelo `validarHolerite` (spec existente), sem teste e2e.
- Conferência independente pelo agente principal: pendente.
- Visual do PDF: não foi aberto em leitor de PDF. A conferência foi por bytes e texto.
- Formato do CNPJ: segue o padrão `XX.XXX.XXX/XXXX-XX`. Não conferi se alguma tela do repo mostra igual.
- Linha em competência CONSOLIDADA: o e2e insere a linha direto no banco como dono. Nenhuma rota gera essa combinação.
- Repetição de mutantes e e2e por fuso: não feita.
- Falha no meio de um commit: a falha foi injetada na trilha (trigger `BEFORE INSERT` em `Auditoria`), dentro da transação real.
- Graphify: não rodado, por regra da tarefa.
