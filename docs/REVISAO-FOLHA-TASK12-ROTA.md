# Revisão da task 12 da folha: holerite (rota, JSON e PDF)

Branch `feat/folha-holerite-rota`, com `develop` (task 15 integrada) mergeada em `ce24a1e`.

## Rodada 1 (2026-12-10)

Números verdes: unit novos nos 3 fusos; `src/folha/pdf` nos 3 fusos; e2e novo 18/18 com 15 repetições; e2e existentes verdes.
Mutantes da rodada 1: 19 mortos, 0 sobreviventes. Os IDs da rodada 1 pulavam M08, M19 e M21: a tabela não tinha esses números. Eles não existiram como mutantes; a numeração foi refeita na rodada 2 (abaixo).

## Rodada 2 (2026-12-10): correções da revisão sonnet

Achados da revisão: 1 ALTO e 3 MÉDIOS, sem BLOQUEIA.

- **ALTO (corrigido):** verba com código fora do catálogo dava 500. Agora `montarHolerite` roda dentro do tratamento e vira 422 `holerite invalido`. O PDF também é gerado dentro da transação, antes da LEU: se ele recusar, vira 422 e nenhuma LEU é gravada.
- **MÉDIO (corrigido):** CPF ausente ou inválido agora responde 422 `cpf ausente` (decisão do dono). Antes era `holerite invalido`.
- **MÉDIO (corrigido):** testes de papel (metadata), CPF ausente, id não-UUID, formato repetido e `ultimoDiaDoMes` (fev comum, fev bissexto 2028, abril, dezembro) estavam faltando. Foram adicionados.
- **MÉDIO (corrigido):** contrato e HANDOFF apontavam base e seções erradas. Corrigidos. Task 15 é a seção 10-G, e a 10-H é a do holerite.
- **BAIXO (corrigido):** verbas ordenadas no banco por `codigo` e `id` (não há coluna de ordem gravada).

### Testes novos desta rodada

- Service (unit): verba sem rótulo = 422, sem LEU; PDF que recusa = 422, sem LEU; PDF com erro interno = propaga, sem LEU; PDF com sucesso = ordem PDF antes da LEU; pessoa inexistente = 404, sem LEU; erro de decifragem = propaga, sem LEU; ordenação das verbas; `ultimoDiaDoMes` (6 casos).
- Controller (metadata): papel ADMIN e ANALISTA na classe; módulo FOLHA na classe.
- Formato: valor repetido (array) = 400.
- e2e: id não-UUID = 400; `?formato=pdf&formato=pdf` = 400 sem LEU; verba fora do catálogo = 422 sem LEU; CPF ausente = 422 `cpf ausente` sem LEU; cargo mudado no dia 15 de abril aparece no holerite de abril.

### Verificação da rodada 2 (depois do merge da develop)

- Unit dos arquivos tocados nos 3 fusos (UTC, America/Sao_Paulo, Asia/Tokyo): holerite-formato 10, holerite-documentos 10, holerite-mapa 9, holerite.service 24, linhas.controller 2, pessoas.service 37. Tudo verde.
- `src/folha` inteiro (44 arquivos), UTC, um arquivo por vez: verde.
- e2e novo `folha-holerite`: 23/23. Repetido 15 vezes (lotes de 5, pausa de 5 s): 15/15 verdes.
- e2e da folha, incluindo as da Task 15: `folha.e2e-spec` 6, `folha-calculo` 7, `folha-consolidacao` 5, `folha-fechamento` 12, `folha-mestres` 17, `folha-modulo` 5, `folha-rescisao` 14, `folha-sem-dinheiro` 7, `grants` 53, `pessoas.e2e` 10. Tudo verde.
- RLS serial `folha-rls` (config serial): 18/18.
- ESLint e Prettier nos arquivos tocados: limpos. `nest build`: exit 0.
- `tsc --noEmit`: nenhum erro nos arquivos tocados. O projeto tem 165 erros antigos, fora deste escopo.
- Contêiner Postgres descartável na porta 5601 derrubado. `ss -ltn` sem listener.

### Mutantes da rodada 2

Um por vez, só o spec afetado (e o e2e quando indicado). Arquivo restaurado por `git checkout` depois de cada um; árvore limpa entre eles.

| Id | Mutante | Quem matou |
|---|---|---|
| M01 | informativo entra em verbas | mapa spec |
| M02 | resumo.liquido recalculado | mapa spec |
| M03 | mensagens FECHADA e PRÉVIA trocadas | mapa spec |
| M04 | ordem por código removida (mapa) | mapa spec |
| M05 | máscara de CPF com dígito a mais | documentos spec |
| M06 | CPF ausente vira máscara fixa | documentos spec |
| M07 | formato inválido aceito | formato spec |
| M08 | sem LEU | service spec e e2e |
| M09 | LEU só no JSON | service spec |
| M10 | fail-open: erro da LEU engolido | service spec |
| M11 | data errada no cargo na data (9999-12-31) | service spec e e2e |
| M12 | 409 vira 200 | service spec e e2e |
| M13 | busca sem filtro de escritório | service spec (e2e não mata: RLS e UUID) |
| M14 | CPF sem máscara | service spec |
| M15 | sem Cache-Control no holerite | e2e |
| M16 | sem Pragma no holerite | e2e |
| M17 | nome de arquivo com nome da pessoa | service spec e e2e |
| M18 | select amplo na porta do holerite (inclui rg) | pessoas spec |
| M19 | LEU com valor de campo (nome) | service spec |
| M20 | ordem das verbas no banco removida | service spec |
| M21 | último dia do mês sempre 31 | service spec |
| M22 | último dia do mês sempre 1 | service spec e e2e |
| M23 | `@Papeis` removido da classe | controller spec (metadata) |
| M24 | `montarHolerite` fora do tratamento | service spec |
| M25 | PDF gerado depois da LEU | service spec |
| M26 | formato array aceito | formato spec e e2e |

**Mortos:** 26. **Sobreviventes:** 0. **Equivalentes:** nenhum identificado.

Notas:
- M13 não é morto pelo e2e, porque a RLS e o UUID protegem o acesso cruzado. Quem mata é o unit.
- M10: o e2e não mata, porque a transação aborta e o commit falha também. Quem prova o fail-closed é o unit, que simula a falha da LEU.
- M15 e M16: o controller não tem spec de comportamento. Cache e Pragma são cobertos só pelo e2e.

## NÃO verificado

- Fusos no e2e: o e2e não rodou nos 3 fusos. Só o unit rodou nos 3.
- Limite de 300 verbas: coberto pelo `validarHolerite` (spec existente), sem teste e2e.
- Conferência independente pelo agente principal: pendente.
- Visual do PDF: não foi aberto em leitor de PDF. A conferência foi por bytes e texto.
- Formato do CNPJ: segue `XX.XXX.XXX/XXXX-XX`. Não conferi se alguma tela do repo mostra igual.
- Fevereiro no e2e: não há competência de fevereiro na fixture. Fevereiro e bissexto ficam só no unit (`ultimoDiaDoMes`).
- Pessoa inexistente e erro de decifragem: cobertos no unit, não no e2e (a FK impede pessoa inexistente na fixture).
- Linha em competência CONSOLIDADA: o e2e insere a linha direto no banco como dono. Nenhuma rota gera essa combinação.
- Falha no meio de um commit: a falha foi injetada na trilha (trigger `BEFORE INSERT` em `Auditoria`), dentro da transação real.
- Graphify: não rodado, por regra da tarefa.
