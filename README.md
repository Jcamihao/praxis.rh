# praxis.rh

RH digital para empresas, da Praxis. A equipe de RH da conta conduz admissões, pessoas, ponto, ausências, folha de pagamento e rotinas de DP (saúde ocupacional, afastamentos) das empresas da conta, e o candidato envia dados e documentos por um link no celular. Cada módulo liga e desliga conforme o que o cliente contrata.

O projeto tem quatro partes, todas ligadas a partir desta pasta:

- **backend/**: API em NestJS 11 com Prisma 6, em cima de Postgres 16.
- **frontend/**: painel e portal do candidato em Angular 20 (app na raiz do domínio; a API fica em `/api` na mesma origem).
- **landing/**: página pública do produto em Angular, servida em `/` pela mesma imagem do front. O build de produção exige os dois links do Google Forms em `landing/src/environments/environment.ts` (ver `landing/README.md`).
- **docker/** e **docker-compose.yml**: o banco local e, se você quiser, o app inteiro em containers.

## O que você precisa

- Node 20.19 ou mais novo (o backend roda em 20; para os testes do front use Node 22).
- Docker com o plugin `compose`.

## Primeira vez, em três comandos

```
npm run setup
npm run dev
npm run escritorio:criar -- --nome "Minha empresa" --email "admin@exemplo.com" --nome-admin "Seu nome"
```

1. `npm run setup` cria o `.env` (com chave mestra e segredo de sessão gerados na hora), instala as dependências do backend e do front, sobe o Postgres e aplica as migrations.
2. `npm run dev` sobe o banco, aplica migrations pendentes e liga backend e front lado a lado. O app abre em **http://localhost:4200/** (a API fica em http://localhost:3000). Ctrl+C derruba os dois.
3. `npm run escritorio:criar` cria o escritório e o primeiro administrador (liga o Starter Pack: PESSOAS, ADMISSAO, FERIAS e PONTO; `--extras "FOLHA,DP"` liga os extras). Não existe cadastro público de conta. O comando mostra no terminal um link de convite de uso único (válido por 72 horas). A página de aceite ainda não existe no front (fatia 4): até lá o aceite é por `POST /publico/convite/aceitar` com o corpo `{token, senha}`.

Depois do aceite, entre em http://localhost:4200/ com o e-mail e a senha do administrador.

## Tudo em containers

Esta configuração é exclusiva para desenvolvimento local. A implantação na VPS,
as imagens versionadas e o túnel de teste são geridos no repositório de infraestrutura. A instalação de teste utiliza endereço temporário e ainda precisa de autenticação no registro de imagens, backups e validação para dados reais; não utilize as credenciais do ambiente local em produção. Consulte `apps/praxis-rh/README.md` no repositório `infra-vps`.

Para subir banco, migrations, backend e front sem instalar nada além do Docker:

```
npm run docker:up
```

O app abre em **http://localhost:8080/** (troque a porta com `PRAXIS_RH_PORTA_APP` no `.env`). O front e a API ficam na mesma origem, porque os cookies de sessão são `SameSite=Strict`. Para criar a primeira conta use o mesmo `npm run escritorio:criar`, que fala com o banco pela porta 5437. Para derrubar: `npm run docker:down`. Para ver os logs: `npm run docker:logs`.

## Início e configurações de admissões

O painel de admissões inclui uma página de início com indicadores, filtros, fila, andamento mensal, exportações da semana e resumo por empresa. O menu da conta dá acesso às configurações de lembretes e ao histórico, exclusivos para administradores da conta com o módulo de Admissão ativo. O histórico mostra os últimos 30 dias.

As regras de lembretes são armazenadas, mas **o envio automático e o envio de teste ainda não foram implementados**. A tela informa essa limitação; ativar uma regra não envia mensagens. As imagens em `infra-vps` são identificadas por tags; a VPS de teste ainda precisa de acesso ao registro privado antes de poder atualizar dessa forma.

## Versões

A versão do produto é a **tag Git** (`vX.Y.Z`) criada na `master` a cada release, com pedido explícito do dono (ver `docs/RELEASE.md`). Os `package.json` ficam em `0.0.x` e não indicam a versão em produção. Versão em produção, hoje: `v0.6.3`.

## Comandos da raiz

| Comando | O que faz |
|---|---|
| `npm run setup` | Cria o `.env`, instala dependências, sobe o banco e migra. |
| `npm run dev` | Banco no Docker, backend e front na sua máquina, com recarga ao salvar. |
| `npm run docker:up` / `docker:down` / `docker:logs` | App inteiro em containers. |
| `npm run db:up` / `db:down` | Liga e desliga só o Postgres (porta 5437, só local). |
| `npm run db:migrate` | Aplica as migrations pendentes. |
| `npm run db:reset` | **Apaga o banco local** (volume `praxis_rh_pgdata`) e recria. |
| `npm run escritorio:criar -- --nome ... --email ... --nome-admin ... [--extras "FOLHA,DP"]` | Cria escritório e primeiro administrador. |
| `npm run escritorio:assinatura -- <criar\|fatura\|paga\|cancelar-fatura\|cancelar-assinatura\|cortesia> --escritorio <uuid> ...` | Cobrança manual do piloto (aciona a régua de atraso). Ver `docs/OPERACAO.md`, seção 13. |
| `npm run tabelas:carregar -- --arquivo <json> [--dry-run]` / `npm run tabelas:conferir` | Carrega e confere as tabelas legais da folha por ano. |
| `npm run pessoas:cifrar-email -- --escritorio <uuid> [--dry-run]` | Cifra os e-mails antigos de candidatos (job de uma vez). |
| `npm run escritorio:modulo -- --escritorio <uuid> --ligar FOLHA` (ou `--desligar`) | Liga ou desliga um módulo de escritório existente. |
| `npm run semear -- --email admin@exemplo.com` | Enche o escritório com dados fictícios (12 pessoas, ponto de 30 dias, férias e pedidos). Pede a senha; precisa do `npm run dev` rodando e dos módulos Pessoas, Ponto e Férias ligados. Não repete se já houver pessoas. |
| `npm run build` / `lint` / `format:check` | Gates do backend e do front. |
| `npm test` | Testes unitários do backend e do front. |
| `npm run test:e2e` | E2E do backend (precisa do banco no ar). |
| `npm run e2e:front` | E2E do front no Chromium (precisa da pilha no ar; veja `docs/HANDOFF.md`). |
| `npm run scan:segredos` | Procura segredo nos arquivos versionados. |

## Segredos e dados

- O `.env` fica só na sua máquina e está no `.gitignore`. O modelo é o `.env.example`, que só tem nomes e valores de desenvolvimento.
- As senhas do banco (`praxis_rh_owner`, `praxis_rh_app`) estão em `docker/initdb/01-roles.sql` e são **públicas**: valem só para desenvolvimento. Em produção use outras credenciais e um cofre de segredos.
- O Postgres só publica em `127.0.0.1:5437`. A porta 5432 não é usada.
- Dado pessoal e de saúde é cifrado por coluna e isolado por escritório (RLS no banco). Nunca vai para log, erro ou auditoria.

## Se algo der errado

- **`docker compose` não encontrado:** instale o Docker e ative a integração com o WSL, se for o seu caso.
- **Porta 5437 ou 4200 ocupada:** pare o que está usando (`ss -ltn | grep 5437`) ou ajuste a porta do compose.
- **Os testes do front quebram no jsdom:** use Node 22 (`nvm use 22`). O build e o backend aceitam Node 20.
- **Quer começar do zero:** `npm run db:reset`.
- **Máquina fraca:** rode build, lint e testes um de cada vez e use `nice -n 19`. Detalhes em `docs/HANDOFF.md`.

## Onde ler mais

- **`docs/APP.md`**: como o app é feito, módulos, variáveis, segurança e como estender.
- **`docs/HANDOFF.md`**: estado atual do trabalho, decisões abertas e como rodar os testes.
- **`docs/CONTRATO-*.md`**: contrato de cada módulo (rotas, regras e erros). **`docs/MUTANTES-*.md`**: mutantes de segurança de cada módulo.
- **`backend/README.md`** e **`frontend/README.md`**: detalhes de cada parte.
