-- M2 da mensageria: e-mail do candidato em Pessoa (link de admissao e lembretes por Resend).
-- Texto simples como `telefone` (decisao da spec: so dados realmente sensiveis sao cifrados).

-- AlterTable
ALTER TABLE "Pessoa" ADD COLUMN     "email" TEXT;

-- Runtime passa a poder gravar a coluna (o resto de Pessoa segue com os grants de 20261201110000).
GRANT UPDATE ("email") ON "Pessoa" TO praxis_rh_app;
