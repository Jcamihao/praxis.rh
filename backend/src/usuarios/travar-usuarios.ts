import type { Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

// Serializa as mudancas de usuarios do escritorio (criar, trocar papel, desativar). Trava de
// transacao: some no COMMIT ou ROLLBACK. Chamar antes de contar ADMIN ativos.
export async function travarUsuarios(
  tx: Tx,
  escritorioId: string,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${escritorioId}:usuarios`}, 0))`;
}
