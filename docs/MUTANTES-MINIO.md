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

## E2E real do MinIO (2026-12-03, conferido pelo agente principal)

- Imagem: `cgr.dev/chainguard/minio:latest`, digest `sha256:33c0bd052ced…cfcf7` (abreviado; o completo se lê com `docker image inspect`), MinIO `RELEASE.2026-11-23T00-10-37Z` (go1.27.4). A imagem oficial `minio/minio` não existe mais no Docker Hub (API devolve "object not found") e o quay.io recusa acesso anônimo. Autorizada pelo dono ("1").
- Contêineres descartáveis: Postgres 16 na 5437 e MinIO em 127.0.0.1:9100 (`--read-only`, `--tmpfs /data`, 256 MB, 0,5 CPU), credenciais geradas na hora. Derrubados ao fim de cada rodada; 5437 e 9100 sem listener.
- `armazenamento-minio.e2e-spec.ts` (config serial): 13 de 13 em UTC, 13 de 13 em Asia/Tokyo e 13 de 13 em cada uma de 5 execuções em America/Sao_Paulo. Sem intermitência em 7 execuções.
- Código real do MinIO para chave inexistente em `getObject`: `NoSuchKey`.
- Regressão com `PRAXIS_RH_ARMAZENAMENTO=minio` (UTC): publico 36, conferencia 20, exportacao 25, admissoes 18. Após publico, 36 objetos no bucket.
- Prova de que o modo minio é de fato usado: com `MINIO_BUCKET` inexistente o boot de publico falha com "MINIO_BUCKET aponta para bucket inexistente".

## NÃO verificado

- Mutantes sobre o e2e do MinIO e revisão independente (sonnet) dos testes e2e novos.
- Repetição 15 ou 30 vezes (feitas 7 execuções).
- Assinatura da imagem Chainguard (cosign ausente).
- Retenção, backup e rotação de credenciais do bucket de produção; MinIO real de produção (TLS, versão fixada).
