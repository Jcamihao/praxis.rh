import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import type { Ator } from '../comum/ator';
import { ModulosService } from '../modulos/modulos.service';
import { faixaDoMes } from '../ponto/regras/dias';
import { CompetenciasService } from './competencias.service';
import { HORA_NOTURNA_PADRAO, PADRAO } from './regras/consolidacao-ponto';
import type { SnapshotConsolidacao } from './regras/entrada';

type Tx = Prisma.TransactionClient;

export type VisaoFolha = {
  periodo: { de: string; ate: string };
  snapshot: SnapshotConsolidacao;
  parametros: {
    noturnoDas: string;
    noturnoAte: string;
    horaNoturnaMinutos: number;
    tetoHeMensalMinutos: number | null;
  };
};

// Mes do ponto como a folha veria na consolidacao. Calcula na hora: nao grava e nao le o snapshot salvo.
@Injectable()
export class VisaoFolhaService {
  constructor(
    private readonly competencias: CompetenciasService,
    private readonly modulos: ModulosService,
    private readonly auditoria: AuditoriaService,
  ) {}

  async visao(
    tx: Tx,
    ator: Ator,
    vinculoId: string,
    ano: number,
    mes: number,
  ): Promise<VisaoFolha> {
    const { escritorioId } = ator;
    if (!(await this.modulos.estaAtivo(tx, escritorioId, 'FOLHA'))) {
      throw new NotFoundException('modulo folha nao contratado');
    }
    const vinculo = await tx.vinculo.findFirst({
      where: { id: vinculoId, escritorioId },
      select: { empresaClienteId: true },
    });
    if (!vinculo) throw new NotFoundException('vinculo nao encontrado');

    const periodo = faixaDoMes(`${ano}-${String(mes).padStart(2, '0')}`);
    const { snapshots } = await this.competencias.lerPeriodo(
      tx,
      ator,
      vinculo.empresaClienteId,
      periodo,
      [vinculoId],
    );
    const snapshot = snapshots.find((s) => s.vinculoId === vinculoId);
    if (!snapshot)
      throw new NotFoundException('vinculo sem registro no periodo');

    const mestre = await tx.mestreFolha.findFirst({
      where: { escritorioId, vinculoId },
      select: {
        horaNoturnaMinutos: true,
        noturnoDas: true,
        noturnoAte: true,
        tetoHeMensalMinutos: true,
      },
    });
    await this.auditoria.registrar(
      tx,
      ator,
      'LEU',
      'ConsolidacaoVinculo',
      vinculoId,
    );

    return {
      periodo,
      snapshot,
      parametros: {
        noturnoDas: mestre?.noturnoDas ?? PADRAO.noturnoDas,
        noturnoAte: mestre?.noturnoAte ?? PADRAO.noturnoAte,
        horaNoturnaMinutos: mestre?.horaNoturnaMinutos ?? HORA_NOTURNA_PADRAO,
        tetoHeMensalMinutos: mestre?.tetoHeMensalMinutos ?? null,
      },
    };
  }
}
