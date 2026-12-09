# praxis.rh: handoff (passagem de bastão)

**2026-12-09 — ponto de retomada imediato:** task 8 da folha (férias com abono, afastamento por espécie e cindimento, DSR sobre HE) pronta na branch `feat/folha-ferias` (worktree `/home/caminhao/coding/praxis-folha-task8`, base `develop` a4750b1). Commits locais, sem push, sem merge. Números e mutantes em `docs/REVISAO-FOLHA-TASK8.md`.
**Branch de trabalho:** `feat/folha-ferias`, tipo feat, base `develop` a4750b1, local, sem remoto (não conferi com `git fetch`). Nada enviado.
**O que falta:** 1. conferência final do agente principal. 2. integrar na develop com `--no-ff`, após o ok do dono. 3. validação com contador das regras em CONTRATO-FOLHA 10-B. 4. rodar e2e restantes e repetir intermitentes (15x/30x) e fusos de integração. 5. decisão do dono sobre pendências em aberto (VT/benefício e periculosidade em afastamento; faltas do aquisitivo em dias corridos).

**2026-12-09 — ponto de retomada imediato:** task 7 (deduções) pronta na worktree `/home/caminhao/coding/praxis-folha-task7`. Revisão sonnet sem BLOQUEIA. Ajustes A1 (falta limitada ao salário com aviso), M1 a M6 e B1 a B11 aplicados; mutantes S1, S13 e S16 mortos. Detalhes e números: `docs/REVISAO-FOLHA-TASK7.md`.
**Branch de trabalho:** `feat/folha-deducoes`, tipo feat, base `develop` 5c023f4, local, sem remoto (não conferi com `git fetch`). Nada enviado.
**O que falta:** 1. conferência final do agente principal. 2. integrar na develop com `--no-ff`, após o ok do dono. 3. Task 10: bloquear fechamento com líquido negativo. 4. validação da regra de pensão no IRRF com contador. 5. `prisma format` nos dois campos novos (não feito: formatava outros modelos). 6. mutantes em mestre e DTO.


**Deploy de teste em 2026-12-07:** a VPS está executando backend e frontend em imagens locais `v0.2.0`; Postgres e backend saudáveis, túnel temporário ativo. A tag Git `v0.2.0` foi arquivada e suas imagens construídas na própria VPS. O banco já estava com as 23 migrations aplicadas; antes da troca foi criado um backup restrito em `/root/praxis-rh-pre-v0.2.0.dump` (restauração ainda não testada). Confirmados por HTTPS: `/app/`, `/saude`, login de teste, `/auth/eu`, `/admissoes/inicio`, `/configuracao-lembretes` e `/lembretes-enviados`, todos HTTP 200; a raiz do app também foi acessada externamente. O endereço temporário é regenerado quando o túnel reinicia. As imagens GHCR foram solicitadas no workflow da infra, mas o servidor ainda não tem credencial `read:packages`; futuras atualizações ainda não são apenas troca de tags até resolver o pull privado. Não houve validação completa de todos os fluxos em produção nem habilitação de envio automático de lembretes. O `.env.example` local contém uma alteração anterior não versionada e não deve entrar nos commits.

**Entrega — configuração e início de admissões:** a branch `feat/config-inicio-admissao` (tipo feat, base `develop`) foi integrada em `develop` pelo merge `9de8194`. Branch de trabalho encerrada; `develop` foi enviada ao remoto. A sessão retorna a `develop` depois de integrar `master`. A migration `20261210100000_lembrete_admissao_config`, os modelos Prisma e alterações de auditoria já constam do commit `30f6eac`; não foram revisados nesta etapa. Início e Configurações foram implementados; resta concluir revisão de fidelidade e integração dos demais estados contra a Rodada 2. O container de teste `praxisrh-agente-pg5463` foi iniciado novamente na porta 5463. Conferência SQL confirmou RLS ENABLE/FORCE e policy tenant_isolation nas duas tabelas novas, zero linhas sem contexto e ausência de DELETE para o papel app na configuração. Não foi realizado teste de isolamento entre escritórios nem de rotas HTTP. O protótipo simula envios; não declarar envio automático funcional sem implementação real. As alterações locais anteriores em `.env.example` e neste handoff foram preservadas. Implementadas rotas GET e PUT `/configuracao-lembretes`, restritas a ADMIN e ao módulo ADMISSAO, com isolamento por escritório, validação e auditoria transacional. A configuração é somente armazenada: não há envio automático. Pendentes telas, revisão de segurança e comparação visual. Testes HTTP reais com PostgreSQL: 2/2 passaram, cobrindo acesso sem sessão, analista, módulo desligado, validação, isolamento entre dois escritórios e auditoria. Foi corrigido o contexto do usuário na transação da gravação, necessário para a policy de auditoria. Testes unitários 2/2, lint dos arquivos alterados e build do backend passaram. Não houve teste visual nem implementação de envio. Implementado GET `/admissoes/inicio` com contagens por estado, empresas e fila de até oito admissões, usando leituras de nomes em lote. Testes unitários e do controller 11/11 passaram. Testes HTTP reais com PostgreSQL passaram 3/3 para configuração, início e histórico, incluindo dois escritórios, restrição de perfil, módulo, ausência de sessão e validação de paginação. Implementado GET `/lembretes-enviados` paginado, somente leitura para ADMIN, com nomes carregados em lote. Lint dos arquivos alterados e build passaram. A validação visual dos estados do protótipo e as telas conectadas continuam pendentes. Criada tela `/admissoes/inicio`, com acesso nos menus desktop e móvel, conectada ao endpoint, estados vazio/erro e seções de indicadores, fila, andamento e empresas. Testes da tela 2/2 com Node 22, lint e build passaram; o build mantém avisos de orçamento CSS preexistentes. Ainda falta comparar capturas desktop e mobile com a Rodada 2 e completar a fidelidade: os indicadores abrem a lista com os filtros correspondentes e andamento usa barras com contagem de admissões criadas no mês civil de São Paulo. O carregamento recebeu esqueleto inspirado no protótipo, ainda sem comparação por captura. A tela de configuração foi implementada; veja atualização abaixo. Filtros de abertas, até sete dias, documentos para conferir e atrasadas implementados no backend e na lista; teste HTTP com PostgreSQL cobre os quatro e valor inválido. Contagem mensal usa limites em São Paulo; teste cobre virada de ano e fuso. Verificação: 24 testes backend, 13 front e 3 integrações passaram, lint e builds passaram; mantém avisos CSS anteriores. Falta comparação por capturas no navegador. Revisão visual parcial: capturas Playwright da aplicação em 1440 e 390 px com respostas simuladas e protótipo Rodada 2 em desktop. Corrigido título preto sobre fundo preto e ajustadas fila e barras; capturas pós-correção foram geradas, desktop inspecionado. Capturadas as variantes normal, sem atrasos, vazio, erro e carregamento do protótipo e da aplicação em desktop e celular; aplicação com respostas simuladas. Corrigidos saudação, ícone do erro, cor do zero e cartão de exportações da semana com contagem real. A comparação é visual e não pixel a pixel; a moldura mantém navegação diferente por decisão anterior, e permanecem ajustes finos possíveis de espaçamento e textos. Build e 2 testes passaram; o CSS da tela supera em 612 bytes o orçamento de 4 kB. Semana de exportações calculada de segunda a domingo no fuso São Paulo, usando `exportadoEm`; testes de fuso, serviço e HTTP passaram (3 unitários backend e 3 integrações), tela 2 testes e builds passaram. A integração real foi conferida conforme a atualização acima; a revisão de fidelidade ainda não está concluída. Integração real conferida no navegador em 1440 e 390 px: login, estado vazio, criação de empresa, pessoa e admissão por API real, indicadores, fila e navegação pelo filtro de atrasadas. PostgreSQL de teste na porta 5463; escritório temporário e credenciais removidos, servidores temporários encerrados. Capturas reais inspecionadas. Continuam pendentes conferir demais filtros e exportação real pelo navegador, pluralização e ajustes finos contra o protótipo; não declarar identidade completa. Tela `/configuracoes` implementada para ADMIN com módulo ADMISSAO; abas de regras e histórico, regras persistidas, validações, estados de erro e paginação. O histórico foi limitado a 30 dias; proxy de desenvolvimento, E2E e nginx encaminham os novos endpoints. A UI informa que envio automático e de teste ainda não existem; nenhum envio foi simulado. Comparadas capturas de configuração desktop/celular com a Rodada 2 e teste integrado real validou carregamento das abas e persistência após reload em ambas as larguras. Escritório temporário, credenciais e servidores de teste foram removidos. Suítes completas: backend 947/947, frontend 593/593; integração de configuração 3/3, build e lint específicos passaram. O build tem avisos de orçamento CSS, inclusive 612 bytes acima em Início de admissões e 348 bytes em Configurações. A auditoria dos estados, filtros e exportação está descrita acima; seguem pendentes revisão de segurança e conferência da captura móvel após o último ajuste antes de declarar fidelidade total; nenhum deploy feito. Auditoria 2026-12-07: os quatro filtros de Início foram exercitados com resultados positivos em 1440 e 390 px, com API e PostgreSQL reais. CSV baixado pela tela e contador semanal verificado; o estado COMPLETA da admissão foi preparado diretamente no banco de teste, portanto a cadeia completa de conferência documental não foi refeita. Os três estados do protótipo de Configurações (ligado, desligado e histórico) foram capturados em desktop e celular; o histórico foi preenchido com registros de teste, sem envio real. Ajustados esmaecimento quando desligado, cores e organização do histórico, incluindo móvel. Captura pós-ajuste final móvel foi inspecionada com dados simulados; comparação não foi pixel a pixel. Dados e credenciais temporárias foram removidos. Testes específicos de Configurações 3/3, lint e build passaram; orçamento CSS da tela está 1,53 kB acima de 4 kB. Envios automáticos e de teste permanecem indisponíveis; não declarar fidelidade absoluta. Conferência final móvel realizada após o último ajuste por captura do histórico preenchido. A revisão de autorização confirmou módulo ADMISSAO, papel ADMIN e isolamento por escritório para configuração e histórico; testes HTTP cobrem 401, 403 e escritórios distintos. A revisão visual foi de composição, não pixel a pixel; as diferenças intencionais incluem aviso de envio indisponível e navegação da moldura previamente aprovada. A candidata v0.2.0-rc.1 foi publicada em develop e a versão v0.2.0 identifica a entrega em master; não houve atualização da VPS. A integração em master (`7e5cb91`) passou novamente em 947 testes de backend e 593 de frontend; o mesmo ocorreu em develop. Lint, formatação e builds passaram; os builds emitiram avisos de orçamento CSS. As imagens da VPS continuam na versão anterior; esta entrega não executou deploy. A branch de trabalho não foi publicada e será removida após a integração.

