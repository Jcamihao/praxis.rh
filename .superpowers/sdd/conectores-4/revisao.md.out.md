# Revisão item 4 (sonnet, só leitura)

1. MÉDIA frontend/src/app/funcionalidades/dp/dominio/pendencia.ts:1-10,58; destino-pendencia.ts:56; secao-sugeridos-dp.ts:43. FOLHA_TETO_HE falta nas listas do front (origens, rótulo, ícone, switch sem default em destinoDaPendencia). Backend passa a emitir a origem: rótulo e ícone ficam undefined na caixa. Correção: adicionar 'FOLHA_TETO_HE' nas 3 listas (rótulo "Horas extras acima do teto", destino null) antes do deploy. Fora do escopo "backend só": avisar o dono.
2. MÉDIA PATCH aplicarCorrecao (entrada.ts:232-254) não recalcula minutosHeAcimaDoTeto; o campo ainda é editável (CAMPOS_EDITAVEIS = CAMPOS_MINUTOS, entrada.ts:69). Veredito ponto 2: limitação aceitável, não bug. O snapshot não guarda o teto, e a correção manual é decisão do analista. Só refazer o consolidado recalcula. Correção mínima: documentar no relatório/handoff. Opcional: tirar o campo de CAMPOS_EDITAVEIS (hoje o analista pode zerar à mão e a pendência some).
3. BAIXA backend/test/folha-teto-he.e2e-spec.ts: não testa PUT com tetoHeMensalMinutos: null (limpar) nem teto 0 ponta a ponta. @Type(()=>Number) com null: não verifiquei se class-transformer preserva null (Number(null)=0 viraria teto 0 e geraria pendência indevida). Correção: um teste e2e de PUT null seguido de GET esperando null.
4. BAIXA consolidacao-ponto.spec.ts:288+: nada exercita consolidarPonto com tetoHeMensalMinutos (a ligação consolidacao-ponto.ts:260 só é morta pelo e2e). Mutante "ligação trocada por 0" sobrevive no unit. Correção: 1 teste de consolidarPonto com teto 60 e HE 150 esperando 90 e minutosHe50 intacto. Idem competencias.service.spec.ts:78 só passa null (select sem o campo só o e2e pega).
5. BAIXA consolidacao-ponto.ts:303-310: mutante 1 do contrato (> por >=) é equivalente com Math.max(0, total - teto): (480,480) dá 0 nos dois. Registrar como equivalente, não sobrevivente.
6. BAIXA mestre-dto.ts:169-175: max 44640 (31 dias) contra limiteHeMensalMinutos max 20000. Coerente com o contrato; teto < limite de 50% não tem interação (independentes, só conta) mas não está documentado. Correção: 1 linha no relatório.

Verificado OK:
- excedenteDoTeto: null=0, teto 0 vale, igual ao teto = 0 (consolidacao-ponto.ts:303). HE pago (minutosHe50/100) intacto, calculado antes e separado (:257-263).
- minutosHeAcimaDoTeto em CAMPOS_MINUTOS, snapshotZerado, snapshotValido; ausente = 0 via comTetoPadrao (entrada.ts:172-195); contagem de chaves bate porque o campo é injetado antes.
- Fonte: filtro JSON path+gt ok; chave TETOHE:vinculo:ano-mm estável; tenant.run + escritorioId (RLS); FOLHA desligada devolve vazio; take 201 e completa=false; prazo = último dia UTC + 5, clamp no hoje, sem dependência de fuso (Date.UTC e diaCivil em UTC); título só com nome (mesmo padrão da fonte anterior); FECHADA excluída.
- Registro: lembretes.module.ts (providers, factory, inject na ordem certa) e tipos.ts. CHECK da migration 20261220121000 é igual ao anterior (20261219120000) mais FOLHA_TETO_HE, nenhuma origem perdida. Único outro lugar com a lista fora do backend: o frontend (item 1).
- Migration 20261220120000: aditiva, coluna nullable sem default, GRANT UPDATE por coluna (mesmo padrão de 20261211030000/20261211050000). RLS não afetada (coluna em tabela existente).
- Auditoria: mestres.service.ts:400 registra ALTEROU/CRIOU do mestre inteiro; dado não sensível (minutos), não cifrado.
- Clean Code/Architecture: regra em função pura em folha/regras/, fonte espelha FonteMestreIncompleto, sem duplicação relevante (rotuloCompetencia/prazoDaCompetencia locais ok).

Sem problemas em: pontos 1, 4 (migrations), 5 (limite e auditoria), 7, fonte, registro backend.

NÃO verificado: execução de testes/e2e (proibido); comportamento de @Type(Number) com null; efeito real da origem desconhecida na tela (só li o código); nenhuma migration aplicada em banco.
