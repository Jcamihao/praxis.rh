# Pessoas, Férias e Ponto

Índice: [PLANOS.md](../PLANOS.md). Estado em 2026-12-21.

Detalhe: `docs/CONTRATO-PESSOAS.md`, `CONTRATO-FERIAS.md`, `CONTRATO-PEDIDOS-AUSENCIA.md`, `CONTRATO-PONTO.md`, `CONTRATO-INDICADORES*.md`, `CONTRATO-PAINEL-INICIO.md`, `CONTRATO-R3-BUSCA.md`.

**Pronto (produção):** pessoas e vínculos (inclui aviso prévio, conector 8a), busca e painel; férias e ausências (lançamento, pedidos, saldos, calendário, resumo); ponto (registro manual interno, banco de horas gerencial, jornada, feriados, pendências; **não é REP**); indicadores e painel de Início.

**Pronto na develop:** Perfil 360 (conector 15; `GET /pessoas/:id/panorama`) com tela (vínculos, documentos, perfil fiscal e panorama, etapa 3 do front); registro por exceção, caminho C da pesquisa 671 (`GET/PUT /ponto/excecao/:empresaId`, só ADMIN, gate de 20 ativos, espelho do mês), só backend — **o front dessa tela ainda não existe e está anotado em [`docs/FRONT-PENDENTE-PESSOAS-FERIAS-PONTO.md`](../FRONT-PENDENTE-PESSOAS-FERIAS-PONTO.md)**; Ponto com a visão "como a folha vê" e reflexo de ausências (etapa 4 do front).

**Férias coletivas (2026-12-21, backend na develop, sem front):** campanha por empresa (mínimo de 10 dias, até 2 períodos por ano, avisos ao Ministério, ao sindicato e no local com 15 dias de antecedência registrados, sem bloquear o aplicar); aplicar gera uma ausência de férias PREVISTA por vínculo ativo, integral ou proporcional (menos de 12 meses não debita saldo), respeita o bloqueio do DP e ausências existentes; a rota individual não altera ausência coletiva. Migrations `20261230100000_ferias_coletivas` e `20261230110000_ferias_coletivas_unicidade`. **Regra da CLT em validação com profissional; reinício do período aquisitivo, setor e início já passado ficam como decisões abertas.** Plano: `docs/superpowers/plans/2026-12-21-ferias-coletivas.md`.

**Aberto:** ponto batido pelo colaborador (caminhos A/B da pesquisa 671), **bloqueado até validação jurídica** da Portaria MTP 671/2021. Texto conferido em 2026-12-16 (`docs/pesquisas/2026-12-16-portaria-671-2021-ponto-colaborador.md`): REP-P completo (INPI, atestado técnico, certificado ICP-Brasil A1 por estabelecimento, livro-razão imutável) e REP-A (condicionado a CCT vigente) seguem sendo produto novo; a escolha, e se a Praxis assume o Atestado do art. 89, é do dono com o advogado. Portal do colaborador (ver [usuarios-e-acesso.md](usuarios-e-acesso.md) e [backlog-produto.md](backlog-produto.md)).

**Decidido (2026-12-28):** o saldo do Ponto passa a refletir o aviso prévio trabalhado (em `fix/ponto-saldo-aviso-previo`). Só vínculo CLT por enquanto, sem campo CLT/PJ.
