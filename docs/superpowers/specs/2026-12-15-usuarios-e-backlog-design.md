# Cadastro de usuários e backlog de produto (rascunho)

Data: 2026-12-15. Origem: feedback de uma profissional de RH e decisões do dono na mesma data. **Só planejamento, nenhum código.** Rascunho a revisar antes de virar plano de execução.

## 1. Cadastro de usuários e perfis (vem antes de tudo)

**Estado atual (verificado no código):** `Usuario` só tem `papel` (ADMIN | ANALISTA) e `ativo`. Módulos são ligados por escritório (`ModuloEscritorio`). Não há rota de usuário (só o CLI `criar-escritorio`), nem reset de senha, nem ligação `Usuario` → `Vinculo`.

**Decisões do dono (2026-12-15):**
- Papéis: manter ADMIN e ANALISTA (DP); adicionar GESTOR e COLABORADOR.
- `Usuario.vinculoId` opcional e único; GESTOR e COLABORADOR exigem. Identidade sempre do token.
- **Convite por link de uso único (decisão final do dono em 2026-12-15, reverte a senha descartável):** o ADMIN cria o usuário (e-mail, papel, módulos) e o sistema envia por e-mail um link de uso único com prazo; só o SHA-256 do token fica no banco (como `LinkCandidato`). A pessoa define a própria senha pela política existente; ao concluir, derruba sessões antigas e audita. Sem senha descartável: o ADMIN nunca conhece credencial. Reenvio com limite de tentativas. Muda as etapas 2 e 3 do plano de 2026-12-11 (que previa senha descartável e deixava convite para depois).
- **Módulos por usuário** (`UsuarioModulo`): sem linhas = todos os módulos contratados; com linhas = só esses. Atende o pedido de usuário só com Folha.
- **Gestor vê a equipe completa** (cadeia por `gestorVinculoId`, com proteção contra ciclo) com o perfil 360, **sem salário, dados bancários e saúde**.
- Desativar revoga sessões, não apaga. Não desativar nem rebaixar o último ADMIN. Ninguém altera o próprio papel. Tudo auditado.
- Rotas previstas: `POST /usuarios`, `GET /usuarios`, `PATCH /usuarios/:id`, `POST /usuarios/:id/reenviar-convite` e `POST /publico/convite/aceitar`. Reset de senha reaproveita o token.
- Item de segurança: **sempre com revisor**.

**Fases:** 1 = convite pelo ADMIN, papel, módulos por usuário, desativar, auditoria (destrava o teste de um usuário só com Folha). 2 = GESTOR e COLABORADOR com vínculo e escopo. 3 = telas, reset de senha, papel "contador externo" (leitura).

**Ponto pelo colaborador (fase 2, bloqueado):** o contrato do Ponto hoje é registro manual interno, "não é REP" (Portaria MTP 671/2021). Colaborador bater o próprio ponto exige horário de servidor, origem nova e análise jurídica (comprovante, imutabilidade, certificação). **Validar com advogado antes de implementar.** Texto da portaria não conferido.

## 2. PIX nos dados bancários
- Campos extras `tipoChavePix` (CPF, CNPJ, e-mail, celular, aleatória) e `chavePix` em `DadosBancariosDto`; **obrigatório**, validado por tipo; dentro do JSON cifrado (sem migration provável); mascarar na tela.
- Se a empresa mantiver conta e PIX, vale o que a empresa decidir (campo de preferência).
- **Reescrever a regra "sem dinheiro":** continuam proibidos QR, código de barras e ordem de pagamento; passa a ser permitido o campo informativo da chave. Ajustar o teste `sem-dinheiro.spec.ts` (hoje falha com "PIX") e o texto do CONTRATO-FOLHA.

## 3. Descontos na folha
- Lançamento **por competência**, informativo **e** entra no cálculo; DP e gestor podem lançar (depende da seção 1).
- Tipos fixos novos: uniforme, plano de saúde, outros (descrição obrigatória). Adiantamento e pensão já existem no motor.
- **VT continua calculado** (menor entre custo e 6% do salário-base, proporcional, suspenso em falta); não existe desconto manual de VT (decisão de 2026-12-09 mantida). VA/VR segue em `beneficioValorCentavos`.
- Entra na exportação para a contabilidade.

