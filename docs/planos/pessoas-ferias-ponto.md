# Pessoas, Férias e Ponto

Detalhe: `docs/CONTRATO-PESSOAS.md`, `docs/CONTRATO-FERIAS.md`, `docs/CONTRATO-PEDIDOS-AUSENCIA.md`, `docs/CONTRATO-PONTO.md`, `docs/CONTRATO-INDICADORES*.md`, `docs/CONTRATO-PAINEL-INICIO.md`, `docs/CONTRATO-R3-BUSCA.md`.

## Pronto
- Pessoas e vínculos (inclui aviso prévio, conector 8a), busca e painel.
- Férias e ausências: lançamento, pedidos (aprovar, recusar, desfazer), saldos, calendário, resumo.
- Ponto: registro manual interno, banco de horas gerencial, jornada, feriados, pendências. **Não é REP.**
- Indicadores e painel de Início.

## Pronto na develop (fora de produção)
- **Perfil 360** (conector 15): backend integrado na develop (`GET /pessoas/:id/panorama`, merge `388bec8`), fora de produção, sem tela.
- **Registro por exceção** (caminho C da pesquisa 671, merge `d5722cd`): config por empresa (`GET/PUT /ponto/excecao/:empresaId`, só ADMIN) com gate de 20 ativos ao ativar e em toda leitura, declaração do acordo que autoriza obrigatória, espelho do mês (`.../dias?mes=`) com dias rotulados (presumido/feriado/descanso/afastamento/ausência/marcado) e pendências que respeitam a presunção. Backend; sem tela.

## Aberto
- Ponto batido pelo colaborador (caminhos A/B da pesquisa 671): **bloqueado até validação jurídica** (Portaria MTP 671/2021). O texto foi conferido em 2026-12-16 (`docs/pesquisas/2026-12-16-portaria-671-2021-ponto-colaborador.md`): o caminho C (registro por exceção, CLT 74 § 4º, até 20 empregados) saiu do papel e está na develop; REP-P completo (INPI/atestado técnico/certificado ICP-Brasil A1 por estabelecimento/livro-razão imutável) e REP-A (condicionado a CCT vigente) seguem sendo produto novo — a escolha, e se a Praxis assume o Atestado do art. 89, é do dono com o advogado, não do código.
- Portal do colaborador (ver `usuarios-e-acesso.md` e `backlog-produto.md`).
