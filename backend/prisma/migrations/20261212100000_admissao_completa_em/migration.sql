-- Tempo da admissao (docs/CONTRATO-INDICADORES-TEMPO.md): quando a admissao ficou COMPLETA.
-- Gravada uma vez, por recalcularEstado, na mesma instrucao que muda o status. Nula em admissoes antigas.

-- AlterTable
ALTER TABLE "Admissao" ADD COLUMN "completaEm" TIMESTAMP(3);

-- Privilegios do runtime (praxis_rh_app): SELECT ja cobre a coluna nova (grant de tabela); UPDATE e por coluna.
GRANT UPDATE ("completaEm") ON "Admissao" TO praxis_rh_app;
