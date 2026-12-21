-- Ferias coletivas: no maximo uma ausencia ativa (nao cancelada) por vinculo e campanha.
-- Indice novo sobre tabela existente, sem alterar dado. Rede de seguranca do aplicar (que ja serializa por trava).
CREATE UNIQUE INDEX "Ausencia_coletiva_vinculo_campanha_key" ON "Ausencia"("feriasColetivasId", "vinculoId")
  WHERE "origem" = 'COLETIVA' AND "situacao" <> 'CANCELADA';
