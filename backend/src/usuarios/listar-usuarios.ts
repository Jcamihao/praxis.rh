import type { Prisma } from '@prisma/client';
import { convitesVigentesPorUsuario } from './convite-vigente';
import {
  paraResposta,
  SELECAO_USUARIO,
  type UsuarioResposta,
} from './mapear-usuario';

type Tx = Prisma.TransactionClient;

// Usuarios do escritorio do token, por nome. Sem senhaHash e sem hash de convite.
export async function listarUsuarios(
  tx: Tx,
  escritorioId: string,
  agora: Date,
): Promise<UsuarioResposta[]> {
  const linhas = await tx.usuario.findMany({
    where: { escritorioId },
    orderBy: { nome: 'asc' },
    select: SELECAO_USUARIO,
  });
  const convites = await convitesVigentesPorUsuario(tx, escritorioId, agora);
  return linhas.map((linha) => paraResposta(linha, convites.get(linha.id)));
}
