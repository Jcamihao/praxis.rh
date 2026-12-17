import type { Papel, Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { type Modulo, ModulosService } from '../modulos/modulos.service';
import { atorEhAdminAtivo } from './ator-admin';
import { conviteVigente } from './convite-vigente';
import {
  type AlvoMudanca,
  type Mudanca,
  regrasDaMudanca,
} from './regras-mudanca';
import {
  paraResposta,
  SELECAO_USUARIO,
  type UsuarioResposta,
} from './mapear-usuario';
import { travarUsuarios } from './travar-usuarios';

type Tx = Prisma.TransactionClient;
export type PedidoAlteracao = {
  papel?: Papel;
  ativo?: false;
  modulos?: Modulo[];
};
export type ResultadoAlteracao =
  | { tipo: 'OK'; usuario: UsuarioResposta }
  | { tipo: 'NAO_ENCONTRADO' }
  | { tipo: 'NEGADA' }
  | { tipo: 'SEM_PERMISSAO' }
  | { tipo: 'ULTIMO_ADMIN' };
export type DadosAlteracao = {
  escritorioId: string;
  atorId: string;
  alvoId: string;
  pedido: PedidoAlteracao;
};

// Troca de papel e desativacao, serializadas por escritorio. Desativar revoga sessoes e convites do alvo.
export async function alterarUsuario(
  tx: Tx,
  auditoria: AuditoriaService,
  modulos: ModulosService,
  dados: DadosAlteracao,
  agora: Date,
): Promise<ResultadoAlteracao> {
  const { escritorioId, atorId, alvoId, pedido } = dados;
  await travarUsuarios(tx, escritorioId);
  const [alvo] = await tx.$queryRaw<AlvoMudanca[]>`
    SELECT "id", "papel", "ativo", "desativadoEm" FROM "Usuario"
    WHERE "id" = ${alvoId} AND "escritorioId" = ${escritorioId}
    FOR NO KEY UPDATE`;
  if (!alvo) return { tipo: 'NAO_ENCONTRADO' };
  if (pedido.modulos !== undefined && alvoId === atorId) {
    return { tipo: 'NEGADA' };
  }
  const outrosAdminsAtivos = await tx.usuario.count({
    where: { escritorioId, papel: 'ADMIN', ativo: true, NOT: { id: alvoId } },
  });
  const mudanca = regrasDaMudanca(atorId, alvo, pedido, outrosAdminsAtivos);
  if (mudanca.tipo === 'NEGADA') return { tipo: 'NEGADA' };
  if (mudanca.tipo === 'ULTIMO_ADMIN') return { tipo: 'ULTIMO_ADMIN' };
  if (!(await atorEhAdminAtivo(tx, escritorioId, atorId))) {
    return { tipo: 'SEM_PERMISSAO' };
  }
  if (mudanca.tipo === 'APLICAR') {
    await aplicar(
      tx,
      auditoria,
      { escritorioId, atorId, alvoId },
      mudanca,
      agora,
    );
  }
  if (
    mudanca.tipo === 'APLICAR' &&
    mudanca.trocaPapel &&
    mudanca.novoPapel === 'ADMIN' &&
    pedido.modulos === undefined
  ) {
    // Promover a ADMIN apaga a restricao antiga: rebaixar depois = todos os modulos, nao a restricao de antes.
    await tx.usuarioModulo.deleteMany({
      where: { escritorioId, usuarioId: alvoId },
    });
  }
  if (pedido.modulos !== undefined) {
    // So ANALISTA guarda restricao. Promover a ADMIN grava conjunto vazio (apaga) e o ADMIN ignora.
    const papelFinal = pedido.papel ?? alvo.papel;
    await modulos.definirDoUsuario(
      tx,
      { escritorioId, usuarioId: atorId },
      alvoId,
      papelFinal === 'ANALISTA' ? pedido.modulos : [],
    );
  }
  const linha = await tx.usuario.findFirst({
    where: { id: alvoId, escritorioId },
    select: SELECAO_USUARIO,
  });
  if (!linha) return { tipo: 'NAO_ENCONTRADO' };
  const convite = await conviteVigente(tx, escritorioId, alvoId, agora);
  const restritos = (
    await modulos.restritosPorUsuario(tx, escritorioId, alvoId)
  ).get(alvoId);
  return {
    tipo: 'OK',
    usuario: paraResposta(linha, convite ?? undefined, restritos),
  };
}

async function aplicar(
  tx: Tx,
  auditoria: AuditoriaService,
  alvo: { escritorioId: string; atorId: string; alvoId: string },
  mudanca: Extract<Mudanca, { tipo: 'APLICAR' }>,
  agora: Date,
): Promise<void> {
  const { escritorioId, atorId, alvoId } = alvo;
  const dados: Prisma.UsuarioUpdateManyMutationInput = {};
  if (mudanca.trocaPapel) dados.papel = mudanca.novoPapel;
  if (mudanca.desativa) {
    dados.ativo = false;
    dados.desativadoEm = agora;
  }
  await tx.usuario.updateMany({
    where: { id: alvoId, escritorioId },
    data: dados,
  });
  if (mudanca.desativa) {
    await tx.sessao.updateMany({
      where: { escritorioId, usuarioId: alvoId, revogadaEm: null },
      data: { revogadaEm: agora },
    });
    await tx.conviteUsuario.updateMany({
      where: {
        escritorioId,
        usuarioId: alvoId,
        usadoEm: null,
        revogadoEm: null,
      },
      data: { revogadoEm: agora },
    });
    await auditoria.registrar(
      tx,
      { escritorioId, usuarioId: atorId },
      'DESATIVOU_USUARIO',
      'Usuario',
      alvoId,
    );
  }
  if (mudanca.trocaPapel) {
    await auditoria.registrar(
      tx,
      { escritorioId, usuarioId: atorId },
      'ALTEROU_PAPEL',
      'Usuario',
      alvoId,
    );
  }
}
