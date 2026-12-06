-- Pedidos de ausencia (aceitar e recusar): situacao ganha PEDIDA e RECUSADA; origem separa pedido de lancamento direto.
-- Pedido nasce PEDIDA (origem PEDIDO) e so conta para sobreposicao e fracionamento depois de aprovado (PREVISTA ou REGISTRADA).
-- decididoPorId/decididoEm: nulos ate a decisao (os dois juntos ou nenhum). motivoRecusa: cifrado pelo app
-- (AAD aadDe('Ausencia', 'motivoRecusa', id, escritorioId)). Ver docs/CONTRATO-PEDIDOS-AUSENCIA.md.

-- DropCheck: CHECK de situacao ampliado com PEDIDA e RECUSADA.
ALTER TABLE "Ausencia" DROP CONSTRAINT "Ausencia_situacao_check";
ALTER TABLE "Ausencia" ADD CONSTRAINT "Ausencia_situacao_check" CHECK ("situacao" IN ('PEDIDA', 'PREVISTA', 'REGISTRADA', 'CANCELADA', 'RECUSADA'));

-- AlterTable: origem (linhas atuais ficam DIRETA), decisao e motivo da recusa.
ALTER TABLE "Ausencia" ADD COLUMN "origem" TEXT NOT NULL DEFAULT 'DIRETA';
ALTER TABLE "Ausencia" ADD COLUMN "decididoPorId" TEXT;
ALTER TABLE "Ausencia" ADD COLUMN "decididoEm" TIMESTAMP(3);
ALTER TABLE "Ausencia" ADD COLUMN "motivoRecusa" TEXT;

-- CHECKs: origem valida; decisao completa ou ausente; pedido pendente ou recusado so existe com origem PEDIDO.
ALTER TABLE "Ausencia" ADD CONSTRAINT "Ausencia_origem_check" CHECK ("origem" IN ('DIRETA', 'PEDIDO'));
ALTER TABLE "Ausencia" ADD CONSTRAINT "Ausencia_decisao_check" CHECK (("decididoPorId" IS NULL) = ("decididoEm" IS NULL));
ALTER TABLE "Ausencia" ADD CONSTRAINT "Ausencia_pedido_check" CHECK ("situacao" NOT IN ('PEDIDA', 'RECUSADA') OR "origem" = 'PEDIDO');

-- AddForeignKey: quem decidiu e usuario do mesmo escritorio (MATCH SIMPLE: sem decididoPorId, nao confere).
ALTER TABLE "Ausencia" ADD CONSTRAINT "Ausencia_decididoPorId_escritorioId_fkey" FOREIGN KEY ("decididoPorId", "escritorioId") REFERENCES "Usuario"("id", "escritorioId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Privilegios minimos do runtime (praxis_rh_app). Recria os grants: UPDATE so nas colunas que o app muda.
-- vinculo, tipo, criadoPorId, criadoEm e origem nunca mudam pelo app (origem entra no grant so por contrato; o service nao a altera).
REVOKE ALL ON "Ausencia" FROM praxis_rh_app;
GRANT SELECT, INSERT ON "Ausencia" TO praxis_rh_app;
GRANT UPDATE ("inicio", "fim", "situacao", "observacao", "canceladoEm", "origem", "decididoPorId", "decididoEm", "motivoRecusa") ON "Ausencia" TO praxis_rh_app;
