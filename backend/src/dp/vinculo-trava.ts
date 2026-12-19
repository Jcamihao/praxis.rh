import type { Prisma } from '@prisma/client';

// Serializa escritores do mesmo vinculo (padrao do repo: FOR NO KEY UPDATE nao bloqueia os filhos).
// Devolve false quando o vinculo nao existe no escritorio.
export async function travarVinculo(
  tx: Prisma.TransactionClient,
  escritorioId: string,
  vinculoId: string,
): Promise<boolean> {
  const linhas = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id"
    FROM "Vinculo"
    WHERE "id" = ${vinculoId} AND "escritorioId" = ${escritorioId}
    FOR NO KEY UPDATE`;
  return linhas.length === 1;
}
