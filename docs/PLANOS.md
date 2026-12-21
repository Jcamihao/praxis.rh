# Planos do praxis.rh (índice)

Atualizado em 2026-12-21. Cada plano tem um arquivo em `docs/planos/`; este índice dá o resumo e o link. Estado de cada plano: **Pronto**, **Pronto na develop** (integrado, fora de produção), **Em andamento** e **Aberto** (nada feito). Fonte de verdade do estado geral: `docs/HANDOFF.md`. Quando o estado não foi conferido, está escrito no arquivo do módulo.

Produção hoje (2026-12-20): backend **v0.6.3**; frontend **v0.6.3**. A `develop` está à frente da `master` com: billing (régua de atraso, cobrança manual), telas do DP (calendário, conferência, desligamento com dossiê), descontos em folha, tabelas legais por comando e **férias coletivas (backend)**. Tag de versão só na `master`, em release pedido pelo dono.

Planos de execução concluídos foram apagados em 2026-12-16 (R0, R1, R2, MinIO, telas do analista e do candidato, Folha fase A, mensageria, DP fases 1 e 2, conectores ondas 0 a 2). Para ler um deles: `git show 0809424:docs/superpowers/plans/<arquivo>.md`. O histórico do plano de conectores está em `git show 9d3afdd:docs/planos/conectores.md`. Os arquivos por módulo foram reunidos em `docs/PLANOS.md` em 2026-12-17 de noite e voltaram a ser separados no mesmo dia (estado de 2026-12-17, conferido um a um; a versão única está no git antes deste índice).

## Resumo

| Plano | Estado | Arquivo |
|---|---|---|
| Admissões | Pronto; abertos só campos reais, retenção/privacidade e lembretes automáticos | [admissoes.md](planos/admissoes.md) |
| Pessoas, Férias e Ponto | Pronto; Perfil 360 e registro por exceção prontos na develop; ponto do colaborador bloqueado (jurídico) | [pessoas-ferias-ponto.md](planos/pessoas-ferias-ponto.md) |
| Folha | Fase A em produção; conectores e telas na develop; abertos PIX, descontos e exportação para a contabilidade | [folha.md](planos/folha.md) |
| DP | Fases 1 e 2 em produção; fase 3 e fase 4 (backend) na develop, fora de produção | [dp.md](planos/dp.md) |
| Conectores | Backend concluído (itens 1 a 18) e telas integradas na develop; nenhum item em produção | [conectores.md](planos/conectores.md) |
| Usuários e acesso | Fatias 1a, 1b, 2, 3a, 3b, 3c, 4 (telas) e 5 (teste de 14 dias, backend) prontas na develop; falta o front da fatia 5 | [usuarios-e-acesso.md](planos/usuarios-e-acesso.md) |
| Backlog de produto | Tudo aberto, depende de validação com quem opera DP/RH | [backlog-produto.md](planos/backlog-produto.md) |
| Plataforma e operação | Mensageria e deploy prontos; abertos itens de operação e segurança | [plataforma-e-operacao.md](planos/plataforma-e-operacao.md) |

**Plano do billing (2026-12-19, proposta):** [superpowers/plans/2026-12-19-billing-gateway.md](superpowers/plans/2026-12-19-billing-gateway.md) (assinatura, fatura, webhook, régua de 2 e 5 dias, e-mails, CLI).

**Plano de férias coletivas (2026-12-21):** [superpowers/plans/2026-12-21-ferias-coletivas.md](superpowers/plans/2026-12-21-ferias-coletivas.md) (backend pronto na develop: regra, dados, serviço e rotas; falta o front; regra da CLT em validação).

**Plano v0.6.3 (2026-12-19, proposta):** [superpowers/plans/2026-12-19-v063-dados-sensiveis.md](superpowers/plans/2026-12-19-v063-dados-sensiveis.md) (e-mail do candidato cifrado, chave PIX informativa, busca de pessoas além de 500).

**Plano de prontidão comercial (2026-12-19, proposta):** [superpowers/plans/2026-12-19-prontidao-comercial.md](superpowers/plans/2026-12-19-prontidao-comercial.md) (7 frentes: release, operação, front e Design, LGPD, validações, piloto, escala e tutorial). **Executado localmente em 2026-12-19 (develop, sem push): ver o topo do HANDOFF.** Documentos novos: `docs/RELEASE.md`, `docs/OPERACAO.md`, `docs/legal/`, `docs/validacoes/`, `docs/piloto/`, `docs/escala/`.

**Nenhum plano está 100% finalizado.** Os que mais se aproximam são Admissões e a base de Pessoas, Férias e Ponto.

**Plano vigente (2026-12-15):** [planos/plano-2026-12-15-usuarios-perfis-pix-descontos.md](planos/plano-2026-12-15-usuarios-perfis-pix-descontos.md) (decisões do dono; detalhe em `docs/superpowers/specs/2026-12-15-usuarios-e-backlog-design.md`).

Regra: ao mudar o estado de um item, atualize o arquivo do módulo aqui e o `docs/HANDOFF.md`.
