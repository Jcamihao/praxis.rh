# Plano do backlog de produto (ficha por item)

Anotação de 2026-12-17. É a parte de **planos** do backlog: por item, o que já está decidido, o que trava, o que já existe no código pra construir em cima, e a forma da v1 quando (e se) destravar. Não é aprovação pra construir — a trava comum continua valendo. Resumo geral: [planos/backlog-produto.md](planos/backlog-produto.md); decisões originais: `docs/superpowers/specs/2026-12-15-usuarios-e-backlog-design.md` (seções 2 a 11).

## Trava comum (a regra do dono, 2026-12-15)

Cargos, onboarding e portal do colaborador **só entram depois de ~5 conversas de validação** com quem opera DP/RH (30 min cada, em 2 semanas; critério: 3 de 5 citam a dor sozinhas). O plano não nasce de um único feedback. **Liberados dessa trava** só PIX e descontos (decisão do dono, vão para a Frente Folha — ver [planos/folha.md](planos/folha.md)).

## 1. PIX nos dados bancários — liberado, zero código

- **Decidido:** campos `tipoChavePix` (CPF, CNPJ, e-mail, celular, aleatória) e `chavePix`, obrigatório com validação por tipo, dentro do JSON **cifrado** dos dados bancários, mascarado na tela. Exige **conta ou PIX**. A empresa escolhe a preferência quando mantém os dois. Proibido para sempre: QR, código de barras, ordem de pagamento — a chave é informativa.
- **Âncoras:** os dados bancários moram no **mestre da folha** (`src/folha/mestre-dto.ts` + `mestres.service.ts`, JSON cifrado — provável sem migration). Conferido em 2026-12-17: `tipoChavePix`/`chavePix` não existem em lugar nenhum.
- **A peça delicada:** reescrever a regra "sem dinheiro" — os e2e `test/dp-sem-dinheiro.e2e-spec.ts` e `test/folha-sem-dinheiro.e2e-spec.ts` hoje provam que nada movimenta dinheiro; eles passam a provar que o PIX é **informativo** (existe, aparece mascarado, não gera pagamento). Texto do `CONTRATO-FOLHA.md` acompanha.
- **Forma da v1:** campo no mestre (backend + tela de mestre/dados de folha), validador por tipo de chave (CPF/CNPJ com dígito, e-mail, celular com DDI, aleatória com os formatos do BC), cifrado AAD como o resto do bancário, máscara na tela, dois e2e reescritos com o caso PIX.

## 2. Descontos por competência — liberado, zero código, nasce com pé jurídico

- **Decidido:** lançamento por competência; tipos fixos novos (uniforme, plano de saúde, outros com descrição obrigatória); informativo **e** entra no cálculo; **gestor propõe, DP aprova**; VT continua calculado (menor entre custo e 6%, proporcional, suspenso em falta — sem desconto manual de VT, decisão de 2026-12-09); VA/VR segue `beneficioValorCentavos`; adiantamento e pensão já existem no motor; entra na exportação da contabilidade.
- **Trava dupla:** uniforme e plano de saúde dependem de validação com advogado (CLT art. 462) **e** de autorização do colaborador. O esqueleto (tabela, aprovação, cálculo, exportação) dá pra construir antes; os dois tipos "sensíveis" só valem em produção depois do advogado.
- **Âncoras:** o motor de verbas da folha (`src/folha/regras/verbas.ts`, 33 códigos) recebe os códigos novos; o fluxo "propõe/aprova" é o mesmo padrão de decisão que já existe nas pendências (`decisao aceitar/dispensar`) — não inventar máquina nova.
- **Forma da v1:** tabela `DescontoCompetencia` (vínculo, competência, tipo, valor, descrição, estado PROPOSTO→APROVADO, autor), endpoints por competência, linha no cálculo como verba de desconto, código na exportação, UI na tela da competência com o botão condicionado ao papel.

## 3. Engenharia de cargos — travado pela validação; decisão grande adiante

- **Decidido:** catálogo operado pela empresa (nome, CBO, família, missão, atribuições, requisitos); `cargoId` no vínculo e na admissão; níveis com **piso** e vigência (aviso nunca bloqueio; sem teto); competências; trilha/promoção configurável; cargo **versionado** sobre `VinculoAlteracao` (item 14 dos conectores).
- **Trava:** validação (trava comum) + valor jurídico do art. 461 §2º/§3º da CLT conferido só por busca — validar com advogado antes de qualquer material de venda.
- **Âncoras:** `VinculoAlteracao` já grava histórico de vínculo (`src/pessoas/vinculos.service.ts`); o `cargo` hoje é texto livre no vínculo — a migração "texto → cargoId" é o passo mais arriscado do item e precisa de plano próprio (empresas vão digitar cargo livre por meses antes).
- **Ordem interna quando destravar:** 1) catálogo + `cargoId` + migração do texto; 2) níveis com piso; 3) competências; 4) trilha/promoção. Cada um é fatia separada.

