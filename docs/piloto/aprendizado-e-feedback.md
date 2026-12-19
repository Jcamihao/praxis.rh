# Aprendizado e feedback do piloto

Data: 2026-12-19. Rascunho. Serve para decidir o que construir com base em uso real, não em palpite.

## 1. Entrevista semanal (15 minutos)

Uma por empresa, por semana, com o ADMIN e, se possível, com um usuário do dia a dia. Gravação só com autorização; de preferência, anotar.

Roteiro:

| Min | Pergunta | Registrar |
|---|---|---|
| 0 a 2 | Como foi a semana em uma frase? | Humor e resumo |
| 2 a 5 | O que você fez no sistema esta semana? Quantas vezes? | Tarefas e frequência |
| 5 a 9 | Onde travou? O que teve que fazer fora do sistema? | Atritos e planilha paralela |
| 9 a 12 | O que você sentiu falta? | Pedidos (vão para o registro da seção 2) |
| 12 a 14 | Teve erro, dúvida ou susto com dado? | Severidade e chamado aberto (ver `suporte-e-operacao.md`) |
| 14 a 15 | O que a gente deveria parar de fazer? Combinar a próxima semana. | Ação e dono |

Regras da entrevista:
- Perguntar sobre o uso, não sobre a pessoa.
- Não pedir dado pessoal de colaborador.
- Não defender o produto. Anotar a dor, não corrigir na conversa.
- Fechar com uma ação concreta e uma data.

Modelo de registro (um por semana e empresa):

```
Empresa (nome da conta):   Semana (data inicial):
Participantes (cargo):
Humor (1 a 5):
Usou para (tarefas e frequência):
Travou em:
Fez fora do sistema:
Pedidos (ids em aprendizado, seção 2):
Chamados abertos (severidade):
Ação combinada e dono:
Data da próxima conversa:
```

## 2. Registro de pedidos de funcionalidade

Um registro único, fora do repositório, com uma linha por pedido:

| Campo | Conteúdo |
|---|---|
| Id | P-AAAA-NNN |
| Data | Data do pedido |
| Empresa(s) | Quem pediu. Se for mais de uma, listar |
| Dor | Em uma frase, na linguagem do cliente |
| Frequência | Quantas empresas pediram; quantas vezes na semana |
| Fluxo afetado | Admissão, Pessoas, Férias, Ponto, Ausências, Lembretes, Folha, DP, outro |
| Contorno hoje | Como fazem sem o recurso |
| Risco | Dado pessoal? Regra trabalhista? Segurança? (sim ou não, e qual) |
| Esforço | P, M ou G (estimativa do dono ou de quem constrói) |
| Situação | Aberto, em análise, planejado, feito, recusado (com motivo) |

Regra: pedido de regra de cálculo (ponto, folha, férias) vai para `docs/validacoes/` antes de virar código. Não implementar regra só porque uma empresa pediu.

## 3. Como priorizar (impacto x esforço x risco)

Pontuar cada pedido de 1 a 5 em três eixos:

- **Impacto**: quantas empresas do piloto sentem a dor, com que frequência, e quanto tempo custa. Peso maior para dor que aparece em mais de uma empresa.
- **Esforço**: tamanho da mudança (P, M, G). Pontuação inversa.
- **Risco**: dado pessoal, cálculo trabalhista, segurança, migração. Risco alto exige revisão e ensaio antes de qualquer ordem.

Ordem de decisão:

1. Risco alto e impacto baixo: não fazer agora.
2. Bugs que travam função (S2) ou dado errado (S1): antes de qualquer pedido.
3. Impacto alto em duas ou mais empresas, esforço P ou M, risco baixo ou médio: próximo ciclo.
4. Impacto alto em uma empresa só: conversar antes; pode virar extra pago ou ficar de fora.
5. Pedido de integração, folha completa ou conectores: fora do piloto, registrar e seguir.

Quem decide: o dono. O registro mostra a conta; o dono decide escopo (regra do dono: decisão de produto volta para ele).

## 4. Retrospectiva final (dia 60)

Preparar com 1 semana de antecedência. Reunião de 60 minutos, com cada empresa separadamente.

Roteiro:

1. Números do período (`metricas-e-criterios.md`), sem dado pessoal.
2. O que a empresa conseguiu fazer no sistema que não conseguia antes.
3. O que continuou na planilha e por quê.
4. Incidentes e chamados: o que aconteceu e como foi resolvido.
5. Pedidos que ficaram abertos e a decisão tomada sobre eles.
6. Disposição para continuar, e em que condições (preço e escopo ainda não definidos).
7. Pergunta de fechamento: "se o sistema sumisse amanhã, o que vocês fariam?"

Saída da retrospectiva: documento curto (uma página por empresa, sem dado pessoal) e a decisão de go ou no-go do dono (`metricas-e-criterios.md`).

Depois: apagar dado de contato que não for mais necessário, e tratar a devolução de dados conforme `condicoes-do-piloto.md`, seção 9.

## 5. O que NÃO entra no registro

- Nome, CPF, e-mail, telefone, salário, documento ou dado de saúde de colaborador ou candidato.
- Print de tela com dado pessoal.
- Conversa literal que identifique pessoa.

Se a entrevista expuser dado pessoal, registrar só o fato, sem o dado.

## NAO verificado

- Se a empresa aceita gravação. Por padrão, não gravar.
- Os esforços P, M e G são estimativas.
