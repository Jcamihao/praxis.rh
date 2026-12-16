# Folha

Detalhe: `docs/superpowers/specs/2026-12-07-folha-backend-design.md`, plano `2026-12-07-folha-fase-a.md` (checkboxes desatualizados), `docs/CONTRATO-FOLHA.md`.
A folha **nunca movimenta dinheiro**: calcula, fecha e exporta.

## Pronto (fase A, produção)
Mestre por vínculo, competências, consolidação do Ponto, cálculo completo (tabelas 2026), 13º, rescisão, holerite, exportação canônica, fechamento, convenções coletivas.

## Pronto na develop (fora de produção, só backend, sem tela)
Conectores da Folha: Folha lê o Afastamento do DP (6); teto mensal de HE e pendência `FOLHA_TETO_HE` (4); visão "como a folha vê o ponto" (5); ajuste de batida em competência fechada vira registro tardio (2); destino das horas e banco de horas (1); aviso prévio trabalhado na consolidação (8b); folha por empresa no Início e pendência `FOLHA_ATRASADA` (10); calendário de obrigações e pendência `OBRIGACAO_VENCENDO` (11); custo no Início, só ADMIN (12); origens por verba no holerite (3); estimativa de reflexo de ausência (7); mestre a partir da admissão (16b). Telas: prompt em `docs/PROMPT-CLAUDE-DESIGN-CONECTORES-E-ADMISSOES.md`. Falta o contador validar o 5º dia útil, as datas de FGTS, DCTFWeb e aviso de férias, o art. 488 e a compensação do banco de horas.

## Aberto
- **PIX** nos dados bancários: campos extras `tipoChavePix` e `chavePix`, exige conta ou PIX. Reescrever a regra "sem dinheiro" e o teste `sem-dinheiro.spec.ts` para permitir só a chave informativa (sem QR, código de barras ou ordem de pagamento).
- **Descontos por competência:** tipos fixos (uniforme, plano de saúde, outros com descrição obrigatória); informativo e entra no cálculo; **gestor propõe, DP aprova**. VT continua calculado (menor entre custo e 6%); adiantamento e pensão já existem no motor. Uniforme e plano de saúde: validar com advogado (CLT art. 462) e exigir autorização do colaborador.
- Telas dos conectores da Folha (ver "Pronto na develop") e decisões do dono: custo parcial no Início e saldo do Ponto refletir o aviso prévio.
- Formato final de exportação para a contabilidade (Onvio/Domínio): não definido.

## Não verificado
Fórmula de DSR sobre HE segue pendente no contrato; fluxos reais das telas de Folha no navegador.
