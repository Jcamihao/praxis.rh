import type { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { gerarToken } from '../links/link-candidato.service';

type Tx = Prisma.TransactionClient;

export const VALIDADE_CONVITE_HORAS = 72;
const MS_POR_HORA = 60 * 60 * 1000;

export type DadosConvite = {
  escritorioId: string;
  usuarioId: string;
  emitidoPor?: string;
};
export type ConviteEmitido = {
  token: string;
  expiraEm: Date;
  conviteId: string;
};

const auditoria = new AuditoriaService();

// Trava a linha do Usuario (FOR NO KEY UPDATE): duas emissoes para o mesmo usuario se serializam,
// entao a segunda revoga o convite da primeira e sobra um so pendente.
export async function travarUsuario(
  tx: Tx,
  escritorioId: string,
  usuarioId: string,
): Promise<void> {
  await tx.$queryRaw`
    SELECT "id" FROM "Usuario"
    WHERE "id" = ${usuarioId} AND "escritorioId" = ${escritorioId}
    FOR NO KEY UPDATE`;
}

// Grava o convite de um usuario PENDENTE (ativo=false) dentro da transacao `tx`. Revoga os pendentes
// anteriores. So o hash vai ao banco; o token cru volta uma vez, para quem chamou entregar.
// Funcao pura (sem Nest): o service e o terminal (criar-escritorio) compartilham esta regra.
export async function gravarConvite(
  tx: Tx,
  dados: DadosConvite,
  agora: Date,
): Promise<ConviteEmitido> {
  const { escritorioId, usuarioId, emitidoPor } = dados;
  await travarUsuario(tx, escritorioId, usuarioId);
  const pendente = await tx.usuario.findFirst({
    where: { id: usuarioId, escritorioId, ativo: false, desativadoEm: null },
    select: { id: true },
  });
  if (!pendente) throw new Error('convite: usuario nao pendente');
  await tx.conviteUsuario.updateMany({
    where: { usuarioId, escritorioId, usadoEm: null, revogadoEm: null },
    data: { revogadoEm: agora },
  });
  const { token, hash } = gerarToken();
  const expiraEm = new Date(
    agora.getTime() + VALIDADE_CONVITE_HORAS * MS_POR_HORA,
  );
  const { id } = await tx.conviteUsuario.create({
    data: {
      escritorioId,
      usuarioId,
      hashToken: hash,
      expiraEm,
      criadoEm: agora,
    },
    select: { id: true },
  });
  await auditoria.registrar(
    tx,
    { escritorioId, usuarioId: emitidoPor ?? null },
    'EMITIU_CONVITE',
    'ConviteUsuario',
    id,
  );
  return { token, expiraEm, conviteId: id };
}
