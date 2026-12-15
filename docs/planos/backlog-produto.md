# Backlog de produto (a validar)

Origem: feedback de uma profissional de RH e decisões do dono em 2026-12-15. Detalhe na spec `docs/superpowers/specs/2026-12-15-usuarios-e-backlog-design.md`.

**Regra:** cargos, onboarding e portal do colaborador só entram depois de ~5 conversas de validação com quem opera DP/RH (30 min cada, 2 semanas; sugestão: 3 de 5 citam a dor sozinhas). PIX e descontos vão já (ver `folha.md`).

## Aberto
- **Engenharia de cargos** (operada pela empresa, cadastro simples): catálogo de cargos (nome, CBO, família, missão, atribuições, requisitos) e `cargoId` no vínculo; níveis com **piso** e vigência (aviso, nunca bloqueio; sem teto); competências; trilha e promoção configurável (mérito ou antiguidade). Versionado, apoiado em `VinculoAlteracao`. Valor jurídico (CLT art. 461) conferido só por busca: validar com advogado.
- **Onboarding:** ver `dp.md`.
- **Portal do colaborador ("Meu RH"):** férias (reusa pedido de ausência), atestado com upload cifrado (sem CID), contracheque de competência fechada, meus dados (alteração aprovada pelo DP), solicitações (aumento ou promoção, declaração de vínculo, alteração de dados). Depois: banco de horas, declarações, onboarding próprio, ciência de comunicados, pedido de acesso LGPD.
- **WhatsApp** como canal de lembretes: hoje só protótipo (backend devolve 422). Exige conta comercial verificada, modelos aprovados, celular e consentimento. Fora até o e-mail e o convite estarem em produção.
- **Em aberto:** ex-colaborador com vínculo desligado (proposta: leitura do histórico por 90 dias); campo `tipo` do vínculo (CLT, PJ); o que o PJ vê.
- **Validação jurídica:** desconto de uniforme e plano de saúde; ponto batido pelo colaborador.
