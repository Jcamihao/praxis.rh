# praxis.rh: documentação do app

Este documento descreve como o app é feito. Para rodar, veja o `README.md` da raiz. Para o estado do trabalho e as decisões abertas, veja `docs/HANDOFF.md`.

## 1. O que é

Um sistema de RH **geral** para empresas (posicionamento definido pelo dono em 2026-12-07). A empresa assina o produto e usa o seu DP; grupos com várias empresas são um caso de uso do multi-tenant, não o centro do produto. Hoje o recorte é de admissão digital, pessoas, ponto, ausências e lembretes (Starter Pack). Folha e DP completo vêm depois, como módulos opcionais assináveis.

**Glossário**

- Conta (no código: `Escritorio`/`escritorioId`) = a empresa que assina o produto e é a fronteira de isolamento de dados.
- Empresa (`EmpresaCliente`) = o empregador (CNPJ) de cada vínculo; uma conta pode ter mais de uma (grupo/filiais).
- Contador = consultor externo que valida regras fiscais da folha, não é usuário do app.

## 2. Arquitetura

```
navegador ──► frontend (Angular 20, /app/) ──► backend (NestJS 11) ──► Postgres 16
                                                    │
                                                    └─► armazenamento de arquivos (Postgres ou MinIO)
```

- **Mesma origem.** O front e a API respondem na mesma origem (proxy do `ng serve` em desenvolvimento, nginx nos containers). Os cookies de sessão são `HttpOnly` e `SameSite=Strict`, e as escritas exigem o cabeçalho CSRF.
- **Multi-escritório com RLS.** Toda tabela com `escritorioId` tem RLS ligada e forçada. Só o `TenantPrismaService.run` define o escritório da transação (`set_config`). As chaves estrangeiras são compostas e repetem o `escritorioId`.
- **Dois papéis de banco.** `praxis_rh_owner` aplica migrations. `praxis_rh_app` roda o app, sem superuser, sujeito a RLS e com permissões mínimas (UPDATE só nas colunas que o contrato permite).
- **Cifra por coluna.** Nome, documentos, observações de saúde e títulos de lembrete usam AES-256-GCM. O AAD é `Tabela|coluna|id|escritorioId`, então um valor copiado para outra linha ou escritório não decifra. A chave mestra vem de `PRAXIS_RH_MASTER_KEY`, com rotação por `PRAXIS_RH_MASTER_KEYS` e `PRAXIS_RH_MASTER_KEY_ATUAL`.
- **Auditoria só de acrescentar.** Toda escrita grava uma linha de auditoria na mesma transação, sem dado pessoal.
- **Datas.** Dia civil no fuso America/Sao_Paulo (`backend/src/comum/datas.ts`). Minutos são inteiros, sem float.

## 3. Módulos de produto

Cada conta liga os módulos que contratou (`@RequerModulo` no backend, `exigeModulo` no front, vindo de `GET /auth/eu`).

| Módulo | O que entrega | Contrato |
|---|---|---|
| `ADMISSAO` | Admissões com link para o candidato, documentos, conferência, exportação, indicadores, modelos por empresa. | `CONTRATO-R1.md`, `CONTRATO-R2.md`, `CONTRATO-R3-BUSCA.md`, `CONTRATO-INDICADORES.md` |
| `PESSOAS` | Cadastro de pessoas e vínculos (área e gestor), painel de Pessoas e Início agregado. | `CONTRATO-PESSOAS.md`, `CONTRATO-PAINEL-INICIO.md` |
| `FERIAS` | Ausências, pedidos com aceite e recusa, saldos de férias, calendário. Depende de `PESSOAS`. | `CONTRATO-FERIAS.md`, `CONTRATO-PEDIDOS-AUSENCIA.md` |
| `PONTO` | Marcações manuais, jornada, pendências, banco de horas, feriados. Depende de `PESSOAS`. Registro interno e gerencial, **não** é ponto homologado. | `CONTRATO-PONTO.md` |
| Lembretes | Tarefas curtas com data, sem disparo automático. Não depende de módulo. | `CONTRATO-LEMBRETES.md` |

## 4. Backend (`backend/src`)

Uma pasta por área: `auth`, `modulos`, `auditoria`, `criptografia`, `prisma` (acesso por escritório), `armazenamento`, `documentos`, `links` e `publico` (portal do candidato), `admissoes`, `empresas`, `modelos`, `exportacao`, `pessoas`, `ferias`, `ponto`, `inicio`, `lembretes`, `limite-tentativas`, `saude` e `ferramentas` (comandos de linha, como criar escritório). Cada módulo tem controller, service, DTOs e testes ao lado.

Regras de trabalho:

- Rotas fixas são declaradas antes das dinâmicas (`/pessoas/painel` antes de `/pessoas/:id`).
- Erro 404 genérico para id de outro escritório, sem dizer que existe.
- Leitura em lote, sem N+1 (há testes que contam consultas).
- Dado pessoal ou de saúde nunca em log, erro ou auditoria.
- Mudança de segurança passa por **mutantes**: altera-se uma linha, o teste tem de falhar, e restaura-se. Os resultados ficam em `docs/MUTANTES-*.md`.

Rotas públicas: `/saude` e as do portal do candidato (`/publico/...`). O resto exige sessão.

## 5. Front (`frontend/src/app`)

