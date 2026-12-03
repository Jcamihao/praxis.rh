# Mutantes do armazenamento no MinIO (R3, Task 4)

Data: 2026-12-03. Conferido por: agente dev (Haiku 5.5), sem revisor ainda. Um mutante por vez, um arquivo de teste por vez, restaurado com `git checkout --` (arquivos versionados) ou cópia de volta (arquivo novo).

## Resultado

| ID | Mutante | Arquivo alterado | Spec que rodou | Resultado |
|----|---------|------------------|----------------|-----------|
| M1 | envia bytes sem cifrar (o objeto guarda o PDF em claro) | armazenamento-minio.ts | armazenamento-minio.spec.ts | morto (3 falhas) |
| M2 | sem AAD (cifra e decifra com AAD vazio) | armazenamento-minio.ts | armazenamento-minio.spec.ts | morto (15 falhas) |
| M3 | create antes de colocar (linha antes do objeto) | armazenamento-minio.ts | armazenamento-minio.spec.ts | morto (2 falhas) |
| M4 | apagar também remove o objeto | armazenamento-minio.ts | armazenamento-minio.spec.ts | morto (1 falha) |
| M5 | ler devolve null com linha e objeto ausente | armazenamento-minio.ts | armazenamento-minio.spec.ts | morto (2 falhas) |
| M6a | escritorioId fora do where de ler | armazenamento-minio.ts | armazenamento-minio.spec.ts | morto (8 falhas) |
| M6b | escritorioId fora da chave do objeto | armazenamento-minio.ts | armazenamento-minio.spec.ts | morto (1 falha) |
| M7 | local errado (linha nasce POSTGRES) | armazenamento-minio.ts | armazenamento-minio.spec.ts | morto (5 falhas) |
| M8 | limpeza apaga objeto novo (sem idade mínima) | limpar-orfaos.ts | limpar-orfaos.spec.ts | morto (2 falhas) |
| M9 | limpeza apaga objeto com linha | limpar-orfaos.ts | limpar-orfaos.spec.ts | morto (2 falhas) |
| M10 | sem checar o bucket no boot | objetos-minio.ts | objetos-minio.spec.ts | morto (3 falhas) |

- Sobreviventes: nenhum.
- Equivalentes: nenhum identificado.
- Observação: o plano lista 9 mutantes, mas um deles agrupa "where ou chave" (M6a e M6b), e M1 foi feito como envio sem cifrar (efeito da ordem errada), não como troca de linhas. Total rodado: 11 variantes.
- Incidente de execução: a restauração de M8 e M9 falhou (`git checkout` não reverte arquivo não versionado). Os dois foram refeitos do zero com cópia de volta, e os números acima são dessa rodada. Os mutantes M1 a M7 e M10 foram restaurados com `git checkout` e conferidos com `git status`.

## Linha de base (sem mutante)

- armazenamento-minio.spec.ts: 18 de 18
- objetos-minio.spec.ts: 17 de 17
- limpar-orfaos.spec.ts: 5 de 5 (TZ UTC, America/Sao_Paulo e Asia/Tokyo)

## NÃO verificado

- E2E real do MinIO (`backend/test/armazenamento-minio.e2e-spec.ts`): NÃO escrito nem rodado. A imagem `minio/minio` não foi baixada: o Docker Hub recusou o pull (repositório sem acesso anônimo). Duas imagens alternativas foram tentadas; a execução de uma delas foi bloqueada pelo classificador de permissões, e não houve tentativa de contorno.
- Ida e volta contra MinIO real, leitura de objeto copiado para outro escritório com o cliente real, código de erro real do MinIO para chave inexistente (NoSuchKey ou NotFound), `lastModified` real do `listObjectsV2`.
- Falha injetada real entre o envio do objeto e o insert, com órfão e limpeza ponta a ponta.
- Upload do candidato e leitura pelo analista com `PRAXIS_RH_ARMAZENAMENTO=minio`.
- Boot real com bucket inexistente e com endpoint inválido (cobertos só por teste unitário com cliente falso).
- Execução real de `armazenamento:limpar-orfaos` contra bucket e banco (só a checagem sem variáveis, que sai com mensagem clara).
- Repetição de testes intermitentes (15 ou 30 vezes).
- Revisão independente (sonnet) e mutantes sobre os testes e2e.

## Tentativa de E2E do MinIO (2026-12-03, segunda rodada)

- Imagem autorizada pelo dono (via coordenador): `cgr.dev/chainguard/minio:latest`.
- Digest (conferido com `docker image inspect`, sem executar): `sha256:33c0bd052ced5ed23feb802e08c43dc241129ceeccec4182be87fdfb7cccfcf7`, criada em 2026-12-03T13:06:31Z, título `minio`, vendor Chainguard.
- **Versão do MinIO: NÃO obtida.** Dois comandos que executariam a imagem (`--version` em contêiner `--rm` e a subida do contêiner de teste) foram bloqueados pelo classificador de permissões do Claude Code. Não houve tentativa de contorno.
- Consequência: nenhum e2e do MinIO rodou nesta rodada. Postgres 5437 e MinIO 9100 não foram subidos. Portas 5437 e 9100 sem listener ao fim (conferido com `ss -ltn`).
- Pendente para retomar: permissão explícita do dono para executar a imagem autorizada, ou outra decisão dele.
