import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { StatusAdmissao } from './estado-admissao';

// Trava a linha da admissao ate o COMMIT: mudanca de link e de estado do mesmo candidato rodam em serie.
// FOR NO KEY UPDATE nao bloqueia os filhos (documento, link). Devolve o status lido sob o lock.
// Admissao de outro escritorio ou inexistente: 404 (a RLS ja esconde a linha; o WHERE e defesa extra).
export async function travarAdmissao(
  tx: Prisma.TransactionClient,
  escritorioId: string,
  admissaoId: string,
): Promise<StatusAdmissao> {
  const linhas = await tx.$queryRaw<{ status: StatusAdmissao }[]>`
    SELECT "status" FROM "Admissao"
    WHERE "id" = ${admissaoId} AND "escritorioId" = ${escritorioId}
    FOR NO KEY UPDATE`;
  if (linhas.length !== 1) throw new NotFoundException('nao encontrado');
  return linhas[0].status;
}
