import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { EstadoCompetencia, type Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { type Ator } from '../comum/ator';
import { diaCivil } from '../comum/datas';
import { ModulosService } from '../modulos/modulos.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { diasDoIntervalo } from '../ponto/regras/dias';
import { CalculoService } from './calculo.service';
import {
  diferencaDeLinhas,
  mesesDoIntervalo,
  type AusenciaHipotetica,
  type DeltasDeReflexo,
  type MesDoIntervalo,
} from './regras/estimativa-reflexo';

type Tx = Prisma.TransactionClient;

const LIMITE_COMPETENCIAS = 12;
const TIPOS_ESTIMADOS = ['FALTA', 'FERIAS'];
const AVISOS_TIPO_NAO_ESTIMADO: Record<string, string> = {
  LICENCA: 'reflexo de licença não estimado',
  ATESTADO: 'reflexo de atestado não estimado',
  OUTRO: 'reflexo deste tipo não estimado',
};

export type CompetenciaEstimada = {
  ano: number;
  mes: number;
  diasAfetados: number;
} & DeltasDeReflexo;

export type EstimativaReflexoDto = {
  competencias: CompetenciaEstimada[];
  avisos: string[];
};

// Estimativa de reflexo (item 7): diz quanto um pedido pendente mexe em DSR, VT e INSS antes de aprovar.
// So leitura: nada e gravado (so a auditoria LEU). Sem valores de salario, base ou verba absoluta na resposta.
@Injectable()
export class EstimativaReflexoService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly calculo: CalculoService,
    private readonly modulos: ModulosService,
  ) {}

  estimar(
    escritorioId: string,
    usuarioId: string,
    pedidoId: string,
  ): Promise<EstimativaReflexoDto> {
    return this.tenant.run(
      escritorioId,
      (tx) => this.estimarNoBanco(tx, { escritorioId, usuarioId }, pedidoId),
      { usuarioId },
    );
  }

  private async estimarNoBanco(
    tx: Tx,
    ator: Ator,
    pedidoId: string,
  ): Promise<EstimativaReflexoDto> {
    const { escritorioId } = ator;
    if (!(await this.modulos.estaAtivo(tx, escritorioId, 'FOLHA'))) {
      throw new NotFoundException('nao encontrado');
    }
    const pedido = await tx.ausencia.findFirst({
      where: { id: pedidoId, escritorioId },
      select: {
        vinculoId: true,
        tipo: true,
        inicio: true,
        fim: true,
        situacao: true,
        origem: true,
      },
    });
    if (!pedido) throw new NotFoundException('nao encontrado');
    if (pedido.origem !== 'PEDIDO') {
      throw new ConflictException('ausencia nao e pedido');
    }
    if (pedido.situacao !== 'PEDIDA') {
      throw new ConflictException('estimativa so vale para pedido pendente');
    }
    const vinculo = await tx.vinculo.findFirst({
      where: { id: pedido.vinculoId, escritorioId },
      select: { empresaClienteId: true },
    });
    if (!vinculo) throw new NotFoundException('nao encontrado');
    const mestre = await tx.mestreFolha.findFirst({
      where: { vinculoId: pedido.vinculoId, escritorioId },
      select: { id: true },
    });
    if (!mestre) {
      throw new UnprocessableEntityException('mestre de folha incompleto');
    }
    const meses = mesesDoIntervalo(
      diaCivil(pedido.inicio),
      diaCivil(pedido.fim),
    );
    if (meses.length > LIMITE_COMPETENCIAS) {
      throw new UnprocessableEntityException(
        'pedido longo demais para estimativa',
      );
    }
    if (!TIPOS_ESTIMADOS.includes(pedido.tipo)) {
      return {
        competencias: [],
        avisos: [
          AVISOS_TIPO_NAO_ESTIMADO[pedido.tipo] ??
            'reflexo deste tipo não estimado',
        ],
      };
    }

    const competencias: CompetenciaEstimada[] = [];
    const avisos: string[] = [];
    for (const mes of meses) {
      const competencia = await tx.competenciaFolha.findFirst({
        where: {
          escritorioId,
          empresaClienteId: vinculo.empresaClienteId,
          ano: mes.ano,
          mes: mes.mes,
        },
        select: {
          id: true,
          empresaClienteId: true,
          ano: true,
          mes: true,
          estado: true,
        },
      });
      if (!competencia) {
        avisos.push('competência não aberta: sem estimativa');
        continue;
      }
      if (competencia.estado === EstadoCompetencia.FECHADA) {
        avisos.push('mês fechado: ajuste por estorno');
        continue;
      }
      const dias = diasDoIntervalo(mes.de, mes.ate);
      const hipotese = this.hipotese(pedido.tipo, mes, dias);
      const sem = await this.calculo.estimarLinha(
        tx,
        ator,
        competencia,
        pedido.vinculoId,
      );
      const com = await this.calculo.estimarLinha(
        tx,
        ator,
        competencia,
        pedido.vinculoId,
        hipotese,
      );
      if (!sem || !com) {
        avisos.push('sem consolidação: sem estimativa');
        continue;
      }
      competencias.push({
        ano: mes.ano,
        mes: mes.mes,
        // diasAfetados conta dias corridos do trecho (inclui fim de semana e feriado).
        // A falta so desconta dias uteis: o numero de faltas pode ser menor.
        diasAfetados: dias.length,
        ...diferencaDeLinhas(com, sem),
      });
    }
    if (competencias.length) {
      await this.auditoria.registrar(tx, ator, 'LEU', 'FolhaLinha');
    }
    return { competencias, avisos };
  }

  private hipotese(
    tipo: string,
    mes: MesDoIntervalo,
    dias: string[],
  ): AusenciaHipotetica {
    if (tipo === 'FALTA') return { tipo: 'FALTA', dias };
    return { tipo: 'FERIAS', periodo: { inicio: mes.de, fim: mes.ate } };
  }
}
