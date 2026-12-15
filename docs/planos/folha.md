# Folha

Detalhe: `docs/superpowers/specs/2026-12-07-folha-backend-design.md`, plano `2026-12-07-folha-fase-a.md` (checkboxes desatualizados), `docs/CONTRATO-FOLHA.md`.
A folha **nunca movimenta dinheiro**: calcula, fecha e exporta.

## Pronto (fase A, produção)
Mestre por vínculo, competências, consolidação do Ponto, cálculo completo (tabelas 2026), 13º, rescisão, holerite, exportação canônica, fechamento, convenções coletivas.

## Aberto
- **PIX** nos dados bancários: campos extras `tipoChavePix` e `chavePix`, exige conta ou PIX. Reescrever a regra "sem dinheiro" e o teste `sem-dinheiro.spec.ts` para permitir só a chave informativa (sem QR, código de barras ou ordem de pagamento).
- **Descontos por competência:** tipos fixos (uniforme, plano de saúde, outros com descrição obrigatória); informativo e entra no cálculo; **gestor propõe, DP aprova**. VT continua calculado (menor entre custo e 6%); adiantamento e pensão já existem no motor. Uniforme e plano de saúde: validar com advogado (CLT art. 462) e exigir autorização do colaborador.
- **Fase B** (conectores onda 2): drill-down do holerite (3), ausências do aviso (8b), calendário de obrigações (11), custo no Início (12).
- Formato final de exportação para a contabilidade (Onvio/Domínio): não definido.

## Não verificado
Fórmula de DSR sobre HE segue pendente no contrato; fluxos reais das telas de Folha no navegador.
