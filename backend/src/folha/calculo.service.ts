import {
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { EstadoCompetencia, Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import {
  aadDe,
  CriptografiaService,
} from '../criptografia/criptografia.service';
import { type Ator } from '../comum/ator';
import { diaCivil } from '../comum/datas';
import { PessoasService } from '../pessoas/pessoas.service';
import { PontoLeitura } from '../ponto/ponto-leitura';
import { ehDiaDeTrabalho } from '../ponto/regras/calendario';
import { diasDoIntervalo } from '../ponto/regras/dias';
import { CompetenciasService } from './competencias.service';
import { ConvencoesService } from './convencoes.service';
import { RELOGIO, type Relogio } from './relogio';
import type { SnapshotConsolidado } from './regras/entrada';
import { comporLinha } from './regras/deducoes';
import { classificarHorasComConvencao } from './regras/consolidacao-ponto';
import {
  type EntradaLinha,
  type LinhaCalculada,
  type Pencao,
} from './regras/motor';
import {
  aplicarAusenciaHipotetica,
  type AusenciaHipotetica,
} from './regras/estimativa-reflexo';
import type { TabelasResolvidas } from './regras/tabelas';
import { TabelasFolhaService } from './tabelas-folha.service';
import { snapshotValido, type SnapshotConsolidacao } from './regras/entrada';
import {
  contemDia,
  periodoDaCompetencia,
  type VigenciaSalarial,
} from './regras/vigencias-salariais';
import { tratamentoDe } from './regras/verbas';
import {
  feriasDoVinculo,
  lerOrigens,
  origensDaVerba,
  type AusenciaDeOrigem,
  type OrigemVerba,
} from './regras/origens-verba';

type Tx = Prisma.TransactionClient;

type MestreLinha = {
  id: string;
  minutosMensais: number;
  adicionalHe50Bps: number;
  adicionalHe100Bps: number;
  adicionalNoturnoBps: number;
  horaNoturnaMinutos: number;
  insalubridadeBps: number | null;
  periculosidadeBps: number | null;
  pencao: string | null;
  vtValorCentavos: string | null;
  beneficioValorCentavos: string | null;
};

type LinhaPreparada = {
  vinculoId: string;
  linha: ReturnType<typeof comporLinha>;
  origens: (OrigemVerba[] | null)[];
};

// Orquestrador do calculo (task 10): monta a EntradaLinha de cada vinculo a partir do que a
// competencia consolidou (regra nenhuma aqui — o motor e puro em regras/) e grava a linha com as
// verbas. Erro de fonte ou de regra = 422 e a competencia NAO muda de estado (fail-closed: ou o
// lote inteiro compoe, ou nada e gravado).
@Injectable()
export class CalculoService {
  private readonly logger = new Logger(CalculoService.name);
  constructor(
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
    private readonly competencias: CompetenciasService,
    private readonly convencoes: ConvencoesService,
    private readonly tabelas: TabelasFolhaService,
    private readonly ponto: PontoLeitura,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly pessoas: PessoasService,
  ) {}

  async calcular(
    tx: Tx,
    ator: Ator,
    competenciaId: string,
  ): Promise<{ linhas: number; recalculei: boolean }> {
    const competencia = await this.competencias.travarPara(
      tx,
      ator,
      competenciaId,
      'calcular',
    );
    const recalculei = competencia.estado === EstadoCompetencia.CALCULADA;
    const { escritorioId } = ator;
    const { empresaClienteId } = competencia;
    const competenciaRegra = { ano: competencia.ano, mes: competencia.mes };
    const periodo = periodoDaCompetencia(competenciaRegra);

    const consolidados = await tx.consolidacaoVinculo.findMany({
      where: { competenciaId, escritorioId },
      orderBy: { vinculoId: 'asc' },
      select: { vinculoId: true, dados: true, corrigidoEm: true },
    });
    const prontos: {
      vinculoId: string;
      snapshot: SnapshotConsolidado;
      automatico: boolean;
    }[] = [];
    for (const { vinculoId, dados, corrigidoEm } of consolidados) {
      prontos.push({
        vinculoId,
        snapshot: this.snapshotDaConsolidacao(vinculoId, dados, periodo),
        automatico: corrigidoEm === null,
      });
    }
    const tabelasResolvidas = await this.semTabela(
      this.tabelas.resolver(tx, competenciaRegra),
    );

    // Vinculos em ordem estavel: a primeira falha deterministica vence, nao a corrida.
    const linhas: LinhaPreparada[] = [];
    const ausenciasPorVinculo = await this.ponto.carregarAusencias(
      tx,
      escritorioId,
      prontos.map(({ vinculoId }) => vinculoId),
      periodo,
    );
    for (const { vinculoId, snapshot, automatico } of prontos) {
      linhas.push(
        await this.prepararLinha(
          tx,
          ator,
          competenciaId,
          empresaClienteId,
          competenciaRegra,
          snapshot,
          automatico,
          tabelasResolvidas,
          feriasDoVinculo(ausenciasPorVinculo, vinculoId),
        ),
      );
    }

    await this.substituir(
      tx,
      escritorioId,
      competenciaId,
      empresaClienteId,
      linhas,
    );
    await tx.competenciaFolha.update({
      where: { id: competenciaId, escritorioId },
      data: { estado: EstadoCompetencia.CALCULADA },
    });
    await this.auditoria.registrar(
      tx,
      ator,
      'REGISTROU',
      'CompetenciaFolha',
      competenciaId,
    );
    if (linhas.length) {
      await this.auditoria.registrar(tx, ator, 'REGISTROU', 'FolhaLinha');
    }
    return { linhas: linhas.length, recalculei };
  }

  // Estimativa de reflexo: compoe a linha do vinculo com a ausencia hipotetica (ou sem ela).
  // So leitura: nada e gravado. Sem consolidacao na competencia = null.
  async estimarLinha(
    tx: Tx,
    ator: Ator,
    competencia: {
      id: string;
      empresaClienteId: string;
      ano: number;
      mes: number;
    },
    vinculoId: string,
    ausenciaHipotetica?: AusenciaHipotetica,
  ): Promise<LinhaCalculada | null> {
    const consolidacao = await tx.consolidacaoVinculo.findFirst({
      where: {
        competenciaId: competencia.id,
        vinculoId,
        escritorioId: ator.escritorioId,
      },
      select: { dados: true, corrigidoEm: true },
    });
    if (!consolidacao) return null;
    const competenciaRegra = { ano: competencia.ano, mes: competencia.mes };
    const snapshot = this.snapshotDaConsolidacao(
      vinculoId,
      consolidacao.dados,
      periodoDaCompetencia(competenciaRegra),
    );
    const tabelas = await this.semTabela(
      this.tabelas.resolver(tx, competenciaRegra),
    );
    try {
      // As origens por verba sao informativas e a estimativa nao as usa: ferias vazias.
      const preparada = await this.prepararLinha(
        tx,
        ator,
        competencia.id,
        competencia.empresaClienteId,
        competenciaRegra,
        snapshot,
        consolidacao.corrigidoEm === null,
        tabelas,
        [],
        ausenciaHipotetica,
      );
      return preparada.linha;
    } catch (erro) {
      // Escala ausente vira 422 legivel na estimativa; o calcular real segue como esta.
      if (
        erro instanceof Error &&
        erro.message === 'escala do vinculo indisponivel'
      ) {
        throw new UnprocessableEntityException(erro.message);
      }
      throw erro;
    }
  }

  async listar(
    tx: Tx,
    ator: Ator,
    competenciaId: string,
  ): Promise<{
    competenciaId: string;
    estado: EstadoCompetencia;
    linhas: object[];
  }> {
    const competencia = await tx.competenciaFolha.findFirst({
      where: { id: competenciaId, escritorioId: ator.escritorioId },
      select: { id: true, estado: true },
    });
    if (!competencia) throw new NotFoundException('competencia nao encontrada');
    const gravadas = await tx.folhaLinha.findMany({
      where: { competenciaId, escritorioId: ator.escritorioId },
      orderBy: { vinculoId: 'asc' },
      select: {
        id: true,
        vinculoId: true,
        empresaClienteId: true,
        liquido: true,
        baseInss: true,
        baseIrrf: true,
        baseFgts: true,
        avisos: true,
        calculadaEm: true,
        vinculo: {
          select: {
            cargo: true,
            pessoa: { select: { id: true, nome: true } },
          },
        },
        verbas: {
          orderBy: [{ evento: 'asc' }, { codigo: 'asc' }],
          select: {
            codigo: true,
            evento: true,
            valor: true,
            base: true,
            tratamento: true,
            origens: true,
          },
        },
      },
    });
    await this.auditoria.registrar(tx, ator, 'LEU', 'FolhaLinha');
    return {
      competenciaId: competencia.id,
      estado: competencia.estado,
      linhas: gravadas.map(({ vinculo, verbas, ...linha }) => ({
        ...linha,
        avisos: linha.avisos as string[],
        verbas: verbas.map((verba) => ({
          ...verba,
          origens: lerOrigens(verba.origens),
        })),
        pessoa: {
          nome: this.pessoas.decifrarNome(
            ator.escritorioId,
            vinculo.pessoa.id,
            vinculo.pessoa.nome,
          ),
          cargo: vinculo.cargo,
        },
      })),
    };
  }

  // A entrada do motor e montada com leituras por vinculo (a lista de vinculos vem da propria
  // competencia; sem consulta por campo solto): dias uteis da escala, vigencias decifradas,
  // dedugoes do mestre, adiantamentos e dependentes vigentes.
  private async prepararLinha(
    tx: Tx,
    ator: Ator,
    competenciaId: string,
    empresaClienteId: string,
    competencia: { ano: number; mes: number },
    snapshot: SnapshotConsolidado,
    automatico: boolean,
    tabelas: TabelasResolvidas,
    ferias: AusenciaDeOrigem[],
    ausenciaHipotetica?: AusenciaHipotetica,
  ): Promise<LinhaPreparada> {
    const { escritorioId } = ator;
    const vinculoId = snapshot.vinculoId;
    const periodo = periodoDaCompetencia(competencia);
    const [entrada] = await this.ponto.carregarVinculos(tx, escritorioId, {
      id: vinculoId,
      empresaClienteId,
    });
    if (!entrada) throw new NotFoundException('vinculo nao encontrado');
    const { jornadas, diasNaoUteis } = await this.ponto.carregarEscalas(
      tx,
      escritorioId,
      [vinculoId],
      periodo.de,
      periodo.ate,
    );
    const jornada = jornadas.get(vinculoId);
    if (!jornada) throw new Error('escala do vinculo indisponivel');
    const ctx = { diasNaoUteis, ausencias: [] };
    const diasUteis = diasDoIntervalo(periodo.de, periodo.ate).filter((dia) =>
      ehDiaDeTrabalho(dia, jornada, ctx),
    );
    const de =
      entrada.dataAdmissao > periodo.de ? entrada.dataAdmissao : periodo.de;
    const ate =
      entrada.dataDesligamento !== null &&
      entrada.dataDesligamento < periodo.ate
        ? entrada.dataDesligamento
        : periodo.ate;
    const diasAplicaveis = diasUteis.filter((dia) => contemDia(de, ate, dia));
    const consolidado = ausenciaHipotetica
      ? aplicarAusenciaHipotetica(snapshot, ausenciaHipotetica, diasUteis)
      : snapshot;

    const inicioMes = new Date(`${periodo.de}T00:00:00Z`);
    const fimMes = new Date(`${periodo.ate}T00:00:00Z`);
    const mestre = await tx.mestreFolha.findFirst({
      where: { vinculoId, escritorioId },
      select: {
        id: true,
        minutosMensais: true,
        adicionalHe50Bps: true,
        adicionalHe100Bps: true,
        adicionalNoturnoBps: true,
        horaNoturnaMinutos: true,
        limiteHeMensalMinutos: true,
        insalubridadeBps: true,
        periculosidadeBps: true,
        pencao: true,
        vtValorCentavos: true,
        beneficioValorCentavos: true,
        dependentes: {
          where: {
            escritorioId,
            desde: { lte: fimMes },
            OR: [{ ate: null }, { ate: { gte: inicioMes } }],
          },
          select: {
            desde: true,
            ate: true,
            paraIrrf: true,
            paraSalarioFamilia: true,
          },
        },
      },
    });
    if (!mestre) throw new NotFoundException('mestre nao encontrado');
    if (
      mestre.dependentes.some(
        (d) => d.desde > inicioMes || (d.ate !== null && d.ate < fimMes),
      )
    ) {
      throw new UnprocessableEntityException(
        'dependente com vigencia parcial na competencia',
      );
    }
    const salarioVigente = await this.vigencias(
      tx,
      escritorioId,
      mestre.id,
      periodo,
      diasAplicaveis,
    );

    const convenio = await this.convencoes.resolver(
      tx,
      escritorioId,
      mestre.id,
      competencia,
    );
    const entradaLinha: EntradaLinha = {
      competencia,
      consolidado,
      calendario: {
        diasUteisDaCompetencia: diasUteis,
        admissao: entrada.dataAdmissao,
        desligamento: entrada.dataDesligamento,
      },
      salarioVigente,
      mestre: {
        minutosMensais: mestre.minutosMensais,
        adicionalHe50Bps: mestre.adicionalHe50Bps,
        adicionalHe100Bps: mestre.adicionalHe100Bps,
        adicionalNoturnoBps: mestre.adicionalNoturnoBps,
        horaNoturnaMinutos: mestre.horaNoturnaMinutos,
        insalubridadeBps: mestre.insalubridadeBps,
        periculosidadeBps: mestre.periculosidadeBps,
        pencao: this.pencao(escritorioId, mestre),
        vtValorCentavos: this.deducao(escritorioId, mestre, 'vtValorCentavos'),
        beneficioValorCentavos: this.deducao(
          escritorioId,
          mestre,
          'beneficioValorCentavos',
        ),
      },
      tabelas,
      convenio,
      adiantamentosCentavos: await this.adiantamentos(
        tx,
        escritorioId,
        competenciaId,
        vinculoId,
      ),
      dependentes: mestre.dependentes.flatMap((dependente) => [
        ...(dependente.paraIrrf ? [{ tipo: 'IRRF' as const }] : []),
        ...(dependente.paraSalarioFamilia
          ? [{ tipo: 'SALARIO_FAMILIA' as const }]
          : []),
      ]),
    };
    let linha: ReturnType<typeof comporLinha>;
    try {
      const minutosExtras = consolidado.minutosHe50 + consolidado.minutosHe100;
      if (automatico && minutosExtras > 0) {
        entradaLinha.consolidado = {
          ...consolidado,
          ...classificarHorasComConvencao(
            minutosExtras,
            mestre.limiteHeMensalMinutos,
            { de, ate },
            convenio,
          ),
        };
      }
      linha = comporLinha(entradaLinha);
    } catch (erro) {
      if (erro instanceof HttpException) throw erro;
      // As regras falam em snake_case sem dado do usuario: a mensagem e diagnostico, nao eco.
      throw new UnprocessableEntityException(
        erro instanceof Error && /^[a-z0-9_ ]+$/.test(erro.message)
          ? erro.message
          : 'calculo nao realizado',
      );
    }
    const origens = this.origensDaLinha(linha, snapshot, ferias, vinculoId);
    return { vinculoId, linha, origens };
  }

  // Origem e informativa: se a montagem falhar, grava NULL e registra; o calculo nao cai.
  private origensDaLinha(
    linha: ReturnType<typeof comporLinha>,
    snapshot: SnapshotConsolidado,
    ferias: AusenciaDeOrigem[],
    vinculoId: string,
  ): (OrigemVerba[] | null)[] {
    try {
      return linha.verbas.map((verba) =>
        origensDaVerba(verba.codigo, snapshot, ferias, vinculoId),
      );
    } catch {
      this.logger.warn('origens nao montadas: gravadas como NULL');
      return linha.verbas.map(() => null);
    }
  }

  private async vigencias(
    tx: Tx,
    escritorioId: string,
    mestreId: string,
    periodo: { de: string; ate: string },
    diasAplicaveis: string[],
  ): Promise<VigenciaSalarial[]> {
    const linhas = await tx.salarioVigencia.findMany({
      where: {
        mestreId,
        desde: { lte: new Date(`${periodo.ate}T00:00:00Z`) },
        OR: [
          { ate: null },
          { ate: { gte: new Date(`${periodo.de}T00:00:00Z`) } },
        ],
      },
      orderBy: { desde: 'asc' },
      select: { id: true, desde: true, ate: true, valorCifrado: true },
    });
    if (linhas.length === 0) {
      throw new UnprocessableEntityException(
        'vinculo sem salario na competencia',
      );
    }
    return linhas.map((linha) => {
      const desde = diaCivil(linha.desde);
      const ate = linha.ate ? diaCivil(linha.ate) : null;
      return {
        valor: Number(
          this.criptografia.decifrar(
            escritorioId,
            linha.valorCifrado,
            aadDe('SalarioVigencia', 'valorCifrado', linha.id, escritorioId),
          ),
        ),
        desde,
        ate,
        diasComVigor: diasAplicaveis.filter((dia) => contemDia(desde, ate, dia))
          .length,
      };
    });
  }

  private pencao(escritorioId: string, mestre: MestreLinha): Pencao | null {
    if (mestre.pencao === null) return null;
    const decifrada = JSON.parse(
      this.criptografia.decifrar(
        escritorioId,
        mestre.pencao,
        aadDe('MestreFolha', 'pencao', mestre.id, escritorioId),
      ),
    ) as Pencao;
    if (decifrada.tipo === 'PERCENTUAL') {
      return { tipo: 'PERCENTUAL', percentualBps: decifrada.percentualBps };
    }
    return { tipo: 'FIXO', valorCentavos: decifrada.valorCentavos };
  }

  private deducao(
    escritorioId: string,
    mestre: MestreLinha,
    coluna: 'vtValorCentavos' | 'beneficioValorCentavos',
  ): number | null {
    const valor = mestre[coluna];
    if (valor === null) return null;
    return Number(
      this.criptografia.decifrar(
        escritorioId,
        valor,
        aadDe('MestreFolha', coluna, mestre.id, escritorioId),
      ),
    );
  }

  private async adiantamentos(
    tx: Tx,
    escritorioId: string,
    competenciaId: string,
    vinculoId: string,
  ): Promise<number> {
    const soma = await tx.adiantamentoFolha.aggregate({
      where: { escritorioId, competenciaId, vinculoId },
      _sum: { valor: true },
    });
    return soma._sum.valor ?? 0;
  }

  // Recalcular substitui: apaga verbas e linhas da competencia (sem UPDATE pelo papel app) e
  // grava a composicao nova na mesma transacao.
  private async substituir(
    tx: Tx,
    escritorioId: string,
    competenciaId: string,
    empresaClienteId: string,
    linhas: LinhaPreparada[],
  ): Promise<void> {
    await tx.folhaVerba.deleteMany({
      where: { escritorioId, linha: { competenciaId } },
    });
    await tx.folhaLinha.deleteMany({
      where: { escritorioId, competenciaId },
    });
    if (linhas.length === 0) return;
    const calculadaEm = this.relogio();
    const gravadas = await tx.folhaLinha.createManyAndReturn({
      data: linhas.map(({ vinculoId, linha }) => ({
        escritorioId,
        empresaClienteId,
        competenciaId,
        vinculoId,
        liquido: linha.liquido,
        baseInss: linha.baseInss,
        baseIrrf: linha.baseIrrf,
        baseFgts: linha.baseFgts,
        avisos: linha.avisos,
        calculadaEm,
      })),
      select: { id: true, vinculoId: true },
    });
    const porVinculo = new Map(gravadas.map((g) => [g.vinculoId, g.id]));
    await tx.folhaVerba.createMany({
      data: linhas.flatMap(({ vinculoId, linha, origens }) =>
        linha.verbas.map((verba, indice) => ({
          escritorioId,
          linhaId: porVinculo.get(vinculoId)!,
          codigo: verba.codigo,
          evento: verba.evento,
          valor: verba.valor,
          base: verba.base ?? null,
          tratamento: tratamentoDe(verba.codigo),
          origens: origens[indice] ?? Prisma.DbNull,
        })),
      ),
    });
  }

  private snapshotDaConsolidacao(
    vinculoId: string,
    dados: unknown,
    periodo: { de: string; ate: string },
  ): SnapshotConsolidado {
    const snapshot = dados as SnapshotConsolidacao;
    if (!Array.isArray(snapshot.pendencias) || snapshot.pendencias.length) {
      throw new UnprocessableEntityException(
        'snapshot de folha com pendencias',
      );
    }
    if (!snapshotValido(snapshot, vinculoId, periodo)) {
      throw new UnprocessableEntityException('snapshot de folha invalido');
    }
    // snapshotValido com pendencias vazias ja garantiu ferias/afastamentos presentes.
    const limpo = Object.fromEntries(
      Object.entries(snapshot).filter(([campo]) => campo !== 'pendencias'),
    );
    return {
      ...limpo,
      diasComHe: snapshot.diasComHe ?? [],
    } as unknown as SnapshotConsolidado;
  }

  private async semTabela<T>(promessa: Promise<T>): Promise<T> {
    try {
      return await promessa;
    } catch (erro) {
      if (
        erro instanceof Error &&
        erro.message === 'sem tabela para a competencia'
      ) {
        throw new UnprocessableEntityException(erro.message);
      }
      throw erro;
    }
  }
}
