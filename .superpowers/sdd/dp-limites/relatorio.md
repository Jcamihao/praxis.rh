# Relatório — fix/dp-limites-e-papel

Data: 2026-12-14. Contrato: `contrato.md` nesta pasta. Worktree:
`/home/caminhao/coding/praxis-wt-develop`. Nenhum merge feito (aguarda
aprovação explícita do dono).

## O que entrou

**Item A — limite do JSON do anexo do ASO** (`backend/src/configurar-app.ts`)
- Parser `express.json` com limite `ceil(5 MB/3)*4 + 4 KB` = 6.994.604 bytes,
  registrado ANTES do parser global, atuando só em `POST` cujo `req.path` casa
  com a regex ancorada `/^\/dp\/asos\/<uuid>\/anexo$/i`.
- O global (1 MB) não relê corpo já lido: body-parser 2.4.0 usa
  `onFinished.isFinished(req)` (não `req._body`) e devolve "body already
  parsed" → `next()`. Provado pelo teste de 4 MB que recebe 201.
- Verificação de profundidade (32) compartilhada entre os dois parsers; erros
  dos dois passam pelo mesmo tratador de corpo fixo (400/413 sem vazar trecho
  do corpo); charset não-utf-8 continua 415 antes de tudo.

**Item B — papel de quem marca passo** (`pode-marcar-passo.ts` novo,
`checklists.service.ts`, `checklists.controller.ts` inalterado)
- Regra pura: `podeMarcarPasso(usuario, passo) = passo === 'ANALISTA' ||
  usuario === 'ADMIN'`.
- 403 `'papel sem permissao para este passo'` lançado antes de qualquer
  update, auditoria e até da checagem de 409 (não vaza estado do passo).
- Papel vem de `UsuarioAutenticado`, que o guard monta lendo `usuario.papel`
  do banco a cada requisição (não é claim do JWT); o corpo (`MarcarPassoDto`)
  só tem `feito`. Único chamador de `marcarPasso` é o controller. Guard de
  classe `@Papeis('ADMIN','ANALISTA')` garante que só esses papéis chegam à
  regra.

## Testes rodados (um arquivo por vez, `--runInBand`, máquina limitada)

- Unit: `pode-marcar-passo.spec.ts` 4/4; `configurar-app.spec.ts` 13/13.
- E2e (Postgres 16 descartável em porta 5499, removido depois; nunca 5438):
  `dp-checklists.e2e-spec.ts` 13/13 (5 novos de papel);
  `dp-saude.e2e-spec.ts` 43/43 (4 novos de anexo).
- Prettier e eslint limpos nos 7 arquivos tocados.
- Migrations aplicadas no banco descartável sem erro (inclui as duas novas da
  develop).

## Mutantes (um por vez; todos morreram)

| Mutante | Morto por |
| --- | --- |
| Comparação de papel invertida | 2 unit + 5 e2e |
| Limite do anexo reduzido a 1 mb | 1 unit + 2 e2e |
| Parser grande em todas as rotas | 1 unit (2 MB em `/livre`) |

Honestidade: o revert do mutante 2 ficou um passo a mais aplicado (peguei no
grep de `limit:`); foi revertido e os verdes finais foram refeitos DEPOIS do
revert e da formatação.

## Revisão de segurança (sonnet, sem edição de arquivos)

**Nada BLOQUEANTE.** Points principais:

- **MÉDIA (aceita, não mitigada aqui): exposição pré-autenticação.** Middleware
  roda antes dos guards, então um POST não autenticado ao anexo tem o corpo
  (até ~6,68 MB) lido antes do 401 — custo ~7× o de antes. Sem ThrottlerModule
  global (o throttler só normaliza IP no guard de tentativas de login), helmet
  não ajuda, e `Content-Encoding: gzip` faz o limite valer para o corpo
  descompactado (corpo pequeno na rede vira 6,7 MB de trabalho). O nginx hoje
  permite 25 MB em `/api/`. Precedente análogo: upload multipart público de
  5 MB. O revisor recomenda: `location` dedicada no nginx com
  `client_max_body_size 7m` + `limit_req` por IP, e baixar o `/api/` geral
  para 1m — **decisão do dono, não implementei**.
- **BAIXA:** a regra pura retorna true para passo ANALISTA com qualquer papel
  (hoje inofensivo: enum tem só ADMIN/ANALISTA e o guard barra o resto).
  Sugestão de endurecimento sem mudança de comportamento: exigir
  `papelUsuario === 'ANALISTA'` no ramo ANALISTA. Não apliquei (contrato fixa
  a regra como está).
- **BAIXA:** falta teste provando o ancoramento da regex (ex.: 2 MB em
  `/dp/asos/<uuid>/anexo/extra` → 413) e id não-UUID → 413. Mutante de regex
  sem âncora sobreviveria.
- **INFO:** variações de casing/slash final (`/DP/.../anexo`, `.../anexo/`)
  chegam ao controller mas ficam no teto de 1 MB — falha segura, cliente real
  usa o caminho canônico.
- **INFO:** `__proto__` não causa 500 nesse caminho (JSON.parse cria própria);
  sem teste dedicado, superfície igual à do parser de 1 MB.
- **NIT:** comentário com acento ("relê") destoando do arquivo sem acento.

## NÃO verificado / presumido

- Suíte completa do backend não foi rodada (só os arquivos tocados, por
  protocolo).
- O comportamento gzip e o `client_max_body_size 25m` do nginx vêm da revisão
  (leitura), não testei por requisição real.
- Nginx de produção não foi tocado.

## Pendências que ficam com o dono

1. Location nginx para o anexo (7m + limit_req) e `/api/` geral em 1m — ou
   aceitar o risco registrado acima.
2. Endurecimento opcional da regra de papel (forma estrita) + caso de papel
   inválido no spec.
3. Testes extras de ancoramento da regex.
4. Merge do branch na develop (só com "sim, pode fazer o merge").