## Ponto de retomada imediato (2026-12-07, agente autônomo)

**Feito e no `develop` (push aplicado), a pedido do dono ("1 + 3"):**
- Aviso de falha de ação com tom de erro em Início e Ponto (merge `2e50808`). Ausências, Pessoa detalhe e Lembretes já usavam; conferido na mesma passada.
- Pedido 1: `LIMITE_VINCULOS` subiu de 500 para 2000 (constante única de início, painel e Ponto; specs derivados dela, e2e incluido). Reverter e mudar a constante em `backend/src/ponto/ponto-leitura.ts`.
- Pedido 2: `PATCH /pessoas/:id` aceita `null` explicito em cpf, RG, nascimento, endereco e telefone e limpa a coluna cifrada; string vazia continua 400 e `nome: null` continua 400 (DTO + guarda no service). O front parou de bloquear campo esvaziado e manda `null` (validador, service da tela, porta e repositorio com o tipo `EdicaoDadosPessoa`).

**Verificado (so o que mudou):** backend build/lint/format ok (foi preciso `npx prisma generate`, o client estava velho apos o pull); unitarios por arquivo: dto 10, pessoas.service 33, cadastro 12, vinculos-leitura 5, ponto-leitura 5, ponto servicos 9, inicio 10. Front: specs do modulo pessoas 94/94 em Node 22, eslint/prettier e `ng build` ok. E2E (banco descartavel na 5437): `pessoas-cadastro` 27, `painel-inicio` 23, `publico` + `painel-inicio-consultas` 38.

**Folha de pagamento em planejamento (nada de codigo).** Design do backend em rascunho: `docs/superpowers/specs/2026-12-07-folha-backend-design.md`. Modulo `FOLHA` por flag (dependencia `PESSOAS`), motor de calculo CLT com nucleo isolado do banco, tabelas legais como dado (INSS 2026 semeado da Portaria MPS/MF 13/2026; IRRF com o redutor da Lei 15.270/2025 a semear da fonte oficial), fases A (motor + holerite + exportacao, com abono de ferias, cindimento INSS/maternidade, reflexos de falta, suspensao de VT/beneficio e adiantamento), B (area do colaborador via API, solicitacoes com aprovacao, confirmacao de recebimento, informe anual, calendario de obrigacoes, centro de custo, catalogo de rubricas) e C (eSocial/FGTS Digital/DCTFWeb como documento; pagamento sempre fora — a praxis nao movimenta dinheiro). Decisoes do dono listadas na secao 13 do documento (formato da exportacao, como popular convencoes, certificado, area do colaborador). Aprovado pelo dono em 2026-12-07 ("vamos começar com a folha, aprovo ele"). Plano da fase A escrito e pronto para execução: `docs/superpowers/plans/2026-12-07-folha-fase-a.md` (15 tasks TDD: flag, tabelas legais com seed 2026, mestre com cifragem, convenções, competência/consolidação, motor em 4 tasks com os itens 1-5, cálculo orquestrado, fechamento imutável, holerite JSON/PDF, 13º/rescisão/custos, exportação, e2e+guarda sem-dinheiro). Atenção do executor: seed IRRF 2026 só da fonte oficial da RFB (task 2); PDF escrito à mão, determinístico; sem mutantes (decisão do dono).

**Conectores do pacote principal em planejamento (nada de codigo).** Design do backend aprovado pelo dono em 2026-12-07: `docs/superpowers/specs/2026-12-07-conectores-backend-design.md`. As 18 ideias da conversa viram ondas: onda 0 independe da folha (documentos que vencem, alteracao contratual com vigencia, perfil contabil da empresa, estabilidade de maternidade, aviso previo como objeto, lembretes por regra, formulario do candidato por perfil de modulo); onda 1 com a folha fase A (hora em banco x a pagar, periodo travado, noturno, afastamento INSS, reflexo antes de aprovar, gerar mestre da admissao, teto de HE, folha no inicio); onda 2 com a folha fase B (calendario de obrigacoes, custo em R$, drill-down do holerite, ausencia do aviso, perfil 360). Sem telas: as telas sao projeto proprio do dono.

**Modulo DP em planejamento (nada de codigo).** Design do backend: `docs/superpowers/specs/2026-12-07-dp-backend-design.md` (rascunho, caminho escolhido pelo dono: modulo no monolito com flag `DP`, dominio isolado onde ha regra, vendivel sem FOLHA). Blocos escolhidos pelo dono em 2026-12-07: C saude ocupacional (ASO/validades/CAT, sem CID por design), H desligamento assistido (+dossie do historico), E calendario de obrigacoes (a fazer/conferido/transmitido), G conferencia antes do fechamento (+indicadores), D motor de afastamentos com prazos do MOS, B checklists por evento. Fase 0 e validacao com quem opera DP (contato em aberto com o dono); depois 1=B+D, 2=C, 3=E+G, 4=H. Rejeitados por ora: cockpit A e cobranca de insumo F. **Atencao de vocabulario:** o produto foi reposicionado como sistema geral de RH (2026-12-07); codigo fala "Escritorio/Empresa-Cliente", as telas vao dizer "empresa" — decisao do projeto das telas.

**Dominio registrado (2026-12-07):** `praxishq.com.br`; este produto e `rh.praxishq.com.br` (cada produto praxis ganha um subdominio). O que o dominio destrava na infra pendente: `PRAXIS_RH_ORIGENS` fixada em `https://rh.praxishq.com.br` (CORS/CSRF), TLS de verdade (Certbot/Caddy), cookies `Secure` sem gambiarra de tunel, link do candidato com dominio estavel, e `trust proxy` configurado no proxy em vez de improvisado. Continua pendente: DNS do subdominio para a VPS, GHCR `read:packages`, teste de restore de backup, `npm audit` (7 altos), decisao do proxy (Caddy vs nginx).

## Preparação para publicação (2026-12-06)

Na VPS, os quatro módulos disponíveis (PESSOAS, ADMISSAO, FERIAS e PONTO) foram ativados e conferidos para o escritório da conta administradora de teste. A alteração foi realizada diretamente no banco, sem passar pelo serviço de auditoria da aplicação.

Atualização: o aplicativo está rodando na VPS em containers isolados a partir da tag `v0.1.0`, com banco persistente e túnel temporário Cloudflare. A infraestrutura foi enviada a `Jcamihao/infra-vps`, branch `main`; veja `apps/praxis-rh/README.md` nesse repositório. O endereço é gerado novamente ao reiniciar o túnel; consulte o serviço `praxis-rh-tunnel`. O login de teste foi validado via HTTPS e sua senha gerada está em arquivo restrito na VPS, fora do Git. O workflow das imagens GHCR passou, mas a VPS ainda precisa de uma credencial `read:packages` para baixá-las; as primeiras imagens foram construídas localmente da tag Git. `npm audit --omit=dev` do backend registrou sete alertas altos e um moderado: não tratar esta instalação de teste como liberada para dados reais. Não houve verificação completa dos fluxos do aplicativo em produção. A configuração de backup e restauração também está pendente.

O dono solicitou integrar as branches em `develop`, atualizar README e handoff e criar tags, antes de publicar na VPS. As branches `master` e `feature/r0-base` já são ancestrais de `develop`. A branch `fix/front-fiel-a-inicio-pessoas` foi integrada localmente em `develop`; após o merge passaram 942 testes do backend e 588 do frontend. A branch atual é `develop`, base `develop`; a integração foi enviada ao remoto e `develop` foi integrada em `master`, também enviada. As tags remotas são `v0.1.0-rc.1` em develop e `v0.1.0` em master. Após o merge em master passaram 942 testes do backend e 588 do frontend. O arquivo `.env.example` possui alteração local com senha preenchida e deve permanecer fora dos commits. Naquele momento ainda não havia deploy nem túnel; veja a atualização acima. A VPS possui Docker e cloudflared; o dono aceitou um túnel temporário sem domínio próprio. O compose atual e as senhas de banco incluídas nele servem somente para desenvolvimento; a configuração de teste usa segredos próprios e imagens locais identificadas por tag; ainda faltam autenticação no GHCR e validação para uso com dados reais. O túnel temporário não fornece endereço estável. O build do front passou com avisos de orçamento CSS e os 588 testes unitários do front passaram; o build e o lint do backend passaram, assim como 942 testes unitários. O lint do front também passou.

Este documento é para quem continuar o projeto sem ter visto a conversa. Leia inteiro antes de mexer.

## Fidelidade: Admissões (2026-12-05, em `fix/front-fiel-a-inicio-pessoas`, ainda sem commit)

**Correção do estado vazio (2026-12-06):** após o dono apontar divergência, a lista passou a colocar mensagem editorial grande e botão dentro do mesmo cartão branco, conforme `Admissão · Painel.dc.html`. Os indicadores no desktop ficaram alinhados em linha e o segundo ganhou destaque azul; no celular a contagem fica sob o título antes do botão. Spec da lista 12/12, lint e build passaram; build mantém avisos de orçamento CSS. Navegador real: cartão e link conferidos em 390 e 1440 px, ordem da contagem e link novamente conferidos após último ajuste em 390 px. Pilha temporária encerrada. A revisão anterior que classificava a tela inteira como fiel foi insuficiente; continuar a auditoria dos demais estados antes de declarar identidade com o ZIP.

**Subtítulo da lista:** seguindo o protótipo, vazio, carregamento e erro exibem “Admissões de todas as empresas-clientes.”; com resultados, mantém a contagem disponível na API. Spec da lista 12/12, lint, Prettier e build passaram; o build continua com avisos de orçamento CSS. Não há contagem de empresas na resposta atual; não inventar esse número.

