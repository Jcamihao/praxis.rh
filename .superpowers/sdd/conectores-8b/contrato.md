# Item 8b dos conectores: dias do aviso trabalhado na consolidação (haiku, medium; revisor sonnet depois)

Worktree EXCLUSIVA /home/caminhao/coding/praxis-wt-aviso, branch feat/folha-aviso-trabalhado (criada a partir de feat/folha-ajuste-tardio: traz os itens 4, 5 e 2 ainda não mergeados). NÃO use praxis-wt-develop, praxis-wt-conectores nem praxis-wt-landing: OUTROS AGENTES trabalham neles AGORA (o item 1 mexe em consolidacao-ponto.ts e competencias.service.ts na praxis-wt-conectores: conflito de merge é esperado e será resolvido por mim depois; mantenha SEU diff mínimo e localizado nesses dois arquivos, sem reformatar nem reordenar código existente). Backend SÓ, nenhuma tela. backend/node_modules é link (compartilhado): se precisar de prisma generate, só se houver coluna nova (não deve haver aqui).

## Decisão do dono (aprovada 2026-12-16)
Aviso trabalhado com redução de 2h/dia reduz a jornada exigida do dia em 120 min nos dias do aviso; 7 dias corridos abonam os 7 ÚLTIMOS dias do aviso. Regra legal (CLT art. 488): validar com o contador antes de produção.

## Estado real a conferir antes de codar
- AvisoPrevio (8a) já existe (schema, backend): tipo TRABALHADO|INDENIZADO, inicio, fim, reducao NENHUMA|DUAS_HORAS_POR_DIA|SETE_DIAS_CORRIDOS. Ache o serviço/repositório e como ler o aviso do vínculo (um aviso ativo por vínculo? cancelado?): só considere avisos NÃO cancelados; se houver mais de um, defina a regra (documente) .
- consolidarPonto (backend/src/folha/regras/consolidacao-ponto.ts) é puro e usa ehDiaDeTrabalho (ponto/regras/calendario.ts), jornada exigida por dia, faltas, atrasos, extras, bancoHoras. Descubra ONDE a jornada exigida do dia entra (ParametrosConsolidacao/entradas por dia) e o ponto mínimo de intervenção: aplique efeitoDoAviso(aviso, dia) por dia: reducaoJornadaMin diminui a jornada exigida (nunca abaixo de 0); diaAbonado: o dia não conta como falta nem como atraso (não gera desconto), mas as batidas reais continuam contando se houver (hora extra continua valendo como hoje).
- competencias.service.ts (lerPeriodo) carrega o AvisoPrevio do vínculo dentro da janela do período (mesma transação, escritorioId do ator, RLS): uma consulta para todos os vínculos da janela (sem N+1), só com FOLHA ligada (como já é a consolidação). Sem aviso: snapshot IDÊNTICO ao de hoje (specs de consolidacao-ponto e competencias.service existentes passam sem mudar nenhuma expectativa).
- Fuso: dias civis AAAA-MM-DD (America/Sao_Paulo); nada de Date com horário.
- Campo novo no snapshot é opcional: se quiser expor diasAvisoAbonados e reducaoAvisoMinutos, use o mesmo padrão de campo aditivo do repo (entrada.ts: ausente = 0 em snapshot antigo; fora dos campos editáveis do PATCH). Mantenha mínimo: só se o e2e/aviso precisar.

## Review Focus (cada item vira teste)
- Aviso INDENIZADO e reducao NENHUMA: zeros, snapshot idêntico.
- Aviso que começa antes do período e termina dentro dele; que começa dentro e termina depois; que cobre o mês inteiro; aviso de 1 dia; fim = último dia do mês.
- SETE_DIAS_CORRIDOS: os 7 últimos dias corridos do aviso (inclusive fins de semana: abono em dia não útil não deve gerar crédito nem falta); aviso com menos de 7 dias: todos os dias abonados.
- DUAS_HORAS_POR_DIA só nos dias de trabalho do aviso (não em dia de folga/feriado); jornada de 4h reduzida em 2h = 2h; jornada menor que 2h => 0 (sem negativo).
- Dia abonado com batida real: horas trabalhadas contam; sem batida: sem falta.
- Aviso cancelado/de outro vínculo/de outro escritório: ignorado (RLS).

## Task (plano aprovado)
### Task 4: Item 8b, dias do aviso trabalhado na consolidação

