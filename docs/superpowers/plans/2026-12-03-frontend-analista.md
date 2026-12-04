# Front do analista e busca de admissões: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** entregar o front Angular 20 do analista em `frontend/` (login, lista com filtro e busca, nova admissão, detalhe com conferência, exportar, cancelar, empresas e modelo) e a rota de busca `POST /admissoes/buscar` no backend.

**Architecture:** o backend ganha uma rota de busca no padrão de `POST /pessoas/buscar` (varredura em memória com teto, porque o nome é cifrado). O front é um SPA standalone sob `/app/`, mesma origem da API (proxy no dev), com Clean Architecture por funcionalidade: `dominio`, `aplicacao`, `infra`, `apresentacao`. Visual com os tokens do Claude Design e Angular CDK só para foco e diálogo.

**Tech Stack:** Angular 20 (standalone, signals, formulários reativos tipados), Angular CDK, TypeScript estrito; backend NestJS 11, Prisma, Postgres 16; contêineres descartáveis para o e2e.

**Spec:** `docs/superpowers/specs/2026-12-03-frontend-analista-design.md` (lê junto: `docs/TELAS-R1.md`, `docs/TELAS-R2.md`, `docs/CONTRATO-R1.md`, `docs/CONTRATO-R2.md`).

## Global Constraints

- Branch de trabalho: `feat/frontend-analista`, base `develop`. Nada de commit em `develop` ou `master`. Commits separados, com caminhos explícitos, Conventional Commits em português, sem amend, reset, clean, force ou push.
- Clean Architecture, Clean Code e SOLID, sempre; o revisor reprova o que violar. Segue o padrão do projeto onde ele já existe.
- Máquina leve: `nice -n 19 ionice -c3 taskset -c 0,1` em todo comando pesado; `NODE_OPTIONS=--max-old-space-size=1024`; build, lint e teste nunca juntos; um arquivo de teste por vez, com `sleep 3`; `free -m` e `uptime` antes de cada lote (disponível abaixo de 2 GB ou load acima de 3: espere 30 s). Jest do backend sempre `--runInBand`.
- Contêineres descartáveis: Postgres 16 em 127.0.0.1:5437 (`--memory 384m --cpus 0.5`), conferir `ss -ltn` antes, derrubar ao fim e confirmar sem listener. Nunca tocar em `agilis-*`, `rabbitmq-estudo`, `trash-detection-*`. Segredos só em variáveis de ambiente geradas na hora (`openssl rand`), nunca em arquivo, chat ou commit.
- Sem RabbitMQ, sem novo serviço. Única mudança de backend: a busca (Tasks 1 e 2).
- Identidade e escritório vêm do cookie autenticado; o front nunca envia id de escritório. O termo de busca vai no corpo, nunca na URL, e não vai para log nem auditoria.
- Rotas do SPA sob `/app/*`, `base href` `/app/`; a API fica na raiz (`/auth`, `/admissoes`, `/empresas`, `/pessoas`, `/saude`). Cookies `SameSite=Strict`: mesma origem sempre.
- Escrita (POST, PUT, DELETE) envia `x-csrf-token` com o valor do cookie `praxis_rh_csrf`. Renovação: `POST /auth/renovar`; se falhar, volta ao login.
- Estilo "C · Editorial": preto #0B0B0C, fundo #F4F4F2, azul #38B6FF só em gráficos, botões, pontos e títulos grandes; Red Hat Display 900 e 700 e Red Hat Text 400, 500 e 700, hospedadas localmente; cartões brancos com raio 20 px; status sempre com bolinha e texto; contraste AA, foco visível, alvos de 44 px no toque. Tom: "você", frases curtas terminadas em ponto.
- Datas exibidas em America/Sao_Paulo. Só pt-BR.
- Depois de alterar código, `graphify update .` (nunca dois em paralelo).
- Logs de teste e build ficam fora dos commits. Não commitar `CLAUDE.md`, `.claude/`, `graphify-out/`, `docs/PROMPT-CLAUDE-DESIGN.md`.

