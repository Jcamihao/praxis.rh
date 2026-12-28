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
  AusenciaComId,
  PontoLeitura,
  vinculosNaJanela,
  visaoDoVinculo,
} from '../ponto/ponto-leitura';
import { faixaDoMes } from '../ponto/regras/dias';
import { diaCivil, inicioDoDiaEmSaoPaulo } from '../comum/datas';
import { aadDaEspecie } from '../ferias/campos';
import { decifrarEspecie } from '../dp/campos-afastamento';
import {
  SITUACOES_QUE_OCUPAM,
  indicePeriodo,
  periodoAquisitivo,
  somarDias,
} from '../ferias/regras';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { diaParaData } from '../ponto/regras/datas-banco';
import { ehDiaDeTrabalho } from '../ponto/regras/calendario';
import { AvisoPrevioRepositorio } from '../pessoas/aviso-previo.repositorio';
import { jornadaDaLinha } from '../ponto/regras/jornada';
import { categoriaDaEspecie, DIAS_PRORROGACAO } from './regras/afastamentos';
import {
  afastamentoCobreOrigem,
  ausenciaDoAfastamento,
  TIPOS_ORIGEM_DO_DP,
  type IntervaloDoAfastamento,
} from './regras/afastamentos-dp';
import {
  classificarHorasComConvencao,
  consolidarPonto,
  consolidarSemPonto,
  contarFaltasNoPeriodo,
  saldoAnteriorDoPeriodo,
} from './regras/consolidacao-ponto';
import {
  aplicarCorrecao,
  snapshotValido,
  type AfastamentoSnapshot,
  type CategoriaPagamento,
  type Competencia,
  type PatchConsolidacao,
  type PeriodoCompetencia,
  type SnapshotConsolidacao,
} from './regras/entrada';
import {
  aplicarAjustesTardios,
  resumirAjustesTardios,
  type AjustesTardios,
} from './regras/ajustes-tardios';
import { type AvisoDoPeriodo } from '../ponto/regras/aviso-trabalhado';
import { RELOGIO, type Relogio } from './relogio';
import { ConvencoesService } from './convencoes.service';
import { descontosAprovadosDaCompetencia } from './descontos-aprovados';
import { descontosConferem } from './regras/descontos';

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

type FontesDeAfastamento = {
  categorias: Map<string, CategoriaPagamento>;
  anteriores: Map<string, AfastamentoSnapshot[]>;
  afastamentosDp: Map<string, AusenciaComId[]>;
  origensDp: Map<string, IntervaloDoAfastamento>;
};

const AVISO_ORIGEM_FORA =
  'atestado de origem tem dias fora do afastamento: conferir o lancamento';

function inicioDaJanela(periodo: PeriodoCompetencia): Date {
  return diaParaData(somarDias(periodo.de, -DIAS_PRORROGACAO));
}

function registrarAnterior(
  fontes: FontesDeAfastamento,
  vinculoId: string,
  afastamento: AfastamentoSnapshot,
): void {
  fontes.anteriores.set(vinculoId, [
    ...(fontes.anteriores.get(vinculoId) ?? []),
    afastamento,
  ]);
}

type AusenciasComFontes = {
  ausencias: Map<string, AusenciaComId[]>;
  avisos: string[];
};

// Ausencias do vinculo com a categoria de pagamento. Afastamento do DP vence a ausencia que o originou:
// a origem sai da lista e o afastamento entra no lugar (conta uma vez). Origem maior que o afastamento
// gera aviso (um por vinculo), porque os dias de fora deixariam de ser contados.
function comFontes(
  porVinculo: Map<string, AusenciaComId[]>,
  fontes: FontesDeAfastamento,
): AusenciasComFontes {
  const vinculoIds = new Set([
    ...porVinculo.keys(),
    ...fontes.afastamentosDp.keys(),
  ]);
  const comOrigemFora = new Set<string>();
  const ausencias = new Map(
    [...vinculoIds].map((vinculoId) => {
      const doPonto: AusenciaComId[] = [];
      for (const ausencia of porVinculo.get(vinculoId) ?? []) {
        const afastamento = fontes.origensDp.get(ausencia.id);
        if (!afastamento || !TIPOS_ORIGEM_DO_DP.includes(ausencia.tipo)) {
          doPonto.push(ausencia);
        } else if (!afastamentoCobreOrigem(ausencia, afastamento)) {
          comOrigemFora.add(vinculoId);
        }
      }
      const doDp = fontes.afastamentosDp.get(vinculoId) ?? [];
      return [
        vinculoId,
        [...doPonto, ...doDp].map((a) => ({
          ...a,
          categoria: fontes.categorias.get(a.id) ?? null,
        })),
      ];
    }),
  );
  return {
    ausencias,
    avisos: [...comOrigemFora].map(() => AVISO_ORIGEM_FORA),
  };
}