## 4. Onboarding — travado pela validação; é template, não sistema

- **Decidido:** sobre o motor de checklists que **já existe** (DP fase 1 — `Checklist`, `ChecklistPasso`, `ChecklistParametro` no schema, um por template+evento). Modelo com prazo relativo à admissão (D-3, D1, D7, D15, D30…), responsável por pessoa **e** papel, ferramenta e observação. v1 parametrizável (offsets e liga/desliga de passo); edição livre de template fica para depois.
- **Trava:** validação (trava comum). O spec marca: "só entra depois da validação (seção 11)".
- **Âncoras:** o motor, o evento de admissão (checklists por evento já disparam), e a tela de checklists do DP. Onboarding = **modelo novo + campos de prazo/responsável**, não um módulo novo.
- **Forma da v1:** template `ONBOARDING` com passos de offset relativo à `dataAdmissao`, responsável (pessoa/papel), disparo na admissão, checklist visível na pessoa; nada de editor livre.

## 5. Portal do colaborador ("Meu RH") — travado pela validação; decisão boa tomada

- **Decidido:** login/convite por e-mail na v1; rotas próprias `/meu/*` pelo `vinculoId` do token (nunca reaproveitar rotas de ADMIN/ANALISTA); **escopo por vínculo único** (`Usuario.vinculoId` opcional e único — decisão final 2026-12-15; duas empresas = dois logins, e-mail único global); férias com **DP decide, gestor dá parecer**; contracheque só de competência **fechada**; atestado com upload cifrado, sem CID; solicitações v1 = aumento/promoção, declaração de vínculo, alteração de dados (entidade nova `SolicitacaoColaborador`, não existe); gestor vê faixa e nível, não salário, ao opinar.
- **Âncoras:** `Usuario.vinculoId` **ainda não existe** — é coluna nova da fase 2 de Usuários (o schema hoje tem só o e-mail único global que o spec cita); pedido de ausência com `POST /ausencias/pedidos` já faz o esqueleto de férias; atestado já é tipo de ausência; o holerite é servido com rótulo "fechada/prévia" (`holerite-mapa.ts`) — o gate "só fechada" do portal é uma linha nova em `/meu/holerite`, não algo que já exista; `Arquivo` cifrado dos documentos serve o upload; o papel COLABORADOR/GESTOR é fase 2 de Usuários (o modelo de acesso vem antes).
- **Pré-requisitos em cadeia:** fase 2 de usuários (GESTOR/COLABORADOR + `/meu/*`) → validação → portal. Nada de portal sem o modelo de acesso pronto.
- **Em aberto do próprio spec:** (a) ex-colaborador desligado (proposta: histórico por 90 dias — prazo é palpite); (b) campo `tipo` do vínculo (CLT/PJ — proposta: criar já com padrão CLT); (c) o que o PJ vê (suposição, não validada).

## 6. WhatsApp como canal de lembretes — travado por produção, não por validação

- **Decidido:** fora do backlog até e-mail e convite estarem em produção. Exige conta comercial verificada, modelos aprovados pela Meta, celular do colaborador e consentimento registrado.
- **Âncoras:** o enum já existe como protótipo honesto — `canal: 'EMAIL' | 'WHATSAPP'` na config de lembretes de admissão (CHECK no banco também), e o envio WHATSAPP devolve 422. Não é refatorar: é fornecedor novo (Meta/3P) + consentimento + fila.

## Ordem sugerida (do próprio spec, seção 6, atualizada pelo que já saiu)

~~Usuários fase 1~~ (feito, 1a–3c + telas) → **PIX** → **descontos** (com o advogado no loop dos tipos sensíveis) → cargos (após validação) → onboarding (após validação, depende do DP) → portal do colaborador (após fase 2 de usuários + validação) → ponto do colaborador (após validação jurídica da 671; ver [FRONT-PENDENTE-PESSOAS-FERIAS-PONTO.md](FRONT-PENDENTE-PESSOAS-FERIAS-PONTO.md)).

## O que a ficha não é

- Não é construção: nada aqui foi aprovado pra codar (salvo PIX/descontos, que ficam na fila da Folha, decididos pelo dono).
- As conversas de validação **ainda não aconteceram** — quando acontecerem, anotar aqui por item (quem, quando, se a dor apareceu sozinha) e só aí este arquivo vira base de spec.
