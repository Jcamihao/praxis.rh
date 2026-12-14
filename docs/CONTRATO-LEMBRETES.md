# Contrato dos Lembretes (backend)

Fatia pedida pelo dono em 2026-12-05 (roteiro: Indicadores, **Lembretes**, Pessoas, Férias/Ausências, Ponto). Só backend; as telas virão do Claude Design depois.

## 1. O que é

Lembrete é uma tarefa curta com data, criada pela equipe de RH da conta ("cobrar RG da Ana", "ligar para a empresa X"), opcionalmente ligada a uma admissão. Não há disparo automático por cron (sem job): o lembrete aparece na lista e no resumo. Isso é decisão de produto minha, a revisar pelo dono (seção 6). Mudança de 2026-12-09 (mensageria M3): `POST /lembretes/avisar-vencidos` passou a enviar e-mail manual, agregado por usuário, sobre os vencidos — continuo sem cron.

## 2. Modelo (tabela `Lembrete`)

- `id` uuid; `escritorioId` (RLS ENABLE + FORCE, FK com escritorioId repetido nas filhas, como as demais tabelas).
- `titulo`: texto livre de 1 a 120 caracteres após trim. **Cifrado** (AES-GCM, AAD `Lembrete|titulo|<id>|<escritorioId>`, mesmo padrão de `Pessoa.nome`), porque pode citar nome de pessoa.
- `venceEm`: `@db.Date` (dia civil, fuso America/Sao_Paulo, como `Admissao.dataInicio`).
- `admissaoId`: opcional; FK composta `(admissaoId, escritorioId)` para `Admissao`, onDelete Restrict.
- `criadoPorId` (FK composta para Usuario), `criadoEm`, `concluidoEm` (nulo = aberto), `concluidoPorId` opcional.
- Índice `(escritorioId, concluidoEm, venceEm)`.
- Grants mínimos ao `praxis_rh_app`: SELECT, INSERT, UPDATE só nas colunas `titulo, venceEm, concluidoEm, concluidoPorId`, DELETE.

## 3. Rotas (todas com cookie de sessão; ADMIN e ANALISTA; `Cache-Control: no-store`; sem módulo próprio, são transversais)

| Rota | Corpo / query | Resposta |
|---|---|---|
| `POST /lembretes` | `{ titulo, venceEm: "AAAA-MM-DD", admissaoId?: uuid }` | 201 DTO |
| `GET /lembretes` | `situacao=ABERTOS\|CONCLUIDOS\|TODOS` (padrão ABERTOS), `admissaoId?`, `ate?: AAAA-MM-DD` | 200 `{ itens: DTO[] }`, até 200, ordem `venceEm` asc e `criadoEm` asc (concluídos: `concluidoEm` desc) |
| `GET /lembretes/resumo` | nada | 200 `{ atrasados, hoje, proximos7Dias }` (só abertos; atrasados = venceEm antes de hoje; hoje; de amanhã a hoje+7; dias civis de São Paulo) |
| `POST /lembretes/avisar-vencidos` | vazio | 200 `{ avisados, jaAvisados, semEmail }` — **somente ADMIN** (ANALISTA recebe 403). Um e-mail **por usuário** agregando seus lembretes abertos com `venceEm <= hoje` (assunto `Lembretes vencendo (N)`, corpo lista `- <titulo> (vence DD/MM/AAAA)`); dedupe por dia (`origem=LEMBRETE`, `referenciaId=usuarioId`, `diaChave=hoje`): no mesmo dia o usuário conta em `jaAvisados` e nada é reenviado; sem e-mail cadastrado conta em `semEmail` (nenhuma linha de outbox). Envio assíncrono: a resposta não espera o SMTP. |
| `PATCH /lembretes/:id` | `{ titulo?, venceEm? }` (ao menos um) | 200 DTO |
| `POST /lembretes/:id/concluir` | vazio | 200 DTO (idempotente: concluir de novo mantém o `concluidoEm` original) |
| `POST /lembretes/:id/reabrir` | vazio | 200 DTO (idempotente) |
| `DELETE /lembretes/:id` | — | 204; só ADMIN ou quem criou; outro ANALISTA recebe 403 |

`GET /lembretes/resumo` e `POST /lembretes/avisar-vencidos` declarados **antes** de `:id` (mesmo cuidado da rota de indicadores).

DTO: `{ id, titulo, venceEm, admissaoId: string|null, situacao: "ABERTO"|"CONCLUIDO", atrasado: boolean, diasAteVencer: number, criadoEm, concluidoEm: string|null }`. `atrasado` só é verdadeiro para aberto com `venceEm` antes de hoje. `diasAteVencer`: hoje = 0, passado negativo (mesma regra de `diasAteInicio`). Nenhum nome de usuário nem dado da admissão no DTO.

## 4. Erros