## Review Focus

1. Busca com termo vazio, só espaços, 120 e 121 caracteres, acento ("jose" acha "José") e caixa. Esperado: 200 nos três primeiros, 400 no 121.
2. Busca que bate o teto de 500: resposta traz `limitado: true`; abaixo do teto, `false`. A tela mostra "refine a busca" só quando verdadeiro.
3. Isolamento: busca do escritório A nunca devolve admissão do B (RLS e filtro explícito).
4. Sessão que vence no meio de uma ação: uma renovação só, a requisição repete uma vez, e se falhar vai ao login sem laço.
5. Duas respostas 401 ao mesmo tempo: uma única chamada a `/auth/renovar`.
6. Clique duplo em Exportar, Cancelar, Aprovar: uma só requisição; botão desativado enquanto espera.
7. 429 de exportar: mostra a espera de `Retry-After` e desativa o botão até lá.
8. Papel ANALISTA em Empresas e Modelo: só leitura, sem botão de salvar; módulo não contratado: item de navegação e botão ausentes.
9. Modelo com 21 itens ou item repetido: a tela impede e mostra a mensagem; o servidor responde 422 e a tela mostra a mensagem do servidor.
10. Reabrir o painel com status `EXPORTADA`: controles de conferência e de novo link desativados, com "Admissão fechada".

---

## Parte A: busca no backend

### Task 1: Rota `POST /admissoes/buscar` (unidade)

**Files:**
- Create: `docs/CONTRATO-R3-BUSCA.md`, `backend/src/admissoes/busca.ts`, `backend/src/admissoes/busca.spec.ts`
- Modify: `backend/src/admissoes/dto.ts`, `backend/src/admissoes/admissoes.service.ts`, `backend/src/admissoes/admissoes.controller.ts`, specs do service e do controller
- Baseline: o `listar` atual está em `admissoes.service.ts` (usa `SELECAO_PAINEL`, `montarItemPainel`, `this.pessoas.ler`).

**Interfaces:**
- Produces:
  - `BuscarAdmissoesDto extends PaginacaoDto` com `termo: string` (obrigatório, pode ser vazio, 0 a 120 caracteres, aparado antes de validar o limite) e `status?: StatusAdmissao`.
  - `export const TETO_BUSCA = 500` e `export function normalizarParaBusca(texto: string): string` em `busca.ts` (sem acento, minúsculas, aparado; reaproveite a de `pessoas.service.ts` movendo-a para `comum/` e importando nos dois lugares, sem duplicar).
  - `export function combinaTermo(alvo: string, pessoaNome: string, empresaNome: string): boolean` em `busca.ts`.
  - `AdmissoesService.buscar(escritorioId: string, consulta: BuscarAdmissoesDto): Promise<{ itens: AdmissaoPainelDto[]; total: number; limitado: boolean }>`.
  - Rota `@Post('buscar')` no controller (declarada antes de qualquer rota com `:id`).

