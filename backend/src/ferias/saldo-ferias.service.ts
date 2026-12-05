import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { type Relogio, RELOGIO } from './relogio';
import { type PeriodoSaldo, saldoFerias, SITUACOES_QUE_OCUPAM } from './regras';

// Saldo de ferias do vinculo, por periodo aquisitivo. Sem observacao: nao audita leitura.
@Injectable()
export class SaldoFeriasService {
  constructor(
    private readonly tenant: TenantPrismaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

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
        select: { inicio: true, fim: true, situacao: true },
      });
      return {
        periodos: saldoFerias(
          diaCivil(vinculo.dataAdmissao),
          hoje,
          ferias.map((f) => ({
            inicio: diaCivil(f.inicio),
            fim: diaCivil(f.fim),
            situacao: f.situacao as 'PREVISTA' | 'REGISTRADA',
          })),
        ),
      };
    });
  }
}
