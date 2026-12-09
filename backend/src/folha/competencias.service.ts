import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  EstadoCompetencia,
  Prisma,
  type CompetenciaFolha,
} from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import type { Ator } from '../comum/ator';
import { ModulosService } from '../modulos/modulos.service';
import {
  PontoLeitura,
  vinculosNaJanela,
  visaoDoVinculo,
} from '../ponto/ponto-leitura';
import { faixaDoMes } from '../ponto/regras/dias';
import { indicePeriodo, periodoAquisitivo } from '../ferias/regras';
import type { Ausencia } from '../ponto/regras/calendario';
import {
  consolidarPonto,
  consolidarSemPonto,
  contarFaltasNoPeriodo,
} from './regras/consolidacao-ponto';
import {
  aplicarCorrecao,
  snapshotValido,
  type Competencia,
  type PatchConsolidacao,
  type PeriodoCompetencia,
  type SnapshotConsolidacao,
} from './regras/entrada';
import { RELOGIO, type Relogio } from './relogio';

type Tx = Prisma.TransactionClient;
type CompetenciaTravada = Pick<
  CompetenciaFolha,
  'id' | 'empresaClienteId' | 'ano' | 'mes' | 'estado'
>;
type Operacao = keyof typeof ESTADOS_PERMITIDOS;
type ConsolidacaoGravada = {
  id: string;
  vinculoId: string;
  dados: Prisma.JsonValue;
  corrigidoEm: Date | null;
};

const ESTADOS_PERMITIDOS = {
  consolidar: [EstadoCompetencia.ABERTA, EstadoCompetencia.CONSOLIDADA],
  corrigir: [EstadoCompetencia.CONSOLIDADA],
  calcular: [EstadoCompetencia.CONSOLIDADA, EstadoCompetencia.CALCULADA],
  fechar: [EstadoCompetencia.CALCULADA],
  reabrir: [EstadoCompetencia.FECHADA],
} satisfies Record<string, readonly EstadoCompetencia[]>;

const RECIBO_CONSOLIDACAO = {
  id: true,
  vinculoId: true,
  dados: true,
  corrigidoEm: true,
} as const;

function periodoDe({ ano, mes }: Competencia): PeriodoCompetencia {
  return faixaDoMes(`${ano}-${String(mes).padStart(2, '0')}`);
}

export type ConsolidacaoResumo = {
  competenciaId: string;
  estado: EstadoCompetencia;
  consolidadaEm: Date;
  consolidacoes: ConsolidacaoGravada[];
  avisos: string[];
};