- [ ] **Step 1: Contrato.** Escreva `docs/CONTRATO-R3-BUSCA.md` (papel todos, módulo ADMISSAO, corpo, resposta, erros 400/401/403, teto, `limitado`, regra de não logar o termo), no formato de `CONTRATO-R2.md`.
- [ ] **Step 2: Testes de unidade vermelhos** em `busca.spec.ts`: `normalizarParaBusca('  JOSÉ ')` igual a `'jose'`; `combinaTermo('jose', 'José Silva', 'Acme')` verdadeiro; `combinaTermo('acme', 'José', 'ACME Ltda')` verdadeiro; `combinaTermo('', 'x', 'y')` verdadeiro; `combinaTermo('zzz', 'José', 'Acme')` falso. No spec do service: com fixture de 3 admissões, a busca filtra, pagina o resultado filtrado (`total` é o total filtrado, não o da varredura), respeita `status`, `limitado` é verdadeiro só quando a varredura leu `TETO_BUSCA` linhas, e o `where` sempre carrega `escritorioId`. No spec do controller: a rota chama o service com `usuario.escritorioId` e nunca com id vindo do corpo.
- [ ] **Step 3: Rode e confirme vermelho** (um arquivo por vez, jest `--runInBand`).
- [ ] **Step 4: Implemente.** `buscar`: dentro de um `tenant.run`, leia as `TETO_BUSCA` admissões mais recentes (`criadoEm desc, id desc`, filtro por `status` se vier), decifre o nome da pessoa como o `listar` faz, filtre com `combinaTermo`, pagine o filtrado com `skip`/`take` em memória, monte os itens com `montarItemPainel`. `limitado` = linhas lidas igual a `TETO_BUSCA`. Termo vazio: mesmo resultado do `listar`, ainda sujeito ao teto. Para não decifrar linhas fora da página, decifre para filtrar, mas só monte o DTO completo da página pedida.
- [ ] **Step 5: Rode os specs e confirme verde.** Depois `npm run build`, `npm run lint`, `npm run format:check`, um de cada vez.
- [ ] **Step 6: Commit** `feat(admissoes): busca por nome do candidato e da empresa` com os caminhos explícitos.

### Task 2: e2e, mutantes e documentos da busca

**Files:**
- Create: `backend/test/admissoes-busca.e2e-spec.ts`, `docs/MUTANTES-BUSCA.md`
- Modify: `docs/HANDOFF.md`, `backend/README.md` (rota nova)

**Interfaces:**
- Consumes: `POST /admissoes/buscar` da Task 1; fixtures e helpers dos e2e existentes (`backend/test/`), config `jest-e2e.json`.

- [ ] **Step 1: e2e vermelho** com Postgres descartável 5437 (migrations aplicadas): 200 com acento e caixa; `termo` de 121 caracteres dá 400; `termo` ausente dá 400; sem cookie dá 401; sem CSRF dá 403; escritório B busca o nome de uma pessoa do A e recebe lista vazia e `total` 0; `limitado` falso com poucas linhas; com o teto reduzido por injeção (constante exportada, sobrescrita no teste via parâmetro do service) `limitado` verdadeiro; o termo buscado não aparece na tabela de auditoria nem nos logs capturados.
- [ ] **Step 2: Rode, corrija até verde**; repita o arquivo 5 vezes em lote com pausa de 5 s e nos fusos UTC, America/Sao_Paulo e Asia/Tokyo.
- [ ] **Step 3: Mutantes**, um por vez, restaurando com `git checkout -- <arquivo>`: tirar `escritorioId` do `where`; paginar antes de filtrar; `total` da varredura em vez do filtrado; `limitado` sempre falso; normalização sem acento removida; comparar só pessoa e não empresa; ignorar `status`; logar o termo. Registre mortos, sobreviventes e equivalentes em `docs/MUTANTES-BUSCA.md`, com seção "NÃO verificado".
- [ ] **Step 4: Documentos.** README e HANDOFF (estado, números verdes com data e quem conferiu, bloco "Branch de trabalho").
- [ ] **Step 5: Commits separados** (`test(admissoes): e2e da busca`, `docs(admissoes): mutantes e handoff da busca`). Confirme contêiner derrubado e 5437 sem listener.

---

## Parte B: front Angular 20

### Task 3: Esqueleto do projeto e tokens

**Files:**
- Create: `frontend/` (projeto Angular 20), `frontend/proxy.conf.json`, `frontend/src/styles/tokens/` (cópia dos `tokens/*.css` do design), `frontend/design/` (cópia só de referência dos `.dc.html` do Painel, de `styles.css` e `tokens/`), fontes locais em `frontend/src/assets/fonts/`, `frontend/README.md`
- Modify: `.gitignore` raiz (se faltar `frontend/node_modules`, `frontend/dist`, `frontend/.angular`)

