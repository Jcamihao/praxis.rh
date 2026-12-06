-- Exportacao da admissao em CSV (R2, Task 1): estado EXPORTADA e quem exportou e quando.
-- Estado final: calcularStatus nao muda mais a admissao (ESTADOS_FINAIS). Regra no app, CHECK aqui.

-- AlterTable: EXPORTADA entra na lista fechada de status.
ALTER TABLE "Admissao" DROP CONSTRAINT "Admissao_status_check";
ALTER TABLE "Admissao" ADD CONSTRAINT "Admissao_status_check" CHECK ("status" IN ('AGUARDANDO_CANDIDATO', 'EM_CONFERENCIA', 'COMPLETA', 'EXPORTADA', 'CANCELADA'));

-- AlterTable: quando e por quem a admissao foi exportada. Os dois sao nulos ou preenchidos juntos.
ALTER TABLE "Admissao" ADD COLUMN "exportadoEm" TIMESTAMP(3),
ADD COLUMN "exportadoPorId" TEXT;

ALTER TABLE "Admissao" ADD CONSTRAINT "Admissao_exportado_coerente_check" CHECK (("exportadoEm" IS NULL) = ("exportadoPorId" IS NULL));

-- AddForeignKey: o usuario que exportou e do mesmo escritorio da admissao.
ALTER TABLE "Admissao" ADD CONSTRAINT "Admissao_exportadoPorId_escritorioId_fkey" FOREIGN KEY ("exportadoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios do runtime (praxis_rh_app): UPDATE na coluna status passa a incluir a exportacao.
REVOKE UPDATE ("status") ON "Admissao" FROM praxis_rh_app;
GRANT UPDATE ("status", "exportadoEm", "exportadoPorId") ON "Admissao" TO praxis_rh_app;
