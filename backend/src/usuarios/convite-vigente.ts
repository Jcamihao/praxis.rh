import type { Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;
export type ConviteDeUsuario = { expiraEm: Date };

// Convite ainda valido (nao usado, nao revogado, no prazo) de um usuario.
export function conviteVigente(
  tx: Tx,
  escritorioId: string,
  usuarioId: string,
  agora: Date,
): Promise<ConviteDeUsuario | null> {
  return tx.conviteUsuario.findFirst({
    where: {
      escritorioId,
      usuarioId,
      usadoEm: null,
      revogadoEm: null,
      expiraEm: { gt: agora },
    },
    select: { expiraEm: true },
  });
}

// Mesmo criterio de conviteVigente, para o escritorio inteiro (uma consulta so).
export async function convitesVigentesPorUsuario(
  tx: Tx,
  escritorioId: string,
  agora: Date,
): Promise<Map<string, ConviteDeUsuario>> {
  const linhas = await tx.conviteUsuario.findMany({
    where: {
      escritorioId,
      usadoEm: null,
      revogadoEm: null,
      expiraEm: { gt: agora },
    },
    select: { usuarioId: true, expiraEm: true },
  });
  return new Map(linhas.map((l) => [l.usuarioId, { expiraEm: l.expiraEm }]));
}
