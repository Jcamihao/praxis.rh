# Tutorial com dicas (spec)

Data: 2026-12-19. Estado: **spec para revisão**. Nada foi implementado.

Origem: Frente 7, item 3 do plano `docs/superpowers/plans/2026-12-19-prontidao-comercial.md`, e a ideia registrada em `docs/IDEIA-TOUR-ONBOARDING.md` (2026-12-10).

**Decisão do dono (2026-12-19):** tutorial com **dicas** ancoradas nos elementos da tela. **Não** é checklist. Não há etapas obrigatórias.

## 1. Objetivo

Mostrar, no momento certo e onde o usuário está, o que cada tela faz e qual é o primeiro passo útil. O usuário entende a tela sem sair do fluxo e pode ignorar tudo.

Não é um tour de boas-vindas em sequência. Não é uma lista de tarefas. Não mede se a pessoa completou algo.

## 2. Princípios

1. **Curto.** Até 25 palavras por dica. Uma ideia por dica.
2. **Dispensável.** Um botão "Entendi" fecha. Esc também fecha.
3. **Nunca bloqueia.** Não cobre o botão principal, não tira o foco e não impede clique.
4. **Não repete.** Dica que o usuário dispensou não volta sozinha. A mesma dica não aparece duas vezes na mesma sessão.
5. **Respeita papel e módulo.** Só aparece para o papel e o módulo que a tela usa.
6. **Não repete o texto da tela.** Dica de estado vazio não repete a frase que a tela já mostra.
7. **Sem dado pessoal.** A dica é texto fixo. Nenhum dado de pessoa entra no texto.

## 3. Tipos de dica

| Tipo | Quando aparece | Exemplo |
|---|---|---|
| Primeira visita | Na primeira vez que a tela abre para o usuário | Explica para que serve a tela |
| Contextual de campo | Ao focar ou passar o mouse sobre um campo ou botão, uma vez | Explica uma regra do campo |
| Estado vazio | Quando a lista da tela está vazia e a tela não tem texto de ajuda próprio | Sugere o primeiro passo |
| Novidade | Uma vez, quando a tela muda de forma relevante | "Novidade: agora você pode…" |

## 4. Estado "já vi"

Onde guardar a informação de que a dica foi vista ou dispensada.

| Opção | Prós | Contras |
|---|---|---|
| Navegador (localStorage) | Sem migration, sem rota, sem custo de servidor. Simples. | Reaparece em outro navegador ou aparelho. Some ao limpar o navegador. Não é por usuário |
| Servidor (tabela por usuário) | Acompanha o usuário em qualquer aparelho. Consistente com o restante do app | Uma migration, duas rotas e RLS. Custo baixo, mas é código a manter |

**Privacidade:** no servidor, guardar só usuário, identificador da dica e data. Sem conteúdo e sem dado pessoal. No navegador, nada sai do aparelho.

**Troca de aparelho:** no navegador, a dica volta. No servidor, não volta.

**Limpeza:** no navegador, limpar os dados do site reabre todas as dicas. No servidor, não.

**Custo:** navegador, quase zero. Servidor, uma tabela, duas rotas e um teste de RLS.

**RECOMENDAÇÃO:** servidor, por usuário. O piloto tem usuários em mais de um aparelho. A ideia de 2026-12-10 e o plano propõem o servidor, mas o dono ainda não decidiu (ver `docs/IDEIA-TOUR-ONBOARDING.md`). O custo é baixo e evita reaparecer dica para o mesmo usuário.

DECISAO PENDENTE DO DONO: Onde guardar o "já vi" das dicas: no servidor, por usuário (recomendado), ou no navegador (mais simples, mas reaparece em outro aparelho)?

## 5. Catálogo inicial

Escopo: Início, Pessoas, Admissões, Ponto e Folha.

Convenções:
- **ID:** estável, nunca reaproveitado.
- **Ancora:** nome do elemento ou seção no componente. Os nomes marcados "conferir" precisam ser verificados no HTML da tela antes de implementar.
- **Papel:** quem vê. ADMIN e ANALISTA são os únicos papéis do sistema (`backend/prisma/schema.prisma`, linhas 11 a 14).
- **Módulo:** módulo que a tela usa (`backend/src/modulos/modulos.service.ts`).