## 4. Onboarding (sobre o motor de checklist que já existe)
- O motor de checklists por evento **já está implementado** (DP fase 1: `Checklist`, `ChecklistPasso`, `ChecklistParametro`). Onboarding = novos modelos sobre ele, não um sistema novo.
- Modelo com prazo relativo à admissão (D-3, D1, D7, D15, D30...), responsável por **pessoa e papel**, ferramenta e observação; modelo padrão a partir do cronograma enviado no feedback.
- **v1 parametrizável** (offsets e liga/desliga de passo); edição livre de template fica para depois, como no spec do DP.
- Só entra depois da validação (seção 11).

## 5. Engenharia de cargos (operada pela empresa, cadastro simples)
1. Catálogo de cargos (nome, CBO, família, missão, atribuições, requisitos); vínculo e admissão passam a usar `cargoId`; migrar o `cargo` texto livre.
2. Níveis com **piso** e vigência; aviso (nunca bloqueio) quando o salário fica abaixo do piso; sem teto.
3. Competências por cargo.
4. Trilha e promoção com critério configurável (mérito ou antiguidade).
- Cargo **versionado**, apoiado no `VinculoAlteracao` (item 14 do spec de conectores).
- Valor jurídico (CLT art. 461, §2º e §3º, após Lei 13.467/2017): conferido só por busca, **validar com advogado antes de usar em material de venda**.

## 6. Ordem sugerida
Usuários e perfis (fase 1) → PIX → descontos → cargos (fase 1) → onboarding (depende do módulo DP) → ponto do colaborador (após validação jurídica).

## 7. Não verificado
Perfil 360: backend integrado na develop (`GET /pessoas/:id/panorama`, merge `388bec8`), código não revisado por mim e sem tela; detalhes da mensageria para o e-mail de primeiro acesso; texto oficial da CLT e da Portaria 671; o plano de 2026-12-11 (contas e usuários) só foi achado depois: reconciliado na seção 13.

## 8. Decisão aberta do dono
Separação entre ADMIN e ANALISTA ainda nebulosa (pedido do dono em 2026-12-15). Hoje, pelo código: ADMIN-only em empresas (criar/editar), configuração e histórico de lembretes e mensageria; folha, ponto e demais rotas aceitam ADMIN e ANALISTA. Definir a matriz papel x ação antes da fase 1 de usuários.

## 9. Decisões de 2026-12-15 (continuação)
- **ADMIN** = dono do escritório (usuários, empresas, configurações, mensageria). **ANALISTA** = operador do DP (pessoas, admissão, ponto, folha). Regra: rota sem papel declarado = nega.
- **COLABORADOR (portal "Meu RH")**: rotas próprias `/meu/*`, sempre pelo vínculo do token, sem reaproveitar rotas de ADMIN/ANALISTA.
  - MVP: férias (saldo, pedido, acompanhamento; reusa `POST /ausencias/pedidos`), atestado (tipo `ATESTADO` já existe; falta upload cifrado via `Arquivo`; dado sensível, sem CID), holerite próprio, meus dados (alteração com aprovação do DP), solicitação de aumento/promoção (gestor opina, ADMIN/ANALISTA decide; usa piso e trilha de cargos; grava em `VinculoAlteracao`).
  - Depois: ponto (após validação jurídica), banco de horas próprio, declarações (vínculo, informe), checklist do meu onboarding, ciência de comunicados/políticas, pedido de acesso a dados (LGPD).