**Interfaces:**
- Produces: estrutura `frontend/src/app/{nucleo,compartilhado,funcionalidades/{auth,admissoes,empresas}}`, cada funcionalidade com `dominio`, `aplicacao`, `infra`, `apresentacao`; `nucleo` guarda interceptores e configuração; `compartilhado` guarda componentes visuais sem regra (botão, pílula de status, cartão, diálogo, campo). Scripts npm: `start`, `build`, `test`, `lint`, `format:check`.

- [ ] **Step 1: Crie o projeto** com `npx @angular/cli@20 new` (standalone, SCSS, roteamento, sem SSR), dentro de `frontend/`, sem iniciar git próprio. Fixe as versões no `package.json` (sem `^`).
- [ ] **Step 2: Configure** `base href` `/app/`, TypeScript estrito, ESLint e Prettier no padrão do backend, proxy do dev encaminhando `/auth`, `/admissoes`, `/empresas`, `/pessoas`, `/saude` para `http://127.0.0.1:3000` (confirme a porta no `backend/README.md`), `changeOrigin` falso (a `Origin` do navegador precisa passar intacta).
- [ ] **Step 3: Teste unitário** — escolha o executor: use o runner Vitest do Angular 20 (`ng test`) com jsdom se estiver disponível e estável; senão Jest. Registre a escolha no `frontend/README.md`. O executor não pode abrir navegador para testes de unidade. Um teste de fumaça do `AppComponent` fica verde.
- [ ] **Step 4: Tokens e fontes.** Copie os tokens do design; baixe/hospede Red Hat Display e Red Hat Text localmente (licença OFL; confirme em `docs/LICENCAS.md` e acrescente se faltar). Sem CDN externa.
- [ ] **Step 5: Verifique** `npm run build`, `npm run lint`, `npm run format:check` e o teste de fumaça, um de cada vez. `graphify update .`.
- [ ] **Step 6: Commit** `feat(frontend): esqueleto Angular 20 com tokens do design`. Não commite `node_modules`, `dist` nem `.angular`.

### Task 4: Núcleo HTTP, sessão, login e moldura

**Files:**
- Create (em `frontend/src/app/`): `nucleo/http/` (interceptor de CSRF, de sessão e de erro), `funcionalidades/auth/{dominio,aplicacao,infra,apresentacao}/`, `compartilhado/` (moldura com topo preto e navegação em pílula), rotas
- Test: specs ao lado de cada arquivo

**Interfaces:**
- Produces:
  - `Perfil = { id: string; nome: string; email: string; papel: 'ADMIN' | 'ANALISTA'; escritorio: { id: string; nome: string }; modulos: string[] }` (domínio de auth).
  - Porta `RepositorioSessao` (aplicacao): `entrar(email: string, senha: string): Promise<Perfil>`, `perfil(): Promise<Perfil>`, `sair(): Promise<void>`, `renovar(): Promise<boolean>`. Adaptador HTTP em `infra`.
  - Casos de uso `EntrarUseCase`, `SairUseCase`, `ObterPerfilUseCase`; serviço `SessaoStore` (signals: `perfil`, `autenticado`, `temModulo(nome)`, `ehAdmin`).
  - Guardas `exigeSessao`, `exigeAdmin`, `exigeModulo(nome)`.
  - Interceptor de CSRF: lê `praxis_rh_csrf` do `document.cookie` e põe `x-csrf-token` em POST, PUT, DELETE e PATCH; `withCredentials` em tudo.
  - Interceptor de sessão: em 401 (exceto `/auth/login` e `/auth/renovar`), uma única renovação compartilhada entre requisições simultâneas, repete a requisição uma vez; se a renovação falhar, limpa a sessão e navega para `/app/login`.
  - Erros de API normalizados para `ErroApi = { status: number; mensagem: string; retryAfterSegundos?: number }`.

