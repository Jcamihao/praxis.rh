import { Injectable, Logger } from '@nestjs/common';
import { EstadoCompetencia, Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { type Ator } from '../comum/ator';
import {
  absenteismoBps,
  CODIGOS_HORA_EXTRA,
  heDoMesCentavos,
  inicioDaJanelaDeDozeMeses,
  lerIndicadoresDoSnapshot,
  rotatividade12mBps,
  type SnapshotIndicadores,
} from './regras/indicadores';

type Tx = Prisma.TransactionClient;

export type CustoEscritorio = {
  competencia: { ano: number; mes: number };
  empresasNaCompetencia: number;
  empresasComFolha: number;
  heCentavos: number;
  absenteismoBps: number | null;
  rotatividade12mBps: number | null;
};

const ESTADOS_APURADOS = [
  EstadoCompetencia.CALCULADA,
  EstadoCompetencia.FECHADA,
];

// Indicadores agregados do escritorio para o Inicio. So totais: nunca salario nem verba por pessoa.
// Quem chama decide se o ator pode ver (ADMIN) e se ha FOLHA ligada.
@Injectable()
export class IndicadoresFolhaService {
  private readonly logger = new Logger(IndicadoresFolhaService.name);

  constructor(private readonly auditoria: AuditoriaService) {}

  // Competencia mais recente (CALCULADA ou FECHADA) de QUALQUER empresa do escritorio; HE, absenteismo e
  // rotatividade olham so as empresas nessa competencia. Sem competencia apurada: null (sem auditoria).
  async custoDoEscritorio(
    tx: Tx,
    ator: Ator,
    hoje: string,
  ): Promise<CustoEscritorio | null> {
    const { escritorioId } = ator;
    const ultima = await tx.competenciaFolha.findFirst({
      where: { escritorioId, estado: { in: ESTADOS_APURADOS } },
      orderBy: [{ ano: 'desc' }, { mes: 'desc' }],
      select: { ano: true, mes: true },
    });
    if (!ultima) return null;
    const competencias = await tx.competenciaFolha.findMany({
      where: {
        escritorioId,
        estado: { in: ESTADOS_APURADOS },
        ano: ultima.ano,
        mes: ultima.mes,
      },
      select: { id: true, empresaClienteId: true },
    });
    const competenciaIds = competencias.map((c) => c.id);
    const empresaIds = competencias.map((c) => c.empresaClienteId);
    const verbas = await tx.folhaVerba.findMany({
      where: {
        escritorioId,
        codigo: { in: CODIGOS_HORA_EXTRA },
        linha: { competenciaId: { in: competenciaIds } },
      },
      select: { codigo: true, valor: true },
    });
    const consolidacoes = await tx.consolidacaoVinculo.findMany({
      where: { escritorioId, competenciaId: { in: competenciaIds } },
      select: { dados: true },
    });
    const snapshots = this.lerSnapshots(consolidacoes.map((c) => c.dados));
    const faltas = snapshots.reduce(
      (soma, s) => soma + s.faltasInjustificadas,
      0,
    );
    const diasUteis = snapshots.reduce((soma, s) => soma + s.diasUteisMes, 0);
    const empresasComFolha = await tx.empresaCliente.count({
      where: {
        escritorioId,
        competenciasFolha: { some: { estado: { in: ESTADOS_APURADOS } } },
      },
    });
    const rotatividade = await this.rotatividade(
      tx,
      escritorioId,
      empresaIds,
      hoje,
    );
    await this.auditoria.registrar(tx, ator, 'LEU', 'CompetenciaFolha');
    return {
      competencia: { ano: ultima.ano, mes: ultima.mes },
      empresasNaCompetencia: competencias.length,
      empresasComFolha,
      heCentavos: heDoMesCentavos(verbas),
      absenteismoBps: absenteismoBps(faltas, diasUteis),
      rotatividade12mBps: rotatividade,
    };
  }

  // Snapshot invalido nao derruba o Inicio: e ignorado e contado no log.
  private lerSnapshots(dados: unknown[]): SnapshotIndicadores[] {
    const validos: SnapshotIndicadores[] = [];
    for (const item of dados) {
      const snapshot = lerIndicadoresDoSnapshot(item);
      if (snapshot) validos.push(snapshot);
    }
    const ignorados = dados.length - validos.length;
    if (ignorados > 0) {
      this.logger.warn(
        `${ignorados} consolidacao(oes) invalida(s) ignorada(s) no absenteismo`,
      );
    }
    return validos;
  }

  // Desligados nos ultimos 12 meses sobre a media de ativos no inicio e no fim da janela, so das
  // empresas da competencia. Desligou exatamente no dia de corte: nao conta como desligado nem como ativo no inicio.
  private async rotatividade(
    tx: Tx,
    escritorioId: string,
    empresaClienteIds: string[],
    hoje: string,
  ): Promise<number | null> {
    const inicio = inicioDaJanelaDeDozeMeses(hoje);
    const escopo = {
      escritorioId,
      empresaClienteId: { in: empresaClienteIds },
    };
    const desligados = await tx.vinculo.count({
      where: {
        ...escopo,
        dataDesligamento: { gt: dataCivil(inicio), lte: dataCivil(hoje) },
      },
    });
    const ativosInicio = await contarAtivosEm(tx, escopo, inicio);
    const ativosFim = await contarAtivosEm(tx, escopo, hoje);
    return rotatividade12mBps(desligados, ativosInicio, ativosFim);
  }
}

function contarAtivosEm(
  tx: Tx,
  escopo: Prisma.VinculoWhereInput,
  dia: string,
): Promise<number> {
  return tx.vinculo.count({
    where: {
      ...escopo,
      dataAdmissao: { lte: dataCivil(dia) },
      OR: [
        { dataDesligamento: null },
        { dataDesligamento: { gt: dataCivil(dia) } },
      ],
    },
  });
}

function dataCivil(dia: string): Date {
  return new Date(`${dia}T00:00:00.000Z`);
}
