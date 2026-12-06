# Front do analista (Angular 20): design

Data: 2026-12-03. Status: aguardando aprovação do dono.

## 1. Intenção

O dono quer o front do praxis.rh em Angular 20, em `frontend/` no mesmo repositório, fiel às telas "C · Editorial" entregues pelo Claude Design, falando com o backend NestJS que já existe. A primeira entrega serve só o **analista** (e o ADMIN, que é o analista com mais poderes). O candidato fica para depois. Motivo: o backend de admissão está completo e é o analista quem conduz o processo; sem tela, o produto não é utilizável.

## 2. Objetivos

Ponta a ponta, o analista consegue:

1. Entrar (login) e sair; a sessão renova sozinha.
2. Ver a lista de admissões, com filtro por estado e busca por nome do candidato ou da empresa.
3. Criar uma nova admissão e gerar o link do candidato, com botão para copiar a mensagem. O app só copia o texto; não envia.
4. Abrir o detalhe, ver dados e documentos, aprovar ou marcar ilegível, ver o arquivo, gerar novo link.
5. Exportar o CSV (com diálogo de aviso na primeira exportação, "Baixar de novo" depois) e cancelar a admissão.
6. ADMIN: cadastrar empresas e editar o modelo de documentos (máximo 20 itens, mensagem para item repetido). ANALISTA vê essas telas só em leitura.

O comportamento de cada tela segue `docs/TELAS-R1.md` e o delta `docs/TELAS-R2.md`; a API segue `docs/CONTRATO-R1.md` e `docs/CONTRATO-R2.md`. Este documento não repete esses dois pares.

## 3. Fora do escopo (não-objetivos)

- Tela do candidato (link público) e versão Mobile do candidato.
- Dashboard (depende dos indicadores, que o backend ainda não tem), Guia, Pessoas, Férias, Ausências, Ponto.
- Envio automático de mensagem ao candidato.
- Internacionalização: só pt-BR.

## 3.1 Parte de backend desta entrega: busca de admissões

Decisão do dono: criar a busca no backend (não tirar o campo, não filtrar só a página).

Minha proposta de desenho, no padrão que o projeto já usa para pessoas:

- Nova rota `POST /admissoes/buscar`, papel todos, módulo ADMISSAO. O termo vai no corpo, nunca na URL (regra do projeto). Corpo: `termo` (texto, até 120 caracteres, pode ser vazio), `status` (opcional), `limite` e `pagina` como em `GET /admissoes`.
- Resposta com o mesmo formato de `GET /admissoes` (`itens` de AdmissaoPainelDto e `total`), mais o campo `limitado` (verdadeiro quando a varredura bateu o teto).
- Motivo de não ser um parâmetro do GET: o nome da pessoa é cifrado no banco, então a comparação é feita em memória, sem acento e sem diferença de maiúscula, como em `POST /pessoas/buscar`. Por isso a varredura tem teto: as 500 admissões mais recentes do escritório. Se o teto for atingido, `limitado` avisa e a tela mostra "refine a busca".
- Compara com `pessoaNome` e `empresaNome`. Termo vazio equivale à lista normal.
- Mesmas regras de isolamento: escritório vem do token; RLS continua valendo; sem log do termo; auditoria não grava o termo.
- Entra como contrato próprio (`docs/CONTRATO-R3-BUSCA.md`), com teste de unidade, e2e (isolamento entre escritórios, acento, teto) e mutantes, pelo mesmo processo do R2. É a primeira tarefa do plano, antes das telas que dependem dela.

## 4. Anti-objetivos

- Tela que "funciona" mas foge do estilo C · Editorial ou usa cor só para indicar status (status sempre com bolinha e texto).
- Regra de negócio dentro de componente visual.
- Token ou dado sensível guardado no navegador fora dos cookies que o backend já define.

## 5. Restrições

- Angular 20, projeto em `frontend/`, sem RabbitMQ nem outro serviço novo. A única mudança de backend é a busca da seção 3.1.
- Clean Architecture, Clean Code e SOLID (regra do dono). Cada funcionalidade tem as pastas `dominio` (tipos e regras puras), `aplicacao` (casos de uso e portas), `infra` (HTTP) e `apresentacao` (telas). O visual só fala com a aplicação; a aplicação só conhece portas.
- Autenticação por cookies httpOnly (`praxis_rh_acesso`, `praxis_rh_refresh` com caminho `/auth`, `praxis_rh_csrf` legível). Toda escrita envia `x-csrf-token` com o valor do cookie CSRF e `Origin` permitida em `PRAXIS_RH_ORIGENS`. Renovação: `POST /auth/renovar` quando o acesso vence (15 min); se falhar, volta ao login. Detalhes em `docs/CONTRATO-R1.md` §1.2.
- Cookies são `SameSite=Strict`: o front e a API precisam ser da mesma origem.
- Módulo não contratado devolve 403 "Modulo nao contratado": o botão correspondente nem aparece.
- Identidade e escritório vêm sempre do cookie autenticado; o front nunca envia id de escritório.
- Máquina WSL leve: build, lint e testes um de cada vez, com `nice -n 19 ionice -c3 taskset -c 0,1` e `NODE_OPTIONS=--max-old-space-size=1024`.