## 10. Portal do colaborador: decisões (2026-12-15)
- Login e convite por **e-mail** na v1 (medir quantos colaboradores não têm antes de abrir outro caminho).
- Férias: **DP decide, gestor dá parecer** (reusa `Ausencia` PEDIDA).
- Contracheque só de competência **fechada**.
- Solicitações na v1: **aumento/promoção, declaração de vínculo e alteração de dados** (entidade nova `SolicitacaoColaborador`).
- **Escopo por vínculo único (decisão final de 2026-12-15, reverte a ideia de `pessoaId`):** `Usuario.vinculoId` opcional e único; COLABORADOR e GESTOR exigem. Cada login vê só o próprio vínculo. Rotas `/meu/*` filtram sempre pelo `vinculoId` do token. Consequência aceita: quem tem vínculo em duas empresas precisa de dois logins, e o e-mail de `Usuario` é único global (precisa de e-mails diferentes).
- **Em aberto:** (a) ex-colaborador com vínculo desligado (proposta: leitura do histórico por 90 dias, prazo é palpite); (b) campo `tipo` de vínculo (CLT, PJ; proposta: criar agora com padrão CLT); (c) o que o PJ vê (contratos, notas, pagamentos: suposição, não validada).

## 11. Críticas aceitas (2026-12-15)
- **Validar antes de construir:** cargos, onboarding e portal do colaborador só entram depois de ~5 conversas com quem opera DP/RH (30 min cada, 2 semanas; critério sugerido: 3 de 5 citam a dor sozinhas). O plano não nasce de um único feedback. Constrói-se já: usuários/perfis (fase 1 reduzida), PIX e descontos.
- Gestor vê faixa e nível do cargo, não o salário, ao opinar sobre aumento (ou vê o salário só dentro da solicitação).
- Descontos: gestor **propõe**, DP **aprova**. Desconto de uniforme e plano de saúde: validar com advogado (CLT art. 462) e exigir autorização do colaborador.
- Dados bancários: exige **conta ou PIX**; a empresa define o preferido.
- Fase 1 de usuários: ADMIN e ANALISTA, convite pelo ADMIN e módulos por usuário (justificada por risco de segurança). GESTOR e COLABORADOR na fase 2.

## 12. Matriz ADMIN x ANALISTA (aprovada pelo dono em 2026-12-15)
Princípio: ADMIN = estrutura e configuração do escritório; ANALISTA = operação diária do DP; ADMIN pode tudo que o ANALISTA pode. Regra nova: **rota sem `@Papeis` = nega** (rotas públicas e `/auth/*` marcadas explicitamente). Módulo por usuário vale além do papel.

| Área | ADMIN | ANALISTA |
|---|---|---|
| Usuários (convidar, papel, módulos, desativar) — novo | sim | não |
| Empresas: criar, editar modelo de documentos | sim | não |
| Empresas: ler lista, detalhe, modelo | sim | sim |
| Configuração e histórico de lembretes | sim | não |
| Mensageria (`/mensagens`) | sim | não |
| `POST /lembretes/avisar-vencidos` | sim | não |
| Lembretes pessoais | sim | sim |
| Pessoas, vínculos, admissões (incl. cancelar), férias e ausências, ponto (incl. feriados, jornada, ajuste de banco) | sim | sim |
| Folha: mestre, competências, consolidar, convenções (com auditoria) | sim | sim |
| Início e `/auth/*` | sim | sim |
| `/publico/*` e `/saude` | públicas | públicas |

Não verificado: lista extraída das anotações dos controllers, não método a método; filtro de lembretes por usuário dono não conferido. Exige teste por rota.

## 13. Reconciliação com o plano de contas e usuários (2026-12-11)
O plano de 2026-12-11 já cobre: conta pelo terminal, primeiro acesso (lá com senha descartável; **substituída pelo convite**, seção 1), usuários pelo ADMIN (listar, criar, desativar, trocar papel; nunca desativar ou rebaixar o último ADMIN), telas e teste de 14 dias. Este documento **não duplica** essas etapas; ele acrescenta:
- **Módulos por usuário** (`UsuarioModulo`).
- **Padrão negar** em toda rota sem `@Papeis` e a **matriz ADMIN x ANALISTA** (seção 12).
- Papéis **GESTOR** e **COLABORADOR** e o portal do colaborador (fase 2, depois da validação com quem opera DP/RH).
- Críticas aceitas (seção 11), PIX (conta ou PIX), descontos (gestor propõe, DP aprova), cargos e onboarding (após validação).
Ordem: etapas 2 e 3 do plano de 2026-12-11 (adaptadas ao convite) primeiro, com módulos por usuário e padrão negar junto da etapa 3.
