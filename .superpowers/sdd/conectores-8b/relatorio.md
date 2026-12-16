# Item 8b: aviso trabalhado na consolidação (backend)

Branch feat/folha-aviso-trabalhado. Sem commit.

## Arquivos
- novo: backend/src/folha/regras/aviso-trabalhado.ts (efeitoDoAviso, pura)
- novo: backend/src/folha/regras/aviso-trabalhado.spec.ts (14 testes: função + consolidação)
- novo: backend/test/folha-aviso-trabalhado.e2e-spec.ts (1 teste)
- alterado: backend/src/folha/regras/consolidacao-ponto.ts (param opcional `aviso`; dia abonado não conta falta; jornada exigida reduzida)
- alterado: backend/src/folha/competencias.service.ts (injeta AvisoPrevioRepositorio; lerPeriodo carrega avisos em uma consulta)
- alterado: backend/src/folha/competencias.service.spec.ts (só setup: 7º argumento e mock tx.avisoPrevio)
- alterado: backend/src/pessoas/aviso-previo.repositorio.ts (doVinculosNoPeriodo)
- alterado: backend/src/pessoas/pessoas.module.ts (exporta AvisoPrevioRepositorio)

## Números
- unit aviso-trabalhado.spec: 14/14 verde (TZ America/Sao_Paulo, Asia/Tokyo, UTC)
- consolidacao-ponto.spec: verde sem mudança; competencias.service.spec: 26/26 verde
- e2e folha-aviso-trabalhado: 1/1 verde (2x, após ajuste de tipo)
- e2e folha-consolidacao: 5/5 verde
- tsc --noEmit -p tsconfig.build.json: limpo. eslint e prettier --check nos arquivos tocados: limpo

## Mutantes (um por vez, spec aviso-trabalhado.spec)
- M1 7 últimos -> 7 primeiros: MORTO (3 falhas)
- M2 redução aplicada em dia de folga: MORTO (1 falha)
- M3 INDENIZADO tratado como trabalhado: MORTO (2 falhas)
- Arquivos restaurados e conferidos.

## Decisões fora do contrato
- Aviso por vínculo: schema tem unique (vinculo, escritorio); não há status de cancelado (remover apaga). Só existe um aviso por vínculo; sem regra extra.
- Dia abonado: registrarDia recebe diaUtil=false, então atestado no dia abonado deixa de contar em faltasComAtestado. Efeito colateral aceito.
- Redução de 2 h: jornada exigida = jornadaDiaria - 120 (mín 0). Extra é trabalhado acima da jornada reduzida, então trabalhar a jornada cheia gera extra. O contrato dizia "menos extra": a conta segue o texto da regra de jornada exigida; confirmar com o dono.
- Atraso não muda com a redução (redução é de jornada, não de entrada).
- Nenhum campo novo no snapshot.

## NÃO verificado
- folha-visao e2e: falha antes do teste por coluna usaBancoDeHoras. O backend/node_modules é link para praxis-wt-develop e o Prisma client é mais novo que este branch. Não regenerei o client (compartilhado). Problema de ambiente, não deste diff.
- Banco de horas (saldoDoVinculo) não é ciente do aviso: dia de redução pode aparecer como débito de 2 h. Fora do escopo do contrato; precisa decisão.
- Contador: regra legal (CLT art. 488) a validar antes de produção.
- Testes repetidos (15/30) não rodados.
- graphify-out/ criado na worktree (untracked), não commitar.

## Rodada 2 (correções-1)