- 400: titulo vazio/só espaço/maior que 120; `venceEm` inválido (formato ou data inexistente); `admissaoId` mal formado; PATCH vazio; `situacao` inválida. Mensagens em português, sem ecoar o valor enviado.
- 401 sem sessão. 403 sem permissão de apagar.
- 404 genérico `nao encontrado` para id inexistente, de outro escritório ou `admissaoId` que não é do escritório (nunca 500, nunca vazar existência).
- CSRF vale para POST, PATCH e DELETE (como as demais rotas autenticadas).

## 5. Auditoria e segurança

- Cada criação, edição, conclusão, reabertura e exclusão grava auditoria na mesma transação, no padrão do `AuditoriaService` (reaproveitar as ações existentes; se faltar uma, registrar a decisão aqui e no relatório). A linha de auditoria nunca leva o título.
- Título nunca em log, nunca em mensagem de erro.
- Sem limite de taxa próprio (rotas baratas e autenticadas).

## 6. Decisões minhas para o dono revisar

1. Sem disparo automático nem notificação.
2. Lembrete é do escritório inteiro (todos veem e concluem); só ADMIN ou o criador apaga.
3. Sem módulo próprio na tabela de módulos: valem para qualquer escritório.
4. Título cifrado, por isso sem busca por texto.
5. Sem recorrência, sem hora, sem responsável designado (campos novos se o dono quiser).
6. Teto de 200 itens na lista, sem paginação.

## 7. Registro do desenvolvimento (backend)

Decisões tomadas na implementação, para o revisor e o dono:

1. Auditoria: ações existentes reaproveitadas (`CRIOU`, `ALTEROU`). Faltavam `CONCLUIU`, `REABRIU` e `EXCLUIU`, e o recurso `Lembrete`: entraram em `ACOES` e `RECURSOS` (a coluna `acao` é texto livre, sem CHECK). A linha nunca leva o título.
2. Concluir ou reabrir que não muda nada (já concluído, já aberto) não grava auditoria: a ação não aconteceu.
3. Regra de datas de Sao Paulo reaproveitada de `src/admissoes/painel.ts` (`diasAteInicio`, `faixaComecaAte`), importada direto; não houve refatoração do painel.
4. Relógio injetado por token `RELOGIO` (`src/lembretes/relogio.ts`): os unitários usam instante fixo; os e2e usam o relógio real e datas relativas a hoje em Sao Paulo.
5. `DELETE` de outro analista: 403 só depois de achar o lembrete no escritório; id de outro escritório ou inexistente = 404.
6. Migration: `20261204120000_lembrete`. Teste de limpeza `test/acesso-owner.ts` agora apaga `Lembrete` antes de `Admissao` e `Usuario`.

## 8. Pendências sugeridas (item 18 dos conectores)

Motor de pendências: uma sugestão por chave natural (origem + referência). O usuário aceita (vira `Lembrete` comum) ou dispensa. Sem notificação externa, sem agendador: a geração acontece sob demanda, quando a lista é lida.

### Modelo (tabela `PendenciaRegra`, migration `20261215160000_pendencia_regra`)
- `origem` (CHECK): hoje só `DOCUMENTO_VENCENDO`. Origem nova = entrada no CHECK (migration) + fonte nova + teste.
- `chave`: única por escritório e origem (`ON CONFLICT DO NOTHING`). Documento: `DOC:<documentoId>:<validade>`. Renovar a validade gera chave nova.
- `estado` (CHECK): `SUGERIDA`, `ACEITA`, `DISPENSADA`, `RESOLVIDA`. CHECKs garantem os campos de cada estado (ACEITA exige `lembreteId` e decisão; SUGERIDA não tem decisão nem `resolvidoEm`; RESOLVIDA exige `resolvidoEm`). `chave` não pode ser vazia.
- Referências opcionais com FK composta por escritório: `empresaClienteId`, `pessoaId`, `vinculoId`, `lembreteId`, `decididoPorId`.
- `titulo`: até 120 caracteres, **cifrado pelo app** (AAD `aadDe('PendenciaRegra','titulo',id,escritorioId)`), porque cita nome de pessoa como o título do Lembrete. Acima de 120 corta e marca com `...`.
- Sem `venceEm` mutável: a data vem do documento.

### Fontes (`src/lembretes/pendencias/`)
- Interface `FontePendencia { origem; coletar(escritorioId) }`. Devolve `ColetaPendencia { candidatos, completa }`.
- `completa = false` (teto da listagem atingido) cria o que veio, mas **não resolve** nada da origem: o que não veio não pode ser dado como resolvido.
- Fontes entram pela lista `PENDENCIA_FONTES` (multi-provider) no módulo. O motor (`PendenciasRegraService`) não conhece nenhuma fonte concreta.
- `FonteDocumentosVencendo`: documentos APROVADOS com validade em até 30 dias (`DocumentosVencendoService.listar`). Sem o módulo PESSOAS ligado, devolve nada e completa. Vínculo desligado ou documento sem validade saem da lista na próxima leitura.

