import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { diaCivil } from '../comum/datas';

type Tx = Prisma.TransactionClient;

export type VinculoAlvo = {
  dataAdmissao: string;
  dataDesligamento: string | null;
};

// Trava o vinculo (SELECT ... FOR UPDATE): escritas do mesmo vinculo rodam em serie.
// Vinculo de outro escritorio = 404 generico (a RLS esconde a linha e o filtro reforca).
export async function travarVinculo(
  tx: Tx,
  escritorioId: string,
  vinculoId: string,
): Promise<VinculoAlvo> {
  const [linha] = await tx.$queryRaw<
    { dataAdmissao: Date; dataDesligamento: Date | null }[]
  >`SELECT "dataAdmissao", "dataDesligamento" FROM "Vinculo"
    WHERE "id" = ${vinculoId} AND "escritorioId" = ${escritorioId} FOR UPDATE`;
  if (!linha) throw new NotFoundException('nao encontrado');
  return {
    dataAdmissao: diaCivil(linha.dataAdmissao),
    dataDesligamento: linha.dataDesligamento
      ? diaCivil(linha.dataDesligamento)
      : null,
  };
}