### 5.1 Menu e moldura (comum a todas as telas)

| ID | Ancora | Papel | Módulo | Texto | Quando aparece | Quando some |
|---|---|---|---|---|---|---|
| comum.ajuda | botão Ajuda no topo da moldura (novo) | ADMIN e ANALISTA | sempre | "Precisa de ajuda nesta tela? Toque em Ajuda para ver as dicas de novo." | Uma vez, depois da primeira dica dispensada | Quando o usuário clica |

Ancora da moldura: cabeçalho preto com logo e navegação em pílula (`frontend/src/app/compartilhado/moldura/moldura.ts`, linhas 33 e 34; `moldura.html`, linhas 13 a 230).

### 5.2 Início

Seções em `frontend/src/app/funcionalidades/inicio/apresentacao/tela-inicio/`: `secao-pendencias`, `secao-pedidos`, `secao-obrigacoes`, `secao-folha-empresas`, `secao-custo`, `secao-chegadas`.

| ID | Ancora | Papel | Módulo | Texto | Quando aparece | Quando some |
|---|---|---|---|---|---|---|
| inicio.primeira-visita | cabeçalho da tela | ADMIN e ANALISTA | sempre | "Aqui estão as pendências do dia. Cada item leva direto para a tela onde você resolve." | Primeira visita | Dispensada |
| inicio.pendencias | `secao-pendencias` | ADMIN e ANALISTA | sempre | "Pendências somem sozinhas quando o problema for resolvido." | Primeira vez que a seção tem itens | Dispensada |
| inicio.custo | `secao-custo` | ADMIN e ANALISTA | FOLHA | "Este é o custo da folha do mês. Ele muda quando a competência for atualizada." (conferir o que a seção mostra) | Primeira vez que a seção aparece com dado | Dispensada |
| inicio.vazio | cabeçalho da tela | ADMIN e ANALISTA | sempre | "Ainda não há movimento. Comece cadastrando a empresa e as pessoas." | Quando não há nenhum dado em nenhuma seção | Quando há algum dado |

### 5.3 Pessoas

Telas: `funcionalidades/pessoas/apresentacao/tela-pessoas/`, `tela-pessoa-nova` e `tela-pessoa-detalhe`.

| ID | Ancora | Papel | Módulo | Texto | Quando aparece | Quando some |
|---|---|---|---|---|---|---|
| pessoas.primeira-visita | cabeçalho da lista | ADMIN e ANALISTA | PESSOAS | "Aqui ficam as pessoas da empresa, ativas e desligadas. Use a busca para achar alguém." | Primeira visita | Dispensada |
| pessoas.adicionar | botão "Adicionar pessoa" (`tela-pessoas.html`, linha 23) | ADMIN e ANALISTA | PESSOAS | "Cadastre a pessoa antes de admitir. Ela é a base de férias, ponto e folha." | Primeira visita, ao focar o botão | Dispensada |
| pessoas.vazio | área da lista | ADMIN e ANALISTA | PESSOAS | "Nenhuma pessoa cadastrada ainda. Comece por Adicionar pessoa." | Lista vazia | Quando há pessoa |
| pessoas.vencendo | painel de documentos vencendo (conferir ancora) | ADMIN e ANALISTA | PESSOAS | "Documentos que vencem em breve aparecem aqui. Avise a pessoa com antecedência." | Primeira vez que o painel tem itens | Dispensada |
| pessoas.detalhe | ficha da pessoa (conferir ancora) | ADMIN e ANALISTA | PESSOAS | "Na ficha, veja os vínculos e o histórico da pessoa com a empresa." | Primeira visita à ficha | Dispensada |

### 5.4 Admissões

Telas: `funcionalidades/admissoes/apresentacao/tela-lista-admissoes/`, `tela-nova-admissao` e `tela-detalhe-admissao`.