**Abas vazias e busca (2026-12-06):** a pedido explícito do dono, todas as abas sem resultados exibem o mesmo cartão “Nenhuma admissão ainda. Crie a primeira.” e o link de nova admissão; a busca foi removida da lista, mas a API de busca continua existente. Atenção: o texto escolhido também aparece se houver admissões em outros status. Testes da lista 11/11, lint, Prettier, diff check e build passaram; o build ainda alerta orçamento CSS de Ponto e Ausências. O E2E foi atualizado, mas não executado nesta rodada.

**Escopo concluído e verificado:** Lista de admissões, Nova admissão e Detalhe foram redesenhados pela referência `frontend/design/ref-dashboard/praxis.rh Admissão · Painel.dc.html`, conforme `docs/CONTRATO-ADMISSOES-FIDELIDADE.md`. O contrato preserva rotas, chamadas HTTP, textos funcionais e fluxos; os arquivos tocados ficam apenas em `frontend/src/app/funcionalidades/admissoes/apresentacao/` (lista, nova e detalhe).

**Conferido:** `ng build` sem aviso de orçamento; ESLint e Prettier das telas; `git diff --check`; fluxo Playwright real de criar empresa, configurar modelo, criar admissão, copiar link e enviar os três documentos pelo candidato: 4/4 desktop. Capturas manuais autenticadas da Lista, Nova e Detalhe em 1440×900 e 390×844 foram comparadas ao protótipo. A pilha de teste foi descartada ao fim.

**Auditoria pelo ZIP original (2026-12-05):** `praxis.rh Admissão · Painel.dc.html`, `Candidato.dc.html` e `Guia.dc.html` dentro de `/mnt/c/Users/johnm/Downloads/Praxis dashboard referência (2).zip` são SHA-256 idênticos à cópia local. Nova revisão não encontrou diferença visual adicional nas telas de Lista, Nova e Detalhe; capturas reais foram comparadas ao Painel. O principal repetiu build, ESLint, Prettier, `git diff --check` e as três specs: Lista 12/12, Nova 6/6, Detalhe 12/12. O E2E desktop da revisão passou 10/11; a única ausência é ANALISTA sem credencial na pilha. O arquivo de fluxo do analista pula intencionalmente o projeto celular.

**Ambiente de testes verificado:** `jsdom` 31 exige Node 22.19+, enquanto o `node` padrão desta máquina é 20.20 e falha em `undici/decompress.js` antes de coletar specs. Rodar os unitários com Node 22 resolve o ambiente: `npx --yes node@22.20.0 node_modules/@angular/cli/bin/ng.js test --watch=false`. Em 2026-12-05: 109 arquivos e 571 testes verdes; a spec da moldura passou 7/7.

**Navegação móvel decidida pelo dono (2026-12-05):** a barra inferior ficou com quatro abas fixas — Início, Pessoas, Ponto e Ausências — como na referência. Admissões, Empresas, Lembretes e Sair continuam acessíveis pelo menu do avatar. O fluxo Playwright real específico da navegação móvel passou (1/1) na pilha descartável, além de build, ESLint e Prettier. A captura manual em 390×844 confirmou a barra sem rolagem e o menu aberto. Ainda não há leitura por leitor de tela nem teste em aparelho físico.

**Revisado contra o ZIP original (2026-12-05):** Início, Pessoas e moldura foram corrigidos pelas seis capturas do ZIP. A pílula agora expõe só Início, Pessoas, Ponto e Ausências; extras ficam no avatar. Em 390×844, Início usa hero denso e pedidos em linhas; Pessoas não exibe o CTA alto e usa linhas/status compactos. Acessibilidade preservada: frases e botões móveis têm alvo mínimo de 44 px. E2E real pós-correção: `fluxo-inicio-pessoas` 10/10 desktop e 10/10 celular (cenário ANALISTA não rodado por falta da credencial na pilha temporária). As screenshots do ZIP são miniaturas dentro de moldura de aparelho, portanto a inspeção visual comparou composição, densidade e tokens; não existe diff de pixel bruto devido à escala e aos dados dinâmicos.

**Correção de acesso (2026-12-06):** a revisão identificou que o link “Adicionar pessoa” estava oculto no celular. Ele voltou a aparecer ao lado da busca, com quebra flexível e alvo mínimo de 44 px. Build, Prettier, diff check e spec de Pessoas 7/7 passaram; o clique e a disposição em navegador real ainda precisam ser verificados. Build mantém avisos de orçamento CSS de Ponto e Ausências.

## Fidelidade: Grupo B — Ponto, Ausências e Lembretes (2026-12-05, ainda sem commit)

**Acesso e ajuste de batidas (2026-12-06):** nomes em “Hoje” e no banco levam ao ponto individual; E2E agora usa esse caminho pela interface. Na aba Mês, a coluna de situação foi ampliada junto ao cabeçalho para conter o botão “Ajustar”; no diálogo, os rótulos usam altura comum para alinhar os quatro horários. Navegador desktop mediu os quatro campos na mesma altura e o botão dentro da linha. E2E real de ponto individual passou 1/1 desktop e 1/1 celular; spec do diálogo 3/3. Spec geral de Ponto teve 9/10 em duas rodadas por timeout de 5 s no teste de desfazer; não tratar como suíte verde. Build compila com avisos de orçamento CSS; pilha descartável encerrada.

**Retomada em andamento:** build atual compila, mas ainda alerta orçamento de CSS em Ponto (488 bytes acima) e Ausências (235 bytes acima; medido antes da restauração abaixo). A regra mobile que escondia “Novo pedido” foi removida para preservar a criação de pedido no celular; spec de Ausências passou 14/14 em Node 22 e Prettier/diff check passaram. Falta reduzir os estilos sem elevar o orçamento, verificar a composição visual com o botão acessível e executar E2E/capturas desktop e celular. Há alterações locais em Empresas e outros arquivos; preservá-las.

**Cartões de pedidos mobile (2026-12-05):** Ausências recebeu fundo branco, cantos arredondados e período/tipo alinhados nos pedidos, preservando o botão “Novo pedido”. Build compila com avisos de orçamento (Ausências 425 bytes e Ponto 488 bytes acima); spec de Ausências passou 14/14 na segunda execução, após um timeout no teste de desfazer na primeira. Prettier e diff check passaram. A captura pós-ajuste e o E2E ainda não foram feitos; não afirmar fidelidade final antes deles.

**Posição do botão mobile:** em 390 px, “Novo pedido” fica ao lado do título; abaixo de 360 px, passa para outra linha para evitar sobreposição. Verificado em navegador real a 320 e 390 px: sem sobreposição ou rolagem horizontal, e o formulário abriu. Build, Prettier e diff check passaram; o build ainda avisa orçamento CSS de Ausências e Ponto. Pilha de teste encerrada.

**Ponto mobile (2026-12-06):** as ações das pendências passam a ocupar duas colunas abaixo do avatar e dos dados, aproximando a composição da captura do ZIP. Spec de Ponto 10/10; E2E real celular de lembrar, ajustar e desfazer 1/1; captura em 390×844 inspecionada. O build compila com avisos de orçamento CSS (Ponto 516 bytes e Ausências 734 bytes acima). A comparação visual foi de composição, não pixel a pixel; pilha descartável encerrada.

**Revisão adicional de Ponto (2026-12-06):** títulos editoriais com peso 900 e, no celular, número alinhado ao título. Banco de horas usa nome, barra e saldo na mesma linha em larguras menores; nomes longos têm reticências. Em “Hoje”, o status permanece acessível a leitores de tela sem ocupar coluna visual no celular. Capturas e medidas do banco em 320, 390 e 1440 px, com saldo positivo, não mostraram rolagem horizontal. Saldo de −2h simulado na resposta do navegador foi conferido em 390 e 1440 px: barra azul à esquerda do eixo e valor negativo. E2E real de resumo celular 1/1, spec de Ponto 10/10 antes do ajuste final da tabela; build e Prettier passaram após ele. Avisos de orçamento CSS permanecem. Pilha de teste encerrada.

**Ajuste fino posterior de Ponto:** espaçamento das seções, divisórias, títulos e nomes das pendências foram ajustados pelas medidas do HTML mobile/desktop do ZIP. Build e Prettier passaram e a spec de Ponto passou 10/10; o build continua emitindo avisos de orçamento CSS. Ainda falta captura e E2E pós-ajuste fino para comprovar a aparência final.

**Escopo e referência:** contrato em `docs/CONTRATO-GRUPO-B-FIDELIDADE.md`; referência `frontend/design/ref-dashboard/praxis.rh Rodada 3.dc.html`. A revisão confirmou que Ausências e Lembretes já estavam alinhados. Ponto recebeu o ajuste objetivo de hero, escala do título, subtítulo, números e cabeçalhos editoriais em `frontend/src/app/funcionalidades/ponto/apresentacao/tela-ponto/tela-ponto.scss`.

**Correção ligada ao Grupo A:** o helper E2E `frontend/e2e/comum.ts` agora abre o menu “Mais” para alcançar Empresas no celular, pois Empresas não fica mais na barra inferior.

**Conferido pelo principal:** build, ESLint dos módulos, Prettier, `git diff --check` e unitários do front em Node 22: 109 arquivos/571 testes verdes. Integração real contra Postgres descartável: `fluxo-ponto-ausencias` 8/8 desktop e 8/8 celular. Pilha encerrada; portas 3200, 3210 e 5438 livres. Não verificado: leitor de tela, Safari/Firefox e aparelho físico.

**Reaberto por comparação com o ZIP original (2026-12-05):** `/mnt/c/Users/johnm/Downloads/Praxis dashboard referência (2).zip` tem 188 arquivos idênticos à cópia local usada; os 13 ausentes são anexos/editoriais sem uso pela aplicação. As capturas reais de Ponto e Ausências revelaram diferenças visuais ainda abertas contra as screenshots originais, sobretudo no mobile: pendências e pedidos estão altos/empilhados em vez de compactos e alinhados; o hero de Ausências usa data e CTA, enquanto a referência traz subtítulo editorial e três estatísticas. No desktop a direção editorial está próxima, mas a estrutura do hero e os módulos extras ainda diferem da captura-base. Lembretes não tem tela no ZIP original, portanto não há comparação direta. Não chamar o Grupo B de fiel até corrigir e recapturar esses pontos.

