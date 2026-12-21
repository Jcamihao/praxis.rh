# Férias coletivas: plano de implementação

> **Para quem executa:** um subagente por tarefa, nesta ordem (haiku implementa, sonnet revisa, o agente principal confere). Regras de máquina leve do dono valem. Testes em um fuso e só dos arquivos tocados.

**Data:** 2026-12-21. **Base:** `develop`. **Autorização do dono (2026-12-21):** "pode" começar as férias coletivas. Tudo local: sem push, release nem VPS.

**Meta:** a empresa planeja férias coletivas (todos os vínculos ativos de uma empresa cliente), registra os avisos obrigatórios e aplica, gerando uma ausência de férias PREVISTA por vínculo.

## Regras (CLT arts. 139 a 141: **regra em validação**, sem advogado nem contador ainda)

- Vale para a empresa toda (não há cadastro de setor: setor fica fora).
- No máximo **2 períodos** por ano civil da empresa, nenhum com **menos de 10 dias** corridos.
- **Avisos** com no mínimo **15 dias** de antecedência do início: Ministério do Trabalho, sindicato e aviso afixado no local. O sistema **registra a data de cada aviso**; mostra pendência e prazo. Aplicar **não é bloqueado** por aviso faltando (devolve `pendencias`); constante `BLOQUEIA_APLICAR_SEM_AVISOS = false` para o dono mudar depois.
- Vínculo com **12 meses ou mais** na data de início: a ausência conta no saldo de férias como as individuais. Vínculo com **menos de 12 meses**: ausência criada, marcada como **proporcional**, sem debitar o saldo; o reinício do período aquisitivo **não** é implementado (limite aceito e documentado).
- As regras de fracionamento individual (3 frações, 14 dias) **não** se aplicam à coletiva; sobreposição com outra ausência do mesmo vínculo continua proibida (o vínculo em conflito é listado e **não** recebe a ausência).
- Só vínculos ATIVOS na data de início entram. Aplicar é idempotente.

## Tarefas

- **F1 regra pura** (`backend/src/ferias/coletivas/regras-coletivas.ts` + spec): validar período (>=10 dias, fim>=início, no máximo 2 por ano civil), prazo de aviso (início − 15 dias, em dia civil de São Paulo), pendências, elegibilidade e proporcionalidade por vínculo, conflito de sobreposição.
- **F2 dados** (migration `..._ferias_coletivas`): tabela `FeriasColetivas` (id, escritorioId, empresaClienteId, inicio, fim, situacao PLANEJADA|APLICADA|CANCELADA, avisoMinisterioEm, avisoSindicatoEm, avisoLocalEm, criadoPorId, criadoEm, aplicadoEm) com RLS FORCE e FK composta; `Ausencia.feriasColetivasId` opcional e `origem` aceita COLETIVA. Ensaio de migração.
- **F3 serviço e rotas** (ADMIN e ANALISTA; matriz de papéis): criar, listar, detalhe com pré-visualização (elegíveis, proporcionais, conflitos, pendências), registrar aviso, aplicar (transação, idempotente), cancelar (cancela as ausências PREVISTA geradas). Auditoria sem dado pessoal.
- **F4 front**: lista, criação, detalhe com os três avisos e botão Aplicar (resultado desconhecido não repete; corrida de empresa trocada).
- **F5 revisão sonnet com mutantes e integração real**, ensaio de migração, handoff.

## Decisões abertas do dono

1. Bloquear o aplicar sem os 3 avisos? (hoje: não bloqueia, só avisa.)
2. Reinício do período aquisitivo dos vínculos com menos de 12 meses (hoje: fora).
3. Setor: exige cadastro de setor (hoje: empresa inteira).

## NÃO verificado (ao escrever)

Nada implementado. Regras da CLT não conferidas com profissional.
