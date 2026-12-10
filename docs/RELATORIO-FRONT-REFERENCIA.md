# Relatório front-p1: telas Início e Pessoas (referência x app)

Atualizado: 2026-12-10. Branch: feat/front-p1-telas. Agente: Claude Haiku 5.5 (trailer dos commits: Haiku, ver nota abaixo).

## O que mudou nesta rodada
- Fixture do protótipo: `frontend/e2e/visual/fixtures/prototipo.ts` (dados de PEOPLE, REQUESTS e MISSING do Dashboard no formato de GET /inicio e GET /pessoas/painel). Referência e app recebem o mesmo conjunto.
- Harness: compara só o conteúdo abaixo da moldura (corte do header em cada imagem). Data fixada em 3/dez/2026 10h (-03:00). Viewport do app ganha a altura da referência (sem scroll interno).
- Início: margens laterais 40 px no hero e nas seções (`tela-inicio.scss`).
- Pessoas: nenhuma alteração de template ou SCSS ainda.

## Medição (% de pixels diferentes no conteúdo)
| Tela | Projeto | Antes | Depois |
|---|---|---|---|
| Início | desktop | 12,63 | 11,22 |
| Pessoas | desktop | 7,21 | 7,21 (sem mudança) |
| Início | celular | 43,10 | não alterado |
| Pessoas | celular | 24,63 | não alterado |

Meta do brief (<2%): NÃO atingida em nenhuma tela.

## Diferenças restantes em Início (desktop, vistas no diff)
- Pedidos: ordem do app é por data; a referência mantém a ordem da lista. Período de janeiro sai com ano no app (22/12/2026 – 02/01/2027); referência mostra dd/mm.
- Ponto: app acrescenta "em dd/mm" no texto; referência não.
- Cards de Ponto: largura e posição diferentes (app 340–672 px; referência 308–660 px).
- Hero: altura 440 px no app, 434 px na referência. Frases e números deslocados em y.
- Linha do tempo: falta o rótulo "09:00" e a linha tracejada com rótulo na referência; rótulos do eixo deslocados.
- Seção 01 e 02: título e linhas separadoras deslocados em y (~6 px a 8 px).

## Lacunas e decisões
- Lembretes: o protótipo não mostra contagem. Fixture usa zeros. Não é dado real.
- Gestor de Marina Santos (dono do perfil) não tem vínculo na fixture. Usado id fictício VIN-0000.
- Celular: o harness compara o casco desktop renderizado a 390 px com o app. A referência de celular do dono é `praxis.rh Mobile.dc.html` (não usada). Decisão de qual referência usar fica para o dono.
- Ordem de pedidos: a referência segue a ordem da lista; o app ordena por data. Precisa confirmar com o contrato do backend.

## Verificado
- `ng build`: passou (avisos de orçamento SCSS já existiam).
- `ng test --include tela-inicio.spec.ts`: 18/18 passaram (2026-12-10).
- Harness desktop: medições acima, em servidor reiniciado após cada build (servidor antigo servia build velho).

## NÃO verificado
- Lint: não rodado nesta rodada (nenhum arquivo TS alterado).
- Pessoas: spec não rodado (nenhuma alteração).
- Mutantes: não feitos. Não há lógica nova.
- Testes em fusos TZ=UTC e Asia/Tokyo: não rodados.
- Celular após fixture: medido, não revisado visualmente.

## Commits desta rodada
- `ec8d159` test(front): harness mede conteúdo com dados do protótipo
- `51d9539` fix(front): margens do início iguais à referência
- `da9e970` docs(front): relatório atualizado

Nota: o brief pede trailer Sonnet 5.5. Os commits levam Haiku 5.5, conforme a regra de atribuição do sistema. Ajustar se for o caso.

## Lista
1. [x] Medir Início e Pessoas (desktop e celular) antes.
2. [x] Fixture do protótipo no harness.
3. [x] Harness mede só o conteúdo, sem moldura.
4. [~] Início: margens feitas; faltam pedidos, ponto, timeline, alturas.
5. [ ] Pessoas: não iniciado.
6. [ ] Celular: decidir referência (Mobile.dc.html) e medir.
7. [ ] Um commit por tela ao atingir <2%.

Recomendação: confirmar ordem de pedidos com o backend e qual referência de celular usar antes de seguir. Sem isso, o celular não tem meta clara.

Próximo passo: o dono decide a referência de celular e a ordem de pedidos.
