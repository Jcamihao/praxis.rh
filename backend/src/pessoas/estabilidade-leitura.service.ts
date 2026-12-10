import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { hojeEmSaoPaulo } from '../comum/datas';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  estabilidadeAteDaData,
  type JanelaEstabilidade,
} from './estabilidade-maternidade';
import {
  EstabilidadeRepositorio,
  type ExcecaoLida,
} from './estabilidade.repositorio';

export type EstabilidadeDoVinculo = {
  emEstabilidade: boolean;
  janelas: JanelaEstabilidade[];
};

// Leitura da estabilidade e das excecoes de um vinculo. 404 generico para vinculo de outro escritorio.
@Injectable()
export class EstabilidadeLeituraService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly estabilidade: EstabilidadeRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  estabilidadeDoVinculo(
    escritorioId: string,
    vinculoId: string,
    agora: Date,
  ): Promise<EstabilidadeDoVinculo> {
    return this.tenant.run(escritorioId, async (tx) => {
      await exigirVinculo(tx, escritorioId, vinculoId);
      const janelas = await this.estabilidade.janelas(
        tx,
        escritorioId,
        vinculoId,
      );
      const hoje = hojeEmSaoPaulo(agora);
      return {
        emEstabilidade: estabilidadeAteDaData(hoje, janelas) !== null,
        janelas,
      };
    });
  }

  // Le o motivo da justa causa (dado sensivel): grava LEU no Vinculo antes de devolver; falha de trilha = sem resposta.
  excecoesDoVinculo(
    escritorioId: string,
    vinculoId: string,
    usuarioId: string,
  ): Promise<ExcecaoLida[]> {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        await exigirVinculo(tx, escritorioId, vinculoId);
        const lidas = await this.estabilidade.listarExcecoes(
          tx,
          escritorioId,
          vinculoId,
        );
        if (lidas.length > 0) {
          await this.auditoria.registrar(
            tx,
            { escritorioId, usuarioId },
            'LEU',
            'Vinculo',
            vinculoId,
          );
        }
        return lidas;
      },
      { usuarioId },
    );
  }
}

async function exigirVinculo(
  tx: Prisma.TransactionClient,
  escritorioId: string,
  vinculoId: string,
): Promise<void> {
  const achado = await tx.vinculo.findFirst({
    where: { id: vinculoId, escritorioId },
    select: { id: true },
  });
  if (!achado) throw new NotFoundException('nao encontrado');
}
