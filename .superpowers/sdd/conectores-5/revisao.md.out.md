# Revisao item 5 (sonnet)

1. MEDIA visao-folha.service.ts:53 / competencias.service.ts:515-: lerPeriodo le e consolida TODOS os vinculos da empresa e decifra a especie (saude) de todas as licencas, so para devolver 1. Excesso de leitura de dado sensivel + custo O(empresa). Correcao: passar filtro de vinculoId a lerPeriodo/vinculosNaJanela, ou aceitar e registrar como limitacao.
2. MEDIA visao-folha.service.ts:79: auditoria LEU sem recursoId (alvo "ConsolidacaoVinculo" generico). Correcao: registrar(tx, ator, 'LEU', 'ConsolidacaoVinculo', vinculoId). Sem dado sensivel no log (ok). Teste nao verifica a linha de auditoria.
3. MEDIA visao-folha.service.ts:23,86: 53 duplicado (HORA_NOTURNA_PADRAO) e fora de PADRAO; mestre lido de novo (linha 62) apesar de lerPeriodo ja carregar. Correcao: levar 53 para consolidacao-ponto.ts junto de PADRAO e confirmar com o default do schema (nao conferi).
4. MEDIA folha-visao.e2e-spec.ts:141: so caso sem mestre. Mutante que troque ?? por valor fixo (noturnoDas/teto/horaNoturna do mestre) sobrevive. Correcao: teste com MestreFolha (teto 600, noturno 21:00-06:00, hora 52).
5. BAIXA visao-folha.service.ts:46-48 vs @RequerModulo('FOLHA') dos outros controllers (403, ex. exportacao-folha.controller.ts:19): aqui 404 por contrato. Incoerente mas pedido; documentar.
6. BAIXA visao-folha.service.ts:55-61: vinculo fora da janela do mes (admitido depois / desligado antes) = 404 "sem registro", igual a inexistente. Aceitavel; sem teste.
7. BAIXA folha-visao.e2e-spec.ts: sem teste de competencia CONSOLIDADA/FECHADA, de PONTO desligado (caminho consolidarSemPonto) nem de auditoria. Nao grava: so conta ConsolidacaoVinculo (auditoria e tolerada).

Respostas:
- Seguranca: JWT global APP_GUARD (auth.module.ts:28-30) da 401; @Papeis('ADMIN','ANALISTA') na classe (visao-folha.controller.ts:15) como exportacao-folha.controller.ts:20; escritorioId do ator em findFirst (service:49) e em lerPeriodo/mestre; tenant.run com RLS. Teste "outro escritorio" (spec:~152) prova 404 real (sessao de outro escritorio, vinculo existente). M3 sobrevivente e equivalente por RLS (filtro = defesa em profundidade). Cache-Control: no-store via @Header (controller:22) e asserido (spec:125).
- Saude: snapshot.afastamentos expoe categoria de pagamento (ex. MATERNIDADE_EMPRESA, SEM_REMUNERACAO) + datas, derivadas da especie decifrada. Nao e CID, mas inferivel. Rota so ADMIN/ANALISTA, mesmo publico do consolidar/export da Folha: aceitavel; confirmar com dono.
- Nao grava: visao() so escreve auditoria LEU. lerPeriodo so mudou private->public (diff 1 linha), consolidar() inalterado; sem regressao vista. Efeito: lerPeriodo ja audita LEU Ausencia ao decifrar (fontesDeAfastamento), entao a visao grava 1-2 linhas de auditoria por chamada.
- Rota: ':vinculoId/visao-folha' tem 2 segmentos; @Get(':vinculoId') (ponto.controller.ts:189) tem 1, Express nao casa. Sem conflito, independe da ordem de modulos (app.module.ts:34-36). Ja existem ':vinculoId/jornada' (125) e ':vinculoId/banco-horas/ajustes' (149) no mesmo padrao. O e2e bate na rota real via supertest + criarApp. Rota fora de @RequerModulo('PONTO') da classe PontoController: correto (PONTO off cai em consolidarSemPonto). Ciclo: FolhaModule importa PontoModule (folha.module.ts:40); Ponto nao importa Folha; sem ciclo.
- Validacao: DTO ano 2000-2100, mes 1-12, inteiro, regex digitos (visao-folha-dto.ts); testes 13, 0, 99999, abc. ParseUUIDPipe no vinculoId (UUID invalido = 400, sem teste). Competencia fechada: lerPeriodo nao le snapshot (leitura de codigo), mas sem teste.

Sem problemas em: guards/papeis/401, isolamento por escritorio, no-store, ausencia de escrita em ConsolidacaoVinculo, roteamento, ciclo de modulos, DTO.

NAO verificado: nada executado (sem testes); default 53 no schema; ValidationPipe global com transform (presumido pelos testes 400 verdes do relatorio); comportamento com competencia fechada; auditoria gravada de fato.
