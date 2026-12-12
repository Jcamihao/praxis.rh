# Ideia: tour animado de novos usuarios (rascunho, nada decidido nem construido)

Registrado em 2026-12-10 a pedido do dono. Fica para DEPOIS das paginas (telas) da folha e dos demais modulos.

## O que o dono pediu
- Tour animado que explica como o app funciona e guia os primeiros passos.
- Abre no primeiro acesso e tem botao "Tutorial" para rodar de novo, manualmente.

## Roteiro proposto por Claude (nao aprovado)
1. Boas-vindas (Comecar / Pular). 2. Menu lateral (modulos). 3. Inicio (pendencias e avisos). 4. Empresas (cadastrar a empresa do cliente). 5. Admissoes (iniciar e mandar o link ao candidato). 6. Lembretes (sugeridos). 7. Fim: "Tutorial" fica no menu.
Somente modulos ativos do escritorio. ADMIN e ANALISTA veem; colaborador e candidato nao.

## Propostas de Claude ainda nao decididas pelo dono
- Abre sozinho no primeiro login de cada usuario; se pular, nao insiste.
- Estado "ja viu" no backend, por usuario (nao repete em outro navegador).
- Fim do tour: so mostrar onde ficam, com botao "Criar agora" em cada passo (recomendado), ou exigir criar empresa e admissao de verdade.

## Restricoes conhecidas
- Pacote inicial do front esta perto do orcamento: o tour precisa carregar sob demanda (lazy).
- Nao existe biblioteca de tour no front hoje; escolha de biblioteca ou implementacao propria fica para as abordagens.
- Passo seguinte quando retomar: responder a pergunta do fim do tour, listar abordagens (biblioteca x propria), desenho (mockup), plano.
