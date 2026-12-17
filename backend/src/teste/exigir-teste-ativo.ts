import { Prisma } from '@prisma/client';
import { TesteEncerradoException } from './teste-encerrado.exception';
import { testeEncerrado } from './teste-encerrado';

// Le o testeAte do escritorio sob o contexto de RLS da transacao e lanca 402 se encerrou.
export async function exigirTesteAtivo(
  tx: Prisma.TransactionClient,
  escritorioId: string,
): Promise<void> {
  const escritorio = await tx.escritorio.findUnique({
    where: { id: escritorioId },
    select: { testeAte: true },
  });
  if (testeEncerrado(escritorio?.testeAte ?? null, new Date())) {
    throw new TesteEncerradoException();
  }
}
