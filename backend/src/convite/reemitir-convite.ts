import type { Prisma } from '@prisma/client';
import {
  type ConviteEmitido,
  gravarConvite,
  travarUsuario,
} from './grava-convite';
import { inicioDaJanela, passouDoLimite } from './limite-convite';

type Tx = Prisma.TransactionClient;

export type DadosReemissao = {
  escritorioId: string;
  usuarioId: string;
  emitidoPor: string | null;
};

export type ResultadoReemissao =
  | (ConviteEmitido & {
      tipo: 'EMITIDO';
      usuario: { nome: string; email: string };
    })
  | { tipo: 'NAO_ENCONTRADO' }
  | { tipo: 'LIMITE' };

// Quantos convites o usuario ganhou na ultima hora (usados ou revogados tambem contam).
async function contarEnviosRecentes(
  tx: Tx,
  escritorioId: string,
  usuarioId: string,
  agora: Date,
): Promise<number> {
  return tx.conviteUsuario.count({
    where: {
      escritorioId,
      usuarioId,
      criadoEm: { gte: inicioDaJanela(agora) },
    },
  });
}

// Emite convite novo para um usuario PENDENTE, dentro da transacao `tx`. A trava do usuario vem antes
// da contagem: duas chamadas simultaneas se serializam e a segunda ve o convite da primeira.
export async function reemitirConvite(
  tx: Tx,
  dados: DadosReemissao,
  agora: Date,
): Promise<ResultadoReemissao> {
  const { escritorioId, usuarioId, emitidoPor } = dados;
  await travarUsuario(tx, escritorioId, usuarioId);
  const usuario = await tx.usuario.findFirst({
    where: { id: usuarioId, escritorioId, ativo: false, desativadoEm: null },
    select: { nome: true, email: true },
  });
  if (!usuario) return { tipo: 'NAO_ENCONTRADO' };
  const recentes = await contarEnviosRecentes(
    tx,
    escritorioId,
    usuarioId,
    agora,
  );
  if (passouDoLimite(recentes)) return { tipo: 'LIMITE' };
  const emitido = await gravarConvite(
    tx,
    { escritorioId, usuarioId, emitidoPor: emitidoPor ?? undefined },
    agora,
  );
  return { tipo: 'EMITIDO', ...emitido, usuario };
}