- [ ] **Step 1: Testes vermelhos** (casos de uso e interceptores): `EntrarUseCase` devolve o perfil e preenche o store; 401 no login mostra "Credenciais inválidas" sem renovar; duas requisições com 401 ao mesmo tempo causam uma só chamada a `/auth/renovar`; renovação falha leva ao login e não repete; interceptor de CSRF põe o cabeçalho só em escrita e nunca em GET; 429 vira `ErroApi` com `retryAfterSegundos`; `temModulo` falso esconde a rota na guarda.
- [ ] **Step 2: Implemente** as portas, casos de uso, adaptador e interceptores. Tela de login (e-mail, senha, entrar, mensagem de erro, 429 com espera) fiel ao Painel do design, texto de `docs/TELAS-R1.md` §1.1. Moldura: topo preto, logo `praxis.rh`, navegação em pílula com **Admissões** e **Empresas** (cada uma só se o módulo estiver ativo), nome e papel, botão sair.
- [ ] **Step 3: Rode os testes** um arquivo por vez; depois build, lint e format.
- [ ] **Step 4: Verifique contra o backend real** (Postgres 5437 e Nest em dev, um de cada vez no teste manual): crie escritório e usuários pelo comando `escritorio:criar` (veja o README do backend), faça login pelo front em dev e confira `/auth/eu`, renovação e saída. Registre o que viu em "verifiquei" e o resto em "NÃO verificado".
- [ ] **Step 5: Commit** `feat(frontend): sessão, login e moldura do painel`.

### Task 5: Lista de admissões, busca e nova admissão

**Files:**
- Create (em `funcionalidades/admissoes/`): `dominio/` (tipos `AdmissaoPainel`, `StatusAdmissao`, rótulos e cores de status), `aplicacao/` (casos de uso), `infra/` (adaptador HTTP), `apresentacao/` (lista, nova admissão)
- Test: specs ao lado

**Interfaces:**
- Consumes: Task 1 (`POST /admissoes/buscar`), Task 4 (store, interceptores).
- Produces:
  - `AdmissaoPainel = { id; empresaNome; pessoaNome; cargo; dataInicio; status; diasAteInicio; pendentes; paraConferir }`.
  - Porta `RepositorioAdmissoes`: `listar({ status?, pagina, limite }): Promise<Pagina<AdmissaoPainel>>`; `buscar({ termo, status?, pagina, limite }): Promise<Pagina<AdmissaoPainel> & { limitado: boolean }>`; `criar(dados): Promise<{ id: string; token: string; linkExpiraEm: string }>`; `novoLink(id): Promise<{ token; linkExpiraEm }>`; `detalhe(id)`; `aprovar(id, docId)`; `marcarIlegivel(id, docId)`; `cancelar(id)`; `exportar(id): Promise<{ csv: Blob; nomeArquivo: string }>`; `baixarArquivo(id, docId): Promise<Blob>`.
  - Caso de uso `MontarMensagemLink`: texto copiável com o link do candidato (`<origem>/candidato/<token>` — confirme o caminho no contrato e em `docs/TELAS-R1.md` §1.3), validade de 7 dias, em português de frases curtas. O app só copia; nunca envia.

- [ ] **Step 1: Testes vermelhos:** lista chama `listar` sem termo e `buscar` com termo (digitação com atraso de 300 ms, uma chamada por pausa); trocar o filtro volta para a página 1; `limitado` mostra "refine a busca"; lista vazia mostra estado vazio; erro 5xx mostra mensagem genérica com botão de tentar de novo; criar admissão valida campos obrigatórios e data (AAAA-MM-DD) antes de chamar; após criar, mostra o link e o botão copiar (e a mensagem copiada não contém dado do candidato além do link e da validade).
- [ ] **Step 2: Implemente** domínio, aplicação, adaptador e telas, fiéis ao Painel do design (hero preto com filtros por estado, linhas, paginação). Estados com bolinha e texto.
- [ ] **Step 3: Testes verdes, build, lint, format** (um de cada vez).
- [ ] **Step 4: Verifique contra o backend real** (login, listar, buscar com acento, criar, copiar o link). Registre.
- [ ] **Step 5: Commit** `feat(frontend): lista de admissões, busca e nova admissão`.