| ID | Ancora | Papel | Módulo | Texto | Quando aparece | Quando some |
|---|---|---|---|---|---|---|
| admissoes.primeira-visita | cabeçalho da lista | ADMIN e ANALISTA | ADMISSAO | "A admissão começa com um link. O candidato preenche os dados e envia os documentos por ele." | Primeira visita | Dispensada |
| admissoes.nova | botão "Nova admissão" (`tela-lista-admissoes.html`) | ADMIN e ANALISTA | ADMISSAO | "O link vale 7 dias. Depois, é só gerar outro." | Primeira visita, ao focar o botão | Dispensada |
| admissoes.validade | campo de validade do documento na ficha (conferir ancora) | ADMIN e ANALISTA | ADMISSAO | "Informe a validade quando o documento tiver vencimento. Isso alimenta os lembretes." | Primeira vez que um documento é aberto | Dispensada |
| admissoes.ilegivel | ação "Marcar ilegível" na ficha (conferir ancora) | ADMIN e ANALISTA | ADMISSAO | "Documento ilegível? Marque e peça um novo envio ao candidato." | Primeira vez que um documento é aberto | Dispensada |

Validade do link: `backend/src/links/link-candidato.service.ts`, linha 12 (7 dias). Conferido em `docs/legal/retencao-e-eliminacao.md`, seção 1.

### 5.5 Ponto

Telas: `funcionalidades/ponto/apresentacao/tela-ponto/`, `tela-feriados` e `tela-ponto-pessoa`.

| ID | Ancora | Papel | Módulo | Texto | Quando aparece | Quando some |
|---|---|---|---|---|---|---|
| ponto.primeira-visita | cabeçalho da tela | ADMIN e ANALISTA | PONTO | "Aqui você acompanha as marcações do dia e as pendências de ponto." | Primeira visita | Dispensada |
| ponto.ajuste | ação de ajuste de marcação (conferir ancora em `dialogo-ajuste-marcacao`) | ADMIN e ANALISTA | PONTO | "Todo ajuste fica registrado com o motivo e pode ser desfeito depois." | Primeira vez que o diálogo de ajuste abre | Dispensada |
| ponto.feriados | link Feriados (rota `ponto/feriados`) | ADMIN e ANALISTA | PONTO | "Cadastre os feriados da empresa. Eles entram no cálculo das horas." (conferir no backend antes de publicar) | Primeira visita à tela de feriados | Dispensada |
| ponto.vazio | não tem (a tela já diz "Nenhum vínculo ativo para hoje.") | — | — | — | — | — |

**Fora do catálogo inicial:** dicas sobre banco de horas, desconto e regras de cálculo. Dependem da validação do contador (Frente 5, item 4 do plano). Não escrever texto jurídico ou contábil antes disso.

### 5.6 Folha

Telas: `funcionalidades/folha/apresentacao/tela-folha-competencias/` e as telas de competência.

| ID | Ancora | Papel | Módulo | Texto | Quando aparece | Quando some |
|---|---|---|---|---|---|---|
| folha.primeira-visita | cabeçalho da lista de competências | ADMIN (conferir se ANALISTA vê a folha) | FOLHA | "Cada competência é um mês de folha. Confira as linhas antes de fechar." | Primeira visita | Dispensada |
| folha.nova | botão "Nova competência" (`tela-folha-competencias.html`) | ADMIN | FOLHA | "Crie a competência do mês para começar a conferir as linhas." | Primeira visita, ao focar o botão | Dispensada |

Folha é extra. A dica só aparece se o módulo FOLHA estiver contratado (`modulos-do-usuario.ts`).

## 6. Botão "Ajuda"

- Fica no topo, na moldura, ao lado do nome e do papel.
- Abre as dicas da tela atual, em ordem, uma de cada vez.
- Não depende de estado do servidor para abrir. Se o servidor falhar, mostra as dicas da tela sem o estado "já vi".
- Ajuda não mostra dica de outra tela.

## 7. Acessibilidade