## Front alinhado ao design (2026-12-05)

Branch de trabalho: `fix/front-fiel-a-inicio-pessoas`, tipo fix, base `develop`, só local (sem push). Há mudanças locais não commitadas em `.env.example` e `frontend/e2e/fluxo-inicio-pessoas.e2e.ts` que pertencem à tarefa anterior; preservá-las. Contrato da fatia geral: `docs/CONTRATO-FRONT-ALINHAMENTO.md` (seção "Pedidos ao backend" no fim). Textos novos que dependem da aprovação do dono: `docs/TEXTOS-A-VALIDAR.md`.

**Estrutura.** Cada tela fica em pasta própria: `src/app/funcionalidades/<func>/apresentacao/<tela>/` com `<tela>.html`, `.scss`, `.ts`, `.service.ts` e `.spec.ts`. Subcomponentes ficam em subpasta da própria tela. Camadas: `dominio/` (regras puras), `aplicacao/` (use-cases e portas), `infra/` (HttpClient), `apresentacao/`. O service da tela chama use-cases, nunca HttpClient.

**Regra sem inline.** Proibido `template:` e `styles:` em `@Component`; só `templateUrl` e `styleUrl`. Conferir com `grep -rn "template:\|styles:" src/app --include=*.ts | grep -v "\.spec\.ts"`, que tem de voltar vazio.

**Telas e rotas.** Início `/`, Pessoas `/pessoas` (nova `/pessoas/nova`, detalhe `/pessoas/:id`), Ponto `/ponto` (pessoa `/ponto/:vinculoId`), Ausências `/ausencias`, Lembretes `/lembretes`, Admissões `/admissoes`, candidato `/candidato/:token`. Itens da navegação só aparecem com o módulo ligado em `GET /auth/eu` (PESSOAS, ADMISSAO, PONTO, FERIAS; Lembretes não depende de módulo).

**Como rodar a pilha de e2e (Chromium, desktop e celular).** Passo a passo, com variáveis só por nome:
1. `cd frontend && npx ng build` (o e2e serve o `dist/`; sem build novo, testa o bundle antigo).
2. Postgres descartável: `docker run -d --rm --name praxis-rh-front5 --memory 384m --cpus 0.5 -e POSTGRES_PASSWORD=<gerada na hora> -p 127.0.0.1:5437:5432 -v <raiz>/docker/initdb:/docker-entrypoint-initdb.d:ro postgres:16-alpine`. A porta 5432 é de outro projeto: não usar.
3. No `backend/`: `prisma migrate deploy` com o papel dono; criar o escritório com `node dist/ferramentas/criar-escritorio.js --nome ... --email ... --nome-admin ...` (senha em `PRAXIS_RH_ADMIN_SENHA`); ligar os módulos por SQL (PESSOAS, ADMISSAO, PONTO, FERIAS, com `ON CONFLICT ... DO UPDATE SET ativo = true`, porque o criar deixa linhas inativas).
4. API em 3210 (`node dist/main`, com `PORT=3210`, `PRAXIS_RH_ORIGENS=http://127.0.0.1:3200`, `PRAXIS_RH_MASTER_KEY`, `PRAXIS_RH_JWT_SECRET`, `DATABASE_URL` e `DATABASE_URL_OWNER`). Front em 3200: `E2E_PORTA_FRONT=3200 E2E_URL_API=http://127.0.0.1:3210 node frontend/e2e/servidor.mjs`.
5. Playwright (pinado em 1.65.2, um worker): `E2E_ADMIN_EMAIL`, `E2E_ADMIN_SENHA` e `E2E_URL_API` no ambiente; `npx playwright test e2e/<arquivo>.e2e.ts --project=desktop --workers=1` e depois `--project=celular`.
6. Derrubar só o que subiu, pelo PID (`ss -ltnp`), e `docker stop praxis-rh-front5`. Segredos gerados com `openssl rand`, nunca em arquivo nem no chat.

**Números verdes (2026-12-05, Node 22).** Testes unitários do front: 109 arquivos e 571 testes verdes com `npx --yes node@22.20.0 node_modules/@angular/cli/bin/ng.js test --watch=false`. Build: sem aviso, bundle inicial 484,14 kB (limite 500). ESLint e Prettier limpos. Grep de inline vazio. E2E `fluxo-ponto-ausencias`: desktop 7/7 e celular 7/7 (rodado nesta etapa, pilha nova). Os números de e2e das etapas 2 a 4 (`fluxo-inicio-pessoas`, `fluxo-telas-novas`, `fluxo-candidato`, `fluxo-analista`) são da etapa 4 e não foram refeitos nesta etapa.

**Decisões tomadas.**
- Teto de vínculos: era 500, **subiu para 2000 em 2026-12-07** (`LIMITE_VINCULOS`, constante única do início, do painel e do Ponto). Acima disso o 422 continua e a tela mostra a mensagem. Decisão 7 executada por pedido do dono; reverter é mudar a constante.
- Busca de pessoas no front, sobre a lista já carregada (até 500 itens). Não existe `POST /pessoas/painel/buscar`; o termo digitado nunca vai para a URL.
- Desfazer com confirmação: no Ponto, desfazer um ajuste abre diálogo que avisa que apaga todas as batidas do dia.
- Gantt de Ausências: o rótulo da data vai dentro da barra só quando a largura medida na tela comporta (mínimo de 96 px); senão fica fora, à direita. Sem medida, vale a regra de 7 dias. Primeiro rótulo do eixo alinhado à esquerda.
- Aviso de falha de ação usa o pastel de erro (`--notice-error`), com ícone. Desde 2026-12-07 todas as telas usam o tom de erro no aviso de falha (Início e Ponto entraram nesta data; Ausências, Pessoa detalhe e Lembretes já usavam). Sucesso continua com toast/pílula.

**Pedidos ao backend abertos** (detalhe no contrato):
1. ~~Início com teto de 500 vínculos (sem filtro de empresa, escritório grande não abre a tela).~~ **Feito 2026-12-07:** teto subiu para 2000 (constante única), 422 acima disso continua.
2. ~~Limpar dado pessoal já salvo: `PATCH /pessoas/:id` recusa `null` em campo de texto (400). A tela bloqueia a ação com mensagem.~~ **Feito 2026-12-07:** `null` limpa cpf, RG, nascimento, endereço e telefone; `nome` continua 400. A tela deixou de bloquear e manda `null`.
3. Candidato sem resumo de confirmação e sem passos: muda o fluxo, é decisão de produto.

**O que falta (ordem sugerida).**
1. ~~Trocar o tom de erro do aviso nas telas Início, Ponto, Lembretes e Pessoa detalhe (mesmo padrão de Ausências).~~ Feito 2026-12-07 (Início e Ponto; as outras duas já usavam o tom de erro).
2. ~~Admissões: redesenho do painel conforme `Admissão · Painel.dc.html` (lista, nova, detalhe).~~ Feito localmente, ainda sem commit; ver a seção “Fidelidade: Admissões”.
3. Dono aprovar os textos de `docs/TEXTOS-A-VALIDAR.md`.
4. Decisões abertas listadas nos contratos (desfazer do ajuste de ponto que apaga a marcação inteira, Lembretes sem visual no design).
5. Revisão de acessibilidade medida e contraste de borda de campo do candidato (AA 1.4.11 não medido).

**O que não foi verificado.** Firefox e Safari (e2e só em Chromium); leitor de tela; aparelho real; visual do gantt em 390 px por captura (a correção tem teste unitário da regra, não captura); e2e completo dos outros fluxos nesta etapa; mutantes do front da etapa 5.

## Ponto de retomada imediato (2026-12-05, Claude)

**Backend dos módulos do roteiro fechado e mergeado na `develop` (push feito):** Indicadores (mutantes 12/12, `docs/MUTANTES-INDICADORES.md`), Lembretes, Pessoas (cadastro e `Vinculo`), Férias/Ausências (módulo `FERIAS`) e Ponto com banco de horas (módulo `PONTO`). Contratos: `docs/CONTRATO-LEMBRETES.md`, `CONTRATO-PESSOAS.md`, `CONTRATO-FERIAS.md`, `CONTRATO-PONTO.md` (cada um com as decisões do dev e as minhas para o dono revisar). Mutantes: `docs/MUTANTES-*.md`. Fluxo usado: dev haiku, revisor sonnet com mutantes, conferência do agente principal com banco real, merge `--no-ff`.

**Verificado na `develop` em 2026-12-05 (banco real, um arquivo por vez):** build, lint, format e scan de segredos ok; unitários 74 suítes / 838 testes verdes; e2e 40 arquivos, 592 testes verdes; o único arquivo sem teste é `armazenamento-minio` (exige MinIO). Boot real do app: `/saude` 200 e as rotas novas respondem 401 sem sessão. **Não verificado:** fluxo logado de ponta a ponta por `curl` nos módulos novos, desempenho com volume, front contra o back novo, `ponytail-review`.

**Decisões abertas do dono:** desligamento agendado conta como ATIVO? (Pessoas); fração isolada de férias de 5 a 13 dias; 12 meses de vínculo para férias; Ponto é registro manual interno, não ponto homologado; dia útil sem marcação vira pendência (não débito); "Lembrar" só registra, não envia; ajuste de banco sem validar o dia.

**Falta:** (1) front alinhado ao design novo (`frontend/design/ref-dashboard/`, ainda sem commit): Início com indicadores e lembretes, Pessoas, Lembretes, Férias, Ponto, navegação; (2) backend para o que o design pede e não existe: pedidos de ausência com aceitar/recusar, área e gestor em Pessoas, status do dia e saldo de férias na lista, endpoint agregado do Início; (3) `ponytail-review` e integração logada.