### Rotas (`/lembretes/sugeridos`, ADMIN e ANALISTA, `Cache-Control: no-store`)
- `GET /lembretes/sugeridos?estado=`: padrão `SUGERIDA`. Estados válidos: os quatro acima (outro valor = 400). Resposta: `{ itens, total, ilegiveis }`, até 100 itens, ordenados por vencimento. `ilegiveis` conta linhas cujo título não decifra: essas linhas saem da lista e geram log JSON `pendencia_ilegivel` (origem e id, sem dado pessoal). Antes de listar, sincroniza as fontes.
- `POST /lembretes/sugeridos/:id/aceitar`: recibo `{ pendenciaId, estado: 'ACEITA', lembrete: { id, titulo, venceEm } }`.
- `POST /lembretes/sugeridos/:id/dispensar`: recibo `{ pendenciaId, estado: 'DISPENSADA', decididoEm }`.
- Erros: 400 id que não é UUID ou `estado` inválido; 401 sem sessão; 404 `nao encontrado` (id inexistente ou de outro escritório); 409 `pendencia ja decidida` (já aceita, dispensada ou resolvida; também quando o UPDATE da decisão não atinge exatamente uma linha).
- Rota própria `lembretes/sugeridos`, declarada em controller separado: não cai em `:id` de `/lembretes` (teste e2e).

### Geração sob demanda e idempotência
- Cada leitura coleta as fontes **fora** da transação de escrita e depois grava numa transação do escritório.
- Criação: `INSERT ... ON CONFLICT DO NOTHING` pela chave. Leituras concorrentes não duplicam nem falham.
- Resolução: só `SUGERIDA` vira `RESOLVIDA`, e só com coleta completa.
- Reabertura: `RESOLVIDA` volta a `SUGERIDA` (limpa `resolvidoEm`) quando a mesma chave reaparece na fonte. `ACEITA` e `DISPENSADA` nunca voltam a `SUGERIDA` e nunca são duplicadas.
- Por que sob demanda (decisão D5, aceita): sem agendador e sem fila, coerente com "sem RabbitMQ". Custo: a pendência só aparece quando alguém abre a lista.

### Aceite e dispensa
- Aceite numa transação só: trava a linha (`SELECT ... FOR NO KEY UPDATE`), exige `SUGERIDA`, cria o `Lembrete` pelo mesmo caminho de `POST /lembretes` (regra e auditoria reaproveitadas, sem duplicar), e marca `ACEITA` com `lembreteId`, `decididoPorId` e `decididoEm`. Falha em qualquer passo desfaz tudo (teste de falha injetada nos dois passos).
- Duplo clique ou aceite concorrente: um 200, um 409, um lembrete só.
- Dispensa: mesmo trava e mesma regra, vira `DISPENSADA`. Some da lista padrão e não volta enquanto a chave for a mesma.
- Identidade (`usuarioId`, `escritorioId`) sempre do token.

### Auditoria
- Aceite: `CRIOU` em `Lembrete` (o da criação normal) e `ALTEROU` em `PendenciaRegra`.
- Dispensa: `ALTEROU` em `PendenciaRegra`.
- Geração (sincronização) não audita: é efeito de leitura, sem decisão humana.
- Recurso novo `PendenciaRegra` entrou no conjunto fechado de recursos (com teste). Sem valor de campo na trilha.

### Grants do papel do app (`praxis_rh_app`)
- `SELECT` e `INSERT` na tabela. **Sem `DELETE`.**
- `UPDATE` só em `estado`, `lembreteId`, `decididoPorId`, `decididoEm` e `resolvidoEm`. Origem, chave, título, vencimento e referências não mudam pelo app.
- RLS `tenant_isolation` (ENABLE + FORCE), como as outras tabelas de escritório.

### Limitações aceitas (não redescobrir)
- Título é fixo na criação: "vence em" não vira "venceu em" depois que a data passa. Se o dono quiser, a sincronização passa a atualizar o título das SUGERIDAS.
- Documento renovado: a sugestão antiga fica `RESOLVIDA` e a nova aparece como `SUGERIDA`, com nova chave. Se a validade voltar à anterior (A -> B -> A), a pendência de A reabre com o mesmo id.
- Lembrete ligado a pendência aceita não se apaga: `DELETE /lembretes/:id` responde 409 `lembrete veio de uma sugestao: conclua em vez de apagar` (decisão do dono, opção A). Lembrete comum continua apagando (204).
- Lista com mais de 100 pendências: `total` mostra a contagem real, mas só 100 itens vêm na resposta. Sem paginação nesta versão.
- Falha de rede depois do COMMIT do aceite: o cliente deve reconsultar `GET /lembretes/sugeridos` (ou `?estado=ACEITA`), não repetir o POST. Repetir dá 409 de qualquer forma.

### Fora deste item
- Notificação externa (e-mail, push) para pendência: fora.
- Outras origens (obrigação, folha não fechada, afastamento sem benefício): fontes futuras, cada uma com a sua.
- Tela da aba "sugeridos" no front: fora deste backend.