- O foco não é movido para a dica. O foco continua no elemento que o usuário usava.
- A dica é anunciada por região de leitura (aria-live "polite") quando aparece.
- A dica tem papel de diálogo não modal (role "dialog") ou de dica (role "tooltip") com o texto ligado ao elemento por aria-describedby. Decidir na implementação; testar com leitor de tela.
- Esc fecha a dica. O botão "Entendi" também fecha. Tab não entra nela sem o usuário pedir.
- **Sem animação de entrada** quando o usuário tem prefers-reduced-motion. Hoje o front não usa essa consulta (busca em `frontend/src` sem resultado), então é um requisito novo.
- Contraste conforme o padrão do app. Conferir na revisão de acessibilidade.

## 8. Desenho técnico (Clean Architecture, padrão do app)

Camadas, de dentro para fora:

1. **Domínio (puro, sem Angular):** regra "deve mostrar" (entrada: dica, papel, módulos ativos, conjunto de dicas vistas, tela atual; saída: sim ou não). Também a regra de fila: uma dica por vez, na ordem do catálogo.
2. **Aplicação:** porta `DicasRepositorio` (ler vistas, marcar vista) e casos de uso `listarDicasDaTela` e `marcarVista`.
3. **Infraestrutura:** duas implementações da porta. `localStorage` (navegador) ou `HTTP` (servidor). A escolha fica numa única fábrica.
4. **Apresentação:** componente standalone `prax-dica` (sem módulo) e diretiva `praxDicaAncora="id"` que liga a dica ao elemento. Serviço `FilaDicas` que mostra uma dica por vez.

Padrões do app que valem aqui: pasta por funcionalidade com `dominio`, `aplicacao`, `infra` e `apresentacao`; componentes com OnPush; catálogo como dado, não como código de tela.

**Nome do componente:** não usar `prax-dica-sensivel`. Esse já existe (`frontend/src/app/compartilhado/dica-sensivel/`) e é outra coisa: a linha com cadeado sob campo de dado de saúde. Usar `prax-dica` ou `prax-dica-guiada`.

### 8.1 Se o estado for no servidor

Tabela `DicaVista`:
- `usuarioId` (FK composta com `Usuario`, padrão de `ConviteUsuario`), `escritorioId`, `dicaId` texto com CHECK de formato, `vistaEm` timestamptz.
- Chave primária (`usuarioId`, `dicaId`). Sem coluna de conteúdo.
- RLS com ENABLE e FORCE, política por escritório, igual às demais tabelas de escritório.
- Permissão do app: só SELECT e INSERT. Sem UPDATE e sem DELETE (marcar vista é definitivo; a reexibição é feita pelo botão Ajuda).

Rotas (com a guarda de autenticação e o decorador de papel do projeto, `backend/src/auth/papeis.ts`):
- `GET /dicas/vistas`: lista os IDs vistos do usuário autenticado. A identidade vem só do token.
- `POST /dicas/:id/vista`: marca a dica como vista. Idempotente.

Teste de RLS no padrão das migrations existentes e teste de identidade (o usuário de outro escritório não lê nem grava).

## 9. Testes

| Camada | O que testar | Onde |
|---|---|---|
| Unitário da regra | "deve mostrar" por papel, módulo, vista, tela e fila de uma dica por vez | Arquivo de spec ao lado da regra |
| Componente | Abre, fecha com Esc e com "Entendi", não move o foco, anuncia, respeita reduced motion | Spec do componente |
| Integração do servidor (se houver) | Marcar vista é idempotente; outro usuário não vê; RLS | Teste de integração com banco descartável |
| E2E Playwright | Uma dica de primeira visita aparece, é dispensada e não volta depois do reload. Ajuda reabre | Um arquivo em `frontend/e2e`, só o do fluxo tocado |

Rodar só os arquivos criados ou alterados, em um fuso (America/Sao_Paulo), com o prefixo de máquina leve do projeto.

## 10. Métricas

Só contagens agregadas, sem conteúdo do texto e sem identificar pessoa:
- dicas exibidas, por identificador;
- dicas dispensadas, por identificador;
- aberturas pelo botão Ajuda, por tela.

Não gravar qual usuário dispensou qual dica fora do estado "já vi" necessário para a regra.

## 11. Riscos

