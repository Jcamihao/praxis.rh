import { Injectable } from '@nestjs/common';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  type FatosDeCobranca,
  SituacaoAcessoRepositorio,
} from './situacao-acesso.repositorio';

@Injectable()
export class PrismaSituacaoAcessoRepositorio extends SituacaoAcessoRepositorio {
  constructor(private readonly tenant: TenantPrismaService) {
    super();
  }

  buscar(escritorioId: string): Promise<FatosDeCobranca | null> {
    return this.tenant.run(escritorioId, async (tx) => {
      const assinatura = await tx.assinatura.findUnique({
        where: { escritorioId },
        select: { situacao: true, canceladaEm: true },
      });
      if (!assinatura) return null;
      const faturaEmAberto = await tx.fatura.findFirst({
        where: { escritorioId, situacao: { in: ['ABERTA', 'VENCIDA'] } },
        orderBy: { vencimentoEm: 'asc' },
        select: { vencimentoEm: true, urlPagamento: true },
      });
      return {
        assinaturaCanceladaEm:
          assinatura.situacao === 'CANCELADA' ? assinatura.canceladaEm : null,
        faturaEmAberto,
      };
    });
  }
}