- Decisão do dono: redução de 2 h conta trabalhar além da jornada reduzida como extra (o texto "menos extra" do plano estava errado).
- Banco de horas: `deltaDoDia` e `saldoDoVinculo` em ponto/regras/banco.ts ganharam ajuste opcional por dia (`ajusteDoDia`). Sem o parâmetro, o cálculo é o mesmo de antes. A consolidação passa o aviso. Dia abonado credita o trabalhado, sem desconto. Dia com redução desconta a jornada reduzida.
- Testes novos (aviso-trabalhado.spec, banco de horas): 6 h na jornada reduzida = 0; 8 h = +120; sem aviso = -120; abonado sem batida = 0; abonado com batida = +480. Total 19/19 verde em America/Sao_Paulo, Asia/Tokyo e UTC.
- Unit tocados: banco.spec 11/11, consolidacao-ponto.spec 31/31, ponto-leitura.spec 5/5, servicos.spec 9/9.
- Mutantes (um por vez, aviso-trabalhado.spec): M1 7 últimos -> 7 primeiros MORTO (4 falhas); M2 redução em dia de folga MORTO (1); M3 banco ignora aviso MORTO (3). Arquivos restaurados.
- Ambiente: `npx prisma generate` rodado nesta branch. Como backend/node_modules é link para praxis-wt-develop, o client gerado ficou LÁ, compartilhado com as outras worktrees. A falha antiga do folha-visao (coluna usaBancoDeHoras) saiu com essa regeneração.
- E2E (Postgres descartável 55466, removido, porta sem listener; migrate deploy desta branch): folha-aviso-trabalhado 1/1; folha-consolidacao 5/5; folha-visao 11/11; folha-mestres 19/19; ponto-tardio 8/8; ponto 21/21; ponto-cenarios 7/7; folha-rls 18/18 (serial); ponto-rls 16/16 (serial).
- Tsc limpo; eslint e prettier limpos nos arquivos tocados.
- Decisão aberta: saldo exibido pelo Ponto (marcacoes.service, deltaDoDia sem ajuste) NÃO reflete o aviso. Fica para decisão do dono.
- NÃO verificado: contador (CLT art. 488); testes repetidos 15/30; graphify-out/ untracked, não commitar; sem commit.

## Rodada 3 (correcoes-2, revisão sonnet em revisao.md.out.md)

Feito:
- ALTA 1: aviso carregado por `doVinculosAtePeriodo` (inicio <= ate, sem filtro de fim). Banco de dezembro continua reduzido pelo aviso de novembro. Teste unit (aviso-trabalhado.spec) e e2e (banco de abril = 0 no vínculo DUAS).
- MÉDIA 2: dia abonado com batida: jornada exigida 0 (`jornadaExigidaNoDia`), sem atraso, trabalhado vira extra, igual ao banco. Sem aviso o snapshot não muda. Teste unit.
- MÉDIA 3: `efeitoDoAviso` compara `dia >= somarDias(fim, -6)`, sem gerar lista. Mesmos testes passam.
- Item 5: testes novos: aviso anterior à janela com banco; atraso e extra em dia abonado; `deltaDoDia` com jornada < 120 (banco.spec); competencias.service.spec prova que o aviso chega a consolidarPonto (minutosHe50 120 -> 240); e2e com dia 13 não abonado, 14 a 20 abonados, DUAS e banco.

Documentado (item 4):
- Atestado em dia abonado sai de faltasComAtestado: correto, o dia não é exigido.
- FALTA lançada em dia abonado some, sem entrar em faltasDescartadas. Aceito, não simplificado (mudaria registrarDia).
- efeitoDoAviso devolve 120 também em folga e feriado; quem chama filtra (comentado na função).
- Decisão aberta: saldo exibido pelo Ponto (marcacoes.service, deltaDoDia sem ajuste) NÃO reflete o aviso.

Mutantes (um por vez): M-A Math.max removido do banco: MORTO (1 falha em banco.spec). M-B atraso em dia abonado: MORTO (1 falha em aviso-trabalhado.spec). M-C filtro de fim reintroduzido no repositório: MORTO (e2e folha-aviso-trabalhado). Arquivos restaurados.

Números (Rodada 3):
- Unit: aviso-trabalhado 21/21 nos 3 fusos; banco.spec 12/12 (TZ UTC); competencias.service.spec 27/27 (UTC).
- E2E (Postgres descartável 55468, removido, porta sem listener; prisma generate desta branch): folha-aviso-trabalhado 1/1; folha-consolidacao 5/5; folha-visao 11/11; ponto 21/21; ponto-cenarios 7/7; ponto-tardio 8/8; ponto-rls 16/16 (serial).
- tsc limpo; eslint e prettier limpos nos arquivos tocados.
- Client Prisma: regenerado para esta branch (o link backend/node_modules aponta para praxis-wt-develop, então o client fica compartilhado).

NÃO verificado: contador (CLT art. 488); testes repetidos 15/30; folha-mestres e folha-rls não rodados nesta rodada (rodaram na 2 antes destas mudanças); graphify-out/ untracked, sem commit.
