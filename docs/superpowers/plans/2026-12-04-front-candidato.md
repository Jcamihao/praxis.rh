# Front do candidato: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a página pública do candidato em `/app/admissao/<token>`: abrir o link, preencher dados pessoais, enviar e reenviar documentos, ver admissão fechada e confirmação, sem mudar o backend.

**Architecture:** funcionalidade `candidato` no app Angular existente (`frontend/src/app/funcionalidades/candidato/{dominio,aplicacao,infra,apresentacao}`), carregada por rota (`loadComponent`), fora da moldura do painel. Token só em memória (`TokenDoLink`), enviado no cabeçalho `x-link-token`. Chamadas a `/publico/` não passam pelo CSRF nem pela renovação de sessão.

**Tech Stack:** Angular 20 standalone com signals, formulários reativos tipados, Vitest do `ng test`, Playwright (já instalado, versão pinada) para o e2e.

**Spec:** `docs/superpowers/specs/2026-12-04-front-candidato-design.md` (lê junto: `docs/TELAS-R1.md` §2, `docs/CONTRATO-R1.md` §3.5, §6 e §7, e a arquitetura em `docs/superpowers/specs/2026-12-03-frontend-analista-design.md`).

## Global Constraints

- Branch `feat/front-candidato` (já criada, base `develop`). Nada em `develop` ou `master`. Commits separados, caminhos explícitos, Conventional Commits em português, sem amend, reset, clean, force ou push, com `git -c user.name='João Marcos Cabral' -c user.email=johnmarcus3210@gmail.com`. Não commitar `CLAUDE.md`, `.claude/`, `graphify-out/`, `frontend/graphify-out/`, `docs/PROMPT-CLAUDE-DESIGN.md`.
- Clean Architecture, Clean Code e SOLID, sempre. `candidato` não importa de `admissoes` nem `auth`; o que for comum (rótulos de tipo de documento, máscaras) vai para `compartilhado/` e as duas funcionalidades importam de lá.
- Máquina leve: `nice -n 19 ionice -c3 taskset -c 0,1`, `NODE_OPTIONS=--max-old-space-size=1024`, um arquivo de teste por vez (`npx ng test --watch=false --include=<arquivo>`), sleep 3 entre arquivos, build, lint e teste nunca juntos, conferir `free -m` e `uptime` antes de cada lote (disponível abaixo de 2 GB ou load acima de 3: esperar 30 s). Contêiner descartável Postgres 127.0.0.1:5437 (`--memory 384m --cpus 0.5`), conferir `ss -ltn`, derrubar ao fim e confirmar sem listener; não tocar em outros contêineres (`agilis-*`, `rabbitmq-estudo`, `trash-detection-*`, `spiderfoot`). Segredos só em variáveis de ambiente geradas na hora. Se um comando docker for bloqueado, parar e relatar.
- Token: nunca em URL de API, log, título, `localStorage`, `sessionStorage` ou cookie; fora da barra de endereço logo após abrir; recarregar leva à tela de link inválido.
- O candidato nunca vê "aprovado", o token, nem o motivo de um link inválido.
- Sem mudança de backend. Se aparecer necessidade, parar e relatar.
- Estilo "C · Editorial" do design `Admissão · Candidato` (e Mobile) em `frontend/design/` (se o arquivo do Candidato não estiver lá, copiar de `/tmp/claude-1000/s/592239005753/scratchpad/telas-zip2/`, só como referência, e commitar em `frontend/design/`). Coluna única no celular, alvos de 44 px, contraste AA (foco preto sobre claro e branco sobre escuro, como no painel), status com texto e forma, não só cor. Só pt-BR.
- Depois de alterar código: `graphify update .` (nunca dois em paralelo). `docs/HANDOFF.md` atualizado ao fim.

## Review Focus

1. O token some da barra de endereço após abrir; nada do token em URL de API, título, storage ou log.
2. 404 em qualquer chamada (abrir, dados, documento) leva à mesma tela única de link inválido, sem motivo.
3. CPF inválido (422): mensagem sem repetir o valor; CPF com e sem máscara.
4. Arquivo vazio, 5.242.880 e 5.242.881 bytes, tipo não aceito, seleção cancelada: mensagem certa, sem chamar a API quando a ajuda de tela já barra.
5. Clique duplo em salvar ou enviar: uma só chamada; botão desativado enquanto espera.
6. Reenvio de documento ENVIADO; ILEGIVEL mostra o aviso de arquivo mais nítido.
7. 409 `admissao fechada` durante o envio leva à tela de fechada; `aberta` falso já abre a tela de fechada sem formulário.
8. 429 mostra a espera de `Retry-After`; 5xx e rede mostram o texto de tentar de novo.
9. Mesmo navegador do analista logado: chamada pública não envia cookie nem `x-csrf-token`; 404 público não leva ao login do analista nem tenta renovar sessão.
10. Celular 390x844: sem rolagem horizontal, botões com 44 px, formulário usável com teclado numérico em CPF e telefone.

