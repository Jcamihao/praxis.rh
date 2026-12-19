import { HttpException, HttpStatus } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { reemitirConvite } from '../convite/reemitir-convite';
import { atorEhAdminAtivo } from './ator-admin';
import { alvoReativavel } from './regra-reativacao';
import { senhaInutilizavel } from './senha-inutilizavel';
import { travarUsuarios } from './travar-usuarios';

type Tx = Prisma.TransactionClient;
type AlvoReativacao = { id: string; ativo: boolean; desativadoEm: Date | null };

export type DadosReativacao = {
  escritorioId: string;
  atorId: string;
  alvoId: string;
};
export type ResultadoReativacao =
  | {
      tipo: 'OK';
      conviteId: string;
      token: string;
      usuario: { nome: string; email: string };
    }
  | { tipo: 'NAO_ENCONTRADO' }
  | { tipo: 'NAO_DESATIVADO' }
  | { tipo: 'SEM_PERMISSAO' };

// Reativar: DESATIVADO vira PENDENTE com senha inutilizavel nova e convite novo, tudo na mesma transacao.
// Sem commit parcial: se o limite de convites estourar, a transacao inteira desfaz (HttpException).
export async function reativarUsuario(
  tx: Tx,
  auditoria: AuditoriaService,
  dados: DadosReativacao,
  agora: Date,
): Promise<ResultadoReativacao> {
  const { escritorioId, atorId, alvoId } = dados;
  await travarUsuarios(tx, escritorioId);
  if (!(await atorEhAdminAtivo(tx, escritorioId, atorId))) {
    return { tipo: 'SEM_PERMISSAO' };
  }
  const [alvo] = await tx.$queryRaw<AlvoReativacao[]>`
    SELECT "id", "ativo", "desativadoEm" FROM "Usuario"
    WHERE "id" = ${alvoId} AND "escritorioId" = ${escritorioId}
    FOR NO KEY UPDATE`;
  if (!alvo) return { tipo: 'NAO_ENCONTRADO' };
  if (!alvoReativavel(alvo)) return { tipo: 'NAO_DESATIVADO' };

  await tx.usuario.updateMany({
    where: { id: alvoId, escritorioId },
    data: {
      desativadoEm: null,
      senhaHash: await senhaInutilizavel(),
    },
  });
  // Defesa em profundidade: nenhuma sessao antiga sobrevive a reativacao (desativar ja revogou).
  await tx.sessao.updateMany({
    where: { escritorioId, usuarioId: alvoId, revogadaEm: null },
    data: { revogadaEm: agora },
  });
  const emissao = await reemitirConvite(
    tx,
    { escritorioId, usuarioId: alvoId, emitidoPor: atorId },
    agora,
  );
  if (emissao.tipo === 'LIMITE') {
    throw new HttpException(
      'muitos envios; tente mais tarde',
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
  if (emissao.tipo === 'NAO_ENCONTRADO') {
    throw new Error('reativacao: usuario nao ficou pendente');
  }
  await auditoria.registrar(
    tx,
    { escritorioId, usuarioId: atorId },
    'REATIVOU_USUARIO',
    'Usuario',
    alvoId,
  );
  return {
    tipo: 'OK',
    conviteId: emissao.conviteId,
    token: emissao.token,
    usuario: emissao.usuario,
  };
}
