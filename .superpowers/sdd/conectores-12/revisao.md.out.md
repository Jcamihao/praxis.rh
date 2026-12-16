# Revisão item 12 (sonnet, só leitura)

ALTA
- Nenhuma.

MÉDIA
- inicio.service.ts:~49 (bloco custo): sem auditoria LEU. custos.service.ts:84 grava 'LEU','CompetenciaFolha'. Correção: injetar AuditoriaService e, só quando custo != null (ADMIN+FOLHA), chamar auditoria.registrar(tx,{escritorioId,usuarioId},'LEU','CompetenciaFolha') na mesma tenant.run do custo; uma por chamada. Recomendo: dado financeiro agregado, trilha igual ao Custos.
- indicadores-folha.service.ts:66-76 + indicadores.ts:160: absenteísmo vira null se dias úteis diferem entre QUALQUER vínculo/empresa. Com 2+ empresas (feriado municipal, escala) quase sempre null: indicador morre. Correção: denominador = soma de diasUteisMes por consolidação (faltas/soma), sem diasUteisDoMes; absenteismoBps(faltas, somaDiasUteis) (remove parâmetro vinculos). Mesmo resultado quando iguais (22/(220*10)).
- indicadores-folha.service.ts:38-52: competência mais recente pode ter só 1 empresa (outras ainda em mês anterior) e o "escritório" mostra só ela, sem indicar quantas empresas entraram. Correção: devolver empresas (contagem) em custo OU documentar; senão ADMIN lê parcial como total. Decisão de produto: pergunte ao dono se quer o campo.
- indicadores-folha.service.ts:66: dados Json cast sem validar. Snapshot sem campo => NaN => BigInt(NaN) lança RangeError => GET /inicio inteiro dá 500 (também derruba ADMIN, não o ANALISTA). Correção: Number.isInteger guard ou ignorar consolidação inválida; custo falho não pode derrubar o Início (try/catch -> custo null, registrar).

BAIXA
- inicio.service.ts:37-40: 'papel?' opcional. Default é seguro (=== 'ADMIN', undefined => null), controller passa usuario.papel do token (inicio.controller.ts:17-21), único chamador em produção. Mas esquecer o argumento falha em silêncio. Correção: tornar obrigatório (testes antigos passam 'ANALISTA').
- indicadores-folha.service.ts:24 duplica CODIGOS_HORA_EXTRA de indicadores.ts:5 (DRY). Correção: exportar de regras/ e importar; filtro no banco e no puro usam a mesma lista.
- rotatividade conta vínculos do escritório todo (inclui empresas sem folha), HE/absenteísmo só empresas com folha na competência. Escopos mistos. Correção: documentar ou filtrar por empresas com folha.
- DSR_HE: confirme que não há dupla contagem de HE embutido noutra verba (não verificado no motor).

Confirmado (1) papel: token via @UsuarioAtual; ANALISTA/ausente => null sem tocar custo (spec 'ANALISTA: custo null e nenhuma consulta'). Único campo novo do JSON é custo; diff não adiciona outro valor financeiro. Agregado: só soma, sem pessoa/verba individual (e2e confere chaves).
(3) indicadores: 22/220/10=100; 6/40/50=1333 via arredondarFracao (inteiros BigInt); divisor 0 => null. Borda 12 meses: gt inicio / lte hoje no desligamento, ativosInicio com dataDesligamento > inicio: consistente, sem dupla contagem; data civil via hojeEmSaoPaulo(relogio) e Date UTC (coluna @db.Date). 29/fev tratado.
(2) sem N+1 (5 consultas fixas + 3 count); RLS via tenant.run e where escritorioId; e2e com 2 escritórios. Limite de empresas: não há (agregado, ok).

TESTES
- Mutantes que sobreviveriam: remover estado:{in} (ABERTA/CONSOLIDADA entrar) - mock devolve fixo, e2e só tem FECHADA; orderBy desc->asc - mock/e2e com 1 competência; trocar HE filtro no banco (codigo in) - mock ignora where; remover escritorioId do where - RLS cobre, mock não.
- Correção: e2e com 2 competências (2026-10 FECHADA e 2026-11 ABERTA/CALCULADA, empresa extra em 2026-10) provando estado e ordem; e2e rotatividade só vale 0 (sem desligado): adicionar desligado na janela e na borda.
- Unit mocka findMany por ordem fixa de chamadas (acoplado). Aceitável.
- e2e ANALISTA com sessão real: ok (inicio-custo.e2e-spec.ts:194). Campo extra custo não quebra front/specs existentes (aditivo; specs antigos passam sem papel).

Sem problemas em: papel/default, controller, regras puras (aritmética), isolamento RLS, ausência de vazamento por pessoa.
NÃO verificado: front real com campo extra; motor (DSR_HE duplicado); rodar testes/mutantes (proibido); RLS das tabelas via SQL.