00. **Indicadores de admissão (backend) feitos na `feat/indicadores` (2026-12-04) e mergeados na `develop` com `--no-ff`; branch apagada; push feito a pedido do dono.** Rota `GET /admissoes/indicadores` (`abertas`, `comecamEm7Dias`, `paraConferir`) sobre todas as linhas do escritório, definitions e decisões em `docs/CONTRATO-INDICADORES.md`. Rodado: build, eslint das pastas tocadas, unitários do trecho (10+17+7+10+25 verdes), e2e novo 8/8 em duas rodadas, `admissoes.e2e` 18/18. **Mutantes do trecho: o dono pediu para pular e viu o rascunho M01–M09 na conversa — quem continuar deve rodar depois.** Pendente para o dono revisar: as 4 decisões do contrato (fila só nas abertas, janela 0–7 sem atrasadas, sem teto, sem limite) e o front trocar o cálculo "nesta página" pela rota nova. **Próxima task do roteiro: Lembretes (backend).**
0. **Modo autônomo (2026-12-04, pedido direto do dono no chat).** O agente da vez (Qwen 3.8 Flash Next, sem Anthropic/Claude em subagentes nem em coautoria de commit) executa em sequência, sem perguntar nada ao dono: **Indicadores → Lembretes → Pessoas → Férias/Ausências → Ponto** (backend de cada um, contrato próprio, testes só do que mudou, mutantes do trecho). Regras do pedido: uma branch por task; ao terminar, merge `--no-ff` na `develop`, commit e **push** (autorizado pelo pedido, ~a cada 100k tokens); apagar a branch da task ao fundir; Clean Architecture, Clean Code e SOLID sempre. **Precisando do dono: escrever aqui nesta seção, nunca travar o trabalho.** Decisões de produto que o agente tomou sozinho ficam listadas nos contratos de cada fatia para revisão do dono.
000. **Merge `feat/front-candidato` na `develop` feito (2026-12-04, `4b41034`, `--no-ff`, aprovado pelo dono com "sim"), local, sem push.** Telas do candidato: abertura, dados, documentos (FALTA, ENVIADO, ILEGÍVEL), fechada, confirmação, link inválido e erro de abertura; token só em memória e fora da barra (guarda de rota com `replaceUrl`). Conferido por mim antes do merge: front 54 arquivos / 288 testes verdes em UTC, America/Sao_Paulo e Asia/Tokyo, lint e build sem aviso; e2e do candidato 19/19 em desktop e celular em 3 rodadas e o do analista 11/11 (números do dev, não refeitos por mim); mutantes 18/18 mortos. Detalhes e como rodar: seção "Front do candidato (2026-12-04)" no fim. **Próximos:** prompt do Claude Design (indicadores, lembretes, estados pequenos do painel); indicadores de admissão e Início; lembretes; Pessoas; Férias/Ausências; Ponto; depois Folha e DP. Decisões do dono ainda abertas: botão de erro preto ou azul, texto "Informe a data completa", "Dados salvos", Câmera/Galeria, confirmação com lista.
000. **Merge `feat/frontend-analista` na `develop` feito (2026-12-04, `ff81522`, `--no-ff`, aprovado pelo dono com "sim"), local, sem push.** Inclui a busca de admissões no backend e o front Angular 20 do analista (Tasks 3 a 10). Conferido por mim antes do merge: backend unitários 52 arquivos / 612 testes e e2e 28 arquivos (16+12 serial, todos verdes em America/Sao_Paulo, o e2e do MinIO ficou de fora: exige MinIO, verde em 2026-12-03); front 37 arquivos / 186 testes, lint, prettier e build ok. **Próximos:** tela do candidato no Angular (link `/app/admissao/<token>`), indicadores e Início, lembretes, Pessoas, Férias/Ausências, Ponto; depois Folha e DP como módulos separados. Modelo comercial: um sistema de RH, uma assinatura (flags de módulo são chaves internas). Branch `feat/frontend-analista` continua local.
00. **Front (Tasks 3 a 10) pronto na `feat/frontend-analista` (2026-12-04, local, sem push).** Task 10 (polimento antes do merge): rótulos humanos dos tipos de documento, data única dd/mm/aaaa (America/Sao_Paulo), máscaras de CPF e telefone na exibição, plurais, contraste AA (foco preto/branco, placeholder 5.07:1 e 4.61:1), layout fiel ao design variante C (login dividido, lista, detalhe, nova admissão, empresas, modelo), avatar com iniciais, sem sino. Verificado em 2026-12-04: suíte unitária 37 arquivos, 186 testes verdes em duas rodadas (antes da troca de cor do logo; o spec do login foi rodado de novo: 6/6); build exit 0 sem aviso de orçamento de CSS; ESLint nos .ts mudados sem erro; prettier nos 122 arquivos de código sem diferença; e2e Playwright 11/11 em três rodadas com pilha nova, portas 3200/3210/5437 livres e sem contêiner depois de cada uma (depois da última mudança de código). Capturas em `/tmp/claude-1000/s/592239005753/scratchpad/capturas2/app/` (18 PNG). Revisão e contrastes: `docs/REVISAO-FRONTEND.md`. Mutantes do front: 8 de 8 mortos (`docs/MUTANTES-FRONTEND.md`, não refeitos nesta rodada). Próximo: decisões do dono (seção "Front: pendências para o dono" no fim).
0b. **Busca de admissões (R3, backend) pronta na branch `feat/frontend-analista` (2026-12-03, local, sem push).** `POST /admissoes/buscar` (contrato `docs/CONTRATO-R3-BUSCA.md`, mutantes e números em `docs/MUTANTES-BUSCA.md`). Rodada de correção da revisão: limite de 60 buscas por usuário por minuto (429 com Retry-After, em memória por instância), nomes lidos em uma consulta (`PessoasService.lerNomes`), testes de paginação, ordem e teto. Pendente: o agente principal confere os diffs e a suíte completa. Próximo: Tasks 3 a 9 do front (`docs/superpowers/plans/2026-12-03-frontend-analista.md`).
0a. **R3 MinIO integrado na `develop` (2026-12-03, merge 496bb83), local, sem push.** Porta de objetos, adaptador MinIO, coluna `local`, seleção por `PRAXIS_RH_ARMAZENAMENTO`, `armazenamento:limpar-orfaos`, e2e real verde (13/13). Revisão sonnet dos e2e foi pulada pelo dono. Próximo: design e plano do front Angular 20, depois indicadores. Detalhes na seção 6.
0. **R2 (backend) pronto, conferido e MERGEADO na `develop` com `--no-ff` (merge `0ef0726`, 2026-12-03, aprovado pelo dono com "sim")**; branch `feat/r2-exportacao` (19 commits, de `aa24c32` a `abe4f92`) continua local. **Remoto conferido com `git ls-remote` em 2026-12-03: `origin/develop` existe em `3d1071c` (o R1 foi enviado pelo dono; o handoff antigo dizia o contrário); o merge do R2 está só local (`develop` 21 commits à frente). Não enviei nada.** Entrega: `POST /admissoes/:id/exportar` (CSV com BOM, CRLF e proteção contra fórmula; COMPLETA vira EXPORTADA; baixar de novo permitido), limite de 30 por usuário por hora, auditoria `EXPOROU` na mesma transação, `linksGerados` e `exportadoEm` no detalhe. Contrato em `docs/CONTRATO-R2.md`, delta de telas em `docs/TELAS-R2.md`, mutantes e números em `docs/MUTANTES-R2.md`. Gates conferidos antes do merge (a árvore do merge é idêntica à da branch, sem conflito). Prompt de todas as telas para o Claude Design: `docs/PROMPT-CLAUDE-DESIGN.md` (não versionado até o dono decidir).
1. **O dono aprovou o merge e ele foi feito**: `feat/r1-fluxo` mergeada na `develop` com `--no-ff` (merge `6a05d92`, 2026-12-03). Gates conferidos na `develop` em lotes (um arquivo por vez): build, lint, `format:check` e `scan:segredos` ok; unitários de `src/admissoes` 60 (controller 1, service 9, conferencia 29, estado 14, painel 6, trava 2); e2e `fluxo-r1` 12, `conferencia` 20, `admissoes` 18, `publico` 35; seriais `admissoes-rls` 17 e `publico-rls` 9. Banco de teste novo (`praxis-rh-t7`, porta 5437 — o de sábado morreu com o reboot; Docker Desktop precisou ser ligado). **Nada enviado ao remoto** (push só a pedido; `develop` e `feat/r1-fluxo` só existem local).
2. Decisões do dono que ficam: enviar (ou não) a `develop` e a branch ao remoto e destino da `feature/r0-base` remota; versionar ou não `graphify-out/`, `CLAUDE.md` e `.claude/`; apagar ou manter `feat/r1-fluxo` local (a regra proíbe apagar remota sem pedido; a local ainda não existe no remoto).
3. O dono leva `docs/CONTRATO-R1.md` e `docs/TELAS-R1.md` ao Claude Design para as telas do R1.
4. Depois das telas: R3 (dado real). O R2 de backend já está feito (item 0). A mensagem de cobrança fica no front (spec).

## 1. Projeto

`praxis.rh` é admissão digital para escritórios de contabilidade, com módulos acopláveis (exemplos do dono: Pessoas, Admissão, Férias). O cliente que paga é o escritório; o usuário é o analista de DP dele; a empresa-cliente e o candidato recebem links. Dono: João Marcos (Praxis). Princípio que mais pesa: segurança verificável e simplicidade, com um trabalho por módulo.

## 2. Repositório

