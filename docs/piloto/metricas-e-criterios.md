# Métricas e critérios do piloto

Data: 2026-12-19. Limiares marcados como **HIPÓTESE** não foram validados com dado de mercado nem de piloto. Servem para começar a conversa, não para decidir sozinhos.

## 1. Princípio

Medir uso e resultado da empresa **sem ler dado pessoal**. Só contagens, datas e ids. Nenhuma consulta lê nome, CPF, e-mail, endereço, telefone, salário, resultado de ASO, texto livre ou arquivo.

## 2. O que medir (por empresa)

| Métrica | Definição | Como medir HOJE | Status |
|---|---|---|---|
| Usuários ativos por semana | Usuários com sessão criada na semana | `consultas-metricas.sql`, seção 3, `usuarios_com_sessao` | Proxy: sessão criada, não navegação. Confirmar se o refresh cria linha em `Sessao` |
| Admissões concluídas | Admissões com `completaEm` na semana | seção 3, `admissoes_concluidas` | Pronto |
| Ciclo de ponto fechado | Período de ponto fechado pelo RH | Não há campo de fechamento de ponto no schema | **Proxy**: `vinculos_com_marcacao` (vínculos com marcação na semana). Fechamento de ponto precisa de campo novo, se o dono quiser a métrica exata |
| Folha rodada | Competência fechada na semana | seção 3, `competencias_fechadas` | Só se o extra FOLHA estiver contratado |
| Pendências resolvidas | Pendências com `resolvidoEm` na semana | seção 3, `pendencias_resolvidas` | Pronto |
| Lembretes concluídos | Lembretes com `concluidoEm` na semana | seção 3, `lembretes_concluidos` | Pronto |
| Tempo até o primeiro valor | Dias entre a conta criada e a primeira admissão, a primeira marcação e a primeira folha consolidada | seção 2 (datas) | Pronto. Calcular a diferença no relatório |
| Chamados por severidade | Quantidade de S1, S2 e S3 na semana | Planilha do dono (`suporte-e-operacao.md`) | Fora do banco |
| Erros 5xx | Respostas 5xx do backend | Logs ou monitor; não há consulta no banco | **NAO verificado** como contar sem ler log com dado. Propor contagem de status no monitor, sem corpo |
| NPS simples | "De 0 a 10, quanto você recomendaria?" e motivo em uma frase | Formulário ou entrevista do dono, anotado fora do banco | Fora do banco |

Não existe no código um painel ou relatório de métricas de uso. A única medição é o SQL acima e a planilha do dono.

## 3. Como rodar `consultas-metricas.sql`

- Arquivo: `docs/piloto/consultas-metricas.sql`. Validado em Postgres 16 descartável, com migrations aplicadas e uma conta sintética (ver `README.md`, seção "NAO verificado" para o limite da validação).
- Uma execução por conta, com o id da conta: `psql -v ON_ERROR_STOP=1 -v escritorio_id='<uuid>' -f docs/piloto/consultas-metricas.sql`.
- **Papel**: o script roda como o papel dono (`praxis_rh_owner`). A tabela tem `FORCE ROW LEVEL SECURITY`, então sem contexto o resultado vem vazio, sem erro. O script abre a conta com `set_config('app.current_escritorio_id', ...)` dentro de uma transação (`is_local = true`). É a mesma variável usada em `backend/src/prisma/tenant-prisma.service.ts` e nas ferramentas de terminal (ex.: `backend/src/ferramentas/criar-escritorio.ts:220`).
- Nunca rodar sem a conta indicada: sem contexto o resultado é vazio; com a conta de outra empresa, o resultado é dessa conta. Conferir o nome da conta antes (seção 1 do script devolve só contagens; o nome fica para uma consulta separada, fora deste arquivo).
- Não usar o papel do app (`praxis_rh_app`) para isso: ele tem RLS e não deve ter acesso de leitura fora da conta.
- Rodar em horário fora de pico. As consultas são pequenas, mas fazem varredura das tabelas filtradas pela conta.

Atenção de execução: o acesso como dono é privilegiado. Quem roda precisa de acesso ao banco de produção, e o dono decide quem tem esse acesso.

## 4. Critério de decisão

### 4.1 Go para cobrar de verdade (depois do piloto)

Todos os itens verdadeiros, em pelo menos 2 das 3 empresas:

- [ ] Usuários ativos por semana em todas as semanas das últimas 4 (HIPÓTESE: pelo menos 2 usuários por empresa).
- [ ] Pelo menos 1 admissão concluída por semana nas últimas 4, ou o cliente confirma que o volume do período é esse (HIPÓTESE).
- [ ] Pendências resolvidas crescendo ou estáveis; nenhuma semana com pendências abertas sem dono.
- [ ] Empresa usa o sistema em vez da planilha para a dor principal (confirmado na entrevista de dia 60).
- [ ] Empresa diz que pagaria para continuar, com preço que o dono definiu (preço fora deste documento).

### 4.2 Go para escalar (mais empresas)

- [ ] 2 de 3 empresas em go para cobrar (4.1).
- [ ] Zero incidente de dado (S1 com dado exposto).
- [ ] Nenhuma queda longa (HIPÓTESE: nenhuma acima de 2 horas no período).
- [ ] Suporte cabe na agenda do dono sem atraso de meta de resposta por 4 semanas seguidas (HIPÓTESE).
- [ ] Implantação de cada empresa coube em até 14 dias (`implantacao-assistida.md`).
- [ ] Bloqueios 1 a 8 de `README.md` resolvidos.

### 4.3 No-go

Qualquer um dos abaixo encerra o piloto e pede decisão do dono:

- Incidente de dado pessoal que não foi contido.
- Empresa não usa o sistema depois da segunda semana, mesmo com suporte.
- Regra de cálculo errada confirmada por profissional, sem correção possível no prazo.

Não é no-go: pedido de funcionalidade que não existe. Vai para o registro (`aprendizado-e-feedback.md`).

## 5. Tabela de acompanhamento semanal

Uma tabela por empresa. Preencher toda semana, a partir da semana 1.

| Semana | Usuários ativos | Admissões concluídas | Vinculos com marcação (proxy de ponto) | Competências fechadas (se folha) | Pendências resolvidas | Pendências abertas (foto) | S1 | S2 | S3 | Erros 5xx | Entrevista feita (s/n) | NPS (0 a 10) | Ação combinada |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | | | | | | | | | | | | | |
| 2 | | | | | | | | | | | | | |
| 3 | | | | | | | | | | | | | |
| 4 | | | | | | | | | | | | | |
| 5 | | | | | | | | | | | | | |
| 6 | | | | | | | | | | | | | |
| 7 | | | | | | | | | | | | | |
| 8 | | | | | | | | | | | | | |

Preencher com a data de corte (domingo) e conferido por quem preencheu. Tabela fora do repositório.

## 6. Tempo até o primeiro valor

Medir por empresa: dias entre a criação da conta (`Escritorio.criadoEm`) e a primeira admissão concluída. Meta sugerida (HIPÓTESE): até 7 dias. Acima de 14 dias, a implantação precisa de revisão.

## NAO verificado

- Nenhum limiar deste documento foi validado com dado.
- Proxy de ponto não mede fechamento real.
- Erros 5xx: não há forma de contar sem o log. Decisão de como fazer fica para o dono.
- Consultas validadas só com conta sintética de 1 usuário e 1 admissão. Não foram rodadas em base real.
