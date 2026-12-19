import type { Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;
export type ResponsavelResposta = { id: string; nome: string };

// Usuarios ATIVOS do escritorio, para o seletor de responsavel. So id e nome: sem e-mail, papel ou senha.
export function listarResponsaveis(
  tx: Tx,
  escritorioId: string,
): Promise<ResponsavelResposta[]> {
  return tx.usuario.findMany({
    where: { escritorioId, ativo: true },
    orderBy: { nome: 'asc' },
    select: { id: true, nome: true },
  });
}