@Injectable()
export class CompetenciasService {
  constructor(
    private readonly auditoria: AuditoriaService,
    private readonly ponto: PontoLeitura,
    private readonly modulos: ModulosService,
    private readonly criptografia: CriptografiaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly convencoes: ConvencoesService,
    private readonly avisos: AvisoPrevioRepositorio,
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
      ator,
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
    if (!dados) {
      throw new BadRequestException(
        'correcao invalida: campo nao editavel, valor fora da faixa ou HE abaixo das horas compensadas e excedentes (campos calculados nao sao recalculados)',
      );
    }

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

  // FECHADA e imutavel: nao se edita fechada, nao se recalcula fechada. O que passou do fechamento
  // se retifica na competencia seguinte com verba de estorno (ESTORNO_FOLHA), nunca aqui.
  async fechar(
    tx: Tx,
    ator: Ator,
    competenciaId: string,
  ): Promise<{ id: string; estado: EstadoCompetencia; fechadaEm: Date }> {
    await this.travarPara(tx, ator, competenciaId, 'fechar');
    await this.exigirAdiantamentosCalculados(
      tx,
      ator.escritorioId,
      competenciaId,
    );
    await this.exigirDescontosCalculados(tx, ator.escritorioId, competenciaId);
    const negativas = await tx.folhaLinha.count({
      where: {
        competenciaId,
        escritorioId: ator.escritorioId,
        liquido: { lt: 0 },
      },
    });
    if (negativas) {
      throw new UnprocessableEntityException(
        'competencia com linha de liquido negativo',
      );
    }
    const gravada = await tx.competenciaFolha.update({
      where: { id: competenciaId, escritorioId: ator.escritorioId },
      data: {
        estado: EstadoCompetencia.FECHADA,
        fechadaEm: this.relogio(),
      },
      select: { estado: true, fechadaEm: true },
    });
    if (!gravada.fechadaEm) {
      throw new Error('competencia gravada sem data de fechamento');
    }
    await this.auditoria.registrar(
      tx,
      ator,
      'CONCLUIU',
      'CompetenciaFolha',
      competenciaId,
    );
    return {
      id: competenciaId,
      estado: gravada.estado,
      fechadaEm: gravada.fechadaEm,
    };
  }

  private async exigirDescontosCalculados(
    tx: Tx,
    escritorioId: string,
    competenciaId: string,
  ): Promise<void> {
    const aprovados = await descontosAprovadosDaCompetencia(
      tx,
      escritorioId,
      competenciaId,
    );
    const linhas = await tx.folhaLinha.findMany({
      where: { escritorioId, competenciaId },
      select: {
        vinculoId: true,
        verbas: { select: { codigo: true, evento: true, valor: true } },
      },
    });
    const alterada = linhas.some(
      (linha) =>
        !descontosConferem(linha.verbas, aprovados.get(linha.vinculoId) ?? []),
    );
    if (alterada) {
      throw new ConflictException(
        'descontos alterados. recalcule a competencia',
      );
    }
  }

  private async exigirAdiantamentosCalculados(
    tx: Tx,
    escritorioId: string,
    competenciaId: string,
  ): Promise<void> {
    const lancados = await tx.adiantamentoFolha.groupBy({
      by: ['vinculoId'],
      where: { escritorioId, competenciaId },
      _sum: { valor: true },
    });
    if (!lancados.length) return;

    const linhas = await tx.folhaLinha.findMany({
      where: {
        escritorioId,
        competenciaId,
        vinculoId: { in: lancados.map((a) => a.vinculoId) },
      },
      select: {
        vinculoId: true,
        verbas: {
          where: { codigo: 'ADIANTAMENTO', evento: 'DEDUCAO' },
          select: { valor: true },
        },
      },
    });
    const porVinculo = new Map(
      linhas.map((linha) => [
        linha.vinculoId,
        linha.verbas.reduce((soma, verba) => soma + verba.valor, 0),
      ]),
    );
    if (lancados.some((a) => porVinculo.get(a.vinculoId) !== a._sum.valor)) {
      throw new ConflictException(
        'adiantamentos alterados. recalcule a competencia',
      );
    }
  }

  // Reabrir exige motivo (>= 10 caracteres) e devolve a competencia para CALCULADA: as linhas
  // continuam la, intactas, ate o proximo calcular substitui-las. A auditoria REABRIU e a
  // contagem de linhas vai no recibo (a tabela Auditoria nao guarda payload).
  async reabrir(
    tx: Tx,
    ator: Ator,
    competenciaId: string,
    dto: { motivo: string },
  ): Promise<{
    id: string;
    estado: EstadoCompetencia;
    motivoReabertura: string;
    linhasReabertas: number;
  }> {
    await this.travarPara(tx, ator, competenciaId, 'reabrir');
    const linhasReabertas = await tx.folhaLinha.count({
      where: { competenciaId, escritorioId: ator.escritorioId },
    });
    await tx.competenciaFolha.update({
      where: { id: competenciaId, escritorioId: ator.escritorioId },
      data: {
        estado: EstadoCompetencia.CALCULADA,
        motivoReabertura: dto.motivo,
        fechadaEm: null,
      },
    });
    await this.auditoria.registrar(
      tx,
      ator,
      'REABRIU',
      'CompetenciaFolha',
      competenciaId,
    );
    if (linhasReabertas) {
      await this.auditoria.registrar(tx, ator, 'REGISTROU', 'FolhaLinha');
    }
    return {
      id: competenciaId,
      estado: EstadoCompetencia.CALCULADA,
      motivoReabertura: dto.motivo,
      linhasReabertas,
    };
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
    // Guarda única da imutabilidade: em FECHADA nada muta — só a reabertura passa por aqui.
    // Todos os mutantes (consolidar, corrigir, calcular, fechar, adiantamentos) vêm por este lock.
    if (
      operacao !== 'reabrir' &&
      competencia.estado === EstadoCompetencia.FECHADA
    ) {
      throw new ConflictException('competencia fechada');
    }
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

  // Categoria de pagamento de cada licenca e de cada afastamento do DP (decifradas, com auditoria de leitura)
  // e afastamentos anteriores da doenca.
  private async fontesDeAfastamento(
    tx: Tx,
    ator: Ator,
    ids: string[],
    periodo: PeriodoCompetencia,
  ): Promise<FontesDeAfastamento> {
    const fontes: FontesDeAfastamento = {
      categorias: new Map(),
      anteriores: new Map(),
      afastamentosDp: new Map(),
      origensDp: new Map(),
    };
    if (ids.length === 0) return fontes;
    if (await this.modulos.estaAtivo(tx, ator.escritorioId, 'DP')) {
      await this.lerAfastamentosDp(tx, ator, ids, periodo, fontes);
    }
    const linhas = await tx.ausencia.findMany({
      where: {
        escritorioId: ator.escritorioId,
        vinculoId: { in: ids },
        tipo: 'LICENCA',
        situacao: { in: SITUACOES_QUE_OCUPAM },
        inicio: { lte: diaParaData(periodo.ate) },
        fim: { gte: inicioDaJanela(periodo) },
      },
      orderBy: [{ inicio: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        vinculoId: true,
        inicio: true,
        fim: true,
        especie: true,
      },
    });
    const comEspecie = linhas.filter(
      (l) => l.especie !== null && !fontes.origensDp.has(l.id),
    );
    if (comEspecie.length > 0) {
      await this.auditoria.registrar(tx, ator, 'LEU', 'Ausencia');
    }
    for (const linha of comEspecie) {
      const especie = this.criptografia.decifrar(
        ator.escritorioId,
        linha.especie as string,
        aadDaEspecie(linha.id, ator.escritorioId),
      );
      const categoria = categoriaDaEspecie(especie);
      const inicio = diaCivil(linha.inicio);
      const fim = diaCivil(linha.fim);
      fontes.categorias.set(linha.id, categoria);
      if (fim < periodo.de) {
        registrarAnterior(fontes, linha.vinculoId, { categoria, inicio, fim });
      }
    }
    return fontes;
  }

  // Afastamentos registrados direto no DP (modelo Afastamento). Fim nulo = em aberto, vale ate o fim da competencia.
  private async lerAfastamentosDp(
    tx: Tx,
    ator: Ator,
    ids: string[],
    periodo: PeriodoCompetencia,
    fontes: FontesDeAfastamento,
  ): Promise<void> {
    const { escritorioId } = ator;
    const linhas = await tx.afastamento.findMany({
      where: {
        escritorioId,
        vinculoId: { in: ids },
        inicio: { lte: diaParaData(periodo.ate) },
        OR: [{ fim: null }, { fim: { gte: inicioDaJanela(periodo) } }],
      },
      orderBy: [{ inicio: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        vinculoId: true,
        ausenciaOrigemId: true,
        inicio: true,
        fim: true,
        especieCifrada: true,
      },
    });
    if (linhas.length === 0) return;
    await this.auditoria.registrar(tx, ator, 'LEU', 'Afastamento');
    for (const linha of linhas) {
      const especie = decifrarEspecie(
        this.criptografia,
        escritorioId,
        linha.id,
        linha.especieCifrada,
      );
      const categoria = categoriaDaEspecie(especie);
      const afastamento = {
        id: linha.id,
        inicio: diaCivil(linha.inicio),
        fim: linha.fim ? diaCivil(linha.fim) : null,
      };
      fontes.categorias.set(linha.id, categoria);
      if (linha.ausenciaOrigemId) {
        fontes.origensDp.set(linha.ausenciaOrigemId, afastamento);
      }
      if (afastamento.fim !== null && afastamento.fim < periodo.de) {
        registrarAnterior(fontes, linha.vinculoId, {
          categoria,
          inicio: afastamento.inicio,
          fim: afastamento.fim,
        });
      } else {
        fontes.afastamentosDp.set(linha.vinculoId, [
          ...(fontes.afastamentosDp.get(linha.vinculoId) ?? []),
          ausenciaDoAfastamento(afastamento, periodo),
        ]);
      }
    }
  }

  async lerPeriodo(
    tx: Tx,
    ator: Ator,
    empresaClienteId: string,
    periodo: PeriodoCompetencia,
    vinculoIds?: string[],
  ): Promise<{ snapshots: SnapshotConsolidacao[]; avisos: string[] }> {
    const { escritorioId } = ator;
    const where = {
      ...vinculosNaJanela(periodo.de, periodo.ate, empresaClienteId),
      ...(vinculoIds ? { id: { in: vinculoIds } } : {}),
    };
    if (!(await this.modulos.estaAtivo(tx, escritorioId, 'PONTO'))) {
      const vinculos = await this.ponto.carregarVinculos(
        tx,
        escritorioId,
        where,
      );
      const ids = vinculos.map((v) => v.id);
      const fontes = await this.fontesDeAfastamento(tx, ator, ids, periodo);
      const comFonte = comFontes(
        await this.ponto.carregarAusencias(tx, escritorioId, ids, periodo),
        fontes,
      );
      const { ausencias } = comFonte;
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
            fontes.anteriores.get(v.id),
          ),
        ),
        avisos: ['modulo ponto desligado', ...comFonte.avisos],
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
    const ids = leitura.vinculos.map((v) => v.id);
    const fontes = await this.fontesDeAfastamento(tx, ator, ids, periodo);
    const comFonte = comFontes(leitura.ausencias, fontes);
    leitura.ausencias = comFonte.ausencias;
    const mestres = await tx.mestreFolha.findMany({
      where: { escritorioId, vinculoId: { in: ids } },
      select: {
        id: true,
        convencaoFolhaId: true,
        vinculoId: true,
        limiteHeMensalMinutos: true,
        tetoHeMensalMinutos: true,
        usaBancoDeHoras: true,
        noturnoDas: true,
        noturnoAte: true,
      },
    });
    const parametros = new Map(mestres.map((m) => [m.vinculoId, m]));
    const avisos = await this.avisos.doVinculosAtePeriodo(
      tx,
      escritorioId,
      ids,
      periodo,
    );
    const saldosAnteriores = await this.saldosAnterioresDoBanco(
      tx,
      escritorioId,
      where,
      mestres.filter((m) => m.usaBancoDeHoras).map((m) => m.vinculoId),
      periodo,
      avisos,
    );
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
    const snapshots = leitura.vinculos.map((v) =>
      semRegistro.has(v.id)
        ? consolidarSemPonto(
            v,
            periodo,
            leitura.ausencias.get(v.id),
            leitura.ajustes.get(v.id),
            faltas.get(v.id),
            fontes.anteriores.get(v.id),
          )
        : consolidarPonto(
            visaoDoVinculo(leitura, v),
            periodo,
            parametros.get(v.id),
            faltas.get(v.id),
            fontes.anteriores.get(v.id),
            saldosAnteriores.get(v.id) ?? 0,
            avisos.get(v.id) ?? null,
          ),
    );
    const ajustes = await this.ajustesTardiosDoPeriodo(
      tx,
      escritorioId,
      ids,
      periodo,
    );
    const comHorasExtras = new Set(
      snapshots
        .filter((s) => s.minutosHe50 + s.minutosHe100 > 0)
        .map((s) => s.vinculoId),
    );
    const convenios = await this.convencoes.resolverEmLote(
      tx,
      escritorioId,
      empresaClienteId,
      periodo,
      mestres.filter((mestre) => comHorasExtras.has(mestre.vinculoId)),
    );
    return {
      snapshots: aplicarAjustesTardios(
        this.aplicarConvenios(
          snapshots,
          leitura.vinculos,
          parametros,
          convenios,
          periodo,
        ),
        ajustes,
      ),
      avisos: [
        ...(semRegistro.size ? ['vinculos sem jornada e sem marcacoes'] : []),
        ...comFonte.avisos,
        ...ajustes.avisos,
      ],
    };
  }

  // Saldo anterior ao mes: historico desde a admissao, so para vinculos com banco de horas.
  private async saldosAnterioresDoBanco(
    tx: Tx,
    escritorioId: string,
    where: Prisma.VinculoWhereInput,
    vinculoIds: string[],
    periodo: PeriodoCompetencia,
    avisos: ReadonlyMap<string, AvisoDoPeriodo>,
  ): Promise<Map<string, number>> {
    if (vinculoIds.length === 0) return new Map();
    const historico = await this.ponto.carregar(
      tx,
      escritorioId,
      { AND: [where, { id: { in: vinculoIds } }] },
      somarDias(periodo.de, -1),
      undefined,
      true,
    );
    return new Map(
      historico.vinculos.map((v) => [
        v.id,
        saldoAnteriorDoPeriodo(
          visaoDoVinculo(historico, v),
          periodo,
          avisos.get(v.id) ?? null,
        ),
      ]),
    );
  }

  // Limite de HE por convencao: so vinculos com horas extras entram no lote de convenios.
  private aplicarConvenios(
    snapshots: readonly SnapshotConsolidacao[],
    vinculos: readonly {
      dataAdmissao: string;
      dataDesligamento: string | null;
    }[],
    parametros: ReadonlyMap<
      string,
      { id: string; limiteHeMensalMinutos: number | null }
    >,
    convenios: Awaited<ReturnType<ConvencoesService['resolverEmLote']>>,
    periodo: PeriodoCompetencia,
  ): SnapshotConsolidacao[] {
    return snapshots.map((snapshot, indice) => {
      const mestre = parametros.get(snapshot.vinculoId);
      const convenio = mestre ? convenios.get(mestre.id) : null;
      if (!mestre || !convenio) return snapshot;
      const vinculo = vinculos[indice];
      const periodoAplicavel = {
        de:
          vinculo.dataAdmissao > periodo.de ? vinculo.dataAdmissao : periodo.de,
        ate:
          vinculo.dataDesligamento && vinculo.dataDesligamento < periodo.ate
            ? vinculo.dataDesligamento
            : periodo.ate,
      };
      try {
        return {
          ...snapshot,
          ...classificarHorasComConvencao(
            snapshot.minutosHe50 + snapshot.minutosHe100,
            mestre.limiteHeMensalMinutos,
            periodoAplicavel,
            convenio,
          ),
        };
      } catch (erro) {
        throw new UnprocessableEntityException(
          'limite de horas extras sem rateio por vigencia da convencao',
          { cause: erro },
        );
      }
    });
  }

  // Registros tardios do periodo: fronteira em dia civil de Sao Paulo, nao em UTC.
  private async ajustesTardiosDoPeriodo(
    tx: Tx,
    escritorioId: string,
    vinculoIds: string[],
    periodo: PeriodoCompetencia,
  ): Promise<AjustesTardios> {
    const registros = await tx.ajusteTardio.findMany({
      where: {
        escritorioId,
        vinculoId: { in: vinculoIds },
        // So meses anteriores ao consolidado: o ajuste da propria competencia nunca entra no seu consolidado.
        competencia: { lt: periodo.de.slice(0, 7) },
        criadoEm: {
          gte: inicioDoDiaEmSaoPaulo(periodo.de),
          lt: inicioDoDiaEmSaoPaulo(somarDias(periodo.ate, 1)),
        },
      },
      select: { vinculoId: true, dia: true, competencia: true, tipo: true },
    });
    return resumirAjustesTardios(
      registros.map((registro) => ({
        vinculoId: registro.vinculoId,
        dia: diaCivil(registro.dia),
        competencia: registro.competencia,
        tipo: registro.tipo,
      })),
    );
  }

  // Faltas do periodo aquisitivo das ferias (k-1). Ferias de aquisitivos diferentes no mesmo mes: sem base, pendencia.
  private async faltasPorAquisitivo(
    tx: Tx,
    escritorioId: string,
    vinculos: { id: string; dataAdmissao: string }[],
    ausencias: Map<string, AusenciaComId[]>,
  ): Promise<Map<string, number | null>> {
    const faltas = new Map<string, number | null>();
    for (const vinculo of vinculos) {
      const ferias = (ausencias.get(vinculo.id) ?? []).filter(
        (a) => a.tipo === 'FERIAS',
      );
      if (ferias.length === 0) continue;
      const periodos = new Set(
        ferias.map((a) => indicePeriodo(vinculo.dataAdmissao, a.inicio)),
      );
      const [k] = periodos;
      if (periodos.size > 1 || k < 1) {
        faltas.set(vinculo.id, null);
        continue;
      }
      const aquisitivo = periodoAquisitivo(vinculo.dataAdmissao, k - 1);
      faltas.set(
        vinculo.id,
        await this.faltasNoAquisitivo(tx, escritorioId, vinculo.id, aquisitivo),
      );
    }
    return faltas;
  }

  private async faltasNoAquisitivo(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
    aquisitivo: { inicio: string; fim: string },
  ): Promise<number> {
    const periodo = { de: aquisitivo.inicio, ate: aquisitivo.fim };
    const ausencias = await this.ponto.carregarAusencias(
      tx,
      escritorioId,
      [vinculoId],
      periodo,
    );
    const escala = await this.ponto.carregarEscalas(
      tx,
      escritorioId,
      [vinculoId],
      periodo.de,
      periodo.ate,
    );
    const jornada = escala.jornadas.get(vinculoId) ?? jornadaDaLinha(null);
    const ctx = { diasNaoUteis: escala.diasNaoUteis, ausencias: [] };
    return contarFaltasNoPeriodo(
      ausencias.get(vinculoId) ?? [],
      periodo,
      (dia) => ehDiaDeTrabalho(dia, jornada, ctx),
    );
  }
}
