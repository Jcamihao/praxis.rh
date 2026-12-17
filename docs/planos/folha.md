# Folha

Índice: [PLANOS.md](../PLANOS.md). Estado em 2026-12-17.

Detalhe: `docs/superpowers/specs/2026-12-07-folha-backend-design.md`, plano `2026-12-07-folha-fase-a.md` (checkboxes desatualizados), `docs/CONTRATO-FOLHA.md`. A folha **nunca movimenta dinheiro**: calcula, fecha e exporta.

**Pronto (fase A, produção):** mestre por vínculo, competências, consolidação do Ponto, cálculo completo (tabelas 2026), 13º, rescisão, holerite, exportação canônica, fechamento, convenções coletivas.

**Pronto na develop:** conectores da Folha no backend: Afastamento do DP (6); teto mensal de HE e pendência `FOLHA_TETO_HE` (4); "como a folha vê o ponto" (5); ajuste de batida em competência fechada vira registro tardio (2); destino das horas e banco de horas (1); aviso prévio trabalhado na consolidação (8b); folha por empresa no Início e `FOLHA_ATRASADA` (10); calendário de obrigações e `OBRIGACAO_VENCENDO` (11); custo no Início, só ADMIN (12); origens por verba no holerite (3); reflexo de ausência (7); mestre a partir da admissão (16b). **Telas** (integradas em 2026-12-17, etapas 5a e 5b): folha com consolidação, linhas e holerite com origens; parâmetros da folha, gerar mestre e vocabulário.

**Aberto:**

- **PIX** nos dados bancários (`tipoChavePix`, `chavePix`; exige conta ou PIX). Reescrever a regra "sem dinheiro" e o teste `sem-dinheiro.spec.ts` para permitir só a chave informativa (sem QR, código de barras ou ordem de pagamento). Conferido em 2026-12-17: não existe no código.
- **Descontos por competência:** tipos fixos (uniforme, plano de saúde, outros com descrição obrigatória); informativo e entra no cálculo; gestor propõe, DP aprova; VT continua calculado (menor entre custo e 6%); adiantamento e pensão já existem. Uniforme e plano de saúde: validar com advogado (CLT art. 462) e exigir autorização do colaborador. Não existe no código.
- Formato final de exportação para a contabilidade (Onvio/Domínio): não definido.
- Decisão do dono: custo parcial no Início.
- O contador valida: 5º dia útil, datas de FGTS, DCTFWeb e aviso de férias, art. 488 e compensação do banco de horas.

**NÃO verificado:** fórmula de DSR sobre HE (pendente no contrato); fluxos reais das telas de Folha no navegador.
