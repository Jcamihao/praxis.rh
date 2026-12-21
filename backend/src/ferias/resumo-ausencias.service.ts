import { Inject, Injectable } from '@nestjs/common';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import { diaComoData, situacaoDoVinculo } from '../pessoas/regras';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { ResumoAusenciasDto, SaldosAusenciasDto } from './dto';
import { type Relogio, RELOGIO } from './relogio';
import { FeriasDoVinculo, saldoFerias, SITUACOES_QUE_OCUPAM } from './regras';

const LIMITE_PADRAO_SALDOS = 4;

export type ResumoAusencias = {
  pedidos: number;
  emFeriasAgora: number;
  comAtestadoAgora: number;
};

export type SaldoDeVinculo = { vinculoId: string; saldoDias: number };

// Painel do inicio e saldos de ferias. Leitura so de contagens e de saldos: sem observacao, sem auditoria de leitura.
@Injectable()
export class ResumoAusenciasService {
  constructor(
    private readonly tenant: TenantPrismaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  // pedidos = aguardando decisao. "Agora" = hoje cai dentro de um periodo que ocupa o vinculo.
  resumo(
    escritorioId: string,
    consulta: ResumoAusenciasDto,
  ): Promise<ResumoAusencias> {
    const hoje = diaComoData(hojeEmSaoPaulo(this.relogio()));
    const doEscritorio = {
      escritorioId,
      ...(consulta.empresaClienteId !== undefined
        ? { vinculo: { empresaClienteId: consulta.empresaClienteId } }
        : {}),
    };
    const agoraNoTipo = (tipo: string) => ({
      ...doEscritorio,
      tipo,
      situacao: { in: SITUACOES_QUE_OCUPAM },
      inicio: { lte: hoje },
      fim: { gte: hoje },
    });
    return this.tenant.run(escritorioId, async (tx) => {
      const pedidos = await tx.ausencia.count({
        where: { ...doEscritorio, origem: 'PEDIDO', situacao: 'PEDIDA' },
      });
      const emFeriasAgora = await tx.ausencia.count({
        where: agoraNoTipo('FERIAS'),
      });
      const comAtestadoAgora = await tx.ausencia.count({
        where: agoraNoTipo('ATESTADO'),
      });
      return { pedidos, emFeriasAgora, comAtestadoAgora };
    });
  }

  // Saldo = soma dos dias restantes dos periodos aquisitivos do vinculo (saldoFerias).
  // Em lote: 1 consulta de vinculos e 1 de ferias para o escritorio inteiro (sem N+1). So vinculos ativos com saldo > 0.
  saldos(
    escritorioId: string,
    consulta: SaldosAusenciasDto,
  ): Promise<{ itens: SaldoDeVinculo[] }> {
    const agora = this.relogio();
    const hoje = hojeEmSaoPaulo(agora);
    const limite = consulta.limite ?? LIMITE_PADRAO_SALDOS;
    const empresa =
      consulta.empresaClienteId !== undefined
        ? { empresaClienteId: consulta.empresaClienteId }
        : undefined;
    return this.tenant.run(escritorioId, async (tx) => {
      const vinculos = await tx.vinculo.findMany({
        where: { escritorioId, ...empresa },
        select: { id: true, dataAdmissao: true, dataDesligamento: true },
      });
      const ativos = vinculos.filter(
        (v) =>
          situacaoDoVinculo(
            v.dataDesligamento ? diaCivil(v.dataDesligamento) : null,
            agora,
          ) === 'ATIVO',
      );
      const ferias = await tx.ausencia.findMany({
        where: {
          escritorioId,
          tipo: 'FERIAS',
          situacao: { in: SITUACOES_QUE_OCUPAM },
          ...(empresa !== undefined ? { vinculo: empresa } : {}),
        },
        select: {
          vinculoId: true,
          inicio: true,
          fim: true,
          situacao: true,
          origem: true,
        },
      });
      const porVinculo = new Map<string, FeriasDoVinculo[]>();
      for (const f of ferias) {
        const lista = porVinculo.get(f.vinculoId) ?? [];
        lista.push({
          inicio: diaCivil(f.inicio),
          fim: diaCivil(f.fim),
          situacao: f.situacao as FeriasDoVinculo['situacao'],
          origem: f.origem as FeriasDoVinculo['origem'],
        });
        porVinculo.set(f.vinculoId, lista);
      }
      const itens = ativos
        .map((v) => ({
          vinculoId: v.id,
          saldoDias: saldoFerias(
            diaCivil(v.dataAdmissao),
            hoje,
            porVinculo.get(v.id) ?? [],
          ).reduce((soma, p) => soma + p.saldo, 0),
        }))
        .filter((i) => i.saldoDias > 0)
        .sort(
          (a, b) =>
            b.saldoDias - a.saldoDias || a.vinculoId.localeCompare(b.vinculoId),
        )
        .slice(0, limite);
      return { itens };
    });
  }
}
