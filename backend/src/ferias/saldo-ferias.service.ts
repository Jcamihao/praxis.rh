import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { type Relogio, RELOGIO } from './relogio';
import {
  type OrigemAusencia,
  type PeriodoSaldo,
  saldoFerias,
  SITUACOES_QUE_OCUPAM,
} from './regras';

// Saldo de ferias do vinculo, por periodo aquisitivo. Sem observacao: nao audita leitura.
@Injectable()
export class SaldoFeriasService {
  constructor(
    private readonly tenant: TenantPrismaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  // Saldo de dias de varios vinculos numa consulta so (painel de pessoas). Sem vinculo = mapa vazio.
  async saldosEmLote(
    tx: Prisma.TransactionClient,
    escritorioId: string,
    vinculos: { id: string; dataAdmissao: string }[],
    hoje: string,
  ): Promise<Map<string, number>> {
    const saldos = new Map<string, number>();
    if (vinculos.length === 0) return saldos;
    const ferias = await tx.ausencia.findMany({
      where: {
        escritorioId,
        vinculoId: { in: vinculos.map((v) => v.id) },
        tipo: 'FERIAS',
        situacao: { in: SITUACOES_QUE_OCUPAM },
      },
      select: {
        vinculoId: true,
        inicio: true,
        fim: true,
        situacao: true,
        origem: true,
      },
    });
    const porVinculo = new Map<
      string,
      {
        inicio: string;
        fim: string;
        situacao: 'PREVISTA' | 'REGISTRADA';
        origem: OrigemAusencia;
      }[]
    >();
    for (const f of ferias) {
      const lista = porVinculo.get(f.vinculoId) ?? [];
      lista.push({
        inicio: diaCivil(f.inicio),
        fim: diaCivil(f.fim),
        situacao: f.situacao as 'PREVISTA' | 'REGISTRADA',
        origem: f.origem as OrigemAusencia,
      });
      porVinculo.set(f.vinculoId, lista);
    }
    for (const v of vinculos) {
      const periodos = saldoFerias(
        v.dataAdmissao,
        hoje,
        porVinculo.get(v.id) ?? [],
      );
      saldos.set(
        v.id,
        periodos.reduce((soma, p) => soma + p.saldo, 0),
      );
    }
    return saldos;
  }

  saldo(
    escritorioId: string,
    vinculoId: string,
  ): Promise<{ periodos: PeriodoSaldo[] }> {
    const hoje = hojeEmSaoPaulo(this.relogio());
    return this.tenant.run(escritorioId, async (tx) => {
      const vinculo = await tx.vinculo.findFirst({
        where: { id: vinculoId, escritorioId },
        select: { dataAdmissao: true },
      });
      if (!vinculo) throw new NotFoundException('nao encontrado');
      const ferias = await tx.ausencia.findMany({
        where: {
          escritorioId,
          vinculoId,
          tipo: 'FERIAS',
          situacao: { in: SITUACOES_QUE_OCUPAM },
        },
        select: { inicio: true, fim: true, situacao: true, origem: true },
      });
      return {
        periodos: saldoFerias(
          diaCivil(vinculo.dataAdmissao),
          hoje,
          ferias.map((f) => ({
            inicio: diaCivil(f.inicio),
            fim: diaCivil(f.fim),
            situacao: f.situacao as 'PREVISTA' | 'REGISTRADA',
            origem: f.origem as OrigemAusencia,
          })),
        ),
      };
    });
  }
}