@Injectable()
export class CompetenciasService {
  constructor(
    private readonly auditoria: AuditoriaService,
    private readonly ponto: PontoLeitura,
    private readonly modulos: ModulosService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async listar(tx: Tx, ator: Ator, empresaClienteId: string, ano: number) {
    await this.exigirEmpresa(tx, ator, empresaClienteId);
    const itens = await tx.competenciaFolha.findMany({
      where: { escritorioId: ator.escritorioId, empresaClienteId, ano },
      orderBy: { mes: 'asc' },
    });
    await this.auditoria.registrar(tx, ator, 'LEU', 'CompetenciaFolha');
    return { itens };
  }

  async abrir(
    tx: Tx,
    ator: Ator,
    empresaClienteId: string,
    competencia: Competencia,
  ) {
    await this.exigirEmpresa(tx, ator, empresaClienteId);
    const { ano, mes } = competencia;
    const criada = await tx.competenciaFolha
      .create({
        data: { escritorioId: ator.escritorioId, empresaClienteId, ano, mes },
      })
      .catch((erro: unknown) => {
        if (
          erro instanceof Prisma.PrismaClientKnownRequestError &&
          erro.code === 'P2002'
        ) {
          throw new ConflictException('competencia ja existe');
        }
        throw erro;
      });
    await this.auditoria.registrar(
      tx,
      ator,
      'CRIOU',
      'CompetenciaFolha',
      criada.id,
    );
    return criada;
  }

  async consolidar(
    tx: Tx,
    ator: Ator,
    competenciaId: string,
  ): Promise<ConsolidacaoResumo> {
    const competencia = await this.travarPara(
      tx,
      ator,
      competenciaId,
      'consolidar',
    );
    const { escritorioId } = ator;
    const { empresaClienteId } = competencia;
    const periodo = periodoDe(competencia);
    const { snapshots, avisos } = await this.lerPeriodo(
      tx,
      escritorioId,
      empresaClienteId,
      periodo,
    );
    if (
      snapshots.some(
        (dados) => !snapshotValido(dados, dados.vinculoId, periodo),
      )
    ) {
      throw new UnprocessableEntityException(
        'ponto do periodo nao consolidavel',
      );
    }

    await tx.consolidacaoVinculo.deleteMany({
      where: { competenciaId, escritorioId },
    });
    const consolidacoes = snapshots.length
      ? await tx.consolidacaoVinculo.createManyAndReturn({
          data: snapshots.map((dados) => ({
            escritorioId,
            empresaClienteId,
            competenciaId,
            vinculoId: dados.vinculoId,
            dados,
          })),
          select: RECIBO_CONSOLIDACAO,
        })
      : [];
    const competenciaGravada = await tx.competenciaFolha.update({
      where: { id: competenciaId, escritorioId },
      data: {
        estado: EstadoCompetencia.CONSOLIDADA,
        consolidadaEm: this.relogio(),
      },
      select: { estado: true, consolidadaEm: true },
    });
    if (!competenciaGravada.consolidadaEm) {
      throw new Error('competencia gravada sem data de consolidacao');
    }
    await this.auditoria.registrar(
      tx,
      ator,
      'REGISTROU',
      'CompetenciaFolha',
      competenciaId,
    );
    return {
      competenciaId,
      estado: competenciaGravada.estado,
      consolidadaEm: competenciaGravada.consolidadaEm,
      consolidacoes: consolidacoes.sort((a, b) =>
        a.vinculoId.localeCompare(b.vinculoId),
      ),
      avisos,
    };
  }

  async corrigirLancamento(
    tx: Tx,
    ator: Ator,
    consolidacaoId: string,
    patch: PatchConsolidacao,
  ) {
    const where = { id: consolidacaoId, escritorioId: ator.escritorioId };
    const referencia = await tx.consolidacaoVinculo.findUnique({
      where,
      select: { competenciaId: true },
    });
    if (!referencia) throw new NotFoundException('consolidacao nao encontrada');

    const competencia = await this.travarPara(
      tx,
      ator,
      referencia.competenciaId,
      'corrigir',
    );
    const atual = await tx.consolidacaoVinculo.findUnique({
      where,
      select: RECIBO_CONSOLIDACAO,
    });
    if (!atual) throw new NotFoundException('consolidacao nao encontrada');
    const periodo = periodoDe(competencia);
    if (!snapshotValido(atual.dados, atual.vinculoId, periodo)) {
      throw new ConflictException('snapshot invalido');
    }
    const dados = aplicarCorrecao(atual.dados, patch, periodo);
    if (!dados) throw new BadRequestException('correcao invalida');

    const gravada = await tx.consolidacaoVinculo.update({
      where,
      data: { dados, corrigidoEm: this.relogio() },
      select: RECIBO_CONSOLIDACAO,
    });
    await this.auditoria.registrar(
      tx,
      ator,
      'ALTEROU',
      'ConsolidacaoVinculo',
      gravada.id,
    );
    return gravada;
  }

  // As próximas etapas podem compartilhar o lock e a validação de origem da transição.
  async travarPara(
    tx: Tx,
    ator: Ator,
    competenciaId: string,
    operacao: Operacao,
  ) {
    const [competencia] = await tx.$queryRaw<CompetenciaTravada[]>`
      SELECT "id", "empresaClienteId", "ano", "mes", "estado"
      FROM "CompetenciaFolha"
      WHERE "id" = ${competenciaId} AND "escritorioId" = ${ator.escritorioId}
      FOR NO KEY UPDATE
    `;
    if (!competencia) throw new NotFoundException('competencia nao encontrada');
    const permitidos: readonly EstadoCompetencia[] =
      ESTADOS_PERMITIDOS[operacao];
    if (!permitidos.includes(competencia.estado))
      throw new ConflictException('transicao invalida');
    return competencia;
  }

  private async exigirEmpresa(tx: Tx, ator: Ator, empresaClienteId: string) {
    const empresa = await tx.empresaCliente.findUnique({
      where: {
        id_escritorioId: {
          id: empresaClienteId,
          escritorioId: ator.escritorioId,
        },
      },
      select: { id: true },
    });
    if (!empresa) throw new NotFoundException('empresa nao encontrada');
  }

  private async lerPeriodo(
    tx: Tx,
    escritorioId: string,
    empresaClienteId: string,
    periodo: PeriodoCompetencia,
  ): Promise<{ snapshots: SnapshotConsolidacao[]; avisos: string[] }> {
    const where = vinculosNaJanela(periodo.de, periodo.ate, empresaClienteId);
    if (!(await this.modulos.estaAtivo(tx, escritorioId, 'PONTO'))) {
      const vinculos = await this.ponto.carregarVinculos(
        tx,
        escritorioId,
        where,
      );
      const ausencias = await this.ponto.carregarAusencias(
        tx,
        escritorioId,
        vinculos.map((v) => v.id),
        periodo,
      );
      const faltas = await this.faltasPorAquisitivo(
        tx,
        escritorioId,
        vinculos,
        ausencias,
      );
      return {
        snapshots: vinculos.map((v) =>
          consolidarSemPonto(
            v,
            periodo,
            ausencias.get(v.id),
            undefined,
            faltas.get(v.id),
          ),
        ),
        avisos: ['modulo ponto desligado'],
      };
    }

    const leitura = await this.ponto.carregar(
      tx,
      escritorioId,
      where,
      periodo.ate,
      periodo.de,
    );
    if (!leitura.vinculos.length) return { snapshots: [], avisos: [] };
    const mestres = await tx.mestreFolha.findMany({
      where: {
        escritorioId,
        vinculoId: { in: leitura.vinculos.map((v) => v.id) },
      },
      select: {
        vinculoId: true,
        limiteHeMensalMinutos: true,
        noturnoDas: true,
        noturnoAte: true,
      },
    });
    const parametros = new Map(mestres.map((m) => [m.vinculoId, m]));
    const semRegistro = new Set(
      leitura.vinculos
        .filter(
          ({ id }) =>
            !leitura.jornadas.has(id) && !leitura.marcacoes.get(id)?.size,
        )
        .map(({ id }) => id),
    );
    const faltas = await this.faltasPorAquisitivo(
      tx,
      escritorioId,
      leitura.vinculos,
      leitura.ausencias,
    );
    return {
      snapshots: leitura.vinculos.map((v) =>
        semRegistro.has(v.id)
          ? consolidarSemPonto(
              v,
              periodo,
              leitura.ausencias.get(v.id),
              leitura.ajustes.get(v.id),
              faltas.get(v.id),
            )
          : consolidarPonto(
              visaoDoVinculo(leitura, v),
              periodo,
              parametros.get(v.id),
              faltas.get(v.id),
            ),
      ),
      avisos: semRegistro.size ? ['vinculos sem jornada e sem marcacoes'] : [],
    };
  }

  // Faltas do periodo aquisitivo das ferias que cobrem o mes (base da faixa de dias de direito).
  private async faltasPorAquisitivo(
    tx: Tx,
    escritorioId: string,
    vinculos: { id: string; dataAdmissao: string }[],
    ausencias: Map<string, Ausencia[]>,
  ): Promise<Map<string, number | null>> {
    const faltas = new Map<string, number | null>();
    for (const vinculo of vinculos) {
      const ferias = (ausencias.get(vinculo.id) ?? [])
        .filter((a) => a.tipo === 'FERIAS')
        .map((a) => a.inicio)
        .sort();
      if (ferias.length === 0) continue;
      const k = indicePeriodo(vinculo.dataAdmissao, ferias[0]);
      if (k < 1) {
        faltas.set(vinculo.id, null);
        continue;
      }
      const { inicio, fim } = periodoAquisitivo(vinculo.dataAdmissao, k - 1);
      const periodo = { de: inicio, ate: fim };
      const noPeriodo = await this.ponto.carregarAusencias(
        tx,
        escritorioId,
        [vinculo.id],
        periodo,
      );
      faltas.set(
        vinculo.id,
        contarFaltasNoPeriodo(noPeriodo.get(vinculo.id) ?? [], periodo),
      );
    }
    return faltas;
  }
}
