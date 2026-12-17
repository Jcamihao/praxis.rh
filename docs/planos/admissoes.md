# Admissões

Índice: [PLANOS.md](../PLANOS.md). Estado em 2026-12-17.

Detalhe: `docs/superpowers/specs/2026-12-01-r1-fluxo-design.md`, `docs/CONTRATO-R1.md`, `docs/CONTRATO-R2.md`, `docs/CONTRATO-ADMISSOES-FIDELIDADE.md`.

**Pronto:** R0 base de segurança; R1 fluxo (empresas, modelos de documentos, pessoa cifrada, admissão, link do candidato, conferência); R2 exportação; R3 MinIO; telas do analista e do candidato; Início e Configurações de admissões; lembretes de admissão (só armazenados, sem envio automático); conector 16a (formulário do candidato por perfil de módulo, produção).

**Pronto na develop:** conector 16b (mestre de folha a partir da admissão); textos do candidato e dos sugeridos conforme o design novo (etapa 6 do front).

**Aberto:** campos reais do candidato e lista real de documentos (hoje 7 tipos, suposição); retenção dos documentos e revisão da política de privacidade antes de dado real; envio automático de lembretes (depende de cron e do canal; WhatsApp fora de escopo por ora).

**Verificado em 2026-12-15:** corrida real do `FOR NO KEY UPDATE` (cancelar x aprovar o último documento; 4 POST simultâneos do mestre: um vencedor, zero duplicata); 22 suites de admissão verdes na develop (só `armazenamento-minio` fora, exige MinIO); carga leve (p95 ~180 ms com 10 paralelos; teto-hash devolve 503 com Retry-After).

**NÃO verificado:** carga real de produção (o hardware de teste é o gargalo).
