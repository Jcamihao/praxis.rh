# Admissões

Detalhe: `docs/superpowers/specs/2026-12-01-r1-fluxo-design.md`, `docs/CONTRATO-R1.md`, `docs/CONTRATO-R2.md`, `docs/CONTRATO-ADMISSOES-FIDELIDADE.md`.

## Pronto
- **R0** base de segurança (plano `2026-11-16-r0-base.md`).
- **R1** fluxo: empresas, modelos de documentos, pessoa cifrada, admissão, link do candidato, conferência (plano `2026-12-01-r1-fluxo.md`).
- **R2** exportação (plano `2026-12-03-r2-exportacao.md`).
- **R3 MinIO** armazenamento de arquivos (plano `2026-12-03-minio.md`).
- **Telas:** analista (`2026-12-03-frontend-analista.md`) e candidato (`2026-12-04-front-candidato.md`).
- **Início e Configurações** de admissões, lembretes de admissão (somente armazenados, sem envio automático).
- **Conector 16a:** formulário do candidato por perfil de módulo (produção).
- **Conector 16b:** mestre de folha a partir da admissão (integrado na develop, fora de produção).

## Aberto
- Campos reais do candidato e lista real de documentos (hoje 7 tipos, suposição).
- Retenção dos documentos e revisão da política de privacidade antes de dado real.
- Envio automático de lembretes: depende de cron e do canal (WhatsApp fora de escopo por ora).

## Não verificado
- ~~Corrida real do `FOR NO KEY UPDATE`~~ — verificado em 2026-12-15: corrida cancelar × aprovar do último documento (`conferencia.e2e-spec`) e 4 POST simultâneos do mestre no mesmo vínculo (`folha-mestre-admissao.e2e-spec`, o create-only do 16b): um vencedor, zero linha duplicada, perdedor sem efeito.
- E2E com banco após a folha e o DP — verificado em 2026-12-15: 22 suites de admissão verdes na develop com o 16b e o perfil 360 (só `armazenamento-minio` fora do rodado — exige instância MinIO).
- Teste de carga — parcialmente: existe carga leve como suite (`carga-leve.e2e-spec`, rodar isolado): painel com 10 paralelos p95 ~180 ms no contêiner com teto, e o teto-hash (2 hashes por IP) devolve 503 com Retry-After acima do teto, como projetado. Carga real de produção segue não verificada: o hardware de teste é o gargalo declarado.