- Caminho local: `/home/caminhao/coding/praxis.rh`. Remoto: `git@github.com:Jcamihao/praxis.rh.git`. O remoto tem só `feature/r0-base` (conferido com `git ls-remote` em 2026-12-01). **Nada do R0 mergeado nem do R1 foi enviado ao remoto.**
- Convenção de commit: Conventional Commits em português, caminhos explícitos, linha de coautoria. Esta máquina não tem identidade git global: os commits usaram `git -c user.name=... -c user.email=...` com a autoria dos commits anteriores do repo.
- **Branch de trabalho:** nenhuma aberta; `feat/front-candidato` foi mergeada na `develop` (`4b41034`), só local (remoto não conferido com `git fetch`). Nada enviado.
- **Branch de trabalho:** nenhuma aberta; `feat/frontend-analista` foi mergeada na `develop` (`ff81522`). Antes: tipo feat, base `develop`, só local (não está no remoto; não conferido com `git fetch` nesta tarefa). Commits da busca: Task 1 `d147bf8`; Task 2 são os dois commits `test(admissoes)` e `docs(admissoes)` logo depois.
- **Branch de trabalho:** (anterior, histórico). `feat/r3-minio` foi mergeada na `develop` (496bb83), só local; ainda existe local e não está no remoto.
- **Branch de trabalho:** nenhuma aberta; `feat/r2-exportacao` mergeada na `develop` (`0ef0726`, só local). Anterior: `feat/r1-fluxo`, **mergeada na `develop` em 2026-12-03 (merge `6a05d92`)**. Base era `develop` (que já continha o R0, merge `531fe58`). Remoto: nenhuma das duas enviada; `develop` e `feat/r1-fluxo` só existem local. A branch local pode ser apagada a pedido; no remoto ela nunca existiu.
- `feature/r0-base` já está mergeada na `develop` e continua local e no remoto (não foi apagada: não houve PR e a regra do dono proíbe apagar remota sem pedido).
- Arquivos não versionados de propósito: `CLAUDE.md`, `.claude/` e `graphify-out/` (gerados pelo graphify). Decisão pendente do dono: versionar ou não o `graphify-out/`.
- Commits do R1 (todos em `feat/r1-fluxo`): design `9eeb1d0`, plano `4762240`, contrato e telas `64b033f`; Task 2 `8d8d7f3` e `f66a795`; fix de timeout `9252950`; Task 3 `f07e91e` e `fc93672`; Task 4 `5b9728a`, `c492873` e `6f83725`; Task 5 `2ab579e`, `118b9e9` e `564d43c`; Task 6 `53e5656`, `21e47a5` e `92ddf21`; handoff do fim da tarde `000f38f`; Task 7 `3500671` (refactor), `e024af5` (test) e o `docs(r1)` deste arquivo.

## 3. Stack

Backend NestJS 11, Prisma 6.19, Postgres 16, Jest 30, bcrypt 6, Node 24 (v24.22.3 nesta máquina). Frontend: não existe no repositório; o dono faz as telas no Claude Design (Angular 20 standalone com Signals era o plano da spec). Código de segurança foi adaptado do `praxis.psi` (cifra, RLS, auditoria, sessão), com autorização do dono, sem importar o psi.

## 4. Como rodar

Detalhes em `backend/README.md`. Resumo:

- **Esta máquina cai com carga (WSL, tela azul).** Regra do dono em `~/.agent-rules.md`: prefixo `nice -n 19 ionice -c3 taskset -c 0,1`; jest só com `--runInBand` e **um arquivo por vez**, `sleep 3` entre arquivos; lotes de no máximo 4 arquivos; `NODE_OPTIONS=--max-old-space-size=1024`; build, lint e testes nunca juntos; contêiner com `--memory 384m --cpus 0.5`; antes de cada lote conferir `free -m` e `uptime` (disponível abaixo de 2 GB ou load acima de 3: esperar). Nunca a suíte inteira de uma vez.
- Banco de teste descartável: `docker run -d --rm --name <nome> --memory 384m --cpus 0.5 -e POSTGRES_PASSWORD=postgres-dev -p 127.0.0.1:5437:5432 -v $PWD/docker/initdb:/docker-entrypoint-initdb.d:ro postgres:16-alpine`; esperar `pg_isready` e mais 5 s; `npx prisma migrate deploy` em `backend/`. Conferir com `ss -ltn` que a 5437 está livre. A 5432 desta máquina é do projeto agilis: não tocar (nem `agilis-*`, nem `trash-detection-*`). Docker Desktop precisa estar ligado.
- Variáveis (só nomes): `DATABASE_URL` (papel `praxis_rh_app`), `DATABASE_URL_OWNER` (papel `praxis_rh_owner`), `PRAXIS_RH_MASTER_KEY`, `PRAXIS_RH_JWT_SECRET`, `PRAXIS_RH_ORIGENS` (obrigatória para o app subir), `PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE` (só nos testes), `PRAXIS_RH_ADMIN_SENHA` (só para o comando de criar escritório). Sem arquivo `.env`: exportar no shell; segredos de teste gerados na hora.
- Gates (em `backend/`): `npm run build`, `npm run lint`, `npm run format:check`, jest unitário por pasta de `src/`, e2e por arquivo (`npx jest --config test/jest-e2e.json --runInBand test/<arquivo>.e2e-spec.ts`; os arquivos serial estão em `test/jest-e2e-serial.json`), `npm run scan:segredos`.
- Criar escritório e primeiro admin: `PRAXIS_RH_ADMIN_SENHA=... npm run escritorio:criar -- --nome "..." --email "..." --nome-admin "..."` (precisa de `npm run build`). Imprime só ids. Não existe cadastro público de escritório (decisão do dono).
- **Números verdes mais recentes (2026-12-01):**
  - Task 5, conferidos pelo agente principal (sonnet 5.5) com a suíte inteira: unitários 36 suítes e 404 testes; e2e 13 suítes e 214 testes; seriais 9 suítes e 119 testes; `curl` real do fluxo público ok.
  - Task 6: o dev reportou 422 unitários, 233 e2e e 119 seriais; o revisor sonnet rodou tudo em lotes e achou tudo verde; o agente principal repetiu em lotes: `src/admissoes` 57, `publico` 12, `links` 7, `auditoria` 6, e2e `conferencia` 20, `publico` 35, `admissoes` 18, scan ok.
  - Task 7 (concluída pelo agente principal Qwen 3.8 Flash Next com revisor Sonnet 5.5, em lotes, um arquivo por vez): build, lint, `format:check` e `scan:segredos` ok; `src/admissoes` 60 testes em arquivos separados (controller 1, service 9, conferencia 29, estado 14, painel 6, trava 2); e2e `fluxo-r1` 12 testes verdes em `America/Sao_Paulo`, `UTC` e `Asia/Tokyo` (o revisor também rodou em `Pacific/Kiritimati`); e2e `admissoes` 18, `conferencia` 20, `publico` 35 verdes pós-refator; `curl` real do fluxo completo até COMPLETA, com auditoria conferida via owner e sem senha nem token (cru ou hash) no log do app. **Não houve rodada completa da suíte após a Task 7** (regra de carga): os arquivos fora dos citados não foram re-executados desde a Task 6, e a extração só toca `src/admissoes` e o módulo.
- Armadilhas: `jest --maxWorkers` junto de `--runInBand` dá erro no jest 30; o `npm` avisa que os scripts de instalação de `bcrypt` e `prisma` não foram aprovados, mas build e testes passam; `POST /auth/renovar` não exige CSRF (só Origin permitida); rotas `/publico/*` são isentas de CSRF por `@SemCsrf()` (decisão registrada no contrato).

## 5. Planos

- Spec: `docs/SPEC.md` (aprovada em 2026-11-16). R0 marcado como feito.
- Design do R1: `docs/superpowers/specs/2026-12-01-r1-fluxo-design.md`. Plano do R1: `docs/superpowers/plans/2026-12-01-r1-fluxo.md` (7 tasks, todas feitas; a 7 fechada em 2026-12-01 e o merge na develop em 2026-12-03).
- **Contrato da API do R1:** `docs/CONTRATO-R1.md` (rotas, corpos, erros, DTOs; a seção 10 registra as 14 decisões sobre lacunas do plano). **Briefing das telas:** `docs/TELAS-R1.md`.
- Mutantes: `docs/MUTANTES-R0.md` (feito). `docs/MUTANTES-R1.md` **ainda não existe** (Task 7, passo 4). Os registros por task estão só na scratchpad da sessão (`mutantes-t2.md` a `mutantes-t6.md`), que pode ser apagada: se for preciso, o resumo abaixo é a fonte.
- Roadmap, validação e protótipo ficam em `rh-pesquisa/`, que **não está nesta máquina** (nem `marca/`, nem `praxis.psi/`).
- Fatias: R0 base de segurança (feito e na `develop`), R1 fluxo com dado fictício (backend feito e na `develop`; telas pendentes), R2 cobrança e exportação, R3 dado real.

## 6. Onde parou

**Feito no R1 (backend), tudo com revisão sonnet e mutantes:**
- Task 2: empresas-clientes e modelos de documentos (RLS, grants por coluna, modelo padrão de 7 itens, lock consultivo no PUT do modelo, nome com trim). 14 mutantes mortos.
- Task 3 ★: pessoa com dados cifrados (AAD por coluna, busca no app com teto de 500 e resposta de 50). 25 mutantes mortos. Inclui o fix `timeoutMs` opcional (teto 30000) em `TenantPrismaService.run`, que corrigiu um teste intermitente do armazenamento (5 MB passava de 5 s sob carga).
- Task 4: admissão, documentos copiados do modelo (instantâneo), link do candidato (token de 256 bits, só o hash SHA-256 no banco, validade de 7 dias), `calcularStatus`, `diasAteInicio` no fuso de São Paulo. 21 mutantes mortos; a corrida de 6 POSTs de link simultâneos mata o mutante sem o `FOR NO KEY UPDATE`.
- Task 5 ★: rotas públicas do candidato (`GET /publico/admissao`, `PUT .../dados`, `PUT .../documentos/:tipo`), policy `link_por_hash`, upload de até 5 MB (PDF, JPEG, PNG por bytes), limites por IP (20 falhas em 15 min) e por link (20 envios por hora), triagem antes do multer, três cabeçalhos de segurança. 41 mutantes, 38 mortos e 3 equivalentes justificados.
- Task 6: aprovar, marcar ilegível, ler arquivo, cancelar; `recalcularEstado` compartilhado com a rota pública. 17 mutantes mortos.

**Concluído na Task 7 (nesta sessão):** extração do `ConferenciaService` aprovada pelo revisor Sonnet (fiel ao `HEAD`, 34 testes preservados, sem ciclo de dependência, contrato inalterado); 3 testes unitários novos fechando lacunas achadas por mutantes (ordem das guardas trava→documento, `count 0` do `updateMany`, armazenamento nulo); `fluxo-r1.e2e-spec.ts` com 12 testes (fluxo completo A, contagem exata da auditoria, recibo com dados do candidato, pós-COMPLETA leitura 200 e escrita 409 nas duas portas, isolamento de B em 404/409 e buscas vazias sem filtro de alvo, cancelamento 404, vazamento de `hashToken`/`v1.`/token cru/ids de escritório); `curl` real; `docs/MUTANTES-R1.md`.

