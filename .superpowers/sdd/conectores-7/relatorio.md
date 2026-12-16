# Item 7: estimativa de reflexo (feat/folha-estimativa-reflexo)

Status: implementado, sem commit. Revisão sonnet pendente (obrigatória: dado de saúde/papel).

## Arquivos
- backend/src/folha/regras/estimativa-reflexo.ts (puro): aplicarAusenciaHipotetica, diferencaDeLinhas, mesesDoIntervalo.
- backend/src/folha/regras/estimativa-reflexo.spec.ts: 6 testes, verdes.
- backend/src/folha/estimativa-reflexo.service.ts: leitura, avisos, LEU (só se estimou algo).
- backend/src/folha/estimativa-reflexo.controller.ts: POST /ausencias/pedidos/:id/estimativa-reflexo, @Papeis ADMIN/ANALISTA, 200, no-store.
- backend/src/folha/calculo.service.ts: prepararLinha ganha parâmetro opcional ausenciaHipotetica; novo estimarLinha (só leitura); extraído snapshotDaConsolidacao (mesmo código do loop de calcular).
- backend/src/folha/folha.module.ts: registra controller e service.
- backend/test/folha-estimativa-reflexo.e2e-spec.ts: 6 testes, verdes.

## Números
- regra: 6/6 verdes.
- e2e estimativa: 6/6 verdes (Postgres descartável porta 55486, removido).
- regressão: calculo.service.spec 1014/1014; folha-calculo e2e 8/8.
- eslint e prettier limpos nos arquivos tocados; tsc --noEmit -p tsconfig.build.json limpo.
- mutantes (um por vez): M1 sinal VT invertido: morto (regra). M2 falta ignora dias úteis: morto (regra). M3 estimativa apaga linhas: morto (e2e, 5 falhas em cascata). M4 FECHADA calcula: morto (e2e). Sobreviventes: nenhum.

## Decisões fora do contrato
- Rota em FolhaModule (não em FeriasModule): FeriasModule -> FolhaModule -> PessoasModule -> FeriasModule é ciclo.
- Sem FOLHA: 404 por checagem no service (rota não usa RequerModulo).
- DSR delta = (DSR_HE - DSR_FALTA) com e sem; VT e INSS = valor bruto da verba. Assim falta de 2 dias dá delta não positivo em DSR, VT e INSS.
- FALTA conta só dias úteis do pedido; FERIAS entra com abono 0 e aquisitivo 0 quando não havia bloco.
- LICENCA, ATESTADO, OUTRO: competencias vazio + aviso fixo; sem decifrar espécie.
- Competência não aberta: aviso 'competência não aberta: sem estimativa'. Sem consolidação: aviso 'sem consolidação: sem estimativa'. FECHADA: aviso 'mês fechado: ajuste por estorno'.
- Limite de 12 competências por pedido (422).
- Mestre ausente: 422 'mestre de folha incompleto'.

## NÃO verificado
- 403 para outro papel: o enum só tem ADMIN e ANALISTA.
- Pedido de FERIAS em e2e (só unidade via aplicarAusenciaHipotetica).
- Avisos de LICENCA/ATESTADO/OUTRO em e2e.
- Limite de 12 competências em teste.
- Estimativa sem FOLHA ligada (404) em teste.
- Teste repetido (15/30 vezes): não rodado.
- Outros fusos: só o da máquina.


## Rodada 2 (revisão sonnet: revisao.md.out.md)
Sem ALTA. Tratado:
- MÉDIA escala: estimarLinha converte 'escala do vinculo indisponivel' em 422 (calcular() intacto). Teste e2e com spy em prepararLinha (a escala não some por dado: sem jornada o motor usa padrão).
- MÉDIA sinal: comentário em regras/estimativa-reflexo.ts. Cada delta = (linha COM a ausência) − (linha SEM). DSR é provento (negativo = recebe menos); VT e INSS são valores da verba (negativo = valor menor). Fórmula não mudou.
- BAIXA diasAfetados: conta dias corridos do trecho (inclui fim de semana e feriado); falta só desconta dias úteis. Documentado no service. Não mudou.
- MÉDIA testes: e2e agora com valores exatos calculados à mão: falta 2 dias, salário 5.000,00, diasUteisMes 22 (lido do snapshot), DSR_FALTA = 9091, FALTA = 45455, base INSS 445454 (faixa 14%), INSS 50151 -> 42515. Deltas: DSR -9091, VT 0, INSS -7636. Unit: caso DSR de HE (+1000).
- Novos e2e (13/13 no total): FERIAS (coerente, nada gravado); LICENÇA/ATESTADO/OUTRO (avisos fixos; espião em CriptografiaService.decifrar sem chamada); escala 422; sem mestre 422; outro escritório 404; sem FOLHA 404; 409 pedido aprovado; 409 origem DIRETA; limite 12 = 422; FECHADA só aviso; caso misto (FEV ABERTA com delta, MAR FECHADA aviso).
- Limitação aceita: diasAfetados e o delta de DSR_FALTA permitem derivar o salário. Aceito: ADMIN e ANALISTA já leem salário na Folha.

## Rodada 2: números
- Unit: estimativa-reflexo.spec 7/7; calculo.service.spec 1014/1014 (total 1021 com a regra).
- E2E: folha-estimativa-reflexo 13/13; folha-calculo 8/8.
- tsc limpo; eslint limpo; prettier limpo nos arquivos tocados.
- Mutantes (um por vez): M1 DSR sem HE: morto (unit). M2 INSS com código errado (VT): morto (e2e exato). M3 decifra espécie em LICENÇA: morto (e2e, espião). Sobreviventes: nenhum. Restaurados: confirmado.
- Postgres descartável porta 55487: removido; porta sem listener.

## Rodada 2: NÃO verificado
- 403 por outro papel (enum só ADMIN/ANALISTA).
- Caso em que a escala ausente ocorre de verdade (só simulado por spy).
- Teste repetido 15/30 vezes; outros fusos.
- Mutante de DSR sem HE no e2e: não há HE na consolidação de teste, então a prova fica na unit.