---

### Task 1: Domínio, aplicação, infra e isolamento HTTP

**Files:**
- Create (em `frontend/src/app/funcionalidades/candidato/`): `dominio/{cpf.ts,regras-arquivo.ts,dias-ate-inicio.ts,situacao-final.ts,admissao-publica.ts}`, `aplicacao/{repositorio-candidato.ts,token-do-link.ts,abrir-admissao.use-case.ts,salvar-dados.use-case.ts,enviar-documento.use-case.ts}`, `infra/repositorio-candidato.http.ts`, e os specs ao lado de cada arquivo
- Create: `frontend/src/app/compartilhado/rotulos-documento.ts` (mover para cá a função de rótulos de tipo de documento hoje em `admissoes/dominio/documento.ts`, manter o import das duas funcionalidades, specs verdes)
- Modify: `frontend/src/app/nucleo/http/interceptor-csrf.ts`, `interceptor-sessao.ts` e seus specs; `frontend/src/app/app.config.ts`

**Interfaces:**
- Produces:
  - `AdmissaoPublica = { empresaNome: string; cargo: string; diasAteInicio: number; aberta: boolean; dados: { nome: string; cpf: string; rg: string; nascimento: string; endereco: string; telefone: string }; documentos: DocumentoPublico[] }`; `DocumentoPublico = { tipo: string; obrigatorio: boolean; situacao: 'FALTA' | 'ENVIADO' | 'ILEGIVEL' }`.
  - `mascararCpf(valor: string): string`, `somenteDigitos(valor: string): string`, `cpfValido(valor: string): boolean` (dígitos verificadores; rejeita 11 dígitos iguais).
  - `validarArquivo(arquivo: { type: string; size: number }): ErroArquivo | null` com `ErroArquivo = 'VAZIO' | 'GRANDE' | 'FORMATO'` (aceita application/pdf, image/jpeg, image/png; limite 5.242.880 bytes inclusive) e `mensagemErroArquivo(e: ErroArquivo): string` com os textos de TELAS-R1 §2.5.
  - `textoDiasAteInicio(dias: number): string`: 14 → "Início em 14 dias.", 1 → "Início amanhã.", 0 → "Início hoje.", -1 → "Início foi ontem.", -2 → "Início foi há 2 dias." (textos dos dias passados e de amanhã são chamada minha; listar no handoff).
  - `tudoCerto(adm: AdmissaoPublica): boolean`: verdadeiro quando os cinco campos de `dados` estão preenchidos e todo documento obrigatório está ENVIADO.
  - Porta `RepositorioCandidato` (classe abstrata): `abrir(): Promise<AdmissaoPublica>`; `salvarDados(dados: DadosPessoais): Promise<AdmissaoPublica>`; `enviarDocumento(tipo: string, arquivo: File): Promise<AdmissaoPublica>`. Erros chegam como `ErroApi` (já existe em `nucleo/http/erro-api.ts`).
  - `TokenDoLink` (serviço `providedIn: 'root'`): `definir(token: string): void`, `obter(): string | null`, `limpar(): void`; só memória.
  - Casos de uso `AbrirAdmissao`, `SalvarDados`, `EnviarDocumento` (`executar(...)`), cada um com guarda contra chamada simultânea quando fizer sentido na tela (a guarda de clique duplo fica no componente da Task 2, o caso de uso é puro).
  - Adaptador `RepositorioCandidatoHttp`: `GET /publico/admissao`, `PUT /publico/admissao/dados` (JSON), `PUT /publico/admissao/documentos/:tipo` (`FormData`, campo `arquivo`), sempre com o cabeçalho `x-link-token` vindo de `TokenDoLink`; sem token, falha com `ErroApi` 404 sem chamar a rede.
  - Interceptores: requisição cuja URL começa com `/publico/` não recebe `withCredentials` nem `x-csrf-token` (CSRF) e nunca dispara renovação nem redirecionamento ao login (sessão).

