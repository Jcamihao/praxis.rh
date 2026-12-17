import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { PendenciaExistente } from './regras-pendencia';
import type { EstadoPendencia, OrigemPendencia } from './tipos';

type Tx = Prisma.TransactionClient;

export type NovaPendencia = {
  id: string;
  escritorioId: string;
  origem: OrigemPendencia;
  chave: string;
  empresaClienteId?: string;
  pessoaId?: string;
  vinculoId?: string;
  titulo: string;
  venceEm: Date;
};

export type LinhaPendencia = {
  id: string;
  origem: OrigemPendencia;
  chave: string;
  empresaClienteId: string | null;
  pessoaId: string | null;
  vinculoId: string | null;
  titulo: string;
  venceEm: Date;
  estado: EstadoPendencia;
  lembreteId: string | null;
  decididoEm: Date | null;
  resolvidoEm: Date | null;
};

const SELECAO = {
  id: true,
  origem: true,
  chave: true,
  empresaClienteId: true,
  pessoaId: true,
  vinculoId: true,
  titulo: true,
  venceEm: true,
  estado: true,
  lembreteId: true,
  decididoEm: true,
  resolvidoEm: true,
} as const;

// Acesso ao banco da pendencia. Sempre dentro da transacao do escritorio (tx), nunca fora dela.
@Injectable()
export class PendenciasRegraRepositorio {
  // So o que importa para a sincronizacao: chaves da coleta atual e as SUGERIDA (candidatas a resolver).
  existentesDaOrigem(
    tx: Tx,
    escritorioId: string,
    origem: OrigemPendencia,
    chavesColetadas: string[],
  ): Promise<PendenciaExistente[]> {
    return tx.pendenciaRegra.findMany({
      where: {
        escritorioId,
        origem,
        OR: [{ chave: { in: chavesColetadas } }, { estado: 'SUGERIDA' }],
      },
      select: { id: true, chave: true, estado: true },
    }) as Promise<PendenciaExistente[]>;
  }

  // ON CONFLICT DO NOTHING pela chave natural: duas leituras concorrentes nao duplicam nem falham.
  async criarSugeridas(tx: Tx, linhas: NovaPendencia[]): Promise<void> {
    if (linhas.length === 0) return;
    await tx.pendenciaRegra.createMany({
      data: linhas.map((l) => ({ ...l, estado: 'SUGERIDA' as const })),
      skipDuplicates: true,
    });
  }

  // So SUGERIDA vira RESOLVIDA: aceita, dispensada e resolvida nunca sao tocadas.
  // RESOLVIDA volta a SUGERIDA quando a chave reaparece. Limpa resolvidoEm (CHECK: SUGERIDA sem resolvidoEm).
  async reabrir(tx: Tx, escritorioId: string, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await tx.pendenciaRegra.updateMany({
      where: { escritorioId, id: { in: ids }, estado: 'RESOLVIDA' },
      data: { estado: 'SUGERIDA', resolvidoEm: null },
    });
  }

  // Lembrete ligado a uma pendencia ACEITA: o DELETE dele e recusado (ver LembretesService.excluir).
  async temPendenciaAceita(
    tx: Tx,
    escritorioId: string,
    lembreteId: string,
  ): Promise<boolean> {
    const linha = await tx.pendenciaRegra.findFirst({
      where: { escritorioId, lembreteId, estado: 'ACEITA' },
      select: { id: true },
    });
    return linha !== null;
  }

  async resolver(
    tx: Tx,
    escritorioId: string,
    ids: string[],
    agora: Date,
  ): Promise<void> {
    if (ids.length === 0) return;
    await tx.pendenciaRegra.updateMany({
      where: { escritorioId, id: { in: ids }, estado: 'SUGERIDA' },
      data: { estado: 'RESOLVIDA', resolvidoEm: agora },
    });
  }

  listar(
    tx: Tx,
    escritorioId: string,
    estado: EstadoPendencia,
    origens: readonly OrigemPendencia[],
    limite: number,
  ): Promise<LinhaPendencia[]> {
    return tx.pendenciaRegra.findMany({
      where: { escritorioId, estado, origem: { in: [...origens] } },
      orderBy: [{ venceEm: 'asc' }, { id: 'asc' }],
      take: limite,
      select: SELECAO,
    }) as Promise<LinhaPendencia[]>;
  }

  contar(
    tx: Tx,
    escritorioId: string,
    estado: EstadoPendencia,
    origens: readonly OrigemPendencia[],
  ): Promise<number> {
    return tx.pendenciaRegra.count({
      where: { escritorioId, estado, origem: { in: [...origens] } },
    });
  }

  // Trava a linha para a decisao: escritor concorrente espera o COMMIT e ve o estado novo.
  async travar(tx: Tx, escritorioId: string, id: string): Promise<boolean> {
    const achadas = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "PendenciaRegra"
      WHERE "id" = ${id} AND "escritorioId" = ${escritorioId}
      FOR NO KEY UPDATE`;
    return achadas.length === 1;
  }

  buscar(
    tx: Tx,
    escritorioId: string,
    id: string,
    origens: readonly OrigemPendencia[],
  ): Promise<LinhaPendencia | null> {
    return tx.pendenciaRegra.findFirst({
      where: { id, escritorioId, origem: { in: [...origens] } },
      select: SELECAO,
    }) as Promise<LinhaPendencia | null>;
  }

  async aceitar(
    tx: Tx,
    escritorioId: string,
    id: string,
    lembreteId: string,
    usuarioId: string,
    agora: Date,
  ): Promise<number> {
    const { count } = await tx.pendenciaRegra.updateMany({
      where: { id, escritorioId, estado: 'SUGERIDA' },
      data: {
        estado: 'ACEITA',
        lembreteId,
        decididoPorId: usuarioId,
        decididoEm: agora,
      },
    });
    return count;
  }

  async dispensar(
    tx: Tx,
    escritorioId: string,
    id: string,
    usuarioId: string,
    agora: Date,
  ): Promise<number> {
    const { count } = await tx.pendenciaRegra.updateMany({
      where: { id, escritorioId, estado: 'SUGERIDA' },
      data: {
        estado: 'DISPENSADA',
        decididoPorId: usuarioId,
        decididoEm: agora,
      },
    });
    return count;
  }
}
