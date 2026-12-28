# Folha

Índice: [PLANOS.md](../PLANOS.md). Estado em 2026-12-17.

Detalhe: `docs/superpowers/specs/2026-12-07-folha-backend-design.md`, plano `2026-12-07-folha-fase-a.md` (checkboxes desatualizados), `docs/CONTRATO-FOLHA.md`. A folha **nunca movimenta dinheiro**: calcula, fecha e exporta.

**Pronto (fase A, produção):** mestre por vínculo, competências, consolidação do Ponto, cálculo completo (tabelas 2026), 13º, rescisão, holerite, exportação canônica, fechamento, convenções coletivas.

**Pronto na develop:** conectores da Folha no backend: Afastamento do DP (6); teto mensal de HE e pendência `FOLHA_TETO_HE` (4); "como a folha vê o ponto" (5); ajuste de batida em competência fechada vira registro tardio (2); destino das horas e banco de horas (1); aviso prévio trabalhado na consolidação (8b); folha por empresa no Início e `FOLHA_ATRASADA` (10); calendário de obrigações e `OBRIGACAO_VENCENDO` (11); custo no Início, só ADMIN (12); origens por verba no holerite (3); reflexo de ausência (7); mestre a partir da admissão (16b). **Telas** (integradas em 2026-12-17, etapas 5a e 5b): folha com consolidação, linhas e holerite com origens; parâmetros da folha, gerar mestre e vocabulário.

**Aberto:**

- **PIX** nos dados bancários: feito na v0.6.3 (Tarefa 2). Só chave informativa e cifrada dentro de `dadosBancarios.chavePix` (CPF, CNPJ, e-mail, telefone ou aleatória); sem QR, código de barras ou ordem de pagamento. A guarda `folha-sem-dinheiro.e2e-spec.ts` tem exceção só para o identificador `chavePix`. Front: campo opcional no mestre; passo do candidato fica pendente.
- Decidido (agente principal, 2026-12-19): a leitura do mestre devolve a chave inteira, sem máscara, porque a tela precisa do valor para editar (os dados bancários já saem inteiros). O passo de dados da folha do candidato não recebe a chave PIX agora.
- **Descontos por competência:** tipos fixos (uniforme, plano de saúde, outros com descrição obrigatória); informativo e entra no cálculo; gestor propõe, DP aprova; VT continua calculado (menor entre custo e 6%); adiantamento e pensão já existem. Uniforme e plano de saúde: validar com advogado (CLT art. 462) e exigir autorização do colaborador. **Status:** implementado no branch `feat/folha-descontos` (backend e front mínimo, CONTRATO-FOLHA 10-K); teto de 30% é hipótese pendente do advogado; pendente revisão sonnet.
- Formato final de exportação para a contabilidade (Onvio/Domínio): não definido.
- **Decidido (2026-12-28):** custo no Início fica parcial, com o aviso de quantas empresas fecharam (como já está).
- O contador valida: 5º dia útil, datas de FGTS, DCTFWeb e aviso de férias, art. 488 e compensação do banco de horas.

**NÃO verificado:** fórmula de DSR sobre HE (pendente no contrato); fluxos reais das telas de Folha no navegador.

## Tabelas legais: carga por ano (branch feat/tabelas-legais-carga)

- Comandos: `npm run tabelas:carregar -- --arquivo <json> [--dry-run]` e `npm run tabelas:conferir -- [--dias 90]`.
- Carga valida (tipo, datas, sem sobreposição de vigência, faixas em ordem, alíquota 0 a 10000 bps, `fonte` obrigatória) e grava TabelaLegal + FaixaTabela numa transação. Mesma tabela já carregada = `ja carregada`. A `fonte` vai em `parametros.fonte` (sem migration nova).
- Sem tabela para a competência: 422 com "A tabela legal desta competencia ainda nao foi carregada. Fale com o suporte." (cálculo, décimo e rescisão).
- Operação e passo a passo: `docs/OPERACAO.md`, seção 12.
- NAO verificado: valores de 2027 (não existem em fonte oficial no registro; nada foi inventado).
