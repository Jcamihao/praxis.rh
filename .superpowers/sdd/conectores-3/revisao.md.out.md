# Revisão item 3 (origens) — somente leitura, nada rodado

## ALTA
Nenhuma.

## MÉDIA
- calculo.service.ts:~420 (feriasDoPeriodo): 1 query de ausência + estaAtivo(FERIAS) por vínculo = N+1 (carregarAusencias aceita lista de ids). Correção: carregar 1x para todos os vínculos antes do loop de prepararLinha.
- calculo.service.ts:~409-430: contrato diz "erro ao montar origens grava null e loga"; código não tem try/catch. feriasDoPeriodo (I/O) fica fora do try; falha dela derruba o cálculo. Em tx Postgres a query falha aborta a tx de qualquer jeito, então try/catch só vale p/ erro JS na regra pura. Correção: aceitar e documentar, ou envolver só origensDaVerba e gravar null + log.
- consolidacao-ponto.ts:~246 vs competencias.service.ts:~641: minutosHe50/He100 podem ser reescritos depois (convênio/banco), diasComHe não. Dias podem não bater com minutos. Correção: documentar como informativo ou conferir em teste e2e com convênio.
- Testes: origem AUSENCIA de férias só em unit (relatório admite); e2e (folha-origens 4 testes) cobre só HE50 e NULL. Correção: 1 e2e com Ausencia FERIAS de outro vínculo e do mesmo vínculo.

## BAIXA
- origens-verba.ts: HE50/HE100/DSR_HE com os mesmos dias (limitação aceita, documentada). DSR_HE por dia de HE é aproximação: DSR é calculado sobre o total, não por dia. Aceitável como "origem informativa".
- origens-verba.ts:LIMITE 100: inalcançável p/ HE (<=31); só férias. OK, mas sem teste que mate mutante do 100 (conferir origens-verba.spec).
- entrada.ts:~209: filtro de CAMPO_ADITIVO na contagem de chaves aceita snapshot sem o campo (antigo) e com. OK. PATCH: CAMPOS_EDITAVEIS não inclui diasComHe, aplicarCorrecao retorna null; mas confirme teste explícito (entrada.spec tem 7).
- holerite-mapa.ts: lerOrigens usa cast sem validar elementos (JSON vindo do banco, escrito só pelo app). Aceitável.
- VerbaLinha.origens?: unknown e VerbaHolerite.origens?: opcional; mapa sempre preenche. OK.

## Respostas por ponto
1. Isolamento: OK. origensDaVerba recebe vinculoId do snapshot da linha (calculo.service.ts ~385). carregarAusencias filtra escritorioId + vinculoId in [id] + situacao (ponto-leitura.ts:342-370); chamador filtra tipo==='FERIAS'; só id é copiado (nada de tipo/abonoDias/CID). Holerite: mesma query/rotas (holerite.service.ts só adiciona select origens); acesso não ampliou. RLS da tabela intacta (migration 20261211060000:85-87).
2. Cálculo: valor/base/tratamento intactos (calculo.service.ts createMany só acrescenta origens). Origens calculadas dentro da tx, DEPOIS de comporLinha; origem não influencia a conta. Ver MÉDIA sobre try/catch e N+1.
3. diasComHe: pushado em ordem cronológica, 1 por dia, só extrasDoDia>0, dentro do período; valida <=31, ordenado estrito, dentro do período (entrada.ts diasComHeValidos). Dia de folga/feriado: trabalhado inteiro conta como extra (trabalhado - 0), então entra: coerente. Dia ausente (registrarDia continue) fica fora.
4. Migration: ADD COLUMN JSONB NULL aditiva. Grants atuais: SELECT, INSERT, DELETE na tabela inteira (folha_linha:76), sem grant por coluna: basta. NULL => [] no mapa.
5. Contrato holerite: campo aditivo; holerite-validacao.ts não rejeita chave extra; PDF ignora. Asserções que poderiam quebrar: holerite-mapa.spec.ts:22 (toEqual estrito, já atualizado com origens: []); holerite.service.spec.ts:85-96 (empregado/empresa/resumo, não verbas: seguro); holerite.service.spec.ts:284 só orderBy; test/folha-holerite.e2e-spec.ts:310-325 compara valores mapeados, não corpo inteiro: seguro. e2e folha-calculo não inspecionado. Testes do front (toEqual de verbas do holerite) NÃO verificados.
6. Testes: regra pura sem I/O (OK). Mutantes prováveis sobreviventes: ordem de sort (se spec usa entrada já ordenada), limite 100 de férias, filtro tipo==='FERIAS' (feito no service, só testável via calculo.service.spec que mocka Map vazio: calculo.service.spec:107 não exercita férias), vinculoId nas origens de AUSENCIA. Correção: spec do calculo com ausência FERIAS e outra não-FERIAS.

## Sem problemas em
schema/migration, entrada.ts validação, holerite-mapa fallback NULL, isolamento por vínculo/escritório, ausência de dado de saúde nas origens, grants/RLS.

## NÃO verificado
Nada executado. e2e vizinhos e testes do front; competencia-dto.ts (se expõe snapshot com diasComHe ao front); SITUACOES_QUE_OCUPAM (quais situações de férias entram); conteúdo exato dos specs.