- **Sem código inline.** Nenhum `template:` nem `styles:` dentro de `@Component`: só `templateUrl` e `styleUrl`.
- **Uma pasta por tela**: `funcionalidades/<área>/apresentacao/<tela>/` com `<tela>.html`, `.scss`, `.ts`, `.service.ts` (estado em Signals) e `.spec.ts`. Subcomponentes ficam em subpasta da tela.
- **Camadas**: `dominio/` (regras puras), `aplicacao/` (use-cases e portas), `infra/` (HttpClient) e `apresentacao/`. O service da tela chama use-cases, nunca `HttpClient`. O componente não calcula data nem saldo.
- **Telas**: Início, Pessoas (lista, nova, detalhe), Ponto e Ponto da pessoa, Ausências, Lembretes, Admissões (lista, nova, detalhe), Empresas, Login e o portal do candidato.
- **Design**: direção "C · Editorial" do Claude Design e brandbook v3 da Praxis. Referência em `frontend/design/ref-dashboard/`. Preto `#0B0B0C`, branco, azul `#38B6FF` (texto sobre azul é sempre preto), Red Hat Display e Red Hat Text. Pastéis só em etiquetas, avisos e avatares, com texto preto. Textos novos em `docs/TEXTOS-A-VALIDAR.md`.

## 6. Variáveis de ambiente

Só os nomes. O modelo está em `.env.example` (raiz) e `backend/.env.example`.

| Variável | Para quê |
|---|---|
| `DATABASE_URL` | Runtime, papel `praxis_rh_app`. Obrigatória. |
| `DATABASE_URL_OWNER` | Migrations e comandos de manutenção, papel `praxis_rh_owner`. O runtime nunca usa. |
| `PRAXIS_RH_MASTER_KEY` | Chave mestra da cifra (32 bytes em hex). |
| `PRAXIS_RH_MASTER_KEYS`, `PRAXIS_RH_MASTER_KEY_ATUAL` | Rotação de chaves (opcional). |
| `PRAXIS_RH_JWT_SECRET` | Segredo da sessão (32+ caracteres aleatórios). |
| `PRAXIS_RH_ORIGENS` | Origens aceitas (CORS e CSRF). Obrigatória para o app subir. |
| `PRAXIS_RH_ARMAZENAMENTO` | `postgres` (padrão) ou `minio`. |
| `MINIO_ENDPOINT`, `MINIO_PORT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_BUCKET`, `MINIO_USE_SSL` | Só no modo `minio`. |
| `PRAXIS_RH_ADMIN_SENHA` | Senha do primeiro administrador, só para `escritorio:criar`. |
| `PRAXIS_RH_PORTA_APP` | Porta do app no `docker:up` (raiz). |
| `PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE` | Só nos testes. Nunca em uso real. |

Os segredos de desenvolvimento são gerados por `npm run setup` no `.env` (fora do git). Nada de segredo em arquivo versionado: o `npm run scan:segredos` confere.

## 7. Banco e migrations

- Migrations em `backend/prisma/migrations`, aplicadas com o papel dono (`npm run db:migrate`).
- Nova tabela com `escritorioId`: habilite RLS com `ENABLE` e `FORCE`, use chave estrangeira composta, dê só as permissões mínimas ao `praxis_rh_app` e escreva o teste de catálogo de RLS e de grants (`backend/test/grants.e2e-spec.ts`).
- Os papéis e as senhas de desenvolvimento nascem no primeiro start do Postgres por `docker/initdb`.

## 8. Testes

- **Backend**: unitários com `npm --prefix backend test`. E2E contra Postgres real: `npm --prefix backend run test:e2e` (arquivos em `backend/test`, os de RLS no grupo serial). Rode **um arquivo por vez** em máquina fraca.
- **Front**: `npm --prefix frontend test -- --watch=false` (Vitest, Node 22; os testes de data rodam em UTC, America/Sao_Paulo e Asia/Tokyo). E2E Playwright em `frontend/e2e`, desktop e celular, contra o backend real.
- **Gates antes de mergear**: build, lint, formatação, `scan:segredos`, testes e a checagem de que não há código inline no front (`grep -rn "template:\|styles:" frontend/src/app` fora de `*.spec.ts` volta vazio).

## 9. Fluxo de trabalho

`master` é produção; `develop` é o ambiente de testes. Todo trabalho nasce em `feat/<nome>` ou `fix/<nome>` a partir de `develop`, volta por merge sem fast-forward e a branch é apagada. `master` só recebe merge a pedido do dono. Deploy também só a pedido.

## 10. Limites conhecidos

- O ponto é registro interno e manual, não é REP homologado. O banco de horas é gerencial: sem hora extra com percentual, adicional noturno nem DSR.
- Não há aviso ao colaborador (nem e-mail, nem push). "Lembrar" só registra.
- `GET /pessoas/painel` e `GET /inicio` aceitam até 2000 vínculos ativos; acima disso respondem 422.
- Atrás de um proxy, o limite de tentativas enxerga o IP do proxy; configure a confiança no proxy antes de produção. **Não verificado**.
- O modo MinIO existe, mas não sobe pelo compose da raiz. Veja a seção de armazenamento em `docs/HANDOFF.md`.
- As imagens Docker são para desenvolvimento local. Produção pede endurecimento (usuário sem privilégio, TLS, segredos em cofre) e decisão do dono.