**NÃO verificado:**
- Corrida real do `FOR NO KEY UPDATE` dos e2e de conferência (só o SQL é testado por unitário; a guarda do `updateMany` mascara o resto).
- Queda no meio de um commit; testes repetidos 15 ou 30 vezes (só `publico.e2e` rodou 15 vezes; `fluxo-r1` rodou uma vez por fuso: São Paulo, UTC e Tóquio, mais o revisor em Kiritimati).
- Memória real sob uploads simultâneos; comportamento atrás de proxy; igualdade de tempo de resposta entre casos de link inválido.
- Teste de carga, backup provado, MFA (fora da v1).
- Cabeçalhos de segurança públicos por `curl` direto (provados só por e2e e mutantes).

**R3 MinIO (2026-12-03, Task 4):** regressão de DI conferida no Postgres descartável (porta 5437, migrations até `20261203200000_arquivo_local`): boot 2 testes, publico 36, admissoes 18, conferencia 20, exportacao 25, armazenamento 13, armazenamento-rls 8 (config serial), grants 29, tudo verde. Unitários de `src/armazenamento` (6 specs, 67 testes) e `src/ferramentas` (2 specs, 17 testes) verdes; mutantes 11 de 11 mortos (ver `docs/MUTANTES-MINIO.md`). Build verde. **E2E MinIO real (2026-12-03, conferido pelo principal):** imagem `cgr.dev/chainguard/minio`, MinIO `RELEASE.2026-11-23T00-10-37Z`; `armazenamento-minio` 13/13 em UTC, Asia/Tokyo e 5x America/Sao_Paulo; com `PRAXIS_RH_ARMAZENAMENTO=minio`: publico 36, conferencia 20, exportacao 25, admissoes 18. Código real de chave inexistente: `NoSuchKey`. **NÃO verificado:** mutantes e revisão sonnet dos e2e novos, repetição 15/30x, assinatura da imagem.

## 7. O que falta

1. ~~Perguntar ao dono sobre o merge~~ **Feito: o dono aprovou (2026-12-03), merge `--no-ff` executado (`6a05d92`), gates conferidos na `develop` em lotes, handoff atualizado.** Push continua pendente de pedido explícito.
2. O dono leva `docs/CONTRATO-R1.md` e `docs/TELAS-R1.md` ao Claude Design para as telas.
3. Em paralelo, sem depender do código: conversa do dono com quem opera o DP e com o sócio.
4. ~~Merge do R2~~ **Feito (`0ef0726`).** Falta: o dono decidir o push da `develop`, levar o prompt ao Claude Design e liberar o planejamento do R3 (dado real).

5. **R3 MinIO:** revisão sonnet dos e2e, lint e format. Depois pedir ao dono o merge na `develop` (só vale "sim, pode fazer o merge").

## 8. Desafios e riscos

- **MinIO (R3):** gravação não é atômica com o banco. Objeto vai antes da linha: falha depois do envio deixa órfão, que sai só na limpeza (1 hora de idade mínima). Apagar tira só a linha (o objeto vira órfão até a limpeza). Retenção e backup do bucket: em aberto. Credenciais só por variável de ambiente; erro e log não trazem endpoint nem chave.
- **Modos não se leem:** `postgres` e `minio` não leem o dado um do outro. Trocar o modo exige reenvio. Hoje só há dado fictício.
- **Imagem MinIO:** `minio/minio` não existe mais no Docker Hub (2026-12-03). Testes usam `cgr.dev/chainguard/minio`. Para produção, decidir a fonte da imagem e validar assinatura.
- Hipótese de produto não validada (veredito Fraco), dado pessoal sensível, papéis da LGPD indefinidos, sem MFA nem antivírus na v1 (spec, seção 12).
- **`trust proxy` não configurado:** atrás de proxy, todos os candidatos dividem um contador de IP e 20 falhas de qualquer um bloqueiam todos. Decisão de infraestrutura na hora de hospedar (README tem a orientação).
- Contadores de limite em memória (login, candidato e exportação 30 por hora por usuário): valem para uma instância só; na exportação, 404, 409 e 500 também gastam cota.
- **CSV da exportação sai com CPF, RG e endereço em texto aberto** (aceito pela spec, "com a guarda do analista"): o app só limita, audita e avisa na tela; o arquivo baixado fica fora do sistema. O apóstrofo da proteção contra fórmula aparece literalmente na célula (ex.: telefone com `+`).
- Git: em 2026-12-03 uma queda da máquina deixou 8 objetos vazios em `.git`; foram removidos (sem perda, o conteúdo estava no disco) e o ref do branch voltou ao último commit válido. `git fsck` limpo desde então. Se repetir: conferir `git fsck` antes de seguir.
- Uploads sem login ainda podem ocupar até ~5 MB de memória por requisição antes de o link ser validado: precisa de limite de taxa ou conexões no proxy ou WAF.
- Tempo de resposta de link cancelado ou com módulo desligado é um pouco maior que o de token inexistente (só vazaria para quem já tem o token de 256 bits).
- A listagem de admissões decifra a pessoa linha a linha (até 50): custo a observar.
- Limitações aceitas: `criarEscritorio` aceita `escritorioId` opcional só para teste; auditoria do comando grava uma linha `CRIOU Escritorio`; `WITH CHECK` omitido e `NULLIF` são equivalentes em comportamento (testes de catálogo fixam o texto); `DocumentosService` acessa o Prisma direto (padrão do projeto); a mesma pessoa pode ter admissões em empresas diferentes (Pessoa sem `empresaClienteId`); o detalhe da admissão não mostra `conferidoEm` nem quem conferiu (ficam no banco).
- Duas decisões de contrato registradas: 404 genérico `link invalido` também para admissão cancelada; 409 `admissao fechada` só para admissão COMPLETA com link vigente.

## 9. Decisões abertas do dono

- ~~Aprovar o merge do R1 na `develop`~~ **Aprovado e executado em 2026-12-03 (merge `6a05d92`).** Continua em aberto: enviar ao remoto (nada do R1 nem a `develop` foram) e o destino da `feature/r0-base` remota.
- Enviar a `develop` ao remoto (hoje só local) e decidir o destino da `feature/r0-base` remota.
- Versionar ou não o `graphify-out/`, o `CLAUDE.md` e o `.claude/` gerados pelo graphify.
- Campos reais do candidato e lista real de documentos (hoje: 7 tipos suposição minha; obrigatórios todos menos `FOTO_3X4` e `TITULO_ELEITOR`; telefone só aceita dígitos e máscara, sem `+`).
- Onde hospedar o ambiente de teste (e o `trust proxy`).
- Formato de exportação da folha (R2); retenção dos documentos; quem revisa a política de privacidade antes do R3.

## 10. Regras do dono

- **Regra importantíssima: sempre seguir Clean Architecture, Clean Code e SOLID.** O revisor reprova o que violar; briefs de subagente repetem a regra.
- **Regras de git:** `master` = produção, `develop` = testes; nunca commit direto de feature nelas. Demanda nova abre `feat/<nome>` ou `fix/<nome>` a partir de `develop`; ao terminar, merge `--no-ff` em `develop`; merge em `master` só a pedido explícito. Commits separados, caminhos explícitos, nunca amend nem reset. Nesta máquina vale a regra mais restritiva: **nunca push e nunca apagar branch remota sem pedido.**
- Nunca segredo no chat, commit ou documento. Não criar remoto sozinho.
- Subagentes: dev em haiku, revisão e correção em sonnet, esforço medium, um por vez; item de segurança sempre com revisor; o agente principal confere de forma independente.
- **Execução leve nesta máquina** (seção 4).
- Resposta curta e objetiva (caveman no chat, prosa normal em arquivos); toda resposta fecha com Lista, Recomendação e Próximo passo.
- Marca Praxis: preto `#0B0B0C`, branco, azul céu `#38B6FF`; fontes Red Hat Display e Red Hat Text.

## 11. Onde estão os detalhes

Spec: `docs/SPEC.md`. Design e plano do R1: `docs/superpowers/specs/` e `docs/superpowers/plans/`. Contrato: `docs/CONTRATO-R1.md`. Telas: `docs/TELAS-R1.md`. Mutantes do R0: `docs/MUTANTES-R0.md`; do R2: `docs/MUTANTES-R2.md`; contrato e telas do R2: `docs/CONTRATO-R2.md` e `docs/TELAS-R2.md`; design e plano do R2: `docs/superpowers/specs/2026-12-03-r2-exportacao-design.md` e `docs/superpowers/plans/2026-12-03-r2-exportacao.md`. Licenças: `docs/LICENCAS.md`. Como rodar o backend: `backend/README.md`. Grafo de código: `graphify-out/` (rodar `graphify query "<pergunta>"` antes de caçar no código; `graphify update .` depois de alterar código).

## Front: como rodar, e2e e pendências (2026-12-04)

Branch de trabalho: `feat/frontend-analista`, tipo feat, base `develop`, só local (`git ls-remote` em 2026-12-04: branch não existe no remoto).

Como rodar:
- Build do front: `cd frontend && npx ng build`. Depois de mudar o código, refazer o build: o e2e serve o `dist/` e, sem build novo, testa o bundle antigo (foi assim que o link antigo apareceu num primeiro e2e).
- Testes do front: `npx ng test --watch=false --include <spec>` (um arquivo por vez na máquina WSL).
- Pilha e2e: Postgres 16 descartável na porta 5437, `prisma migrate deploy`, criar escritório (`backend/dist/ferramentas/criar-escritorio.js`), Nest em 3210, `frontend/e2e/servidor.mjs` em 3200. Front e API precisam da mesma origem (cookies SameSite=Strict); o servidor faz o proxy de `/auth`, `/admissoes`, `/empresas`, `/pessoas`, `/saude`.
- `PRAXIS_RH_ORIGENS` no Nest tem que incluir a origem do front (`http://127.0.0.1:3200`).
- Chromium do Playwright precisa de `libasound.so.2`. Na máquina ela não estava instalada: `apt-get download libasound2t64`, `dpkg -x` para uma pasta do scratchpad e `LD_LIBRARY_PATH` apontando para ela.
- ANALISTA não tem comando de criação no backend: o e2e cria via INSERT na tabela `Usuario` com hash bcrypt.
- Senhas do e2e saem de variáveis `E2E_*` geradas na hora. Nunca vão para arquivo nem commit.
- Playwright pinado em 1.65.2 (sem `^`). Chromium apenas. 1 worker.
- Ng serve não é usado na validação.

