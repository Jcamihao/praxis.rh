# R2: exportação CSV e cobrança (design curto)

Data: 2026-12-03. Branch: `feat/r2-exportacao` (base `develop`, com o R1 já integrado). Estado: aguarda aprovação do dono. Spec de origem: `docs/SPEC.md` (R2; seção 6 itens 6 e 7). O que não foi conversado com o dono está marcado como **minha escolha**.

## Intenção e porquê

O analista precisa tirar uma admissão completa do sistema sem redigitar na folha, e cobrar o candidato sem sair do painel. O R1 já entrega dias até o início, painel do que falta e novo link (que revoga o anterior). O R2 acrescenta o que falta: **exportação CSV** com estado EXPORTADA, e a **contagem de links gerados**. O texto da mensagem de cobrança fica no front (spec); o backend só garante os dados que ele usa.

## Metas, não-metas e anti-metas

**Metas**
- Exportar uma admissão COMPLETA em CSV genérico; ela passa a EXPORTADA, com auditoria e limite por hora.
- Detalhe da admissão devolve `linksGerados` (contagem).
- Riscos do CSV em claro cobertos por teste e mutantes.

**Não-metas**
- Layout real da folha (Domínio); exportação em lote; e-mail ou WhatsApp automático; frontend.

**Anti-metas**
- Arquivo entregue sem a admissão ter sido marcada e auditada na mesma transação.
- CSV executar fórmula ao abrir no Excel; dado de outro escritório; cifra, hash ou token no arquivo.

## Constraints

Todas as restrições do R1 valem: RLS, composite FK, grants mínimos por coluna, cifra com AAD, auditoria só acrescenta, identidade do token autenticado, execução leve nesta máquina, Clean Architecture, Clean Code e SOLID.

## Abordagens

- **A. Rota única `POST /admissoes/:id/exportar`** devolve o CSV e, na mesma transação, marca EXPORTADA e audita. Escolhida: o arquivo só sai depois do commit, então não há exportação sem registro.
- B. Marcar EXPORTADA em uma rota e baixar em outra. Descartada: abre brecha entre marcar e baixar, e duas chamadas para uma ação.
- C. Gerar arquivo em fila assíncrona. Descartada: complexidade sem necessidade para uma admissão por vez.

## Desenho (minha escolha, salvo quando dito)

- **Quem exporta (proposto ao dono, ele aprovou fazer o que falta):** ADMIN e ANALISTA, módulo ADMISSAO.
- **Estado.** `EXPORTADA` entra na lista fechada, no CHECK da migration e em `ESTADOS_FINAIS`. Só vai para EXPORTADA a partir de COMPLETA. EXPORTADA não aceita cancelar, aprovar, marcar ilegível nem escrita do candidato (409 `admissao fechada`; no link público, `aberta=false`).
- **Baixar de novo.** Admissão já EXPORTADA pode ser baixada de novo (o analista pode perder o arquivo), sem mudar estado. Cada download conta no limite e é auditado.
- **Colunas do CSV:** empresa, nome, CPF, RG, nascimento, endereço, telefone, cargo, data de início. Uma linha por admissão, UTF-8 com BOM para o Excel, cabeçalho fixo, vírgula, fim de linha CRLF (RFC 4180).
- **Banco.** Migration: CHECK de status com EXPORTADA; colunas `exportadoEm` e `exportadoPorId` (FK composta) em `Admissao`, com grant mínimo. Recibo da gravação: resposta de erro 409 se o estado não permite; o arquivo só sai após o commit.
- **Riscos cobertos.**
  1. Injeção de fórmula: célula que começa com `=`, `+`, `-`, `@`, tab ou CR recebe apóstrofo na frente; aspas, vírgula e quebra de linha são escapadas.
  2. Limite: 30 exportações por usuário por hora, em memória, reaproveitando `LimiteTentativasService` (uma instância, como o login). Resposta 429 com `Retry-After`.
  3. Auditoria na mesma transação (falha fechada): ação nova `EXPOROU` no recurso `Admissao`.
  4. Cabeçalhos: `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`. Nome do arquivo sem dado pessoal (`admissao-<id>.csv`).
  5. Pessoa só decifrada em memória, com o escritório do token; erro nunca ecoa valor.
  6. Concorrência: `FOR NO KEY UPDATE` na admissão; duas exportações simultâneas não gravam dois estados.
  7. Dado ausente (candidato incompleto não chega aqui): campo vazio vira célula vazia.
- **Contagem de links.** `linksGerados` no detalhe: `count` de `LinkCandidato` da admissão. Sem coluna nova.
- **Documentos.** `docs/CONTRATO-R2.md` (rota, erros, cabeçalhos) e um parágrafo em `docs/TELAS-R2.md` (botão exportar, aviso de dado em claro, contador de links).

## Testes

Unitário do gerador CSV (escape, fórmula, BOM, CRLF), do serviço e do limite. E2E: fluxo COMPLETA → EXPORTADA, isolamento entre escritórios, 409 em estados errados, 429 no limite, auditoria, grants. Mutantes e revisão sonnet (item sensível: dado pessoal em claro). Fusos UTC, America/Sao_Paulo, Asia/Tokyo (data de início e nascimento).

## Para o construtor

Nomes de arquivos e classes, formato exato das mensagens, divisão em módulos, nome do arquivo de migration.

## Decisões abertas do dono

Layout real da folha (exportador futuro); retenção do CSV baixado (fica fora do sistema, na máquina do analista).
