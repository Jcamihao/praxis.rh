# Contrato dos indicadores (GET /admissoes/indicadores)

Fatia de backend pedida pelo dono em 2026-12-04 (roteiro: "indicadores de admissão e Início").
Substitui no front o cálculo dos indicadores feito só com a página atual (o texto "nesta página" sai do ar quando o front consumir esta rota).

## 1. Rota

- `GET /admissoes/indicadores` — painel, exige o cookie de sessão; CSRF não se aplica a GET (como em `GET /admissoes`).
- Exige o módulo `ADMISSAO` ligado no escritório (`@RequerModulo` da classe, 403 `Modulo nao contratado`).
- `Cache-Control: no-store`.
- Papel: ADMIN e ANALISTA (guarda da classe, sem papel próprio).
- Declarada **antes** de `GET /admissoes/:id` no controller; ordem fixada por e2e (cair no `:id` daria 400 no nome da rota).

## 2. Resposta 200

```json
{ "abertas": 4, "comecamEm7Dias": 2, "paraConferir": 1 }
```

Só essas três chaves. Nenhum dado pessoal, nenhum nome de pessoa ou empresa.

## 3. Definições (espelham o cálculo que o front já fazia por página, agora globais)

- `abertas` — admissões do escritório fora dos estados finais (`COMPLETA`, `EXPORTADA`, `CANCELADA`). Lista derivada em `ESTADOS_ABERTOS` (`estado-admissao.ts`), que é o complemento de `ESTADOS_FINAIS`: se um estado novo nascer, ele começa como não-aberto e o teste de complemento avisa.
- `comecamEm7Dias` — das abertas, as com `dataInicio` entre **hoje e hoje+7**, dias civis do fuso `America/Sao_Paulo`, as duas pontas incluídas. Datas passadas (início atrasado) NÃO entram.
- `paraConferir` — contagem de **documentos** com situação `ENVIADO` pertencentes a **admissões abertas** do escritório.

## 4. Decisões sobre lacunas (revisão do dono bem-vinda)

1. **Documento para conferir é sobre admissões abertas.** Documentos `ENVIADO` em admissão `COMPLETA`/`EXPORTADA` (opcional que ficou para conferir) e em `CANCELADA` não contam. O cálculo antigo da página contava tudo que estava na lista; mudamos de propósito porque a fila de conferência só existe nas abertas.
2. **Janela 0 a 7, sem atrasadas.** A frase da tela é "começam em até 7 dias". Admissão atrasada e aberta continua visível em `abertas`. Se o dono quiser um número separado de atrasadas, é um campo novo — não inventamos.
3. **Contagem sem teto.** As três consultas são `count` com índice (escritório + status; escritório + status + data; documentos por admissão). Não decifram nada. Diferente da busca, que tem teto de 500 por varrer nomes cifrados.
4. **Sem limite de requisição.** Rota barata e autenticada, como `GET /admissoes`; sem contador por usuário.

## 5. Erros

- 401 sem cookie; 403 sem módulo; 403 CSRF não se aplica a GET.
- 500 genérico do Prisma cai no filtro global (nenhum texto novo de erro).

## 6. Números da entrega (2026-12-04, na branch)

- Unitários rodados: `painel` 10, `estado-admissao` 17, `indicadores` 7, `admissoes.controller` 10, `admissoes.service` + `dto` 25. Build `nest build` verde; eslint das pastas tocadas sem erro.
- E2E novo `admissoes-indicadores.e2e-spec.ts`: 8/8 em duas rodadas; `admissoes.e2e-spec.ts` 18/18 na mesma base.
- NÃO verificado: suíte completa do backend; mutantes do trecho (rascunho M01–M09 na conversa do agente, relatório fica para o dono); RLS da contagem de documentos dependente do join `admissao` (a RLS já filtra por escritório; o `where` carrega `escritorioId` nas três consultas).
