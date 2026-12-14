# Correções da revisão do front do DP (haiku, medium)

Worktree /home/caminhao/coding/praxis-wt-develop, branch feat/dp-front. Relatório completo: .superpowers/sdd/dp-front/revisao.md.out.md (leia só os itens 2, 5 e 6). Regras: /home/caminhao/coding/praxis-wt-develop/.superpowers/sdd/dp-front/contrato.md. Rode testes SÓ dos arquivos que alterar (ng test --include de cada spec, um por vez), depois eslint e prettier desses arquivos. NÃO rode ng build nem graphify. Máquina leve: nice -n 19 ionice -c3 taskset -c 0,1, NODE_OPTIONS=--max-old-space-size=1024. Não commite. Clean Code/Architecture/SOLID. Caveman, português, curto.

## 2 (ALTA) Ocorrência da CAT sem data no detalhe do afastamento
frontend/src/app/funcionalidades/dp/apresentacao/tela-dp-afastamento/tela-dp-afastamento.service.ts:109 chama isoParaBrDataHora(cat.ocorridoEm), mas o servidor devolve '2026-12-01T09:15:00.000Z' e a função devolve vazio. Use ocorrenciaDaCat() de dominio/cat.ts. No spec, troque o dado de teste pelo formato REAL do servidor ('...:00.000Z') e confirme que o texto mostra a data e a hora ('Ocorrência em 01/12/2026 09:15'). Procure o mesmo uso errado em outras telas do DP (grep isoParaBrDataHora e ocorridoEm) e corrija se existir.

## 5 (MÉDIA) Fechar o modal de assinatura durante a assinatura
Em apresentacao/bloco-assinatura (dialogo-assinar e fluxo-assinatura): enquanto assinando for verdadeiro, Cancelar, o X e Esc NÃO podem fechar o modal (senão o aviso de resultado desconhecido some e o estado não é relido). Desabilite Cancelar e bloqueie o fechar/Esc nesse estado (veja como o DialogoModal trata Esc; se precisar, adicione um input mínimo como [bloqueado] ao DialogoModal, sem quebrar a Folha, e cubra com teste). Teste: com assinando=true, clicar Cancelar/Esc não emite fechar.

## 6 (MÉDIA) Reler o estado ao fechar após resultado desconhecido
Hoje só CAT, periodicidade e assinatura relêem ao fechar o modal depois de um resultado desconhecido. Faça o mesmo em: ASO (registrar/corrigir/anexar), afastamento (novo, encerrar, prorrogar) e PGR (novo/editar). Siga o padrão que a CAT já usa (leia tela-dp-cat service). Um teste por tela: resultado desconhecido => ao fechar o modal, a lista/detalhe é relida UMA vez e a gravação NÃO é repetida.

Devolva: arquivos alterados, números dos testes, o que NÃO verificou.
