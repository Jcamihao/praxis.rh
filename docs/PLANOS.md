# Planos do praxis.rh (arquivo único)

Atualizado em 2026-12-17. Estado de cada plano: **Pronto**, **Pronto na develop** (integrado, fora de produção), **Em andamento** e **Aberto** (nada feito). Fonte de verdade do estado geral: `docs/HANDOFF.md`. Quando o estado não foi conferido, está escrito.

Produção hoje: backend **v0.5.6**; frontend e landing **v0.5.9**. A `develop` está à frente da `master` e foi enviada ao remoto em 2026-12-17 (`56a297d`).

Planos de execução concluídos foram apagados em 2026-12-16 (R0, R1, R2, MinIO, telas do analista e do candidato, Folha fase A, mensageria, DP fases 1 e 2, conectores ondas 0 a 2). Para ler um deles: `git show 0809424:docs/superpowers/plans/<arquivo>.md`. O histórico do plano de conectores está em `git show 9d3afdd:docs/planos/conectores.md`. Os antigos arquivos por módulo de `docs/planos/` foram reunidos aqui; a versão separada está no git antes da consolidação.

## Resumo

| Plano | Estado |
|---|---|
| Admissões | Pronto; abertos só campos reais, retenção/privacidade e lembretes automáticos |
| Pessoas, Férias e Ponto | Pronto; Perfil 360 e registro por exceção prontos na develop; ponto do colaborador bloqueado (jurídico) |
| Folha | Fase A em produção; conectores e telas na develop; abertos PIX, descontos e exportação para a contabilidade |
| DP | Fases 1 e 2 em produção; fase 3 backend na develop; fase 4 começada, não integrada |
| Conectores | Backend concluído (itens 1 a 18) e telas integradas na develop; nenhum item em produção |
| Usuários e acesso | Fatias 1a, 1b, 2, 3a, 3b, 3c e 4 (telas) prontas na develop; fatia 5 (backend) pronta na develop; front (etapa B) aberto |
| Backlog de produto | Tudo aberto, depende de validação com quem opera DP/RH |
| Plataforma e operação | Mensageria e deploy prontos; abertos itens de operação e segurança |

**Nenhum plano está 100% finalizado.** Os que mais se aproximam são Admissões e a base de Pessoas, Férias e Ponto.

## Admissões
Detalhe: `docs/superpowers/specs/2026-12-01-r1-fluxo-design.md`, `docs/CONTRATO-R1.md`, `docs/CONTRATO-R2.md`, `docs/CONTRATO-ADMISSOES-FIDELIDADE.md`.

**Pronto:** R0 base de segurança; R1 fluxo (empresas, modelos de documentos, pessoa cifrada, admissão, link do candidato, conferência); R2 exportação; R3 MinIO; telas do analista e do candidato; Início e Configurações de admissões; lembretes de admissão (só armazenados, sem envio automático); conector 16a (formulário do candidato por perfil de módulo, produção).
**Pronto na develop:** conector 16b (mestre de folha a partir da admissão); textos do candidato e dos sugeridos conforme o design novo (etapa 6 do front).
**Aberto:** campos reais do candidato e lista real de documentos (hoje 7 tipos, suposição); retenção dos documentos e revisão da política de privacidade antes de dado real; envio automático de lembretes (depende de cron e do canal; WhatsApp fora de escopo por ora).
**Verificado em 2026-12-15:** corrida real do `FOR NO KEY UPDATE` (cancelar x aprovar o último documento; 4 POST simultâneos do mestre: um vencedor, zero duplicata); 22 suites de admissão verdes na develop (só `armazenamento-minio` fora, exige MinIO); carga leve (p95 ~180 ms com 10 paralelos; teto-hash devolve 503 com Retry-After).
**NÃO verificado:** carga real de produção (o hardware de teste é o gargalo).

## Pessoas, Férias e Ponto
Detalhe: `docs/CONTRATO-PESSOAS.md`, `CONTRATO-FERIAS.md`, `CONTRATO-PEDIDOS-AUSENCIA.md`, `CONTRATO-PONTO.md`, `CONTRATO-INDICADORES*.md`, `CONTRATO-PAINEL-INICIO.md`, `CONTRATO-R3-BUSCA.md`.

