import type { Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

// Quem pede a mudanca ainda e ADMIN ativo? O guard checou na chegada; a espera pela trava de
// usuarios pode ter durado o bastante para outro ADMIN rebaixar ou desativar o ator. Chamar sob a trava.
export async function atorEhAdminAtivo(
  tx: Tx,
  escritorioId: string,
  atorId: string,
): Promise<boolean> {
  const admins = await tx.usuario.count({
    where: { id: atorId, escritorioId, papel: 'ADMIN', ativo: true },
  });
  return admins === 1;
}
