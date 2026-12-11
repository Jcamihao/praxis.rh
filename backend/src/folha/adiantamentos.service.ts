import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { diaCivil } from '../comum/datas';
import { type Ator } from '../comum/ator';
import { CompetenciasService } from './competencias.service';
import type { CriarAdiantamentoDto } from './calculo-dto';

type Tx = Prisma.TransactionClient;

// Adiantamento lancado numa competencia ja consolidada (task 10). Nao mexe em linha existente:
// entra na proxima composicao (adiantamentosCentavos). Sem rota de apagar — lance errado se
// corrige com outro lancamento (o historico fica auditavel em AdiantamentoFolha). O lock da
// competencia vem de travarPara: adiantar e fechar/calcular nao correm ao mesmo tempo.
@Injectable()
export class AdiantamentosService {
  constructor(
    private readonly auditoria: AuditoriaService,
    private readonly competencias: CompetenciasService,
  ) {}

  async criar(
    tx: Tx,
    ator: Ator,
    competenciaId: string,
    dto: CriarAdiantamentoDto,
  ): Promise<{
    id: string;
    competenciaId: string;
    vinculoId: string;
    valor: number;
    diaPlanejado: string | null;
  }> {
    const { escritorioId } = ator;
    const competencia = await this.competencias.travarPara(
      tx,
      ator,
      competenciaId,
      'calcular',
    );
    const vinculo = await tx.vinculo.findFirst({
      where: {
        id: dto.vinculoId,
        escritorioId,
        empresaClienteId: competencia.empresaClienteId,
      },
      select: { id: true },
    });
    if (!vinculo) throw new NotFoundException('vinculo nao encontrado');
    const consolidacao = await tx.consolidacaoVinculo.findFirst({
      where: { competenciaId, escritorioId, vinculoId: vinculo.id },
      select: { id: true },
    });
    if (!consolidacao) {
      throw new UnprocessableEntityException(
        'vinculo sem consolidacao na competencia',
      );
    }
    const diaPlanejado = dto.diaPlanejado
      ? new Date(`${dto.diaPlanejado}T00:00:00Z`)
      : null;
    if (
      dto.diaPlanejado !== undefined &&
      (diaPlanejado === null ||
        Number.isNaN(diaPlanejado.getTime()) ||
        diaCivil(diaPlanejado) !== dto.diaPlanejado)
    ) {
      throw new UnprocessableEntityException('dia planejado invalido');
    }
    const criado = await tx.adiantamentoFolha.create({
      data: {
        escritorioId,
        empresaClienteId: competencia.empresaClienteId,
        competenciaId,
        vinculoId: vinculo.id,
        valor: dto.valorCentavos,
        diaPlanejado,
        criadoPorId: ator.usuarioId,
      },
      select: {
        id: true,
        competenciaId: true,
        vinculoId: true,
        valor: true,
        diaPlanejado: true,
      },
    });
    await this.auditoria.registrar(
      tx,
      ator,
      'CRIOU',
      'AdiantamentoFolha',
      criado.id,
    );
    return {
      id: criado.id,
      competenciaId: criado.competenciaId,
      vinculoId: criado.vinculoId,
      valor: criado.valor,
      diaPlanejado: criado.diaPlanejado ? diaCivil(criado.diaPlanejado) : null,
    };
  }
}