**Pronto (produção):** pessoas e vínculos (inclui aviso prévio, conector 8a), busca e painel; férias e ausências (lançamento, pedidos, saldos, calendário, resumo); ponto (registro manual interno, banco de horas gerencial, jornada, feriados, pendências; **não é REP**); indicadores e painel de Início.
**Pronto na develop:** Perfil 360 (conector 15; `GET /pessoas/:id/panorama`) com tela (vínculos, documentos, perfil fiscal e panorama, etapa 3 do front); registro por exceção, caminho C da pesquisa 671 (`GET/PUT /ponto/excecao/:empresaId`, só ADMIN, gate de 20 ativos, espelho do mês), só backend; Ponto com a visão "como a folha vê" e reflexo de ausências (etapa 4 do front).
**Aberto:** ponto batido pelo colaborador (caminhos A/B da pesquisa 671), **bloqueado até validação jurídica** da Portaria MTP 671/2021. Texto conferido em 2026-12-16 (`docs/pesquisas/2026-12-16-portaria-671-2021-ponto-colaborador.md`): REP-P completo (INPI, atestado técnico, certificado ICP-Brasil A1 por estabelecimento, livro-razão imutável) e REP-A (condicionado a CCT vigente) seguem sendo produto novo; a escolha, e se a Praxis assume o Atestado do art. 89, é do dono com o advogado. Portal do colaborador (ver Usuários e acesso e Backlog).
**Decisão do dono em aberto:** saldo do Ponto refletir o aviso prévio.

## Folha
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

## DP (saúde ocupacional, afastamentos, checklists)
Detalhe: `docs/superpowers/specs/2026-12-07-dp-backend-design.md`, `2026-12-11-dp-fase-2-design.md`.

**Pronto (produção):** fase 1 (checklists por evento, motor de afastamentos); fase 2 (ASO, CAT, PGR com assinatura eletrônica simples, só ADMIN assina; periodicidade; feriados na CAT; DP-12); front do DP (painel, afastamentos, ASO, CAT, PGR, checklists, periodicidade, lembretes).
**Pronto na develop:** fase 3 backend (calendário de obrigações `ObrigacaoCalendario`, máquina A_FAZER→CONFERIDO→TRANSMITIDO; conferência antes do fechamento com scorecard e `IndicadorMes`); pendências do DP com destino no front.
**Em andamento, não integrado:** fase 4 (desligamento assistido H e dossiê) na branch local `feat/dp-fase-4`: design, plano de 9 tasks, tabela `DesligamentoProcesso` com migration e regras puras do desligamento. Sem conferência, sem push. Decisão do dono (2026-12-17): fica fora da develop até estar pronta.
**Aberto:** telas do calendário e da conferência (fase 3 front); onboarding (modelos de checklist sobre o motor, só após validação); cargos versionados (ver Backlog); edição livre de template de checklist (fase 5, depois).

## Conectores (itens entre módulos)
Planos: `docs/superpowers/plans/2026-12-16-conectores-*.md`. Telas: `docs/PROMPT-CLAUDE-DESIGN-CONECTORES-E-ADMISSOES.md`.
**Pronto na develop:** backend dos itens 1 a 18; front das etapas 0 a 6 (peças compartilhadas, pendências sugeridas, Início, Pessoas, Ponto, Folha, candidato) e conferência de contrato front x backend (`docs/pesquisas/2026-12-17-contrato-front-backend.md`). Verificado em 2026-12-17: `ng build` passa e 50 specs tocados (318 testes) passam; um teste do Ponto é lento (4,9 s de 5 s).
**NÃO verificado:** telas no navegador; lint, format e e2e do front; diff dos 29 commits lido linha a linha; integração real com o backend.
**Descartado em 2026-12-17 (decisão do dono):** a branch `feat/front-conectores` (tokens do design e 6 componentes soltos); o design novo foi feito sem eles.

## Usuários e acesso
Detalhe: plano `docs/superpowers/plans/2026-12-11-contas-usuarios-primeiro-acesso.md` e spec `docs/superpowers/specs/2026-12-15-usuarios-e-backlog-design.md` (decisões, matriz, críticas). Matriz aprovada: ADMIN = estrutura e configuração (usuários, criar empresas e editar modelo, configuração e histórico de lembretes, mensageria, `avisar-vencidos`) mais tudo do ANALISTA; ANALISTA = operação do DP (pessoas, admissões, férias, ponto, folha, leitura de empresas, lembretes pessoais).

