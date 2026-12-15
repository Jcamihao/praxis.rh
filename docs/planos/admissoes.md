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
Corrida real do `FOR NO KEY UPDATE`; teste de carga; e2e com banco após a folha e o DP.
