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
- Ponto batido pelo colaborador: **bloqueado até validação jurídica** (Portaria MTP 671/2021; texto não conferido). Exige horário de servidor e origem nova.
- Portal do colaborador (ver `usuarios-e-acesso.md` e `backlog-produto.md`).
