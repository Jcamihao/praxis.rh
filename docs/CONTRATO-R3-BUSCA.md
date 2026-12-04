# Contrato R3: busca de admissões

Atualizado em 2026-12-03. Base: `docs/CONTRATO-R1.md` (identidade, CSRF, módulo, isolamento). Este documento só traz a rota de busca.

## 1. Rota

`POST /admissoes/buscar`

- Corpo (JSON): `termo` (obrigatório), `status` (opcional), `pagina` (opcional, padrão 1), `limite` (opcional, 1 a 50, padrão 20).
- `termo`: texto de 0 a 120 caracteres, aparado nas pontas antes de validar. Vazio ou só espaços acha tudo (limitado pelo teto, ver §4).
- `status`: um dos status de admissão (`STATUS_ADMISSAO`). Sem ele, busca em todos.
- O termo vai no corpo, nunca na URL. Não é gravado em log nem em auditoria.
- Cabeçalhos: cookie de sessão, `Origin` permitida e `x-csrf-token` (regra de escrita do R1; a rota é POST).
- Permissão: `ADMIN` ou `ANALISTA`, com o módulo `ADMISSAO` ligado no escritório.
- Identidade: o escritório vem só do token. Nada do corpo define escritório.

## 2. Respostas

| Status | Quando | Corpo |
|---|---|---|
| 200 | Busca feita (inclusive sem resultado) | ver §3 |
| 400 | `termo` ausente, com mais de 120 caracteres, tipo errado ou campo extra | mensagem de validação do Nest |
| 401 | Sem sessão válida | padrão do Nest (`Unauthorized`) |
| 400 | `pagina` menor que 1, `limite` fora de 1 a 50 (ou não inteiro) | mensagem de validação do Nest |
| 403 | Sem CSRF, ou escritório sem o módulo `ADMISSAO` | `Modulo nao contratado` no caso do módulo |
| 429 | Mais de 60 buscas do mesmo usuário no minuto | `Muitas tentativas. Tente mais tarde.` + cabeçalho `Retry-After` (segundos) |

Erros não ecoam o termo digitado.

## 3. Sucesso (200)

```json
{
  "itens": [ /* AdmissaoPainelDto, como em GET /admissoes */ ],
  "total": 2,
  "limitado": false
}
```

- `itens`: a página pedida, do resultado já filtrado, na mesma forma de `GET /admissoes`.
- `total`: quantas admissões da leitura batem com o termo e o status (não o total do escritório).
- `limitado`: `true` só quando a leitura bateu o teto (500 linhas). Nesse caso a tela mostra "refine a busca".
- Cabeçalho: `Cache-Control: no-store`.

## 4. Regra da busca

- Leitura: as admissões mais recentes do escritório (`criadoEm` desc, `id` desc), no máximo **500** (`TETO_BUSCA`), com o filtro de `status` aplicado no banco.
- Filtro: o nome do candidato ou o nome da empresa contém o termo, sem acento e sem diferença de caixa. Termo vazio aceita tudo.
- Paginação: feita em memória, sobre o resultado filtrado.
- O teto não sai do cliente: é fixo no serviço.

## 5. Limite de buscas

- Teto de **60 buscas por usuário por minuto**. A janela começa na primeira busca e vale 60 segundos; passada a janela, o contador zera.
- A 61ª busca dentro da janela responde 429 com `Retry-After` (segundos até liberar). Outro usuário do mesmo escritório não é afetado.
- Conta só requisição que passou da validação (400) e da autenticação (401/403): pedido inválido não gasta o limite.
- Contador em memória, por instância do backend, o mesmo mecanismo do limite de exportação.

## 6. Acima do teto

Se a leitura chega a 500 linhas, pode haver admissão mais antiga que não entrou na busca. A resposta traz `limitado: true`. Não é erro: é o aviso para refinar o termo ou o status.