- [ ] **Step 1: Testes vermelhos.** Domínio: CPF `529.982.247-25` e `52998224725` válidos; `111.111.111-11` e dígito errado inválidos; máscara parcial ao digitar; `validarArquivo` com 0 byte, 5.242.880, 5.242.881, `application/x-msdownload`, `image/png`; `textoDiasAteInicio` para 14, 1, 0, -1, -2; `tudoCerto` com opcional faltando (verdadeiro) e obrigatório ILEGIVEL (falso). Adaptador (HttpTestingController): cabeçalho `x-link-token` presente, URL sem o token, `FormData` com o campo `arquivo`, sem token nenhuma requisição sai. Interceptores: GET e PUT em `/publico/...` sem `x-csrf-token` e sem `withCredentials`; 404 de `/publico/...` não chama renovação nem navega para o login; `/admissoes` continua como antes.
- [ ] **Step 2: Rode e confirme vermelho** (um arquivo por vez).
- [ ] **Step 3: Implemente** as assinaturas acima, nos arquivos acima. Mover `rotulos-documento` mantendo todos os specs do painel verdes. Registrar `RepositorioCandidato` → `RepositorioCandidatoHttp` em `app.config.ts`.
- [ ] **Step 4: Rode os specs** um por vez e a suíte completa uma vez; depois lint, prettier e `ng build` (um de cada vez). `graphify update .`.
- [ ] **Step 5: Commits** (`refactor(frontend): rótulos de documento no compartilhado`; `feat(frontend): domínio e aplicação do candidato`; `feat(frontend): adaptador HTTP do candidato e isolamento dos interceptores`).

### Task 2: Telas, rota e proteção do token

**Files:**
- Create (em `candidato/apresentacao/`): `tela-candidato` (página que lê o token, limpa a barra, carrega e escolhe o estado), `tela-link-invalido`, `tela-dados-pessoais`, `lista-documentos`, `tela-admissao-fechada`, `tela-confirmacao` (cada uma `.ts`, `.html`, `.scss`, `.spec.ts`)
- Modify: `frontend/src/app/app.routes.ts`, `frontend/src/index.html`, `frontend/e2e/servidor.mjs`, `frontend/README.md`

**Interfaces:**
- Consumes: Task 1 (casos de uso, `TokenDoLink`, domínio).
- Produces: rotas `admissao/:token` e `admissao` (sem token) com `loadComponent`, fora da `Moldura` e sem `exigeSessao`. `TelaCandidato`: ao iniciar com `:token`, chama `TokenDoLink.definir`, troca a URL para `/app/admissao` com `Location.replaceState` (sem recarregar) e abre a admissão; sem token em memória mostra `TelaLinkInvalido`. No `index.html`: `<meta name="referrer" content="no-referrer">` e `<meta name="robots" content="noindex">`. No `servidor.mjs`: cabeçalhos `Referrer-Policy: no-referrer` e `X-Robots-Tag: noindex` em todas as respostas.

- [ ] **Step 1: Testes de componente vermelhos:** (a) rota com token chama `definir`, troca a URL e a barra não contém o token; (b) 404 em abrir, em salvar dados e em enviar documento mostra a tela de link inválido e o texto "Este link não está mais disponível. Fale com o RH da empresa para receber um novo." sem o token no DOM nem no título; (c) `aberta` falso mostra "Recebemos seus dados. Não é mais preciso enviar nada por aqui. Fale com o RH se tiver dúvida." sem formulário; 409 em escrita leva à mesma tela; (d) formulário: nome só leitura, CPF com máscara ao digitar, CPF inválido mostra "CPF inválido. Confira os números." sem repetir o valor, data de nascimento no futuro mostra "A data de nascimento não pode ser no futuro." (chamada minha), todos obrigatórios; clique duplo em salvar faz uma chamada; (e) documentos: situação FALTA mostra "Falta" e botão Enviar, ENVIADO mostra "Enviado" e Reenviar, ILEGIVEL mostra "Ilegível", Reenviar e "Envie uma foto mais nítida ou um arquivo legível."; opcionais com "(opcional)"; arquivo inválido mostra a mensagem de `mensagemErroArquivo` e não chama a API; um envio por vez e botão desativado enquanto envia; 413 e 415 da API mostram os textos de TELAS-R1 §2.5; (f) confirmação: com `tudoCerto` mostra "Tudo certo. Seu RH vai conferir os documentos." e a palavra "aprovado" não aparece em nenhuma tela, mesmo com documento aprovado na API (a API já devolve ENVIADO); (g) 429 mostra a espera de `Retry-After`; 5xx e erro de rede mostram "Não foi possível abrir agora. Tente de novo." com botão que repete a abertura (o token continua em memória); (h) título da página fixo "praxis.rh".
- [ ] **Step 2: Rode e confirme vermelho** (um arquivo por vez).
- [ ] **Step 3: Implemente** as telas fiéis a `frontend/design/praxis.rh Admissão · Candidato.dc.html` (e Mobile), reaproveitando os estilos globais e as formas de status do painel; campo de arquivo com `accept="application/pdf,image/jpeg,image/png"`, e `capture` ausente por padrão (a galeria e a câmera aparecem no seletor nativo); CPF e telefone com `inputmode="numeric"` e `inputmode="tel"`. Registrar as rotas, as meta tags e os cabeçalhos do servidor.
- [ ] **Step 4: Rode os specs** um por vez e a suíte completa duas vezes; depois lint, prettier e `ng build` (um de cada vez). `graphify update .`.
- [ ] **Step 5: Commits** por tema (`feat(frontend): abertura do link e proteção do token`; `feat(frontend): dados pessoais e documentos do candidato`; `feat(frontend): admissão fechada, confirmação e cabeçalhos`).

