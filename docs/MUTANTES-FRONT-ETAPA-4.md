# Mutantes de front da etapa 4

Método: edito um trecho do código de produção, rodo o spec que cobre o comportamento, confirmo que ele falha e restauro o arquivo com `git checkout`. "Morto" quer dizer que um teste falhou por causa da mutação (não por erro de compilação). Todos os 14 mutantes morreram.

Três mutantes (M8, M10, M12) só morreram depois de eu escrever teste novo: antes disso a mutação passava.

| Id | Mutação | Spec que mata | Resultado |
|----|---------|---------------|-----------|
| M1 | Desfazer ajuste de ponto sem confirmação (chama a API direto) | tela-ponto.spec.ts | morto |
| M2 | Limite de empresas por página de 50 vira 100 (a API recusa acima de 50) | listar-todas-empresas.use-case.spec.ts | morto |
| M3 | Lista de empresas lê só a primeira página | listar-todas-empresas.use-case.spec.ts | morto |
| M4 | Gestor não enviado no cadastro da pessoa | tela-pessoa-nova.spec.ts | morto |
| M5 | Área não enviada no cadastro da pessoa | tela-pessoa-nova.spec.ts | morto |
| M6 | 403 ao apagar lembrete de outra pessoa sem a mensagem da API | tela-lembretes.spec.ts | morto |
| M7 | Concluir e reabrir lembrete trocados | tela-lembretes.spec.ts | morto |
| M8 | Indicadores da lista de admissões calculados no front (pela página) em vez de vir da rota | tela-lista-admissoes.spec.ts (teste novo) | morto |
| M9 | Etiqueta de situação do documento sem texto (só estilo) | lista-documentos.spec.ts | morto |
| M10 | Nova tentativa do cadastro cria outra pessoa em vez de só refazer o vínculo | cadastro-pessoas.use-cases.spec.ts (arquivo novo) | morto |
| M11 | Dado pessoal salvo e apagado vai como null para a API | tela-pessoa-detalhe.spec.ts | morto |
| M12 | Detalhe da pessoa mostra o código do status da admissão (EM_CONFERENCIA) | tela-pessoa-detalhe.spec.ts (teste novo) | morto |
| M13 | Atrasado recalculado no front, ignorando o campo da API | lembrete.spec.ts | morto |
| M14 | "Hoje" no fuso do aparelho em vez de São Paulo | data-sao-paulo.spec.ts | morto |

Observação: M10 morreu de erro de compilação na primeira tentativa (`undefined ?? ...`). Refiz com uma mutação válida em tipos, e a falha passou a vir do teste.
