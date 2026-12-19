# Escala do praxis.rh: índice

Data: 2026-12-19. Estado: **proposta para o dono**. Nada aqui foi implementado. Estes documentos são só de desenho e levantamento.

Origem: Frente 7 do plano `docs/superpowers/plans/2026-12-19-prontidao-comercial.md` (só começa depois do go do piloto).

## Documentos

| Arquivo | Assunto | Pré-requisito | Estado |
|---|---|---|---|
| `cobranca-e-autoatendimento.md` | Cobrança recorrente, planos, cadastro sem o dono, painel interno, cancelamento e exportação | Go do piloto (Frente 6) e decisões de preço e gateway | Proposta. Decisões abertas |
| `tutorial-com-dicas.md` | Dicas ancoradas nas telas (sem checklist), botão Ajuda, catálogo inicial, spec técnica | Front estável (Frente 3, itens 4 e 5) e o visual das dicas pelo Design | Spec. Decisão aberta sobre "já vi" |
| `limites-conhecidos-de-escala.md` | O que impede escalar, com evidência em arquivo e linha, ordenado por risco | Nenhum | Levantamento. Custos são hipóteses |

## Ordem sugerida

1. **Limites de escala, itens de risco alto** (pessoas acima de 500, fila de e-mail sem agendamento, tabelas de 2027). Não dependem de decisão do dono e protegem o piloto.
2. **Cobrança, passo 1: regra pura de situação de acesso** (sem gateway, sem migration). Pode ser feita antes de o gateway ser escolhido.
3. **Tutorial, passo 1: regra "deve mostrar" e componente**, com o estado "já vi" decidido pelo dono.
4. **Cobrança, passos 2 a 6** (modelo, gateway em sandbox, webhook, reconciliação, e-mails). Só depois do go do piloto.
5. **Autoatendimento e painel interno.** Só depois de a cobrança rodar em produção sem incidente.

## Decisões pendentes do dono (resumo)

As perguntas completas estão em cada documento, marcadas com "DECISAO PENDENTE DO DONO".

- Preço e planos (cobrança).
- Gateway de pagamento (cobrança).
- Quem emite a nota fiscal (cobrança).
- Autoatendimento: agora ou só depois do go do piloto.
- Onde guardar o "já vi" das dicas: servidor ou navegador (tutorial).
- Ordem de prioridade dos limites de escala (limites).

## Regras deste índice

- Cada afirmação sobre o sistema tem arquivo e linha ou está marcada "NAO verificado".
- Valores de preço, taxa, alíquota e vigência não foram inventados. Quando não conferidos, estão marcados.
- Nenhum segredo, chave ou senha aparece nestes documentos.