**Pronto na develop:** fatia 1a (convite por link de 72 h, `POST /publico/convite/aceitar`, `escritorio:criar` sem senha); 1b (Starter Pack PESSOAS+ADMISSAO+FERIAS+PONTO, `--extras FOLHA,DP`, `escritorio:modulo`); 2 (e-mail direto do convite, reenvio limitado a 3 por hora); 3a (`GET/POST /usuarios`, `PATCH /usuarios/:id`, estados PENDENTE/DESATIVADO, último ADMIN protegido); 3b (módulos por usuário: `UsuarioModulo`, ADMIN nunca restrito, `/auth/eu`, início e pendências pelo módulo efetivo); 3c (padrão negar, `@QualquerAutenticado`, matriz de 160 rotas).
**Pronto na develop (2026-12-17):** fatia 4, telas de usuários (`/usuarios`, só ADMIN: listar, novo usuário com módulos, alterar papel e módulos, desativar, reenviar convite) e de aceitar convite (`/convite/:token`, fora da moldura; o token sai da URL e fica só na memória). Só front. Revisão sonnet: 40 mutantes (6 sobreviveram e ganharam teste), 71 testes verdes, `ng build` ok, ESLint e prettier limpos. **NÃO verificado:** telas no navegador; contra o backend real (mensagens 409 e 429); foco e `aria-live` com leitor de tela; outros fusos.
**Pronto na develop (2026-12-17), fatia 5 (backend):** teste de 14 dias do Essencial (`testeAte`, 402 `TESTE_ENCERRADO` em login, sessão e API, job diário de aviso ao ADMIN com dedupe, terminal `escritorio:criar --teste-dias`, `escritorio:teste`, `escritorio:testes-vencidos`). Dados guardados 30 dias (só política, sem rotina de apagar). **Aberto:** front da fatia 5 (etapa B); reativar usuário desativado (decisão do dono 2026-12-17: fatia futura; emitir convite novo, nunca reaproveitar a senha, auditar); GESTOR (vê a equipe pela cadeia `gestorVinculoId` com Perfil 360, sem salário, banco e saúde) e COLABORADOR (`Usuario.vinculoId` único; portal "Meu RH", rotas `/meu/*`), fase 2; papel "contador externo" (leitura), fase 3.
**Riscos aceitos da 3b:** lembrete aceito de pendência DP é visível a ANALISTA sem DP; PATCH `{modulos}` em alvo ADMIN audita mesmo sem linhas; usos de `estaAtivo` na regra do escritório (painel de pessoas, ponto-leitura FERIAS, bloqueio-saúde DP, conferência, visão da folha) são candidatos a mudar.
**NÃO verificado:** concorrência real entre PATCH de módulos e desligar módulo; envio real de convite pelo Resend.

## Backlog de produto (a validar)
Origem: feedback de uma profissional de RH e decisões do dono de 2026-12-15 (spec `2026-12-15-usuarios-e-backlog-design.md`). **Regra:** cargos, onboarding e portal do colaborador só entram depois de ~5 conversas de validação com quem opera DP/RH (30 min cada, em 2 semanas; sugestão: 3 de 5 citam a dor sozinhas). PIX e descontos já estão liberados (ver Folha).
**Tudo aberto:**
- **Engenharia de cargos** (operada pela empresa): catálogo (nome, CBO, família, missão, atribuições, requisitos) e `cargoId` no vínculo; níveis com piso e vigência (aviso, nunca bloqueio; sem teto); competências; trilha e promoção configurável. Versionado sobre `VinculoAlteracao`. Valor jurídico (CLT art. 461) conferido só por busca: validar com advogado.
- **Onboarding** sobre o motor de checklist do DP: prazo relativo à admissão (D-3 a D33), responsável por pessoa e papel, ferramenta, observação; template parametrizável.
- **Portal do colaborador ("Meu RH"):** férias (reusa pedido de ausência), atestado com upload cifrado (sem CID), contracheque de competência fechada, meus dados (alteração aprovada pelo DP), solicitações. Depois: banco de horas, declarações, onboarding próprio, ciência de comunicados, pedido de acesso LGPD.
- **WhatsApp** como canal de lembretes: hoje só protótipo (backend devolve 422); exige conta comercial verificada, modelos aprovados, celular e consentimento; fora até o e-mail e o convite estarem em produção.
- **Em aberto:** ex-colaborador com vínculo desligado (proposta: leitura do histórico por 90 dias); campo `tipo` do vínculo (CLT, PJ); o que o PJ vê.
- **Validação jurídica:** desconto de uniforme e plano de saúde; ponto batido pelo colaborador.
**NÃO verificado:** texto oficial da CLT e da Portaria 671.

## Plataforma e operação
Detalhe: `docs/APP.md`, `docs/HANDOFF.md` (deploy), spec `2026-12-07-mensageria-backend-design.md`.
**Pronto:** mensageria M1 a M3 (fila cifrada, Resend, aviso diário de vencidos) e e-mails HTML com a identidade da Praxis; e-mail de contato real (`tech.praxis.hq@gmail.com`) no rodapé (só na develop); landing e rotas sem `/app`; deploy do backend até a v0.5.6 e do front/landing até a v0.5.9 (autorizado pelo dono); favicon "r." do brandbook v4; site institucional `praxis.site` no ar em praxishq.com.br (repo próprio, API de contato com Resend, 49 testes).
**Aberto:** credencial `read:packages` do GHCR (hoje as imagens são construídas na VPS); teste de restauração do backup; `npm audit` (7 altos); conversa de segurança (túneis Cloudflare, proteção da API); e2e com banco e `docker build` real das imagens novas; orçamento CSS do front (bundle inicial 521,52 kB contra 500 kB; `tela-configuracoes.scss` 9,53 kB contra 8 kB); próxima release de backend (a develop tem 3a, 3b, 3c, conectores e e-mail do rodapé não implantados; só a pedido explícito).
**NÃO verificado:** envio real de e-mail do convite pelo Resend do praxis.rh (a chave existe na VPS e foi usada pelo site); layout do e-mail no Gmail e no celular; favicon no navegador.
