# praxis.rh: handoff (passagem de bastão, estado em 2026-11-16)

Este documento é para quem continuar o projeto sem ter visto a conversa. Leia inteiro antes de mexer.

## 1. Projeto

`praxis.rh` é admissão digital para escritórios de contabilidade, com módulos acopláveis (exemplos do dono: Pessoas, Admissão, Férias). O cliente que paga é o escritório; o usuário é o analista de DP dele; a empresa-cliente e o candidato recebem links. Dono: João Marcos (Praxis). Princípio que mais pesa: segurança verificável e simplicidade, com um trabalho por módulo.

## 2. Repositório

- Caminho: `/home/caminhao/coding/praxis./praxis.rh/`. Git local, sem remoto.
- Convenção de commit: mensagem curta em português, caminhos explícitos, linha de coautoria.
- Estado: só documentação até a Tarefa 1 do plano do R0; a partir daí, código do R0 em andamento.
- **Branch de trabalho:** `feature/r0-base`. Tipo: feature. Base: `main` (commit `76cc6e1`). Sem remoto, então não enviada. Nenhum merge aguardando aprovação do dono (só pedir quando o R0 fechar).

## 3. Stack (decidida, ainda não instalada)

Backend NestJS 11, Prisma 6, Postgres 16. Frontend Angular 20 (standalone, Signals). Versões vêm do handoff do `praxis.psi`, a conferir no `package.json` dele. Depende de código do `praxis.psi` como referência para adaptar (cifra, RLS, auditoria, sessão, link por token), com autorização do dono.

## 4. Como rodar

Nada para rodar ainda. Quando existir código: variáveis de ambiente só por nome, números de teste só depois de rodados.

## 5. Planos

- Spec: `docs/SPEC.md` (aprovada pelo dono em 2026-11-16).
- Roadmap de módulos: `../../rh-pesquisa/ROADMAP.md`.
- Validação: `../../rh-pesquisa/validation-report.md` (veredito Fraco).
- Protótipo de referência: `../../rh-pesquisa/prototipo/index.html`.
- Plano do R0: `docs/superpowers/plans/2026-11-16-r0-base.md` (9 tarefas; aguarda revisão do dono). Planos de R1 a R3 só depois que o R0 fechar.
- Fatias: R0 base de segurança, R1 fluxo com dado fictício, R2 cobrança e exportação, R3 dado real.

## 6. Onde parou

Spec aprovada e plano do R0 escrito. Falta: dono revisar o plano, criar a branch `feature/r0-base` (Tarefa 1, Step 1), só então código. Nada verificado em ambiente, porque não há ambiente.

## 7. O que falta

1. Dono revisa `docs/SPEC.md`.
2. Plano em tarefas (R0 primeiro), com contrato por tarefa.
3. Código de R0 a R3.
4. Em paralelo, sem depender do código: conversa do dono com quem opera o DP e com o sócio (perguntas em `../../rh-pesquisa/validation-report.md`).

## 8. Desafios e riscos

Ver seção 12 da spec. Os principais: hipótese não validada, dado pessoal sensível, papéis da LGPD indefinidos, sem MFA nem antivírus na v1.

## 9. Decisões abertas do dono

Ver seção 13 da spec. Pergunte, não decida.

## 10. Regras do dono

- **Regras de git:** `master` = produção, `develop` = testes; nunca commit direto de feature em nenhuma das duas. Demanda nova abre `feat/<nome>` (ou `fix/<nome>`) a partir de `develop`; ao terminar, merge `--no-ff` em `develop` e a branch de trabalho é apagada; merge em `master` só a pedido explícito do dono. Repo novo nasce com `master` + `develop`. Em `Leke/` a principal é `main`, sem `develop`.
- **Branch de trabalho (2026-11-30):** `feature/r0-base` (prefixo antigo, mantido), tipo feat, base `develop`, sem remoto (push não feito).
- Nunca push, deploy nem segredo no chat sem pedido. Sem remoto: não criar remoto sozinho.
- Feature nova em branch `feature/<nome>`; merge na principal só com aprovação do dono.
- Dev com subagente haiku, revisão com sonnet; item de segurança sempre com revisor sonnet.
- Resposta curta e objetiva, modo caveman no chat, prosa normal em arquivos. Toda resposta fecha com Lista, Recomendação e Próximo passo.
- Marca Praxis em tudo: preto `#0B0B0C`, branco, azul céu `#38B6FF`; fontes Red Hat Display e Red Hat Text; logos em `../../marca/logos/`.

## 11. Onde estão os detalhes

Pesquisa de concorrentes: `../../rh-pesquisa/CONCORRENTES.md`. Padrões de segurança a adaptar: `../../praxis.psi/docs/HANDOFF.md` e `../../praxis.psi/docs/ACESSO.md`.