## 6. Abordagens consideradas

1. **Componentes próprios com os tokens do design** (`tokens/*.css`: cores, tipografia, espaçamento) e Angular CDK só para foco e acessibilidade de diálogo. Escolhida pelo dono. Troca: mais trabalho em tabela, diálogo e formulário; em troca, fidelidade total ao estilo.
2. Angular Material tematizado. Mais rápido em formulários, mas o visual de biblioteca briga com o editorial.
3. Copiar o HTML do design quase literal. Rápido no início, mas mistura regra e visual e quebra a Clean Architecture.

## 7. Decisões tomadas

Do dono: escopo só do analista; Guia depois; abordagem 1.

Minhas (marcadas como chamadas minhas, o dono pode reverter):

- **Rotas do SPA sob `/app/*`** (por exemplo `/app/admissoes`, `/app/empresas`, `/app/login`). Motivo: a API usa caminhos na raiz (`/admissoes`, `/auth`), e o cookie de refresh tem caminho `/auth`; um prefixo `/api` quebraria esse cookie. Assim a API continua na raiz, sem mudança no backend.
- **Mesma origem em todos os ambientes:** no desenvolvimento, o proxy do Angular encaminha `/auth`, `/admissoes`, `/empresas`, `/pessoas`, `/saude` para o backend; em produção, um proxy reverso faz o mesmo. A origem do dev (`http://localhost:4200`) entra em `PRAXIS_RH_ORIGENS` só no ambiente de dev.
- Componentes standalone, estado com signals, roteamento com carregamento por funcionalidade (`loadComponent`), formulários reativos tipados.
- Teste: unitário nos casos de uso e no domínio (sem Angular); testes de componente nas telas críticas (login, detalhe, modelo, exportar); um e2e do fluxo completo contra o backend descartável. Mutantes nos casos de uso, como no backend.
- Datas exibidas no fuso America/Sao_Paulo (o backend devolve ISO em UTC).
- Fonte: Red Hat Display e Red Hat Text hospedadas localmente (sem CDN externa), conforme `docs/LICENCAS.md`.

## 7.1 Fatos do projeto que o plano deve usar (conferidos no código e nos contratos)

- Papel e módulos: `GET /auth/eu` devolve `id, nome, email, papel, escritorio{id,nome}` e `modulos` (só os ativos). O front monta guardas e esconde botões a partir disso; o 403 "Modulo nao contratado" é só a rede de segurança. Sem mudança de backend para isso.
- Lista: `GET /empresas` e `GET /admissoes` paginam no servidor (`limite` 1 a 50, `pagina` a partir de 1); `GET /admissoes` aceita `status`. A busca textual vem da nova rota da seção 3.1.
- Arquivo do documento: `GET /admissoes/:id/documentos/:docId/arquivo` devolve os bytes pela própria API, com `Content-Disposition: attachment`, `nosniff` e `no-store`. Mesma origem, sem URL assinada do MinIO. O front baixa por esse caminho.
- Exportar: o estado (`COMPLETA` ou `EXPORTADA`, `exportadoEm`, `linksGerados`) vem do backend no detalhe. O diálogo de aviso aparece quando o status é `COMPLETA`; nenhum dado novo fica no navegador.
- Design: o Painel cobre todas as telas do analista (login, lista, nova, detalhe, empresas, modelo, exportar). Os arquivos estão no pacote do Claude Design e devem ser copiados para `frontend/design/` (só referência, não é código do app). Textos marcados REVISAR entram provisórios e ficam listados no handoff para o dono decidir; não bloqueiam a entrega.
- Hospedagem: fora do escopo desta entrega. O build de produção é um diretório estático servido sob `/app/` (`base href` `/app/`) com fallback para `index.html`; quem serve é decisão posterior do dono.
- e2e: contêineres descartáveis como no backend (Postgres 5437), usuários criados pelo comando `escritorio:criar`; Nest e Angular em dev, um processo pesado por vez.

## 8. Deixado para quem constrói

Nomes de pastas e arquivos dentro de cada funcionalidade; escolha do executor de testes unitários (o padrão do Angular 20); estratégia de tratamento global de erro HTTP, desde que 401 leve ao login após falha de renovação, 429 mostre a espera de `Retry-After` e 5xx mostre mensagem genérica sem retry automático; ordem das telas dentro da entrega, respeitando a dependência login, lista, nova, detalhe, exportar, empresas, modelo.

## 9. Riscos

- O design vem em arquivos `.dc.html` do Claude Design: precisa reescrever, não copiar; risco de divergir do original (mitigação: conferir tela a tela contra o HTML).
- Dependência da mesma origem: sem proxy reverso em produção o login não funciona (decisão de hospedagem ainda em aberto com o dono).
- Textos marcados "REVISAR" no design ainda precisam de decisão do dono antes de irem à tela.
