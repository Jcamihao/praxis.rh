# Conectores entre módulos do pacote principal — design do backend

- Data: 2026-12-07
- Status: **aprovado pelo dono em 2026-12-07** ("deixa tudo dentro de um planejamento"). Backend primeiro; **nenhuma tela** entra neste plano — as telas (painel e área do colaborador) são projeto próprio posterior.
- Numeração dos itens = a conversa de 2026-12-07 (1–18). O módulo `FOLHA` tem design próprio: `2026-12-07-folha-backend-design.md`.

## 1. Porquê

O pacote principal hoje é uma coleção de módulos que funcionam lado a lado, não um dentro do outro: o dado morre na tela onde nasceu. As 18 ideias fecham conexões — a maioria entre Ponto/Ausências e a Folha, mais a base que a própria Folha consome (mestre, vigências, calendário, lembretes por regra). A falha fatal da validação ("o dado não chega ao sistema de folha sem redigitar") se fecha nos itens 16 e 17.

## 2. Decisões transversais

- **Nenhuma flag nova**: os conectores pertencem ao Starter Pack (9, 13, 14, 15, 17, 18, partes de 16) ou ao `FOLHA` (1–8, 10–12). Quem não assina folha recebe os conectores independentes e nada além.
- **Lembretes por regra (18) é o esqueleto compartilhado**: um gerador de pendência (`PendenciaRegra`) com origem tipada (obrigação vencendo, documento vencendo, folha não fechada, afastamento sem benefício). O Início (11, 10) e o Lembretes consomem do mesmo lugar; lembrete auto-gerado é sugestão na caixa, não notificação externa (contrato atual do módulo se mantém).
- **Padrão "vigência"**: alteração contratual (14), salário do mestre (folha) e jornada padrão da empresa (17) usam o mesmo formato `valor + desde até`, com leitura "como era na competência". Uma implementação, três consumos.
- **Contratos**: cada onda atualiza os `CONTRATO-*.md` afetados com decisões de lacuna; gates, auditoria, RLS e cifragem seguem o padrão do repo.

## 3. Onda 0 — independe da FOLHA (dá para executar em paralelo à fase A dela)

- **13. Documentos que vencem.** `validade?` no documento (Pessoa/Admissão), alerta no perfil com contagem, consulta `GET /pessoas/vencendo?dias=`, e origem nova no gerador de pendências (→ 18).
- **14. Alteração contratual como evento.** `VinculoAlteracao` com vigência (cargo, área, gestor, jornada), auditoria, e o vínculo lido "na competência" (fonte do histórico que a folha e o perfil 360 usam). PUT atual de vínculo passa a registrar a alteração em vez de sobrescrever calado.
- **17. Perfil contábil da empresa.** Campos novos em Empresa-Cliente: regime tributário (Simples ou não), grau de risco (RAT), sindicato/convenção padrão, jornada padrão (horas mensais, escala). A folha herda daqui o mestre (nada é calculado ainda); edição pelo admin, auditoria.
- **9. Estabilidade de maternidade.** Licença-maternidade registrada (Ausências) marca janela de 5 meses no vínculo; tentativa de desligar dentro da janela = 422 com aviso (bypass só para justa causa, com motivo obrigatório e auditoria pesada).
- **8a. Aviso prévio como objeto.** `AvisoPrevio` no vínculo (tipo trabalhado/indenizado, datas, projeção de dias/mês ou 2h/dia), criado em qualquer desligamento (folha ou Pessoas). O cálculo da rescisão é da folha; o registro e as datas são do Starter — a folha consome daqui.
- **18. Lembretes por regra.** Motor `PendenciaRegra` (origem, empresa, pessoa, vencimento, estado) + endpoints para listar/resolver; Lembretes ganha a aba "sugeridos" (aceitar dispensa a criação manual duplicada). Fontes iniciais: itens 13 e (na onda 1) folha/obrigações.
- **16a. Formulário do candidato por perfil de módulo.** O form público deixa de ser fixo: a empresa informa um perfil de campos (PESSOA; +FOLHA quando assinada: PIS, escolaridade, dependentes, banco/agência/conta, dados do CBO/sindicato), com minimização LGPD registrada (campo só entra se o módulo existe; cifra no destino). Token/limites/segurança inalterados.

## 4. Onda 1 — com a FOLHA fase A viva

- **1. Hora em banco × hora a pagar.** Na consolidação da competência, as horas do Ponto dividem em compensadas (banco), a pagar (HE com %) e excedentes ao teto — regra da convenção/perfil. O saldo gerencial do Ponto continua, mas passa a ter destino registrado por competência.
- **2. Período travado.** Competência consolidada/fechada congela o snapshot; ajuste de batida posterior marca "tardio — próxima folha" e nunca reabre folha fechada (mesma semântica do `FECHADA`/`REABRIR` da folha).
- **5. Hora noturna reduzida por parâmetro** no mestre/jornada; o mês do Ponto ganha a leitura "como a folha vê" (endpoint, não tela).
- **6. Afastamento INSS do atestado.** Atestado que soma >15 dias de um mesmo evento gera `AfastamentoInss` (datas, espécie informada) consumido pelo cindimento da folha + pendência "pedido de benefício" (18).
- **7. Reflexo antes de aprovar.** `POST /ausencias/pedidos/:id/estimativa-reflexo` → dedução INSS/VT/DSR estimada pela folha para o período (serviço de simulação; a tela usa depois).
- **16b. Gerar mestre de folha da admissão.** Admissão COMPLETA + FOLHA ativa → `POST /folha/mestres` pré-preenchido dos dados do candidato (16a) + perfil da empresa (17); o que faltar vira pendência "mestre incompleto" (18), não bloqueio do cadastro.
- **4. Teto mensal de HE** por vínculo (convenção/perfil): contagem no consolidado + pendência ao estourar.
- **10. Folha por empresa no Início** (campo novo no `GET /inicio` quando FOLHA): consolidada/calculada/não fechada por empresa; pendência vem do 18.

## 5. Onda 2 — FOLHA fase B

- **11. Calendário de obrigações.** Regras por empresa/mês (FGTS dia 20, DCTFWeb, aviso de férias 30 dias, homologação sindical quando convenção) alimentando 18 e o Início. Dados conferidos à época; tabela de obrigações como dado (mesma mecânica das tabelas legais).
- **12. Custo em dinheiro no Início** (HE do mês em R$, absentísmo %, rotatividade 12m) — leitura dos agregados da folha.
- **3. Drill-down do holerite.** Verba da linha guarda as origens (dias do Ponto, pedido de ausência, afastamento) com link interno `origemVinculoId/dia` — backend da navegação que a tela de área do colaborador vai percorrer.
- **8b. Ausências do aviso.** Dias/horas do aviso trabalhado (8a) entram automaticamente como ausência remunerada no Ponto/consolidação.
- **15. Perfil 360°.** Agregador `GET /pessoas/:id/panorama` (ponto do mês, pedidos, afastamentos, admissões, e depois holerites) — backend do hub; a tela é o projeto das telas.

## 6. Fora deste plano

- Telas de qualquer item (projeto próprio do dono).
- Tudo que dependa de eSocial/certificado (folha fase C), consignado, fornecedor de benefício, REP homologado.
- Preço/embalagem de assinatura (comercial; flag como hoje).

## 7. Ordem de execução proposta

Onda 0 inteira (1–2 sprints pequenos, sem risco para a folha) ∥ FOLHA-A → Onda 1 → FOLHA-B ∥ Onda 2. Cada item entra como demanda própria (branch do `develop`, gates por arquivo, contrato atualizado), nunca em lote.
