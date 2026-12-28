# Backlog de produto (a validar)

Índice: [PLANOS.md](../PLANOS.md). Estado em 2026-12-17.

Origem: feedback de uma profissional de RH e decisões do dono de 2026-12-15 (spec `2026-12-15-usuarios-e-backlog-design.md`). **Regra:** cargos, onboarding e portal do colaborador só entram depois de ~5 conversas de validação com quem opera DP/RH (30 min cada, em 2 semanas; sugestão: 3 de 5 citam a dor sozinhas). PIX e descontos já estão liberados (ver [folha.md](folha.md)). A parte de planos, item a item (o que está decidido, o que trava, as âncoras no código, a forma da v1): [`docs/PLANO-BACKLOG-PRODUTO.md`](../PLANO-BACKLOG-PRODUTO.md).

**Tudo aberto:**

- **Engenharia de cargos** (operada pela empresa): catálogo (nome, CBO, família, missão, atribuições, requisitos) e `cargoId` no vínculo; níveis com piso e vigência (aviso, nunca bloqueio; sem teto); competências; trilha e promoção configurável. Versionado sobre `VinculoAlteracao`. Valor jurídico (CLT art. 461) conferido só por busca: validar com advogado.
- **Onboarding** sobre o motor de checklist do DP: prazo relativo à admissão (D-3 a D33), responsável por pessoa e papel, ferramenta, observação; template parametrizável.
- **Portal do colaborador ("Meu RH"):** férias (reusa pedido de ausência), atestado com upload cifrado (sem CID), contracheque de competência fechada, meus dados (alteração aprovada pelo DP), solicitações. Depois: banco de horas, declarações, onboarding próprio, ciência de comunicados, pedido de acesso LGPD.
- **WhatsApp** como canal de lembretes: hoje só protótipo (backend devolve 422); exige conta comercial verificada, modelos aprovados, celular e consentimento; fora até o e-mail e o convite estarem em produção.
- **Adiado / decidido:** acesso do ex-colaborador se decide quando o portal for feito (proposta registrada: leitura do histórico por 90 dias). Só CLT por enquanto, sem campo `tipo` no vínculo (2026-12-28).
- **Validação jurídica:** desconto de uniforme e plano de saúde; ponto batido pelo colaborador.

**NÃO verificado:** texto oficial da CLT e da Portaria 671.
