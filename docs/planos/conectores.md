# Conectores (itens entre módulos)

Detalhe: `docs/superpowers/specs/2026-12-07-conectores-backend-design.md`, plano `2026-12-09-conectores-onda0.md`.
Planos novos (2026-12-16): [onda 1, Ponto para a Folha](../superpowers/plans/2026-12-16-conectores-onda1-ponto-folha.md), [onda 1, afastamento, reflexo e Início](../superpowers/plans/2026-12-16-conectores-onda1-afastamento-reflexo-inicio.md) e [onda 2](../superpowers/plans/2026-12-16-conectores-onda2.md). Estado conferido no código em 2026-12-16.

| Item | Descrição | Estado |
|---|---|---|
| 9 | Estabilidade de maternidade | Pronto |
| 13 | Documentos que vencem | Pronto (integrado; origem `DOCUMENTO_VENCENDO` no motor) |
| 14 | Alteração contratual como evento (`VinculoAlteracao`) | Pronto |
| 17 | Perfil contábil da empresa | Pronto |
| 18 | Lembretes por regra (`PendenciaRegra`) | Pronto |
| 8a | Aviso prévio como objeto | Pronto (produção) |
| 16a | Formulário do candidato por perfil de módulo | Pronto (produção) |
| 16b | Mestre de folha a partir da admissão | Pronto (integrado e em produção na v0.5.6; pendência `FOLHA_MESTRE_INCOMPLETO`) |
| 15 | Perfil 360 (`GET /pessoas/:id/panorama`) | Backend pronto; sem tela (projeto próprio) |
| 4 | Teto mensal de HE | **Plano:** o código só tem o limite da faixa de 50% (`limiteHeMensalMinutos`); falta teto e pendência. Decisão do dono |
| 5 | Hora noturna reduzida | Quase pronto: parâmetros e soma noturna existem; falta a leitura "como a folha vê" |
| 2 | Período travado | **Plano:** ausência em mês fechado já dá 409; batida de Ponto em mês fechado grava calada |
| 1 | Banco x pagar | **Plano:** só existe o saldo; falta o destino por competência. Decisão do dono |
| 6 | Afastamento INSS do atestado | **Plano revisado:** o DP já tem `Afastamento` e a pendência `ATESTADO_SOMA`; a lacuna é a Folha não ler o `Afastamento` |
| 7 | Reflexo antes de aprovar | **Plano:** nada existe |
| 10 | Folha por empresa no Início | **Plano:** `GET /inicio` não conhece a folha |
| 11 | Calendário de obrigações | **Plano:** nada existe; datas dependem do contador |
| 12 | Custo no Início | **Plano:** só existe o custo anual (`custos.service.ts`) |
| 3 | Drill-down do holerite | **Plano:** `FolhaVerba` não guarda origem |
| 8b | Ausências do aviso | **Plano:** a consolidação não lê o `AvisoPrevio` |

Decisões do dono que bloqueiam tasks estão no topo de cada plano (itens 4, 1, 6, 10, 11, 12, 8b).
