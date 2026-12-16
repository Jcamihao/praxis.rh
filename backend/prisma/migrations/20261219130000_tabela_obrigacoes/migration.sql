-- Calendario de obrigacoes trabalhistas como dado (tabela OBRIGACOES, nacional: escritorioId NULL).
-- So carga inicial, feita pelo dono (migration). O runtime so le (grant SELECT do praxis_rh_app).
-- Datas de producao so valem depois de conferidas com o contador. Retificacao: nova linha com
-- "de" novo e "ate" da anterior fechado no dia anterior (mesma mecanica de tabelas legais).
-- Homologacao sindical fica fora da v1.
--
-- FGTS: dia 20 do mes seguinte. DCTFWeb: dia 15 do mes seguinte. Aviso de ferias: 30 dias antes do gozo.

INSERT INTO "TabelaLegal" ("id", "escritorioId", "tipo", "de", "ate", "parametros") VALUES
  ('tabelalegal-obrigacoes-2026', NULL, 'OBRIGACOES', '2026-01-01', NULL,
   '{"obrigacoes": [
      {"codigo": "FGTS", "rotulo": "Recolhimento do FGTS", "regra": {"tipo": "DIA_DO_MES_SEGUINTE", "dia": 20}},
      {"codigo": "DCTFWEB", "rotulo": "Entrega da DCTFWeb", "regra": {"tipo": "DIA_DO_MES_SEGUINTE", "dia": 15}},
      {"codigo": "AVISO_FERIAS", "rotulo": "Aviso de ferias ao empregado", "regra": {"tipo": "DIAS_ANTES_DO_GOZO", "dias": 30}}
    ]}');
