# Front pendente — Pessoas, Férias e Ponto

Anotação de 2026-12-17. Só o que **não está pronto no front** deste módulo. Não é plano de execução nem design aprovado: é a ficha pronta para quem for construir depois. Estado geral do módulo: [planos/pessoas-ferias-ponto.md](planos/pessoas-ferias-ponto.md).

## 1. Tela do registro por exceção (caminho C da pesquisa 671) — o item real

Backend já existe e está na develop (`ponto.controller.ts` + `excecao.service.ts` + regras puras em `regras/excecao.ts`). O front não tem **nada**: nenhuma rota, nenhum repository, nenhuma tela.

### Contrato que o front tem que falar

| Rota                                           | Quem                      | Corpo/retorno                                                                                    |
| ---------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------ |
| `GET /ponto/excecao/:empresaId`                | ADMIN, ANALISTA (leitura) | `{ empresaClienteId, ativo, declaracao, atualizadoEm, vinculosAtivos, limite: 20, vigente }`     |
| `PUT /ponto/excecao/:empresaId`                | só ADMIN                  | `{ ativo, declaracao? }` → recibo com a config                                                   |
| `GET /ponto/excecao/:empresaId/dias?ano=&mes=` | ADMIN, ANALISTA           | `{ empresaClienteId, mes, config, vinculos: [{ vinculoId, dias: [{ dia, tipo, motivoId? }] }] }` |

### Regras que a tela tem que ensinar ao usuário (não só repassar erro)

- **Ligar exige declaração** — o acordo/CCT que autoriza o regime (CLT art. 74 §4º), 10 a 500 caracteres, obrigatória para `ativo: true`, guardada para auditoria. Erros do servidor: `declaracao deve ter entre 10 e 500 caracteres`, `declaracao invalida`.
- **Empresa com mais de 20 vínculos ativos não pode ligar**: 409 `registro por excecao exige no maximo 20 empregados ativos; a empresa tem N (CLT art. 74, par. 4o)`. A tela deve mostrar `vinculosAtivos`/`limite` antes de o ADMIN tentar.
- **`vigente` é vivo**: config ligada + empresa estourou 20 → `vigente: false` e o ponto volta a exigir marcação. A tela não pode dizer só "ligado"; tem que distinguir "ligado e em vigor" de "ligado mas sem efeito (acima de 20)".
- **Desligar é idempotente** (sem config = sem gravação, sem auditoria). Botão "desligar" nunca precisa de confirmação de erro por estado inexistente.
- **Espelho toca dado sensível**: um dia classificado como `AFASTAMENTO` (e ausências `LICENCA`/`ATESTADO`) revela saúde. Regra da casa: mostrar só para quem já vê o vínculo, rótulo discreto, nenhum detalhe do afastamento (o espelho já não devolve CID/motivo; `motivoId` é só referência).

### Classificações de dia no espelho (de `regras/excecao.ts`)

`DESCANSO` (fora da jornada), `FERIADO`, `AFASTAMENTO` (cobertura vinda do DP, prioridade sobre ausência), além dos tipos de ausência (`FERIAS`, `LICENCA`, `ATESTADO`, `FALTA`, `OUTRO`). Falta injustificada sem cobertura = o dia **não** é exceção: o regime não cobre falta; a tela não deve dar a entender que sim.

### O que falta decidir antes de construir

- **Ponto de entrada** (pergunta aberta em 2026-12-17, dono não respondeu): (a) tela própria `/ponto/excecoes` com empresa + ligar/desligar + espelho do mês — escolha de quem propôs; (b) seção na tela da empresa, ao lado do perfil fiscal; (c) híbrido (config no Ponto, espelho na pessoa).
- **O protótipo não tem essa tela**: `frontend/design/prototipo/praxis.rh Tempo.dc.html` não tem nenhuma seção de exceção (só exceção de vínculo — justa causa/estabilidade — que é outra coisa). A regra "texto do design palavra por palavra" não tem o que seguir aqui; a cara é decisão do dono. Antecedente visual mais próximo: a tela de Feriados (`/ponto/feriados`, rota própria sob `/ponto`).

### Checklist do que construir (quando chegar a hora)

- [ ] `RepositorioExcecaoPonto` (porta) + adaptador HTTP nas três rotas, com `ano`/`mes` como o resto do Ponto.
- [ ] Casos de uso: carregar config, definir (com validação local da declaração 10–500 antes do PUT), carregar espelho do mês.
- [ ] Tela sob `path: 'ponto'` (a rota nova precisa vir **antes** de `:vinculoId` no `app.routes.ts`, igual `feriados`), gate `exigeModulo('PONTO')`, botão de ligar só com papel ADMIN (o backend recusa ANALISTA no PUT; a UI não deve mostrar porta aberta).
- [ ] Espelho do mês: um bloco por vínculo com a sequência de dias classificados; nome/cargo do vínculo (o `vinculoId` cru não aparece para o usuário).
- [ ] Specs: 409 dos 20 ensinado antes de tentar, declaração obrigatória para ligar, `vigente: false` exibido como "sem efeito", desligar idempotente, espelho sem dados de saúde além do tipo do dia.

## 2. Bloqueados / à espera (não construir agora)

- **Ponto batido pelo colaborador** (caminhos A/B da 671): bloqueado até validação jurídica da Portaria MTP 671/2021 — nada de front enquanto o dono não decidir com o advogado ([pesquisa](pesquisas/2026-12-16-portaria-671-2021-ponto-colaborador.md)).
- **Saldo refletir aviso prévio**: decisão do dono em aberto; quando sair, é mudança de backend primeiro.
- **Portal do colaborador ("Meu RH")**: fase 2 de usuários, trava das ~5 conversas de validação ([planos/backlog-produto.md](planos/backlog-produto.md)).