| Risco | Efeito | Mitigação |
|---|---|---|
| Dica cobre botão ou campo | Usuário não consegue agir | Posição com colisão; dica não cobre elemento interativo; teste E2E de clique |
| Mobile | Dica sai da tela ou cobre a navegação | Em tela pequena, vira painel inferior; teste em largura de celular |
| Ancora some (tela muda) | Dica aparece solta ou não aparece | Sem ancora, a dica não aparece. Não aparece em lugar errado |
| Texto sem tradução | Quando houver outro idioma, tudo muda | Texto no catálogo, não no código. Hoje só português |
| Dica em excesso | Usuário ignora todas | Limite de uma dica por vez e por tela na primeira visita |
| Falha do servidor no "já vi" | Dica reaparece | Falha só mostra de novo; não quebra a tela |

## 12. Fatiamento em tarefas

| Tarefa | Conteúdo | Pronto quando |
|---|---|---|
| T1 | Domínio: regra "deve mostrar" e fila | Specs unitárias passam; todas as combinações de papel e módulo cobertas |
| T2 | Componente `prax-dica` e diretiva de ancora, sem dados | Spec do componente passa; foco e Esc testados |
| T3 | Infra localStorage e fábrica | Spec da infra; troca de implementação sem mudar a tela |
| T4 | Botão Ajuda na moldura | Aparece para ADMIN e ANALISTA; reabre as dicas da tela |
| T5 | Catálogo de Início e Pessoas | Dicas aparecem na primeira visita; ancoras conferidas no HTML |
| T6 | Catálogo de Admissões e Ponto | Idem |
| T7 | Catálogo de Folha | Só aparece com o módulo FOLHA ativo |
| T8 | Estado "já vi" no servidor (só se a decisão for servidor) | Migration, rotas, RLS e testes de identidade passam |
| T9 | E2E Playwright do fluxo de primeira visita | Passa em um fuso; sem regressão no fluxo tocado |

T1 e T2 podem ir antes do visual final do Design. T4 a T7 precisam do visual.

## 13. Dependência do Design

O visual da dica entra no prompt do Design. A lista do que o Design precisa desenhar está no fim deste documento, em texto pronto para colar. Este documento não altera o prompt do Design.

## 14. Decisões pendentes do dono

1. DECISAO PENDENTE DO DONO: Onde guardar o "já vi" (seção 4): servidor por usuário (recomendado) ou navegador.
2. DECISAO PENDENTE DO DONO: Aprovar os textos do catálogo (seção 5). Nenhum texto foi publicado.
3. DECISAO PENDENTE DO DONO: Confirmar que o botão Ajuda fica no topo da moldura (recomendado).

## NAO verificado

- Os nomes de ancora marcados "conferir" ainda não foram confirmados no HTML de cada tela.
- O comportamento real de cada seção do Início (o que mostra com dado).
- Reduced motion no navegador real.
- Nenhum teste de tela ou de acessibilidade foi rodado, porque este documento não altera código.

---

## Lista para o prompt do Design (colar no fim do prompt)

Pedido ao Design: desenhar o sistema de dicas do praxis.rh. Telas em português, para RH de empresas.

1. **Dica (balão ancorado):** tamanho máximo de 25 palavras por texto; título opcional; botão "Entendi"; botão fechar (X) com rótulo acessível; seta apontando para o elemento; variantes: primeira visita, campo, estado vazio e novidade.
2. **Posição:** acima ou abaixo do elemento, sem cobrir botão ou campo; em celular, painel fixo na parte de baixo da tela.
3. **Botão Ajuda** no topo da moldura, ao lado do nome e do papel: ícone e rótulo "Ajuda"; estados normal, foco e ativo.
4. **Estado de foco visível** na dica e no botão Ajuda, com contraste conforme o padrão do app.
5. **Movimento:** entrada suave só quando o usuário não pediu redução de movimento; versão estática como padrão de acessibilidade.
6. **Ícones** já existentes no kit (o Design confere antes de criar novo).
7. **Versão escura**, se o app já tiver.
8. **Estados:** dica vista (não aparece), dica ativa, dica fechando, erro de carregamento (a dica simplesmente não aparece, sem mensagem).