### Task 6: Detalhe, conferência, exportar e cancelar

**Files:**
- Create (em `funcionalidades/admissoes/`): casos de uso `AprovarDocumento`, `MarcarIlegivel`, `BaixarDocumento`, `GerarNovoLink`, `CancelarAdmissao`, `ExportarAdmissao`; telas `detalhe`, diálogos de confirmação e de aviso de exportação
- Test: specs ao lado

**Interfaces:**
- Consumes: `RepositorioAdmissoes` da Task 5; `ErroApi` da Task 4.
- Produces: `AdmissaoDetalhe` conforme `AdmissaoDetalheDto` do contrato (inclui `linksGerados`, `exportadoEm`); regra de domínio pura `acoesPermitidas(status): { conferir: boolean; novoLink: boolean; cancelar: boolean; exportar: 'nao' | 'primeira' | 'novamente' }` (espelha `docs/TELAS-R2.md` §1 e §7).

- [ ] **Step 1: Testes vermelhos:** `acoesPermitidas` para cada status (COMPLETA dá `primeira`, EXPORTADA dá `novamente` e fecha conferência e novo link, estados finais fecham tudo, outros escondem exportar); clique duplo em aprovar faz uma só chamada; exportar mostra o diálogo de aviso só na primeira vez (status COMPLETA) e só chama a rota depois de confirmar; 409 recarrega o detalhe e mostra a mensagem; 429 desativa o botão pela duração de `retryAfterSegundos`; 403 de módulo não contratado esconde o botão; download entrega o arquivo com o nome devolvido pelo servidor; data de `exportadoEm` formatada em America/Sao_Paulo; cancelar pede confirmação.
- [ ] **Step 2: Implemente** as telas fiéis ao design (documentos com estado, ações por documento, "N links gerados", etiqueta "Exportada" com data, nota "Admissão fechada"). Visualizar o documento usa download autenticado pela API (`Content-Disposition: attachment`), nunca iframe nem URL externa.
- [ ] **Step 3: Testes verdes, build, lint, format.**
- [ ] **Step 4: Verifique contra o backend real** o ciclo conferir, completar, exportar e baixar de novo (com a admissão do e2e do backend ou criada pelo front; o candidato é simulado por chamada direta à rota pública do backend com o token do link, só como apoio de teste). Registre.
- [ ] **Step 5: Commit** `feat(frontend): detalhe, conferência, exportação e cancelamento`.

### Task 7: Empresas e modelo de documentos

**Files:**
- Create (em `funcionalidades/empresas/`): domínio, aplicação, infra e telas de lista, cadastro e modelo
- Test: specs ao lado

**Interfaces:**
- Consumes: `Perfil` e guardas da Task 4.
- Produces: porta `RepositorioEmpresas`: `listar(pagina, limite)`, `obter(id)`, `criar(dados)`, `modelo(id): Promise<ItemModelo[]>`, `salvarModelo(id, itens): Promise<ItemModelo[]>`; regra de domínio pura `validarModelo(itens): ErroModelo | null` (máximo 20 itens, sem item repetido, nomes conforme `docs/CONTRATO-R1.md` §3.2 e §5.5).

