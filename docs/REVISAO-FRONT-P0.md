# Revisão do front P0: moldura e harness visual

Data: 2026-12-10. Branch: feat/front-p0-base. Executor: agente Haiku 5.5 (sem revisor separado; conferência do agente principal pendente).

## Commits
- 9a16abd fix(front): tokens alinhados ao casco de referência
- e1367e7 feat(front): moldura igual ao casco de referência
- 5889bd4 fix(front): pílula da moldura sem altura mínima, igual ao casco
- 47dc351 test(front): harness visual referência x app (topo e Início)

## O que mudou
- Pílula: Início; Admissões (Visão geral, Todas as admissões, Nova admissão); Cadastros (Pessoas, Nova pessoa, Empresas); Tempo (Ponto, Ausências); Folha (só com módulo FOLHA, aponta para /folha, rota ainda não existe); Lembretes.
- Menu da conta: cabeçalho nome e e-mail; Configurações; Empresas e modelos; Sair; Sair de todos os dispositivos. Sem "Área do candidato", "Sem acesso" nem "Login".
- Barra do celular: Início, Pessoas, Ponto, Ausências (4 abas, como Mobile.dc.html).
- Medidas do topo copiadas do casco (logo 32 px, pílula com padding 10/16, avatar 48 px #C3D2F0, sino 48 px, menus com sombra 0 16px 40px).
- Ícones novos (Lucide 0.460, traçados do unpkg oficial): clipboard-list, layout-dashboard, file-plus, user-plus, wallet, bell-ring, settings, file-cog.
- Spec da moldura: 16 testes (eram 10), TDD: 8 falharam antes da implementação.

## Divergências de token (tarefa A)
- --prax-margem-pagina: no desktop a referência usa quadro de 1360 px com padding 32 px (72 px de cada lado em 1440). O app dava 40 px. Corrigido para max(32px, calc((100vw - 1360px) / 2 + 32px)). Afeta a margem de todas as telas.
- --prax-texto-2 (#C9C9CC) não existia. Adicionado.
- Demais valores (cores, raios, pastéis, fontes, sombras de menu) conferidos: iguais.
- NÃO alterado: foco do teclado. Referência usa anel branco sobre preto e preto sobre claro; a moldura usa azul. Decisão de estilo do dono.

## Medição do topo e do Início (harness, dados mockados)
| Projeto | Região | Referência | App | Pixels diferentes |
|---|---|---|---|---|
| desktop 1440x900 | topo | 84 px | 85 px | 6,98% (8.544 de 122.400) |
| desktop 1440x900 | Início (página inteira) | 1515 px | 900 px | 59,90% |
| celular 390x844 | topo | 202 px | 56 px | 79,74% (comparado com o casco desktop: NÃO é a referência certa) |
| celular 390x844 | Início | 2792 px | 844 px | 91,09% |

Antes da correção da pílula (commit 5889bd4), o topo desktop era 84 px contra 88 px e 14,48% diferente.
Diferenças restantes no topo desktop: texto do papel ("Administrador" no app, "Administradora" na referência; é texto de sistema, decisão do dono) e altura de 1 px.
Página inteira do Início: diferença esperada, porque o app recebe 500 da API e mostra estado de erro, enquanto a referência tem dados de exemplo.

Arquivos: frontend/e2e/visual/saida/ (ignorada pelo git): desktop-topo-*.png, desktop-inicio-*.png, celular-*.png, medicao-*.json.

## Verificação
- vitest moldura.spec.ts: 16/16 verde (antes e depois do scss). icone.spec.ts: 1/1 verde.
- npm run lint: sem erros.
- ng build: gerou o bundle. Avisos de orçamento de SCSS: moldura.scss com 6,22 kB (limite 4 kB); outras telas também estouram.
- Harness: desktop e celular rodaram sem erro (1 teste cada).

## NÃO verificado
- Mobile contra Mobile.dc.html: não mapeado. O celular foi medido contra o casco desktop; o número não vale como igualdade.
- Fontes e ícones: dependem de CDN (Google Fonts, unpkg). Acessos funcionaram nesta máquina, mas não foram comparados offline.
- Telas além de topo e Início: mapeadas em telas.ts, não medidas.
- Dados reais: API mockada. Igualdade só com mesmos dados.
- Teste intermitente (15 ou 30 rodadas): não feito.
- Mutantes da moldura: não feitos.
- Integração com backend real (docker/Postgres): não feita.
- Verificação de TZ: não se aplica (sem lógica de data).
- Admissões e Lembretes no celular: mantidos no menu da conta (comportamento atual). A referência não tem essas opções na barra; é decisão de produto.
- Folha: grupo só com módulo FOLHA; a referência mostra sempre. Rota /folha ainda não existe (P2).

## Ambiente
- Chromium do Playwright precisa de libasound. Usado LD_LIBRARY_PATH=/home/caminhao/.local/lib (libasound do usuário). Sem sudo, sem instalar pacote.
- Carga do sistema chegou a 3,1; esperei 30 s e segui com 2,5.
- Sem node_modules no worktree: symlink temporário para ../praxis.rh/frontend/node_modules, removido no fim.

## Divergências do brief
- O casco tem 30 telas (não 28). Todas mapeadas.
- Trailer do commit: o brief pede Claude Sonnet 5.5; a instrução de atribuição do sistema pede Claude Haiku 5.5. Usei Haiku 5.5.
- Identidade git: o worktree não tem user.name; usei o autor dos commits anteriores (variáveis de ambiente, sem alterar config).

## Decisões abertas do dono
1. Admissões e Lembretes no celular: manter no menu da conta ou criar aba própria?
2. Texto do papel: "Administrador" ou "Administradora"?
3. Foco do teclado: azul ou branco/preto como na referência?

## Lista
1. [x] Tokens conferidos e corrigidos
2. [x] Moldura igual ao casco (topo medido: 6,98%)
3. [x] Harness visual (desktop e celular)
4. [ ] Mapear referência do celular (Mobile.dc.html)
5. [ ] Medir as demais telas
6. [ ] Mutantes e repetição de testes
7. [ ] Conferência do agente principal

Recomendação: fechar P0 depois da conferência do agente principal e das 3 decisões acima.
Próximo passo: mapear Mobile.dc.html para medir o celular de verdade.