### Task 3: e2e no navegador (celular e desktop)

**Files:**
- Create: `frontend/e2e/fluxo-candidato.e2e.ts`
- Modify: `frontend/playwright.config.ts` (projetos desktop 1440x900 e celular 390x844, Chromium, 1 worker), `frontend/README.md`, o e2e do analista se ele afirmar o formato do link

**Interfaces:**
- Consumes: Tasks 1 e 2; a pilha do e2e do analista (Postgres 5437, Nest de produção, `e2e/servidor.mjs` na mesma origem). O analista cria a admissão pela API para obter o token; o candidato é o navegador.

- [ ] **Step 1: Escreva o fluxo:** abrir `/app/admissao/<token>` (a barra vira `/app/admissao`); preencher dados (CPF com máscara); enviar os 7 documentos (PDF mínimo e PNG gerados no teste; um arquivo de 5.242.881 bytes e um `.exe` renomeado para `.png` barrados); reenviar um; ver confirmação; o analista (API) marca um documento ilegível e o candidato reabre o link e vê "Ilegível" com o aviso; cancelar a admissão pela API e abrir o link mostra link inválido; recarregar a página (token perdido) mostra link inválido; token errado e token ausente mostram a mesma tela; o DOM e o título nunca contêm o token; a palavra "aprovado" nunca aparece (aprovar um documento pela API antes de abrir); com o analista logado no mesmo contexto, o link público não derruba nem renova a sessão dele. Rode nos dois projetos (desktop e celular) e confira sem rolagem horizontal em 390 px.
- [ ] **Step 2: Suba a pilha** (um processo pesado por vez: Postgres, Nest, servidor estático, Playwright), rode 3 vezes em lote com pausa de 5 s, depois o e2e do analista uma vez para provar que nada quebrou. Derrube tudo e confirme portas livres. Se o Chromium ou a máquina não aguentar, parar e relatar.
- [ ] **Step 3: Commit** `test(frontend): e2e do fluxo do candidato`.

### Task 4: Fidelidade, mutantes e fechamento

**Files:**
- Create: `docs/REVISAO-FRONTEND-CANDIDATO.md`, `docs/MUTANTES-FRONTEND-CANDIDATO.md`
- Modify: `docs/HANDOFF.md`, `frontend/README.md`

- [ ] **Step 1: Capturas** das telas do candidato (abertura, dados, documentos com cada situação, fechada, confirmação, link inválido) em 390x844 e 1440x900, do app e do design, em `/tmp/claude-1000/s/592239005753/scratchpad/capturas-candidato/{app,design}/` com os mesmos nomes (fora do repositório). `docs/REVISAO-FRONTEND-CANDIDATO.md`: o que bate, o que difere e por quê, contrastes calculados.
- [ ] **Step 2: Mutantes** (um por vez, um spec por vez, `git checkout -- <arquivo>` para restaurar): token mantido na barra; `validarArquivo` com limite 5.242.881 ou vazio aceito; `cpfValido` sem dígito verificador; 404 não leva ao link inválido; 409 não leva à fechada; `withCredentials` ou CSRF enviado em `/publico/`; sessão renovada em 404 público; clique duplo sem guarda; `tudoCerto` ignorando obrigatório ILEGIVEL; texto "aprovado" exibido; reenvio ILEGIVEL sem aviso. Registrar mortos, sobreviventes e equivalentes, com "NÃO verificado". Sobrevivente: escrever o teste que o mata e commitar à parte.
- [ ] **Step 3: Revisão independente** (sonnet) das Tasks 1 a 3 com pelo menos 15 mutantes próprios; corrigir os achados.
- [ ] **Step 4: HANDOFF:** estado, bloco "Branch de trabalho", como rodar o e2e do candidato, textos "REVISAR" e as chamadas minhas de texto para o dono validar, riscos (token em memória, câmera real não testada, cabeçalhos no servidor de produção), números verdes com data e quem conferiu, "NÃO verificado". `graphify update .`.
- [ ] **Step 5: Commits separados.** O agente principal lê todos os diffs, roda suíte do front, lint, prettier, build e o e2e (candidato e analista) antes de pedir o merge ao dono.
