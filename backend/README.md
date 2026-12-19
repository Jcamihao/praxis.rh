# praxis.rh backend (R0: base de seguranca)

Backend NestJS 11 com Prisma 6 e Postgres 16. Nenhuma tela de negocio ainda: login, isolamento por escritorio (RLS), cifra, auditoria, modulos e armazenamento.

## Banco de desenvolvimento

Na raiz do repositorio:

```
docker compose up -d
```

Sobe o Postgres 16 em `127.0.0.1:5437` (so local). Os papeis `praxis_rh_owner` e `praxis_rh_app` sao criados no primeiro start por `docker/initdb/01-roles.sql`. As senhas desse arquivo sao publicas e valem so para a maquina de desenvolvimento.

Depois, aplique as migrations com o papel dono:

```
cd backend
DATABASE_URL_OWNER=... npm run db:migrate
```

## Variaveis de ambiente

O backend nao le `.env` sozinho. Copie `backend/.env.example` para `backend/.env`, preencha e exporte as variaveis no shell antes de rodar. Nomes:

- `DATABASE_URL`: papel `praxis_rh_app` (runtime, sujeito a RLS).
- `DATABASE_URL_OWNER`: papel `praxis_rh_owner` (migrations, criacao de escritorio, limpeza de teste).
- `PRAXIS_RH_MASTER_KEY`, `PRAXIS_RH_MASTER_KEYS`, `PRAXIS_RH_MASTER_KEY_ATUAL`: chave mestra da cifra (ou chaveiro com rotacao).
- `PRAXIS_RH_JWT_SECRET`: segredo do JWT.
- `PRAXIS_RH_ORIGENS`: origens do front, separadas por virgula.
- `PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE`: so para testes automatizados. Nunca em producao.
- `PRAXIS_RH_ARMAZENAMENTO`: `postgres` (padrao, bytes na tabela `Arquivo`) ou `minio` (bytes cifrados no bucket).
- Limitacao aceita: cada modo le so o que ele mesmo gravou. Trocar `PRAXIS_RH_ARMAZENAMENTO` exige reenvio dos documentos (hoje so ha dado ficticio).
- Com `PRAXIS_RH_ARMAZENAMENTO=minio`, obrigatorias: `MINIO_ENDPOINT`, `MINIO_PORT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_BUCKET` (bucket privado, precisa existir no boot) e `MINIO_USE_SSL` (`true` ou `false`). Falta de variavel derruba o boot citando so o nome.

Gere chaves com `npm run chave:gerar` (chave mestra) ou `openssl rand -base64 48` (JWT). Nunca commite o valor.

## Comandos

- `npm run build`: compila para `dist/`.
- `npm run lint` e `npm run format:check`: estilo.
- `npx jest`: testes unitarios.
- `npm run test:e2e`: testes de integracao (exige Postgres e as variaveis acima). O grupo serial (RLS, auditoria, sessao, armazenamento, modulos) roda junto.
- `npm run scan:segredos`: procura segredo nos arquivos versionados.

## Criar escritorio

Nao existe cadastro publico de escritorio: a criacao e so por linha de comando, feita pelo dono da operacao.

```
npm run build
npm run escritorio:criar -- --nome "Nome do escritorio" --email "admin@exemplo.com" --nome-admin "Nome do admin"
```

O comando mostra no terminal um link de convite de uso unico (valido por 72 horas). A pagina de aceite ainda nao existe no front (fatia 4): ate la o aceite e por `POST /publico/convite/aceitar` com o corpo `{token, senha}`. Se o e-mail ja existir, nada e criado.

A criacao liga o Starter Pack (PESSOAS, ADMISSAO, FERIAS, PONTO). Os extras FOLHA e DP entram com `--extras "FOLHA,DP"` (ou so um deles) e exigem o Starter ligado.

## Ligar ou desligar modulo

Para escritorio ja existente, um modulo por chamada (sem senha, sem convite):

```
npm run escritorio:modulo -- --escritorio <uuid> --ligar FOLHA
npm run escritorio:modulo -- --escritorio <uuid> --desligar FOLHA
```

Regras: extra so liga com o Starter completo; Starter nao desliga com extra ligado. A mudanca sai na auditoria sem usuario. Usa `DATABASE_URL_OWNER`.

## Rotas do R1

O contrato completo (corpos, erros, DTOs) esta em `../docs/CONTRATO-R1.md`. Resumo:

- Painel (sessao JWT + CSRF + modulo ligado): `POST/GET /empresas`, `PUT /empresas/:id/modelo`,
  `POST /pessoas`, `POST /pessoas/buscar`, `POST/GET /admissoes`, `POST /admissoes/buscar`, `GET /admissoes/:id`,
  `POST /admissoes/:id/link`, `POST /admissoes/:id/documentos/:docId/aprovar`, `.../ilegivel`,
  `GET .../documentos/:docId/arquivo`, `POST /admissoes/:id/cancelar`.
- Publico (header `x-link-token`, sem sessao; isentas de CSRF por decisao registrada no contrato,
  com limites por IP e por link e `Cache-Control: no-store`): `GET /publico/admissao`,
  `PUT /publico/admissao/dados`, `PUT /publico/admissao/documentos/:tipo`.

## IP do cliente e limites (rota publica)

Os limites de tentativa (login e link do candidato: 20 falhas de token por IP em 15 min) usam `req.ip`.
O app NAO define `trust proxy`: atras de proxy reverso, `req.ip` e o IP do proxy e todos os candidatos
dividem o mesmo contador (20 falhas de qualquer um bloqueiam todos). Antes de publicar atras de proxy,
configurar `trust proxy` com o salto exato do proxy (nunca `true`, senao `X-Forwarded-For` forjado
contorna o limite). Contadores em memoria: valem para 1 instancia.

## Armazenamento no MinIO (R3)

- `PRAXIS_RH_ARMAZENAMENTO=minio` leva os bytes cifrados ao bucket; o Postgres guarda só o ponteiro (`Arquivo.local = MINIO`). Variáveis: ver acima.
- Os modos `postgres` e `minio` não leem o dado um do outro. Trocar o modo exige reenvio dos documentos.
- Limpeza de órfãos (objeto sem linha em `Arquivo`, com mais de 1 hora): `npm run build` e depois `PRAXIS_RH_ARMAZENAMENTO=minio DATABASE_URL_OWNER=... npm run armazenamento:limpar-orfaos`. Imprime só contagens (`apagados=N mantidos=M`).
- Subir um MinIO descartável para teste: `docker run -d --rm --name <nome> --memory 256m --cpus 0.5 -e MINIO_ROOT_USER -e MINIO_ROOT_PASSWORD -p 127.0.0.1:9100:9000 <imagem> server /data`, com as credenciais geradas na hora (`openssl rand`) e passadas só por variável de ambiente. Criar o bucket com o cliente `minio`.
- Em 2026-12-03 a imagem oficial `minio/minio` não pôde ser baixada do Docker Hub (acesso negado sem login). Os e2e do MinIO ainda não rodaram; ver `docs/MUTANTES-MINIO.md`.