Pendências para o dono (REVISAR):
1. Hospedagem: front na raiz ou em `/app/`? Hoje o link e o SPA assumem `/app/`.
2. ANALISTA: deve poder criar admissão? Hoje o front esconde o botão e o backend não tem rota para criar ANALISTA.
3. Modelo com mais de 20 itens: o servidor responde 400 com mensagem em inglês (DTO). O front bloqueia no 21º item, mas a mensagem do servidor fica em inglês se chegar.
4. Foco: resolvido nesta rodada (preto sobre claro, branco sobre preto). Sem pendência.
5. Layout do detalhe: ações no topo (design) ou no rodapé (app).

Riscos aceitos e limitações:
- E2E só em Chromium.
- O candidato é simulado pela API pública (`x-link-token`), não pela tela do candidato no navegador.
- Conteúdo do CSV não é conferido no e2e, só o download.
- Acento na busca testado só com consulta acentuada.

NÃO verificado nesta rodada (front):
- Auditoria automática de acessibilidade (axe) e teclado de ponta a ponta.
- Navegadores além do Chromium e celular.
- Variantes B e D do design, e comparação lado a lado de estados de carregando, erro e vazio.
- Comparação visual fina de linhas e do modelo do ANALISTA com o design.
- Mutantes refeitos depois da Task 10 (os de 8 de 8 são da rodada anterior).
- ESLint no e2e (`frontend/e2e/fluxo-analista.e2e.ts`): fora do tsconfig, erro de parse de antes da Task 8.
- Prettier em `src/styles/tokens/fontes.css` e na fonte `.ttf` (commit bb3f8f0, não desta tarefa).
- Mutantes no backend.

## Front do candidato (2026-12-04)

**Branch de trabalho:** `feat/front-candidato`, tipo feat, base `develop`, só local. Remoto não conferido nesta tarefa (sem `git fetch`). Nada enviado.

**Estado:** telas do candidato prontas (abertura, dados, documentos, fechada, confirmação, link inválido, erro de abertura). Foco no título ao entrar em cada etapa. E2E do fluxo e dos erros verde nas rodadas. Revisão em `docs/REVISAO-FRONTEND-CANDIDATO.md` (inclui capturas e contraste). Mutantes em `docs/MUTANTES-FRONTEND-CANDIDATO.md` (18 de 18 mortos).

**Commits (ordem):** 86f060e, b6541e2, 59e3553, eb089c2, e2bcce5, c0af849, 4710cde, 5b933b7, 56b1b49, 0bca381, b3c3cd9, 45d8dec, c5e498f, 5afbdb6, ae63fe3, c3cadbd, e622360, cbe3a51, cc4bfe0. O commit 3fe2124 é de outro autor (rascunho de e2e): não mexer.

**Como rodar o e2e do candidato:**
1. Build: `cd frontend && npx ng build`. O e2e serve o `dist/`; sem build novo ele testa o bundle antigo.
2. Postgres 16 descartável na porta 5437, com `--memory 384m --cpus 0.5`. Rodar `prisma migrate deploy` e criar o escritório (`backend/dist/ferramentas/criar-escritorio.js`). Senhas só em variável `E2E_*` gerada na hora.
3. Nest de produção na porta 3210, com `PRAXIS_RH_ORIGENS=http://127.0.0.1:3200`.
4. Servidor do front: `E2E_PORTA_FRONT=3200 E2E_URL_API=http://127.0.0.1:3210 node frontend/e2e/servidor.mjs`.
5. Chromium precisa de `libasound.so.2` (ver seção anterior, "Como rodar"): `LD_LIBRARY_PATH` aponta para a pasta extraída.
6. Testes, um worker, banco novo a cada rodada, pausa de 5 s entre rodadas:
   - `npx playwright test e2e/fluxo-candidato.e2e.ts --project=desktop --workers=1`
   - `npx playwright test e2e/fluxo-candidato.e2e.ts --project=celular --workers=1`
   - Analista (desktop, uma vez): `npx playwright test e2e/fluxo-analista.e2e.ts --project=desktop --workers=1`
7. Limite: a API aceita 20 falhas de token por IP em 15 min. O e2e gasta poucas falhas por rodada (token errado e ausente). Se bater no limite, espere 15 min. Não verifiquei se reiniciar o Nest zera o contador (NÃO verificado).
8. Derrubar: parar Nest e servidor, `docker stop` do Postgres. Confirmar com `ss -ltn` que 5437, 3200 e 3210 ficaram sem listener.

**Textos que são chamada do dono (escritos por nós, fora do design):** validar com o dono.
- "A data de nascimento não pode ser no futuro." (o design tem igual, marcado REVISAR).
- "Muitos envios. Tente mais tarde." (429 no envio).
- "Muitas tentativas. Tente de novo em N segundos." e "... em N minutos." (429 na abertura).
- "Arquivo vazio. Escolha outro.", "Arquivo maior que 5 MB. Envie um arquivo menor.", "Formato não aceito. Envie PDF, JPG ou PNG." (regras de arquivo).
- "Confira os dados e tente de novo." (400 no salvar ou no envio).
- "Use até 200 caracteres.", "Nenhum documento para enviar. Fale com o RH."

**Textos do design marcados REVISAR (validar):** "A data de nascimento não pode ser no futuro."; "Informe a data completa: dia, mês e ano." (o app não tem); "Preencha este campo."; "Envie foto ou PDF de cada documento. PDF, JPG ou PNG, até 5 MB."; "Recebemos seus dados."; "Não é mais preciso enviar nada por aqui. Fale com o RH se tiver dúvida."; "Se o RH pedir, você pode reenviar qualquer documento por este mesmo link."

**Decisão já listada:** reenvio na tela fechada e a frase de confirmação com reenvio seguem o design (REVISAR acima).

**Diferenças conhecidas do design** (detalhe em `docs/REVISAO-FRONTEND-CANDIDATO.md`, seção "Capturas e contraste"):
- Sem tela intermediária "Dados salvos." (o design mostra a etapa 1 como "Salvos.").
- Sem seletor Câmera/Galeria: o envio usa o seletor padrão do navegador.
- Link inválido e erro de abertura sem ícone; o design centraliza com ícone.
- Botão de erro de abertura preto no app; o design usa azul (decisão a validar).
- Confirmação sem lista de documentos enviados e sem "Ver meus documentos".
- Nome exibido como texto, não como campo bloqueado com cadeado.

**Risco aceito (fora do candidato):** modelo de documentos no celular (admin): o botão "Adicionar" foi interceptado por um item da lista. Suspeita, não provada. O e2e do candidato prepara o modelo pela API.

**Números verdes (2026-12-04; executado pelo subagente dev haiku; conferência do agente principal pendente):**
- E2E do candidato: desktop 19/19 e celular 19/19, em três rodadas com banco novo (`docs/REVISAO-FRONTEND-CANDIDATO.md`).
- E2E do analista: desktop 11/11, uma vez.
- Spec do adaptador HTTP do candidato: 7/7 (inclui o caso de tipo com barra e interrogação, `cc4bfe0`).
- Mutantes do candidato: 18 de 18 mortos (um sobrevivente, M09, morto depois do teste novo).
- Lint dos `.ts` do candidato: 0 erros. Prettier `--check` em candidato e compartilhado: ok. `ng build`: exit 0 (bundle inicial 427,65 kB; transferência 110,47 kB).
- Capturas: 16 do app (8 telas x 390x844 e 1440x900) e 11 frames do design em 390 px mais uma página inteira em 1440. Caminhos em `docs/REVISAO-FRONTEND-CANDIDATO.md`.

**NÃO verificado:**
- Suíte completa do front (roda o coordenador no fim).
- Fusos diferentes (TZ=UTC, America/Sao_Paulo, Asia/Tokyo) para a data de nascimento no futuro.
- Testes repetidos (15 ou 30 vezes): só uma rodada.
- Mutantes fora dos 18 da lista.
- Remoto (`git fetch`) não conferido nesta tarefa.
- Contraste medido no navegador (só cálculo pelos tokens).
- Navegação interna para `/admissao` sem recarregar; sessão expirada do candidato; CNPJ e validações de empresa no celular.
- Leitor de tela e foco em navegador real (só jsdom e e2e).
- Firefox e Safari (e2e só em Chromium).**2026-12-09 — ponto de retomada imediato:** `develop` local recebeu, com `--no-ff` e aprovação do dono ("sim para as duas"), `feat/indicadores-tempo` (merge `9fa3486`) e `feat/folha-deducoes` (merge `8370eb7`), sem push. Indicadores: `Admissao.completaEm` (gravada uma vez em `recalcularEstado`), `tempoMedianoDias` e `semAbrirLink` em `GET /admissoes/inicio` (`docs/CONTRATO-INDICADORES-TEMPO.md`, `docs/MUTANTES-INDICADORES-TEMPO.md`); o front do Início ainda não mostra os dois números. Folha task 7 (deduções: falta com DSR, VT com teto de 6%, benefício, pensão reduz a base do IRRF, adiantamento, líquido negativo vira aviso, falta limitada ao salário com aviso `falta excede salario`; `docs/REVISAO-FOLHA-TASK7.md`): a regra de pensão no IRRF precisa de validação de contador antes de folha real; a Task 10 deve impedir fechar competência com linha de líquido negativo. Conferido por mim na `develop` mergeada em banco novo (migrate deploy, build, `deducoes` 25, `tempo-admissao` 10, e2e `grants` 37, `folha-mestres` 17, `admissoes-tempo` 6, `painel-inicio` 23); suíte completa e repetições não rodadas. Aviso: o `prisma migrate diff` mostra o índice `Vinculo_escritorioId_gestorVinculoId_idx` na migration `20261209100000` e fora do `schema.prisma`; é anterior a estes merges. As migrations `20261211050000` (task 7) e `20261212000000` (mensageria) estão fora de ordem de data, mas `migrate deploy` num banco novo aplicou todas. Próximo: folha tasks 8 a 11, Início com os novos indicadores, push (decisão do dono). Branches `feat/indicadores-tempo` e `feat/folha-deducoes` continuam locais.