- [ ] **Step 1: Testes vermelhos:** `validarModelo` com 20 itens passa, 21 falha com mensagem "O modelo aceita no máximo 20 itens.", item repetido falha com mensagem que nomeia o item; ANALISTA vê lista e modelo sem botão de salvar nem de cadastrar; 422 do servidor aparece como mensagem do servidor, sem perder o que foi digitado; salvar duas vezes seguidas faz uma chamada.
- [ ] **Step 2: Implemente** telas fiéis ao design (Empresas e Modelo). Textos de `docs/TELAS-R1.md` §1.5 e §1.6; os marcados REVISAR entram provisórios e vão para a lista do handoff.
- [ ] **Step 3: Testes verdes, build, lint, format.**
- [ ] **Step 4: Verifique contra o backend real** com ADMIN e ANALISTA. Registre.
- [ ] **Step 5: Commit** `feat(frontend): empresas e modelo de documentos`.

### Task 8: e2e do fluxo completo no navegador

**Files:**
- Create: `frontend/e2e/fluxo-analista.e2e.ts`, config do executor, script npm `e2e`

**Interfaces:**
- Consumes: tudo acima; backend e Postgres descartáveis.

- [ ] **Step 1: Escolha e registre o executor** de e2e (Playwright com Chromium, um worker, é o padrão proposto); se o navegador não instalar ou a máquina não aguentar, pare e relate em vez de trocar para algo pesado.
- [ ] **Step 2: Escreva o fluxo:** login, criar empresa (ADMIN), editar modelo, nova admissão, copiar link, simular o candidato por chamadas diretas à rota pública, conferir e aprovar todos os documentos, exportar com diálogo, baixar de novo, cancelar outra admissão, buscar com acento, sair. Mais: sessão vencida renova sozinha; ANALISTA não vê botão de salvar modelo.
- [ ] **Step 3: Suba** Postgres 5437 e o Nest (build de produção do backend) um de cada vez conforme a regra de máquina leve; rode o e2e com um worker; repita 5 vezes em lote com pausa de 5 s. Derrube tudo e confirme portas sem listener.
- [ ] **Step 4: Commit** `test(frontend): e2e do fluxo do analista`.

### Task 9: Fidelidade, mutantes e fechamento

**Files:**
- Create: `docs/MUTANTES-FRONTEND.md`, `docs/REVISAO-FRONTEND.md`
- Modify: `docs/HANDOFF.md`, `frontend/README.md`, `docs/TELAS-R1.md` e `docs/TELAS-R2.md` só para registrar mudança de comportamento aceita (se houver)

- [ ] **Step 1: Fidelidade tela a tela:** compare cada tela com o HTML do design em `frontend/design/` (login, lista, nova, detalhe, exportar, empresas, modelo) e registre em `docs/REVISAO-FRONTEND.md` o que difere e por quê. Acessibilidade: navegação por teclado, foco visível, rótulos, contraste AA; registre o que foi conferido.
- [ ] **Step 2: Mutantes** nos casos de uso e no domínio (um por vez, um spec por vez): `acoesPermitidas` com EXPORTADA aberta a conferir; `validarModelo` com limite 21; interceptor sem CSRF; renovação sem compartilhar a promessa; busca sem atraso; cancelar sem confirmação; exportar sem diálogo na primeira vez; 429 sem desativar. Registre mortos, sobreviventes e equivalentes em `docs/MUTANTES-FRONTEND.md`, com "NÃO verificado".
- [ ] **Step 3: Suíte completa do front** em lotes (um arquivo por vez), build de produção, lint, format. Verifique o fallback de rota profunda `/app/admissoes/<id>` servindo `index.html` (por `ng serve` e por um servidor estático simples); registre.
- [ ] **Step 4: Handoff:** estado, bloco "Branch de trabalho", como rodar o front (armadilhas: proxy, `PRAXIS_RH_ORIGENS` com a origem do dev, mesma origem), lista dos textos REVISAR para o dono, números verdes com data e quem conferiu, riscos (hospedagem em aberto, mesma origem em produção) e "NÃO verificado". `graphify update .`.
- [ ] **Step 5: Commits separados** e relatório final. O agente principal lê todos os diffs e roda tudo de novo antes de pedir o merge ao dono.
