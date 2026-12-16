# Pessoas, Férias e Ponto

Detalhe: `docs/CONTRATO-PESSOAS.md`, `docs/CONTRATO-FERIAS.md`, `docs/CONTRATO-PEDIDOS-AUSENCIA.md`, `docs/CONTRATO-PONTO.md`, `docs/CONTRATO-INDICADORES*.md`, `docs/CONTRATO-PAINEL-INICIO.md`, `docs/CONTRATO-R3-BUSCA.md`.

## Pronto
- Pessoas e vínculos (inclui aviso prévio, conector 8a), busca e painel.
- Férias e ausências: lançamento, pedidos (aprovar, recusar, desfazer), saldos, calendário, resumo.
- Ponto: registro manual interno, banco de horas gerencial, jornada, feriados, pendências. **Não é REP.**
- Indicadores e painel de Início.

## Pronto na develop (fora de produção)
- **Perfil 360** (conector 15): backend integrado na develop (`GET /pessoas/:id/panorama`, merge `388bec8`), fora de produção, sem tela.

## Aberto
- Ponto batido pelo colaborador: **bloqueado até validação jurídica** (Portaria MTP 671/2021). O texto foi conferido em 2026-12-16 (`docs/pesquisas/2026-12-16-portaria-671-2021-ponto-colaborador.md`): caminhos possíveis mapeados (não-REP administrativo — o estado de hoje; REP-P completo com INPI/atestado técnico/certificado ICP-Brasil A1 por estabelecimento/livro-razão imutável; REP-A condicionado a CCT vigente; registro por exceção — CLT 74 § 4º, até 20 empregados, limiar dado pela Lei 14.420/2022). A escolha — e se a Praxis assume o Atestado do art. 89 — é do dono com o advogado, não do código.
- Portal do colaborador (ver `usuarios-e-acesso.md` e `backlog-produto.md`).
