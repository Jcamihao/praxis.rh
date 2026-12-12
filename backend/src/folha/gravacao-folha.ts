import { HttpException, InternalServerErrorException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { Ator } from '../comum/ator';
import type { TenantPrismaService } from '../prisma/tenant-prisma.service';

export async function gravarFolha<T>(
  tenant: TenantPrismaService,
  ator: Ator,
  executar: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  let prontoParaCommit = false;
  try {
    return await tenant.run(
      ator.escritorioId,
      async (tx) => {
        const recibo = await executar(tx);
        prontoParaCommit = true;
        return recibo;
      },
      { usuarioId: ator.usuarioId },
    );
  } catch (erro) {
    if (prontoParaCommit) {
      throw new InternalServerErrorException(
        'resultado da gravacao desconhecido. confira na tela',
        { cause: erro },
      );
    }
    if (erro instanceof HttpException) throw erro;
    throw new InternalServerErrorException('gravacao nao realizada', {
      cause: erro,
    });
  }
}