**Files:**
- Create: `backend/src/folha/regras/aviso-trabalhado.ts` (+ spec)
- Modify: `backend/src/folha/competencias.service.ts` (`lerPeriodo` carrega o `AvisoPrevio` do vínculo), `backend/src/folha/regras/consolidacao-ponto.ts`
- Test: `aviso-trabalhado.spec.ts`, `backend/test/folha-aviso-trabalhado.e2e-spec.ts`

**Interfaces:**
- Consumes: `AvisoPrevio` (`tipo`, `inicio`, `fim`, `reducao`), `ehDiaDeTrabalho` de `ponto/regras/calendario.ts`.
- Produces: `efeitoDoAviso(aviso: { tipo: string; inicio: string; fim: string; reducao: string }, dia: string): { reducaoJornadaMin: number; diaAbonado: boolean }` (DUAS_HORAS_POR_DIA: `reducaoJornadaMin = 120` nos dias do aviso; SETE_DIAS_CORRIDOS: `diaAbonado = true` nos 7 últimos dias; INDENIZADO ou NENHUMA: zeros).

- [ ] **Step 1: teste**: aviso `TRABALHADO` 2026-11-01 a 2026-11-30 com `DUAS_HORAS_POR_DIA`: dia `'2026-11-10'` devolve `{120, false}`; dia `'2026-12-01'` devolve `{0, false}`; `SETE_DIAS_CORRIDOS`: `'2026-11-24'` devolve `{0, true}` e `'2026-11-23'` devolve `{0, false}`; `INDENIZADO` devolve zeros. FAIL.
- [ ] **Step 2: implementar** a função pura.
- [ ] **Step 3: ligar** em `consolidarPonto`: o dia abonado não conta como falta nem como dia útil não trabalhado; a redução diminui a jornada exigida do dia (menos atraso, menos extra). Regressão: sem aviso o snapshot é idêntico ao de hoje (specs de `consolidacao-ponto` inalterados).
- [ ] **Step 4: e2e**: vínculo com aviso de 7 dias corridos consolida sem faltas injustificadas nesses dias; vínculo sem aviso = igual ao de hoje.
- [ ] **Step: gate** — Run: `npx jest --runInBand src/folha/regras/aviso-trabalhado.spec.ts`. Expected: verde; depois `npx tsc --noEmit -p tsconfig.build.json` limpo, `eslint` e `prettier --check` nos arquivos tocados.
- [ ] **Step: revisão** — revisor sonnet lê o diff (obrigatório se tocar dado de saúde, assinatura ou papel); 3 mutantes (um por vez, só o spec afetado), registrar mortos e sobreviventes.
- [ ] **Step: commit** — arquivos explícitos, Conventional Commits em português, `Co-Authored-By` no fim.



## Regras da máquina e do dono (HÁ OUTRO AGENTE rodando testes pesados AO MESMO TEMPO: SERIALIZE)
nice -n 19 ionice -c3 taskset -c 0,1; NODE_OPTIONS=--max-old-space-size=1024; ANTES de cada lote pesado (jest, tsc, docker) confira free -m e uptime: load acima de 3 ou memória disponível abaixo de 2 GB = espere 30 s e confira de novo, se não baixar pare e avise. Jest --runInBand, UM arquivo por vez com sleep 3; build, lint e testes nunca juntos; testes unit em TZ=UTC, America/Sao_Paulo, Asia/Tokyo. e2e só dos arquivos tocados + folha-consolidacao + folha-visao, Postgres descartável (docker run --rm --memory 384m --cpus 0.5, porta livre conferida com ss -ltn — use 55466 —, NUNCA tocar praxis-rh-dp na 5438, lixofortaleza-* nem os contêineres pg-e2e-* de outros agentes; senhas dev públicas em docker/initdb/01-roles.sql; PRAXIS_RH_MASTER_KEY = openssl rand -hex 32 (chave fraca é recusada); DATABASE_URL (praxis_rh_app) e DATABASE_URL_OWNER; prisma migrate deploy com a URL do owner; jest --config ./test/jest-e2e.json). Remover o contêiner no fim e confirmar a porta sem listener. Depois tsc --noEmit -p tsconfig.build.json, eslint e prettier --check só nos arquivos tocados. Clean Architecture/Clean Code/SOLID: regra em função pura em folha/regras/. 3 mutantes, um por vez, só o spec afetado (ex.: 7 últimos dias trocado por 7 primeiros; redução aplicada em dia de folga; aviso INDENIZADO tratado como trabalhado); registre mortos/sobreviventes/equivalentes. NÃO commitar, NÃO mergear, NÃO pushar. Escreva .superpowers/sdd/conectores-8b/relatorio.md curto: arquivos, números, mutantes, decisões fora do contrato, NÃO verificado. Português, caveman, curto.
